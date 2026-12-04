-- Anular atendimento pela auditoria.
--
-- Caso: a auditoria da consulta (ou do SOS) mostra que o paciente não foi
-- atendido, mas o atendimento contou como realizado. O admin anula:
--
--   1. Repasse do psicólogo
--      - ainda não entrou no livro (mês em andamento): não entra mais;
--      - entrou e não foi pago: sai do livro;
--      - já foi pago (Pix ou Stripe, inclusive "em envio"): entra um desconto
--        (item negativo, audit_reversal) que abate no próximo repasse. Não
--        mexe no Stripe: estornar a transferência falha quando o psicólogo já
--        sacou, e o desconto funciona igual para Stripe e Pix.
--   2. Paciente recebe o atendimento de volta
--      - avulso: o crédito comprado volta;
--      - cota do plano do mês atual: a cota volta;
--      - cota de um mês que já passou: crédito de cortesia (extra_credits com
--        origin = 'audit', sem cobrança), que vale em qualquer mês e plano.
--   3. Avisos ao paciente e ao psicólogo; registro na Auditoria.
--
-- O status do atendimento não muda (continua "concluído"): trocar para
-- cancelado dispararia regras automáticas de devolução (SOS) e de agenda. O
-- atendimento ganha voided_at / voided_by / void_reason e fica fora do
-- fechamento e da prévia do repasse.
--
-- O paciente pode agendar com qualquer psicólogo (sem bloqueio por enquanto).

-- ---------------------------------------------------------------------------
-- 1. Colunas
-- ---------------------------------------------------------------------------

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS voided_at timestamptz,
  ADD COLUMN IF NOT EXISTS voided_by uuid,
  ADD COLUMN IF NOT EXISTS void_reason text;

ALTER TABLE public.emergency_requests
  ADD COLUMN IF NOT EXISTS voided_at timestamptz,
  ADD COLUMN IF NOT EXISTS voided_by uuid,
  ADD COLUMN IF NOT EXISTS void_reason text;

-- Crédito de cortesia: sem pagamento no Stripe.
ALTER TABLE public.extra_credits ALTER COLUMN stripe_payment_intent_id DROP NOT NULL;
ALTER TABLE public.extra_credits DROP CONSTRAINT IF EXISTS extra_credits_amount_cents_check;
ALTER TABLE public.extra_credits ADD CONSTRAINT extra_credits_amount_cents_check CHECK (amount_cents >= 0);
ALTER TABLE public.extra_credits ADD COLUMN IF NOT EXISTS origin text NOT NULL DEFAULT 'purchase';
ALTER TABLE public.extra_credits DROP CONSTRAINT IF EXISTS extra_credits_origin_check;
ALTER TABLE public.extra_credits ADD CONSTRAINT extra_credits_origin_check CHECK (
  (origin = 'purchase' AND stripe_payment_intent_id IS NOT NULL)
  OR (origin = 'audit' AND stripe_payment_intent_id IS NULL)
);
-- Atendimento anulado que gerou a cortesia (uma por atendimento).
ALTER TABLE public.extra_credits ADD COLUMN IF NOT EXISTS granted_for uuid;
CREATE UNIQUE INDEX IF NOT EXISTS extra_credits_granted_for_unique
  ON public.extra_credits (granted_for) WHERE granted_for IS NOT NULL;

-- Desconto no repasse: item negativo ligado ao atendimento anulado.
ALTER TABLE public.payout_items DROP CONSTRAINT IF EXISTS payout_items_source_type_check;
ALTER TABLE public.payout_items ADD CONSTRAINT payout_items_source_type_check
  CHECK (source_type IN ('appointment', 'sos', 'audit_reversal'));
ALTER TABLE public.payout_items DROP CONSTRAINT IF EXISTS payout_items_reversal_negative;
ALTER TABLE public.payout_items ADD CONSTRAINT payout_items_reversal_negative
  CHECK ((source_type = 'audit_reversal') = (amount < 0));

-- O app não grava nem apaga a anulação, e o atendimento anulado não muda mais
-- de status (ex.: "Consulta interrompida" depois da anulação devolveria a
-- consulta de novo).
CREATE OR REPLACE FUNCTION public.guard_voided_care()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user = 'authenticated' AND (
       NEW.voided_at IS DISTINCT FROM OLD.voided_at
    OR NEW.voided_by IS DISTINCT FROM OLD.voided_by
    OR NEW.void_reason IS DISTINCT FROM OLD.void_reason
  ) THEN
    -- admin_void_care roda como dono da função (SECURITY DEFINER), não como
    -- authenticated; qualquer outra escrita do app é recusada.
    RAISE EXCEPTION 'Anulação só pelo painel do admin.' USING ERRCODE = '42501';
  END IF;
  IF OLD.voided_at IS NOT NULL AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Este atendimento foi anulado pela auditoria e não pode mais mudar.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.guard_voided_care() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS b_guard_voided_care ON public.appointments;
