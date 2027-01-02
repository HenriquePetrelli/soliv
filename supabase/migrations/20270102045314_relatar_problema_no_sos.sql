-- Relatar problema no SOS, com as mesmas regras das consultas agendadas
-- (report_consultation_problem): o paciente conta o que houve e o psicólogo é
-- avisado; quando o psicólogo confirma, o SOS não conta e volta ao paciente.

-- 1. Os relatos ficam na mesma tabela: cada um é de uma consulta OU de um SOS.
ALTER TABLE public.appointment_problem_reports
  ALTER COLUMN appointment_id DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS emergency_request_id uuid REFERENCES public.emergency_requests(id) ON DELETE CASCADE;
ALTER TABLE public.appointment_problem_reports DROP CONSTRAINT IF EXISTS problem_report_one_care;
ALTER TABLE public.appointment_problem_reports
  ADD CONSTRAINT problem_report_one_care CHECK (num_nonnulls(appointment_id, emergency_request_id) = 1);
CREATE INDEX IF NOT EXISTS idx_problem_reports_emergency_request
  ON public.appointment_problem_reports (emergency_request_id) WHERE emergency_request_id IS NOT NULL;

DROP POLICY IF EXISTS "SOS participants read problem reports" ON public.appointment_problem_reports;
CREATE POLICY "SOS participants read problem reports" ON public.appointment_problem_reports
  FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.emergency_requests e
    WHERE e.id = emergency_request_id
      AND (SELECT auth.uid()) IN (e.patient_id, e.accepted_by)
  ));

