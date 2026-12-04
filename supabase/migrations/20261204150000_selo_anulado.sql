-- Selo "Anulado" nas telas e motivo da anulação só para o admin.
--
-- O motivo e quem anulou saem de appointments/emergency_requests (o paciente e
-- o psicólogo leem a própria linha inteira, e o motivo é anotação interna da
-- auditoria) e vão para care_voids, que só as funções do admin leem. Nas
-- linhas fica só voided_at, que as telas usam para o selo "Anulado".
-- As listas do admin (admin_list_appointments, admin_list_sos) passam a
-- devolver voided_at.

CREATE TABLE IF NOT EXISTS public.care_voids (
  kind text NOT NULL CHECK (kind IN ('appointment', 'sos')),
  care_id uuid NOT NULL,
  reason text NOT NULL,
  voided_by uuid,
  voided_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (kind, care_id)
);
ALTER TABLE public.care_voids ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.care_voids FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.care_voids TO service_role;

-- Anulações já feitas (se a migração anterior já rodou com uso).
INSERT INTO public.care_voids (kind, care_id, reason, voided_by, voided_at)
SELECT 'appointment', id, COALESCE(void_reason, ''), voided_by, voided_at FROM public.appointments WHERE voided_at IS NOT NULL
UNION ALL
SELECT 'sos', id, COALESCE(void_reason, ''), voided_by, voided_at FROM public.emergency_requests WHERE voided_at IS NOT NULL
ON CONFLICT DO NOTHING;

-- Proteção sem as colunas que saem.
CREATE OR REPLACE FUNCTION public.guard_voided_care()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user = 'authenticated' AND NEW.voided_at IS DISTINCT FROM OLD.voided_at THEN
    RAISE EXCEPTION 'Anulação só pelo painel do admin.' USING ERRCODE = '42501';
  END IF;
  IF OLD.voided_at IS NOT NULL AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Este atendimento foi anulado pela auditoria e não pode mais mudar.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public.guard_voided_care() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.appointments DROP COLUMN IF EXISTS voided_by, DROP COLUMN IF EXISTS void_reason;
ALTER TABLE public.emergency_requests DROP COLUMN IF EXISTS voided_by, DROP COLUMN IF EXISTS void_reason;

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
    SELECT a.status, a.voided_at, a.patient_id, a.psychologist_id, a.extra_credit_id, a.created_at
      INTO v_status, v_voided_at, v_patient, v_psychologist, v_credit, v_used_at
    FROM public.appointments a WHERE a.id = p_id;
  ELSIF p_kind = 'sos' THEN
    SELECT e.status, e.voided_at, e.patient_id, e.accepted_by, e.extra_credit_id, e.started_at, e.end_reason
      INTO v_status, v_voided_at, v_patient, v_psychologist, v_credit, v_used_at, v_end_reason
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
    UPDATE public.appointments SET voided_at = now() WHERE id = p_id;
  ELSE
    UPDATE public.emergency_requests SET voided_at = now() WHERE id = p_id;
  END IF;
  INSERT INTO public.care_voids (kind, care_id, reason, voided_by) VALUES (p_kind, p_id, v_reason, auth.uid());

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