CREATE TRIGGER b_guard_voided_care
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.guard_voided_care();

DROP TRIGGER IF EXISTS b_guard_voided_care ON public.emergency_requests;
CREATE TRIGGER b_guard_voided_care
  BEFORE UPDATE ON public.emergency_requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_voided_care();

-- ---------------------------------------------------------------------------
-- 2. Fechamento e prévia sem os anulados
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sync_psychologist_payments()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  -- Meses encerrados: até o dia 1º do mês atual, 0h em Brasília. O que é do
  -- mês atual (inclusive entre o dia 1º e o 5º dia útil) fica para o próximo
  -- fechamento. O que ficou de fora de fechamentos anteriores também entra.
  v_cutoff timestamptz := (date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')) AT TIME ZONE 'America/Sao_Paulo';
  r record;
BEGIN
  CREATE TEMP TABLE IF NOT EXISTS _new_payout_items (
    source_type text, psychologist_user_id uuid, amount numeric
  ) ON COMMIT DROP;
  TRUNCATE _new_payout_items;

  WITH inserted AS (
    INSERT INTO public.payout_items (source_type, source_id, psychologist_user_id, amount, occurred_at)
    SELECT 'appointment', a.id, a.psychologist_id, 85.00, a.scheduled_at
    FROM public.appointments a
    WHERE a.status = 'completed'
      AND a.voided_at IS NULL
      AND a.appointment_type = 'regular'
      AND a.scheduled_at < v_cutoff
      AND public.appointment_call_connected(a.video_room_id)
    UNION ALL
    SELECT 'sos', e.id, e.accepted_by, 40.00, e.started_at
    FROM public.emergency_requests e
    WHERE e.status = 'completed'
      AND e.voided_at IS NULL
      AND e.accepted_by IS NOT NULL
      AND e.started_at IS NOT NULL
      AND e.started_at < v_cutoff
      AND public.sos_call_payable(e.id)
    ON CONFLICT DO NOTHING
    RETURNING source_type, psychologist_user_id, amount
  )
  INSERT INTO _new_payout_items SELECT * FROM inserted;

  -- Pendente sempre a partir do livro (também corrige diferenças antigas).
  FOR r IN
    SELECT DISTINCT psychologist_user_id FROM public.payout_items WHERE paid_at IS NULL AND NOT backfilled
    UNION
    SELECT p.user_id FROM public.psychologist_payments pp JOIN public.psychologists p ON p.id = pp.psychologist_id
    WHERE COALESCE(pp.total_pending_amount, 0) <> 0
  LOOP
    PERFORM public.recompute_psychologist_pending(r.psychologist_user_id);
  END LOOP;

  FOR r IN
    SELECT p.id AS psychologist_id,
           count(*) FILTER (WHERE n.source_type = 'appointment')::int AS scheduled_count,
           count(*) FILTER (WHERE n.source_type = 'sos')::int AS emergency_count,
           sum(n.amount) FILTER (WHERE n.source_type = 'appointment') AS scheduled_amount,
           sum(n.amount) FILTER (WHERE n.source_type = 'sos') AS emergency_amount,
           sum(n.amount) AS total
    FROM _new_payout_items n
    JOIN public.psychologists p ON p.user_id = n.psychologist_user_id
    GROUP BY p.id
  LOOP
    INSERT INTO public.payment_logs (psychologist_id, admin_id, action, scheduled_count, emergency_count, details)
    VALUES (
      r.psychologist_id,
      '00000000-0000-0000-0000-000000000000',
      'sync_update',
      r.scheduled_count,
      r.emergency_count,
      jsonb_build_object(
        'period_end', v_cutoff,
        'payout_date', public.fifth_business_day((v_cutoff AT TIME ZONE 'America/Sao_Paulo')::date),
        'scheduled_amount', COALESCE(r.scheduled_amount, 0),
        'emergency_amount', COALESCE(r.emergency_amount, 0),
        'total_amount', r.total
      )
    );
  END LOOP;
END;
$function$;
REVOKE ALL ON FUNCTION public.sync_psychologist_payments() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_psychologist_payments() TO service_role;

CREATE OR REPLACE FUNCTION public.get_my_current_month_payout_preview()
RETURNS TABLE(scheduled_count integer, emergency_count integer, total_amount numeric)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH bounds AS (
    SELECT (date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')) AT TIME ZONE 'America/Sao_Paulo' AS starts
  ),
  items AS (
    SELECT 'appointment'::text AS source_type, 85.00::numeric AS amount
    FROM public.appointments a, bounds b
    WHERE a.psychologist_id = auth.uid()
      AND a.status = 'completed'
      AND a.voided_at IS NULL
      AND a.appointment_type = 'regular'
      AND a.scheduled_at >= b.starts
      AND public.appointment_call_connected(a.video_room_id)
    UNION ALL
    SELECT 'sos', 40.00
    FROM public.emergency_requests e, bounds b
    WHERE e.accepted_by = auth.uid()
      AND e.status = 'completed'
      AND e.voided_at IS NULL
      AND e.started_at >= b.starts
      AND public.sos_call_payable(e.id)
  )
  SELECT count(*) FILTER (WHERE source_type = 'appointment')::int,
         count(*) FILTER (WHERE source_type = 'sos')::int,
         COALESCE(sum(amount), 0)
  FROM items;
$function$;
REVOKE ALL ON FUNCTION public.get_my_current_month_payout_preview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_current_month_payout_preview() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Situação de um atendimento para a anulação (o que vai acontecer)
-- ---------------------------------------------------------------------------
-- payout:  'not_counted' (mês em andamento ou não pagável), 'pending' (no
--          livro, a pagar), 'paid' (pago ou em envio: vira desconto);
-- restore: 'extra_credit' (avulso volta), 'quota' (cota do mês volta),
--          'courtesy_credit' (crédito de cortesia), 'already_returned' (SOS
--          que o sistema já devolveu ao encerrar, ex.: chamada que não
--          conectou: refund_sos_on_failed_call).
CREATE OR REPLACE FUNCTION public.care_void_plan(p_kind text, p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_month date := date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_status text;
  v_voided_at timestamptz;
  v_void_reason text;
  v_voided_by uuid;
  v_patient uuid;
  v_psychologist uuid;
  v_credit uuid;
  v_used_at timestamptz;
  v_item public.payout_items%ROWTYPE;
  v_payout text;
  v_restore text;
  v_sub record;
  v_end_reason text;
BEGIN
  IF p_kind = 'appointment' THEN
    SELECT a.status, a.voided_at, a.void_reason, a.voided_by, a.patient_id, a.psychologist_id, a.extra_credit_id, a.created_at
      INTO v_status, v_voided_at, v_void_reason, v_voided_by, v_patient, v_psychologist, v_credit, v_used_at
    FROM public.appointments a WHERE a.id = p_id;
  ELSIF p_kind = 'sos' THEN
    SELECT e.status, e.voided_at, e.void_reason, e.voided_by, e.patient_id, e.accepted_by, e.extra_credit_id, e.started_at, e.end_reason
      INTO v_status, v_voided_at, v_void_reason, v_voided_by, v_patient, v_psychologist, v_credit, v_used_at, v_end_reason
    FROM public.emergency_requests e WHERE e.id = p_id;
  ELSE
    RAISE EXCEPTION 'Tipo de atendimento inválido.';
  END IF;
  IF v_patient IS NULL THEN
    RAISE EXCEPTION 'Atendimento não encontrado.';
  END IF;

  SELECT * INTO v_item FROM public.payout_items
  WHERE source_type = p_kind AND source_id = p_id AND NOT backfilled;
  v_payout := CASE WHEN NOT FOUND THEN 'not_counted' WHEN v_item.paid_at IS NULL THEN 'pending' ELSE 'paid' END;

  IF p_kind = 'sos' AND (
       v_end_reason IN ('abandoned', 'psychologist_unavailable', 'connection_failure', 'psychologist_dropped')
       OR NOT public.sos_call_connected(p_id)
     ) THEN
    -- Mesma condição de refund_sos_on_failed_call: já devolvido ao encerrar.
    v_restore := 'already_returned';
  ELSIF v_credit IS NOT NULL THEN
    v_restore := 'extra_credit';
  ELSE
    SELECT * INTO v_sub FROM public.subscribers WHERE user_id = v_patient ORDER BY updated_at DESC NULLS LAST LIMIT 1;
    IF p_kind = 'appointment'
       AND date_trunc('month', v_used_at AT TIME ZONE 'America/Sao_Paulo')::date = v_month
       AND COALESCE(v_sub.appointments_used_this_month, false)
       AND v_sub.appointments_last_used IS NOT NULL
       AND date_trunc('month', v_sub.appointments_last_used AT TIME ZONE 'America/Sao_Paulo')::date = v_month THEN
      v_restore := 'quota';
    ELSIF p_kind = 'sos'
       AND date_trunc('month', v_used_at AT TIME ZONE 'America/Sao_Paulo')::date = v_month
       AND COALESCE(v_sub.sos_used_this_month, false)
       AND v_sub.sos_last_used IS NOT NULL
       AND date_trunc('month', v_sub.sos_last_used::timestamp)::date = v_month THEN
      v_restore := 'quota';
    ELSE
      v_restore := 'courtesy_credit';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'kind', p_kind,
    'status', v_status,
    'can_void', v_status = 'completed' AND v_voided_at IS NULL AND v_psychologist IS NOT NULL,
    'voided_at', v_voided_at,
    'void_reason', v_void_reason,
    'voided_by_email', (SELECT u.email FROM auth.users u WHERE u.id = v_voided_by),
    'payout', v_payout,
    'payout_amount', CASE WHEN v_payout = 'not_counted' THEN NULL ELSE v_item.amount END,
    'restore', v_restore,
    'patient_id', v_patient,
    'psychologist_id', v_psychologist
  );
END;
$function$;
REVOKE ALL ON FUNCTION public.care_void_plan(text, uuid) FROM PUBLIC, anon, authenticated;

-- Para a tela do admin.
CREATE OR REPLACE FUNCTION public.admin_care_void_status(p_kind text, p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Apenas administradores.' USING ERRCODE = '42501';
  END IF;
  RETURN public.care_void_plan(p_kind, p_id) - 'patient_id' - 'psychologist_id';
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_care_void_status(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_care_void_status(text, uuid) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Anular
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_void_care(p_kind text, p_id uuid, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_reason text := NULLIF(left(btrim(COALESCE(p_reason, '')), 1000), '');
  v_plan jsonb;
  v_patient uuid;
  v_psychologist uuid;
  v_item public.payout_items%ROWTYPE;
  v_credit uuid;
  v_when timestamptz;
  v_label text;
  v_patient_msg text;
  v_psy_msg text;
  v_link text;
  v_name text;
  v_has_item boolean;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Apenas administradores.' USING ERRCODE = '42501';
  END IF;
  IF v_reason IS NULL OR length(v_reason) < 10 THEN
    RAISE EXCEPTION 'Descreva o motivo da anulação (pelo menos 10 caracteres).' USING ERRCODE = 'P0001';
  END IF;

  -- Trava o atendimento: duas abas não anulam duas vezes.
  IF p_kind = 'appointment' THEN
    SELECT a.extra_credit_id, a.scheduled_at INTO v_credit, v_when FROM public.appointments a WHERE a.id = p_id FOR UPDATE;
  ELSIF p_kind = 'sos' THEN
    SELECT e.extra_credit_id, COALESCE(e.started_at, e.created_at) INTO v_credit, v_when FROM public.emergency_requests e WHERE e.id = p_id FOR UPDATE;
  ELSE
    RAISE EXCEPTION 'Tipo de atendimento inválido.';
  END IF;

  v_plan := public.care_void_plan(p_kind, p_id);
  IF v_plan->>'voided_at' IS NOT NULL THEN
    RAISE EXCEPTION 'Este atendimento já foi anulado.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT (v_plan->>'can_void')::boolean THEN
    RAISE EXCEPTION 'Só dá para anular atendimento concluído.' USING ERRCODE = 'P0001';
  END IF;
  v_patient := (v_plan->>'patient_id')::uuid;
  v_psychologist := (v_plan->>'psychologist_id')::uuid;
  v_label := CASE WHEN p_kind = 'appointment' THEN 'consulta' ELSE 'SOS' END;

  -- 1. Marca como anulado.
  IF p_kind = 'appointment' THEN
    UPDATE public.appointments SET voided_at = now(), voided_by = auth.uid(), void_reason = v_reason WHERE id = p_id;
  ELSE
    UPDATE public.emergency_requests SET voided_at = now(), voided_by = auth.uid(), void_reason = v_reason WHERE id = p_id;
  END IF;

  -- 2. Repasse.
  SELECT * INTO v_item FROM public.payout_items
  WHERE source_type = p_kind AND source_id = p_id AND NOT backfilled;
  v_has_item := FOUND;
  IF v_has_item AND v_item.paid_at IS NULL THEN
    DELETE FROM public.payout_items WHERE source_type = p_kind AND source_id = p_id;
  ELSIF v_has_item AND v_item.amount > 0 THEN
    INSERT INTO public.payout_items (source_type, source_id, psychologist_user_id, amount, occurred_at)
    VALUES ('audit_reversal', p_id, v_item.psychologist_user_id, -v_item.amount, now())
    ON CONFLICT DO NOTHING;
  END IF;
  IF v_has_item THEN
    PERFORM public.recompute_psychologist_pending(v_item.psychologist_user_id);
  END IF;

  -- 3. Paciente.
  IF v_plan->>'restore' = 'extra_credit' THEN
    UPDATE public.extra_credits
    SET status = 'available', consumed_at = NULL, appointment_id = NULL, emergency_request_id = NULL
    WHERE id = v_credit AND status = 'consumed';
  ELSIF v_plan->>'restore' = 'already_returned' THEN
    NULL; -- o SOS já voltou ao paciente quando foi encerrado
  ELSIF v_plan->>'restore' = 'quota' THEN
    IF p_kind = 'appointment' THEN
      UPDATE public.subscribers SET appointments_used_this_month = false, updated_at = now() WHERE user_id = v_patient;
    ELSE
      UPDATE public.subscribers SET sos_used_this_month = false, updated_at = now() WHERE user_id = v_patient;
    END IF;
  ELSE
    INSERT INTO public.extra_credits (user_id, kind, amount_cents, price_tier, origin, granted_for)
    VALUES (v_patient, p_kind, 0, 'plan', 'audit', p_id)
    ON CONFLICT DO NOTHING;
  END IF;

  -- 4. Avisos.
  v_link := CASE WHEN p_kind = 'appointment' THEN '/appointments' ELSE '/sos' END;
  v_patient_msg := CASE WHEN p_kind = 'appointment'
    THEN 'Revisamos a consulta de ' || public.format_br_datetime(v_when)
         || ' e vimos que você não foi atendido. A consulta voltou para você: agende um novo horário com o psicólogo que preferir.'
    ELSE 'Revisamos o SOS de ' || public.format_br_datetime(v_when)
         || ' e vimos que você não foi atendido. O SOS voltou para você: se precisar, peça ajuda de novo a qualquer momento.'
  END;
  v_psy_msg := 'Após auditoria, o atendimento (' || v_label || ') de ' || public.format_br_datetime(v_when)
    || ' foi anulado: o paciente não foi atendido. '
    || CASE v_plan->>'payout'
         WHEN 'paid' THEN 'Como já tinha sido pago, o valor será descontado do seu próximo repasse.'
         ELSE 'Ele não entra no seu repasse.'
       END
    || ' Em caso de dúvida, fale com o suporte.';

  INSERT INTO public.notifications (patient_id, appointment_id, title, message, status, push, link)
  VALUES
    (v_patient, CASE WHEN p_kind = 'appointment' THEN p_id END,
     CASE WHEN p_kind = 'appointment' THEN 'Sua consulta foi devolvida' ELSE 'Seu SOS foi devolvido' END,
     v_patient_msg, 'unread', true, v_link),
    (v_psychologist, CASE WHEN p_kind = 'appointment' THEN p_id END,
     'Atendimento anulado pela auditoria', v_psy_msg, 'unread', true, '/psychologist-payments');

  -- 5. Auditoria.
  SELECT pa.full_name INTO v_name FROM public.patients pa WHERE pa.user_id = v_patient;
  INSERT INTO public.admin_audit_log (admin_id, action, target_type, target_id, target_name, details)
  VALUES (
    auth.uid(), 'void_care',
    CASE WHEN p_kind = 'appointment' THEN 'appointment' ELSE 'emergency_request' END,
    p_id, v_name,
    jsonb_build_object(
      'reason', v_reason,
      'patient_id', v_patient,
      'psychologist_id', v_psychologist,
      'payout', v_plan->>'payout',
      'payout_amount', v_plan->'payout_amount',
      'restore', v_plan->>'restore'
    )
  );

  RETURN v_plan - 'patient_id' - 'psychologist_id' || jsonb_build_object('voided_at', now(), 'void_reason', v_reason);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_void_care(text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_void_care(text, uuid, text) TO authenticated;