-- 2. O SOS já voltou ao paciente quando foi encerrado? Uma regra só, a mesma de
--    refund_sos_on_failed_call. care_void_plan usava uma versão mais larga e
--    dava como devolvido um SOS que caiu depois de 5 min de conversa, que não
--    volta sozinho: ao anular, o paciente ficava sem o SOS.
CREATE OR REPLACE FUNCTION public.sos_already_returned(p_request_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE((
    SELECT e.started_at IS NOT NULL
      AND e.status IN ('cancelled', 'completed')
      AND (
        COALESCE(e.end_reason IN ('psychologist_unavailable', 'psychologist_dropped'), false)
        OR NOT public.sos_call_connected(e.id)
        OR (COALESCE(e.end_reason IN ('abandoned', 'connection_failure'), false) AND NOT public.sos_call_payable(e.id))
      )
    FROM public.emergency_requests e WHERE e.id = p_request_id
  ), false);
$$;
REVOKE ALL ON FUNCTION public.sos_already_returned(uuid) FROM PUBLIC, anon, authenticated;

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
BEGIN
  IF p_kind = 'appointment' THEN
    SELECT a.status, a.voided_at, a.patient_id, a.psychologist_id, a.extra_credit_id, a.created_at
      INTO v_status, v_voided_at, v_patient, v_psychologist, v_credit, v_used_at
    FROM public.appointments a WHERE a.id = p_id;
  ELSIF p_kind = 'sos' THEN
    SELECT e.status, e.voided_at, e.patient_id, e.accepted_by, e.extra_credit_id, e.started_at
      INTO v_status, v_voided_at, v_patient, v_psychologist, v_credit, v_used_at
    FROM public.emergency_requests e WHERE e.id = p_id;
  ELSE
    RAISE EXCEPTION 'Tipo de atendimento inválido.';
  END IF;
  IF v_patient IS NULL THEN
    RAISE EXCEPTION 'Atendimento não encontrado.';
  END IF;
  SELECT cv.reason, cv.voided_by INTO v_void_reason, v_voided_by
  FROM public.care_voids cv WHERE cv.kind = p_kind AND cv.care_id = p_id;

  SELECT * INTO v_item FROM public.payout_items
  WHERE source_type = p_kind AND source_id = p_id AND NOT backfilled;
  v_payout := CASE WHEN NOT FOUND THEN 'not_counted' WHEN v_item.paid_at IS NULL THEN 'pending' ELSE 'paid' END;

  IF p_kind = 'sos' AND public.sos_already_returned(p_id) THEN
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

-- 3. Relatar problema (paciente) e confirmar a interrupção (psicólogo).
CREATE OR REPLACE FUNCTION public.report_sos_problem(p_request_id uuid, p_details text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  e public.emergency_requests%ROWTYPE;
  v_details text := NULLIF(left(btrim(COALESCE(p_details, '')), 1000), '');
  v_name text;
  v_when timestamptz;
  v_returned boolean;
  v_restore text;
BEGIN
  SELECT * INTO e FROM public.emergency_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR NOT COALESCE(auth.uid() IN (e.patient_id, e.accepted_by), false) THEN
    RAISE EXCEPTION 'SOS não encontrado' USING ERRCODE = '42501';
  END IF;
  IF e.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'Este SOS já foi anulado e voltou para o paciente' USING ERRCODE = 'P0001';
  END IF;
  IF e.status NOT IN ('completed', 'cancelled') OR e.started_at IS NULL OR e.accepted_by IS NULL THEN
    RAISE EXCEPTION 'Só dá para relatar problema em SOS que foi atendido e já terminou' USING ERRCODE = 'P0001';
  END IF;
  v_when := e.started_at;
  IF now() > v_when + interval '48 hours' THEN
    RAISE EXCEPTION 'Dá para relatar problema só até 48h depois do SOS' USING ERRCODE = 'P0001';
  END IF;
  v_returned := public.sos_already_returned(e.id);

  IF auth.uid() = e.patient_id THEN
    SELECT full_name INTO v_name FROM public.profiles WHERE user_id = auth.uid();
    INSERT INTO public.appointment_problem_reports (emergency_request_id, reported_by, reporter_type, details)
    VALUES (e.id, auth.uid(), 'patient', v_details);
    INSERT INTO public.notifications (patient_id, title, message, status, push, link)
    VALUES (
      e.accepted_by, 'Problema no SOS',
      COALESCE(v_name, 'O paciente') || ' relatou um problema no SOS de ' || public.format_br_datetime(v_when)
        || CASE WHEN v_returned THEN '. O SOS já tinha voltado para ele.'
           ELSE '. Se o atendimento foi interrompido, devolva o SOS dele no seu histórico de consultas.' END,
      'unread', true, '/psicologo/consultas?aba=historico'
    );
    RETURN jsonb_build_object('ok', true, 'refunded', false, 'already_returned', v_returned);
  END IF;

  -- Psicólogo confirmou: o SOS não conta (nem para o paciente, nem no
  -- repasse). Já pago, só pelo suporte; ainda não pago, sai do repasse.
  IF EXISTS (
    SELECT 1 FROM public.payout_items
    WHERE source_type = 'sos' AND source_id = e.id AND paid_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Este SOS já foi pago no repasse. Fale com o suporte para ajustar.' USING ERRCODE = 'P0001';
  END IF;
  v_restore := public.care_void_plan('sos', e.id) ->> 'restore';

  -- O status do SOS não muda depois de encerrado; quem tira da conta é o
  -- mesmo registro de anulação usado pelo admin.
  UPDATE public.emergency_requests SET voided_at = now() WHERE id = e.id;
  INSERT INTO public.care_voids (kind, care_id, reason, voided_by)
  VALUES ('sos', e.id, 'Interrompido por problema técnico (confirmado pelo psicólogo)' || COALESCE(': ' || v_details, ''), auth.uid());

  DELETE FROM public.payout_items WHERE source_type = 'sos' AND source_id = e.id;
  IF FOUND THEN
    PERFORM public.recompute_psychologist_pending(e.accepted_by);
  END IF;

  IF v_restore = 'extra_credit' THEN
    PERFORM public.return_extra_credit(e.extra_credit_id);
  ELSIF v_restore = 'quota' THEN
    UPDATE public.subscribers SET sos_used_this_month = false, updated_at = now() WHERE user_id = e.patient_id;
  ELSIF v_restore = 'courtesy_credit' THEN
    INSERT INTO public.extra_credits (user_id, kind, amount_cents, price_tier, origin, granted_for)
    VALUES (e.patient_id, 'sos', 0, 'plan', 'audit', e.id)
    ON CONFLICT DO NOTHING;
  END IF;

  INSERT INTO public.appointment_problem_reports (emergency_request_id, reported_by, reporter_type, details, refunded)
  VALUES (e.id, auth.uid(), 'psychologist', v_details, true);
  INSERT INTO public.notifications (patient_id, title, message, status, push, link)
  VALUES (
    e.patient_id, 'SOS interrompido',
    'O SOS de ' || public.format_br_datetime(v_when)
      || ' foi interrompido por um problema técnico e voltou para você. Se precisar, peça ajuda de novo a qualquer momento.',
    'unread', true, '/sos'
  );
  RETURN jsonb_build_object('ok', true, 'refunded', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.report_sos_problem(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_sos_problem(uuid, text) TO authenticated, service_role;