CREATE OR REPLACE FUNCTION public.admin_list_appointments(
  p_psychologist_id uuid DEFAULT NULL,
  p_patient_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_total integer;
  v_rows jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Apenas administradores.';
  END IF;

  SELECT count(*) INTO v_total
  FROM public.appointments a
  WHERE (p_psychologist_id IS NULL OR a.psychologist_id = p_psychologist_id)
    AND (p_patient_id IS NULL OR a.patient_id = p_patient_id);

  SELECT COALESCE(jsonb_agg(r ORDER BY r.scheduled_at DESC), '[]'::jsonb) INTO v_rows
  FROM (
    SELECT a.id,
           a.scheduled_at,
           a.status,
           a.voided_at,
           a.duration AS planned_minutes,
           a.psychologist_id,
           COALESCE(ps.full_name, a.psychologist_name, 'Psicólogo') AS psychologist_name,
           a.patient_id,
           COALESCE(pa.full_name, 'Paciente') AS patient_name,
           ws.media_seconds AS call_seconds,
           (a.transcription_consent_at IS NOT NULL) AS transcription_consent,
           EXISTS (SELECT 1 FROM public.call_transcript_segments s WHERE s.webrtc_session_id = ws.id) AS has_transcript,
           (SELECT f.rating FROM public.session_feedback f
             WHERE f.appointment_id = a.id AND f.user_type = 'patient' ORDER BY f.created_at DESC LIMIT 1) AS patient_rating,
           (SELECT f.rating FROM public.session_feedback f
             WHERE f.appointment_id = a.id AND f.user_type = 'psychologist' ORDER BY f.created_at DESC LIMIT 1) AS psychologist_rating
    FROM public.appointments a
    LEFT JOIN public.psychologists ps ON ps.user_id = a.psychologist_id
    LEFT JOIN public.patients pa ON pa.user_id = a.patient_id
    LEFT JOIN public.webrtc_sessions ws ON a.video_room_id ~ '^[0-9a-f-]{36}$' AND ws.id = a.video_room_id::uuid
    WHERE (p_psychologist_id IS NULL OR a.psychologist_id = p_psychologist_id)
      AND (p_patient_id IS NULL OR a.patient_id = p_patient_id)
    ORDER BY a.scheduled_at DESC
    LIMIT LEAST(GREATEST(p_limit, 1), 100) OFFSET GREATEST(p_offset, 0)
  ) r;

  RETURN jsonb_build_object('total', v_total, 'rows', v_rows);
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_list_sos(
  p_psychologist_id uuid DEFAULT NULL,
  p_patient_id uuid DEFAULT NULL,
  p_limit integer DEFAULT 20,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_total integer;
  v_rows jsonb;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Apenas administradores.';
  END IF;

  SELECT count(*) INTO v_total
  FROM public.emergency_requests er
  WHERE (p_psychologist_id IS NULL OR er.accepted_by = p_psychologist_id)
    AND (p_patient_id IS NULL OR er.patient_id = p_patient_id);

  SELECT COALESCE(jsonb_agg(r ORDER BY r.created_at DESC), '[]'::jsonb) INTO v_rows
  FROM (
    SELECT er.id,
           er.created_at,
           er.accepted_at,
           er.ended_at,
           er.status,
           er.voided_at,
           er.channel,
           er.duration,
           er.end_reason,
           er.ended_by_type,
           er.crisis_resolved,
           er.accepted_by AS psychologist_id,
           ps.full_name AS psychologist_name,
           er.patient_id,
           COALESCE(pa.full_name, er.patient_details->>'full_name', er.patient_details->>'name', 'Paciente') AS patient_name,
           (er.transcription_consent_at IS NOT NULL) AS transcription_consent,
           EXISTS (
             SELECT 1 FROM public.call_transcript_segments s
             JOIN public.webrtc_sessions ws ON ws.id = s.webrtc_session_id
             WHERE ws.emergency_request_id = er.id
           ) AS has_transcript,
           (SELECT f.rating FROM public.session_feedback f
             WHERE f.emergency_request_id = er.id AND f.user_type = 'patient' ORDER BY f.created_at DESC LIMIT 1) AS patient_rating,
           (SELECT f.rating FROM public.session_feedback f
             WHERE f.emergency_request_id = er.id AND f.user_type = 'psychologist' ORDER BY f.created_at DESC LIMIT 1) AS psychologist_rating
    FROM public.emergency_requests er
    LEFT JOIN public.psychologists ps ON ps.user_id = er.accepted_by
    LEFT JOIN public.patients pa ON pa.user_id = er.patient_id
    WHERE (p_psychologist_id IS NULL OR er.accepted_by = p_psychologist_id)
      AND (p_patient_id IS NULL OR er.patient_id = p_patient_id)
    ORDER BY er.created_at DESC
    LIMIT LEAST(GREATEST(p_limit, 1), 100) OFFSET GREATEST(p_offset, 0)
  ) r;

  RETURN jsonb_build_object('total', v_total, 'rows', v_rows);
END;
$function$;
