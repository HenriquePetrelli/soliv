-- Auditoria do banco (2026-12-28): regras de acesso, limites, permissões,
-- índices e rotinas. Detalhes em docs/fluxos/20-seguranca.md.

-- 1. SOS: só o paciente do pedido ou o psicólogo que já o aceitou alteram ----
-- Antes, qualquer psicólogo apto podia cancelar ou editar pela API um pedido
-- ainda livre na fila, sem assumi-lo. Aceitar é só pela edge function
-- psychologist-emergency (service role).
DROP POLICY IF EXISTS "emergency_requests: update (3 regras unificadas)" ON public.emergency_requests;
DROP POLICY IF EXISTS "Paciente ou psicólogo do atendimento atualizam o SOS" ON public.emergency_requests;
CREATE POLICY "Paciente ou psicólogo do atendimento atualizam o SOS"
  ON public.emergency_requests FOR UPDATE TO authenticated
  USING (
    patient_id = (SELECT auth.uid())
    OR (accepted_by = (SELECT auth.uid()) AND public.psychologist_can_attend((SELECT auth.uid())))
    OR (SELECT public.is_super_admin())
  )
  WITH CHECK (
    patient_id = (SELECT auth.uid())
    OR accepted_by = (SELECT auth.uid())
    OR (SELECT public.is_super_admin())
  );

CREATE OR REPLACE FUNCTION public.guard_emergency_request_client_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Edge functions, cron e funções do banco seguem livres.
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;
  IF NEW.patient_id IS DISTINCT FROM OLD.patient_id
     OR NEW.time_limit_seconds IS DISTINCT FROM OLD.time_limit_seconds
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.video_room_id IS DISTINCT FROM OLD.video_room_id
     OR NEW.channel IS DISTINCT FROM OLD.channel
     -- Preenchidos só pelo servidor.
     OR NEW.patient_details IS DISTINCT FROM OLD.patient_details
     OR NEW.room_url IS DISTINCT FROM OLD.room_url
     OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
     OR NEW.accepted_at IS DISTINCT FROM OLD.accepted_at
     -- O consentimento da transcrição vem só do pedido do paciente (emergency-sos).
     OR NEW.transcription_consent_at IS DISTINCT FROM OLD.transcription_consent_at
     OR NEW.transcription_consent_version IS DISTINCT FROM OLD.transcription_consent_version THEN
    RAISE EXCEPTION 'Alteração não permitida neste atendimento' USING ERRCODE = '42501';
  END IF;
  -- Assumir um chamado é só pela edge function psychologist-emergency.
  IF NEW.accepted_by IS DISTINCT FROM OLD.accepted_by THEN
    RAISE EXCEPTION 'Alteração não permitida neste atendimento' USING ERRCODE = '42501';
  END IF;
  -- Quem encerra só assina por si.
  IF NEW.ended_by IS DISTINCT FROM OLD.ended_by
     AND NEW.ended_by IS NOT NULL AND NEW.ended_by IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Alteração não permitida neste atendimento' USING ERRCODE = '42501';
  END IF;
  -- Aceitar é do psicólogo que assume o chamado, nunca do paciente.
  IF NEW.status = 'accepted' AND OLD.status IS DISTINCT FROM 'accepted'
     AND NEW.accepted_by IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Alteração não permitida neste atendimento' USING ERRCODE = '42501';
  END IF;
  -- O início da chamada não pode ser apagado nem trocado.
  IF OLD.started_at IS NOT NULL AND NEW.started_at IS DISTINCT FROM OLD.started_at THEN
    RAISE EXCEPTION 'Alteração não permitida neste atendimento' USING ERRCODE = '42501';
  END IF;
  -- Por mensagem, o início é a 1ª resposta do psicólogo (send_sos_message).
  IF OLD.channel = 'text' AND NEW.started_at IS DISTINCT FROM OLD.started_at THEN
    RAISE EXCEPTION 'Alteração não permitida neste atendimento' USING ERRCODE = '42501';
  END IF;
  -- "Psicólogo caiu" e "psicólogo indisponível" só o banco decide
  -- (claim_psychologist_dropped, rotinas): devolvem o SOS ao paciente.
  IF NEW.end_reason IS DISTINCT FROM OLD.end_reason
     AND NEW.end_reason IN ('psychologist_dropped', 'psychologist_unavailable') THEN
    RAISE EXCEPTION 'Alteração não permitida neste atendimento' USING ERRCODE = '42501';
  END IF;
  -- Chamado encerrado não volta a ficar ativo.
  IF OLD.status IN ('completed', 'cancelled', 'expired', 'abandoned')
     AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Este atendimento já foi encerrado' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;


-- 2. Conferência de participante à prova de valor vazio ----------------------
-- "uid NOT IN (paciente, psicólogo)" dá NULL (e deixava passar) quando a
-- consulta ficou sem psicólogo porque a conta dele foi excluída.

CREATE OR REPLACE FUNCTION public.report_consultation_problem(p_appointment_id uuid, p_details text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  a public.appointments%ROWTYPE;
  v_is_patient boolean;
  v_details text := NULLIF(left(btrim(COALESCE(p_details, '')), 1000), '');
  v_name text;
BEGIN
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment_id FOR UPDATE;
  IF NOT FOUND OR NOT COALESCE(auth.uid() IN (a.patient_id, a.psychologist_id), false) THEN
    RAISE EXCEPTION 'Consulta não encontrada' USING ERRCODE = '42501';
  END IF;
  IF now() < a.scheduled_at OR now() > a.scheduled_at + interval '48 hours' THEN
    RAISE EXCEPTION 'Dá para relatar problema só até 48h depois do horário da consulta' USING ERRCODE = 'P0001';
  END IF;
  IF a.status NOT IN ('scheduled', 'confirmed', 'in_progress', 'completed') THEN
    RAISE EXCEPTION 'Esta consulta já foi encerrada de outra forma' USING ERRCODE = 'P0001';
  END IF;
  v_is_patient := auth.uid() = a.patient_id;
  SELECT full_name INTO v_name FROM public.profiles WHERE user_id = auth.uid();
  IF v_is_patient THEN
    INSERT INTO public.appointment_problem_reports (appointment_id, reported_by, reporter_type, details)
    VALUES (a.id, auth.uid(), 'patient', v_details);
    -- Psicólogo com a conta excluída: não há quem avisar.
    IF a.psychologist_id IS NOT NULL THEN
    INSERT INTO public.notifications (patient_id, appointment_id, title, message, status, push, link)
    VALUES (
      a.psychologist_id, a.id, 'Problema na consulta',
      COALESCE(v_name, 'O paciente') || ' relatou um problema técnico na consulta de ' || public.format_br_datetime(a.scheduled_at)
        || '. Se a consulta foi interrompida, devolva a consulta do mês dele no seu histórico de consultas.',
      'unread', true, '/psychologist-dashboard'
    );
    END IF;
    RETURN jsonb_build_object('ok', true, 'refunded', false);
  END IF;
  -- Psicólogo confirmou: a consulta não conta (nem para o paciente, nem no
  -- repasse). Já paga, só pelo suporte; ainda não paga, sai do repasse.
  IF EXISTS (
    SELECT 1 FROM public.payout_items
    WHERE source_type = 'appointment' AND source_id = a.id AND paid_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Esta consulta já foi paga no repasse. Fale com o suporte para ajustar.' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.payout_items WHERE source_type = 'appointment' AND source_id = a.id) THEN
    DELETE FROM public.payout_items WHERE source_type = 'appointment' AND source_id = a.id;
    PERFORM public.recompute_psychologist_pending(a.psychologist_id);
  END IF;
  UPDATE public.appointments
  SET status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = auth.uid(),
      cancellation_reason = 'Interrompida por problema técnico' || CASE WHEN v_details IS NOT NULL THEN ': ' || v_details ELSE '' END
  WHERE id = a.id;
  IF a.appointment_type = 'regular' THEN
    PERFORM public.release_appointment_quota(a.id);
  END IF;
  INSERT INTO public.appointment_problem_reports (appointment_id, reported_by, reporter_type, details, refunded)
  VALUES (a.id, auth.uid(), 'psychologist', v_details, true);
  INSERT INTO public.notifications (patient_id, appointment_id, title, message, status, push, link)
  VALUES (
    a.patient_id, a.id, 'Consulta interrompida',
    'A consulta de ' || public.format_br_datetime(a.scheduled_at)
      || ' foi interrompida por um problema técnico. Sua consulta do mês foi devolvida: você pode agendar um novo horário.',
    'unread', true, '/appointments'
  );
  RETURN jsonb_build_object('ok', true, 'refunded', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.cancel_appointment(p_appointment_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  a public.appointments%ROWTYPE;
  v_by_patient boolean;
  v_refund boolean;
  v_other uuid;
  v_name text;
  v_starts_at timestamptz;
  v_reason text := NULLIF(left(btrim(COALESCE(p_reason, '')), 500), '');
BEGIN
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment_id FOR UPDATE;
  IF NOT FOUND OR v_uid IS NULL OR NOT COALESCE(v_uid IN (a.patient_id, a.psychologist_id), false) THEN
    RAISE EXCEPTION 'Consulta não encontrada' USING ERRCODE = '42501';
  END IF;
  IF a.status NOT IN ('pending', 'scheduled', 'confirmed', 'reschedule_proposed') THEN
    RAISE EXCEPTION 'Esta consulta não pode mais ser cancelada' USING ERRCODE = 'P0001';
  END IF;
  -- Com novo horário proposto, a consulta (se aceita) acontece no horário
  -- proposto: é ele que diz se ainda dá para cancelar.
  v_starts_at := CASE
    WHEN a.status = 'reschedule_proposed' AND a.proposed_scheduled_at IS NOT NULL THEN a.proposed_scheduled_at
    ELSE a.scheduled_at
  END;
  IF v_starts_at <= now() THEN
    RAISE EXCEPTION 'A consulta já começou e não pode mais ser cancelada' USING ERRCODE = 'P0001';
  END IF;
  v_by_patient := a.patient_id = v_uid;
  v_refund := NOT v_by_patient
    OR a.status IN ('pending', 'reschedule_proposed')
    OR a.scheduled_at - now() >= interval '24 hours';
  UPDATE public.appointments
  SET status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = v_uid,
      cancellation_reason = v_reason
  WHERE id = a.id;
  IF v_refund AND a.appointment_type = 'regular' THEN
    PERFORM public.release_appointment_quota(a.id);
  END IF;
  v_other := CASE WHEN v_by_patient THEN a.psychologist_id ELSE a.patient_id END;
  SELECT full_name INTO v_name FROM public.profiles WHERE user_id = v_uid;
  -- Psicólogo com a conta excluída: não há quem avisar.
  IF v_other IS NOT NULL THEN
  INSERT INTO public.notifications (patient_id, appointment_id, title, message, status, push, link)
  VALUES (
    v_other,
    a.id,
    'Consulta cancelada',
    COALESCE(v_name, CASE WHEN v_by_patient THEN 'O paciente' ELSE 'O psicólogo' END)
      || ' cancelou a consulta de ' || public.format_br_datetime(v_starts_at) || '.'
      || CASE WHEN v_reason IS NOT NULL THEN ' Motivo: ' || rtrim(v_reason, '.') || '.' ELSE '' END
      || CASE WHEN NOT v_by_patient AND a.appointment_type = 'regular' THEN ' Sua consulta do mês foi devolvida: você pode agendar outro horário.' ELSE '' END,
    'unread',
    true,
    CASE WHEN v_by_patient THEN '/psicologo/consultas' ELSE '/appointments' END
  );
  END IF;
  RETURN jsonb_build_object('cancelled', true, 'refunded', v_refund AND a.appointment_type = 'regular');
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_or_create_appointment_webrtc_session(p_appointment_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_appointment record;
  v_room_id uuid;
BEGIN
  SELECT id, patient_id, psychologist_id, video_room_id, status, scheduled_at, COALESCE(duration, 50) AS duration
  INTO v_appointment
  FROM public.appointments
  WHERE id = p_appointment_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Consulta não encontrada';
  END IF;
  IF NOT COALESCE(auth.uid() IN (v_appointment.patient_id, v_appointment.psychologist_id), false) THEN
    RAISE EXCEPTION 'Acesso negado a esta consulta';
  END IF;
  IF v_appointment.status NOT IN ('scheduled', 'confirmed', 'in_progress') THEN
    RAISE EXCEPTION 'Esta consulta não está mais disponível para chamada';
  END IF;
  IF now() < v_appointment.scheduled_at - interval '10 minutes'
     OR now() > v_appointment.scheduled_at + make_interval(mins => v_appointment.duration + 15) THEN
    RAISE EXCEPTION 'A sala da consulta abre 10 minutos antes do horário';
  END IF;
  IF v_appointment.video_room_id IS NOT NULL THEN
    RETURN v_appointment.video_room_id;
  END IF;
  INSERT INTO public.webrtc_sessions (patient_id, psychologist_id, status, expires_at)
  VALUES (v_appointment.patient_id, v_appointment.psychologist_id, 'pending', now() + interval '24 hours')
  RETURNING id INTO v_room_id;
  UPDATE public.appointments
  SET video_room_id = v_room_id
  WHERE id = p_appointment_id;
  RETURN v_room_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_consultation_waiting(p_appointment_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  a public.appointments%ROWTYPE;
  v_other uuid;
  v_name text;
  v_is_patient boolean;
BEGIN
  SELECT * INTO a FROM public.appointments WHERE id = p_appointment_id;
  IF NOT FOUND OR NOT COALESCE(auth.uid() IN (a.patient_id, a.psychologist_id), false) THEN
    RAISE EXCEPTION 'Consulta não encontrada' USING ERRCODE = '42501';
  END IF;
  IF a.status NOT IN ('scheduled', 'confirmed', 'in_progress')
     OR now() < a.scheduled_at - interval '10 minutes'
     OR now() > a.scheduled_at + make_interval(mins => COALESCE(a.duration, 50) + 15) THEN
    RAISE EXCEPTION 'A consulta não está no horário' USING ERRCODE = 'P0001';
  END IF;
  v_is_patient := auth.uid() = a.patient_id;
  v_other := CASE WHEN v_is_patient THEN a.psychologist_id ELSE a.patient_id END;
  IF v_other IS NULL THEN
    RETURN jsonb_build_object('ok', true);
  END IF;
  -- No máximo um aviso a cada 3 minutos.
  IF EXISTS (
    SELECT 1 FROM public.notifications
    WHERE patient_id = v_other AND appointment_id = a.id
      AND title = 'Estão esperando você na consulta'
      AND created_at > now() - interval '3 minutes'
  ) THEN
    RETURN jsonb_build_object('ok', true, 'already_sent', true);
  END IF;
  SELECT full_name INTO v_name FROM public.profiles WHERE user_id = auth.uid();
  INSERT INTO public.notifications (patient_id, appointment_id, title, message, status, push, link)
  VALUES (
    v_other, a.id,
    'Estão esperando você na consulta',
    COALESCE(v_name, CASE WHEN v_is_patient THEN 'O paciente' ELSE 'O psicólogo' END)
      || ' já está na sala da consulta de ' || public.format_br_datetime(a.scheduled_at) || '. Toque para entrar.',
    'unread', true,
    CASE WHEN v_is_patient THEN '/psychologist-dashboard' ELSE '/appointments' END
  );
  RETURN jsonb_build_object('ok', true);
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_call_transcription_status(p_session_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_session record;
  v_consent timestamptz;
BEGIN
  SELECT id, patient_id, psychologist_id, emergency_request_id
  INTO v_session
  FROM public.webrtc_sessions
  WHERE id = p_session_id;
  IF NOT FOUND OR NOT COALESCE(auth.uid() IN (v_session.patient_id, v_session.psychologist_id), false) THEN
    RETURN false;
  END IF;
  IF v_session.emergency_request_id IS NOT NULL THEN
    SELECT er.transcription_consent_at INTO v_consent
    FROM public.emergency_requests er
    WHERE er.id = v_session.emergency_request_id;
  ELSE
    SELECT a.transcription_consent_at INTO v_consent
    FROM public.appointments a
    WHERE a.video_room_id = p_session_id::text
    LIMIT 1;
  END IF;
  RETURN v_consent IS NOT NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.ocultar_conversa(p_conversa_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  c public.conversas%ROWTYPE;
BEGIN
  SELECT * INTO c FROM public.conversas WHERE id = p_conversa_id;
  IF NOT FOUND OR NOT COALESCE(auth.uid() IN (c.paciente_id, c.psicologo_id), false) THEN
    RAISE EXCEPTION 'Conversa não encontrada' USING ERRCODE = '42501';
  END IF;
  IF auth.uid() = c.paciente_id THEN
    UPDATE public.conversas SET oculta_paciente_em = now() WHERE id = c.id;
  ELSE
    UPDATE public.conversas SET oculta_psicologo_em = now() WHERE id = c.id;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.pode_criar_conversa(p_paciente_id uuid, p_psicologo_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT COALESCE(auth.uid() IN (p_paciente_id, p_psicologo_id), false) THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.appointments a
    WHERE a.patient_id = p_paciente_id
    AND a.psychologist_id = p_psicologo_id
    AND a.status = 'completed'
    AND a.scheduled_at >= (CURRENT_DATE - INTERVAL '30 days')
  );
END;
$function$;


-- 3. Cadastro do psicólogo só pelo caminho que confere documentos ------------
-- O app usa create_psychologist_profile (ou a edge function). A inserção
-- direta pulava os dois documentos e o impedimento por fraude (CPF/CRP).
DROP POLICY IF EXISTS "Allow psychologist registration" ON public.psychologists;
DROP POLICY IF EXISTS "Users can create their own registration" ON public.psychologist_registrations;

-- CRP, CPF e documentos não mudam pelo app em nenhuma fase; o e-mail
-- acompanha o do login (sync_profile_email_from_auth).

CREATE OR REPLACE FUNCTION public.guard_psychologist_client_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user <> 'authenticated' OR public.is_super_admin() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.approved := false;
    NEW.approval_status := 'pending';
    NEW.is_blocked := false;
    NEW.blocked_at := NULL;
    NEW.blocked_until := NULL;
    NEW.blocked_reason := NULL;
    NEW.average_rating := 0;
    NEW.ratings_count := 0;
    NEW.total_appointments := 0;
    NEW.reviewed_at := NULL;
    NEW.reviewed_by := NULL;
    NEW.rejected_at := NULL;
    NEW.rejection_reason := NULL;
    RETURN NEW;
  END IF;
  NEW.user_id := OLD.user_id;
  NEW.approved := OLD.approved;
  NEW.approval_status := OLD.approval_status;
  NEW.is_blocked := OLD.is_blocked;
  NEW.blocked_at := OLD.blocked_at;
  NEW.blocked_until := OLD.blocked_until;
  NEW.blocked_reason := OLD.blocked_reason;
  NEW.average_rating := OLD.average_rating;
  NEW.ratings_count := OLD.ratings_count;
  NEW.total_appointments := OLD.total_appointments;
  NEW.reviewed_at := OLD.reviewed_at;
  NEW.reviewed_by := OLD.reviewed_by;
  NEW.rejected_at := OLD.rejected_at;
  NEW.rejection_reason := OLD.rejection_reason;
  -- CRP, CPF, documentos e e-mail: só pelas funções do servidor.
  NEW.email := OLD.email;
  NEW.crp_number := OLD.crp_number;
  NEW.cpf := OLD.cpf;
  NEW.document_url := OLD.document_url;
  NEW.identity_document_url := OLD.identity_document_url;
  NEW.documents := OLD.documents;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.guard_patient_client_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user <> 'authenticated' OR public.is_super_admin() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.is_blocked := false;
    NEW.blocked_at := NULL;
    NEW.blocked_until := NULL;
    NEW.blocked_reason := NULL;
    NEW.email := COALESCE(auth.jwt() ->> 'email', NEW.email);
    RETURN NEW;
  END IF;
  NEW.user_id := OLD.user_id;
  -- O e-mail acompanha o do login (sync_profile_email_from_auth). Como é
  -- único, trocá-lo aqui permitia ocupar o e-mail de outra pessoa.
  NEW.email := OLD.email;
  NEW.is_blocked := OLD.is_blocked;
  NEW.blocked_at := OLD.blocked_at;
  NEW.blocked_until := OLD.blocked_until;
  NEW.blocked_reason := OLD.blocked_reason;
  -- A verificação de identidade confere o documento com este CPF.
  IF OLD.cpf IS NOT NULL THEN
    NEW.cpf := OLD.cpf;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_psychologist_profile(p_user_id uuid, p_full_name text, p_email text, p_crp_number text, p_specialization text, p_bio text, p_state text, p_city text, p_address text DEFAULT NULL::text, p_document_url text DEFAULT NULL::text, p_cpf text DEFAULT NULL::text, p_area_atendimento text DEFAULT NULL::text, p_phone text DEFAULT NULL::text, p_identity_document_url text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_phone text := NULLIF(regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g'), '');
  v_result json;
  v_status text;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;
  IF v_phone IS NOT NULL AND NOT public.is_valid_br_phone(v_phone) THEN
    RETURN json_build_object('success', false, 'error', 'Telefone inválido', 'user_id', p_user_id);
  END IF;
  SELECT approval_status INTO v_status FROM public.psychologists WHERE user_id = p_user_id;
  IF v_status IN ('approved', 'rejected') THEN
    RETURN json_build_object('success', false, 'error', 'Esta conta já tem um cadastro analisado. Para trocar o CRP, use "Reenviar CRP" no app.', 'user_id', p_user_id);
  END IF;
  IF p_document_url IS NOT DISTINCT FROM p_identity_document_url
     OR NOT public.is_own_signup_document(p_user_id, p_document_url)
     OR NOT public.is_own_signup_document(p_user_id, p_identity_document_url) THEN
    RETURN json_build_object('success', false, 'error', 'Anexe os dois documentos: o do CRP e a identidade (RG) ou CNH. Se o app só pedir um, atualize o app.', 'user_id', p_user_id);
  END IF;
  IF public.psychologist_signup_blocked(p_cpf, p_crp_number) THEN
    RETURN json_build_object('success', false, 'error', 'Não foi possível concluir o cadastro com estes dados. Fale com o suporte.', 'user_id', p_user_id);
  END IF;
  v_result := public.create_psychologist_profile_unchecked(
    p_user_id, p_full_name,
    -- Sempre o e-mail do login, não o que veio do app.
    COALESCE((SELECT u.email FROM auth.users u WHERE u.id = p_user_id), p_email), p_crp_number, p_specialization, p_bio, p_state, p_city,
    p_address, p_document_url, p_cpf, p_area_atendimento
  );
  IF (v_result ->> 'success')::boolean THEN
    UPDATE public.psychologists
    SET identity_document_url = p_identity_document_url,
        phone = COALESCE(v_phone, phone)
    WHERE user_id = p_user_id;
  END IF;
  RETURN v_result;
END;
$function$;


-- 4. Limites de quantidade e de tamanho --------------------------------------

CREATE OR REPLACE FUNCTION public.enforce_safety_plan_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_limit integer := CASE WHEN public.has_paid_plan(NEW.patient_id) THEN 10 ELSE 1 END;
BEGIN
  -- Uma criação por vez: duas simultâneas passavam do limite.
  PERFORM pg_advisory_xact_lock(hashtextextended('safety_plans:' || NEW.patient_id::text, 0));
  IF (SELECT count(*) FROM public.safety_plans WHERE patient_id = NEW.patient_id) >= v_limit THEN
    IF v_limit = 1 THEN
      RAISE EXCEPTION 'No Plano Grátis cabe 1 plano de segurança. Exclua o atual ou escolha um plano para ter até 10.'
        USING ERRCODE = 'check_violation';
    END IF;
    RAISE EXCEPTION 'Você já tem 10 planos de segurança. Exclua um para criar outro.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$function$;

-- Denúncia já descartada pelo admin não volta a contar só por ser reenviada.
CREATE OR REPLACE FUNCTION public.report_group_testimonial(p_testimonial_id uuid, p_reason text, p_details text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_author uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Não autenticado';
  END IF;
  SELECT user_id INTO v_author FROM public.group_testimonials WHERE id = p_testimonial_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Depoimento não encontrado';
  END IF;
  IF v_author = v_uid THEN
    RAISE EXCEPTION 'Não é possível denunciar o próprio depoimento';
  END IF;
  INSERT INTO public.group_testimonial_reports (testimonial_id, reporter_id, reason, details)
  VALUES (p_testimonial_id, v_uid, p_reason, NULLIF(trim(p_details), ''))
  ON CONFLICT (testimonial_id, reporter_id)
  DO UPDATE SET reason = EXCLUDED.reason, details = EXCLUDED.details, created_at = now()
  WHERE group_testimonial_reports.status = 'pending';
END;
$function$;


DROP TRIGGER IF EXISTS rate_limit_testimonial_reports ON public.group_testimonial_reports;
CREATE TRIGGER rate_limit_testimonial_reports BEFORE INSERT ON public.group_testimonial_reports
  FOR EACH ROW EXECUTE FUNCTION public.enforce_write_rate_limit('denuncias', '10', '3600');
DROP TRIGGER IF EXISTS rate_limit_support_tickets ON public.support_tickets;
CREATE TRIGGER rate_limit_support_tickets BEFORE INSERT ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.enforce_write_rate_limit('suporte', '5', '3600');
DROP TRIGGER IF EXISTS rate_limit_suporte_psicologo ON public.suporte_psicologo;
CREATE TRIGGER rate_limit_suporte_psicologo BEFORE INSERT ON public.suporte_psicologo
  FOR EACH ROW EXECUTE FUNCTION public.enforce_write_rate_limit('suporte-psicologo', '5', '3600');

-- Tabelas que o app não grava direto (só o servidor ou funções).
DROP POLICY IF EXISTS "Users can create their own notification logs" ON public.notification_logs;
DROP POLICY IF EXISTS "Patients can create their own progress" ON public.patient_progress;
DROP POLICY IF EXISTS "Patients can update their own progress" ON public.patient_progress;
DROP POLICY IF EXISTS "Users can insert their own FCM tokens" ON public.fcm_tokens;

ALTER TABLE public.support_tickets DROP CONSTRAINT IF EXISTS support_tickets_textos_tamanho;
ALTER TABLE public.support_tickets ADD CONSTRAINT support_tickets_textos_tamanho CHECK (
    char_length(description) <= 5000
    AND char_length(email) <= 254
    AND char_length(phone) <= 30
);
ALTER TABLE public.suporte_psicologo DROP CONSTRAINT IF EXISTS suporte_psicologo_textos_tamanho;
ALTER TABLE public.suporte_psicologo ADD CONSTRAINT suporte_psicologo_textos_tamanho CHECK (
    char_length(descricao) <= 5000
    AND char_length(email_retorno) <= 254
    AND char_length(telefone_retorno) <= 30
);
ALTER TABLE public.sos_trace_events DROP CONSTRAINT IF EXISTS sos_trace_events_textos_tamanho;
ALTER TABLE public.sos_trace_events ADD CONSTRAINT sos_trace_events_textos_tamanho CHECK (
    char_length(message) <= 2000
    AND char_length(event_type) <= 100
    AND char_length(trace_id) <= 200
    AND octet_length(metadata::text) <= 16384
);
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_textos_tamanho;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_textos_tamanho CHECK (
    char_length(full_name) <= 200
    AND char_length(specialty) <= 200
    AND char_length(crp) <= 30
);
ALTER TABLE public.patients DROP CONSTRAINT IF EXISTS patients_textos_tamanho;
ALTER TABLE public.patients ADD CONSTRAINT patients_textos_tamanho CHECK (
    char_length(full_name) <= 200
    AND char_length(state) <= 50
    AND char_length(city) <= 100
    AND cardinality(sintomas_selecionados) <= 100
);
ALTER TABLE public.psychologists DROP CONSTRAINT IF EXISTS psychologists_textos_tamanho;
ALTER TABLE public.psychologists ADD CONSTRAINT psychologists_textos_tamanho CHECK (
    char_length(full_name) <= 200
    AND char_length(bio) <= 5000
    AND char_length(specialization) <= 200
    AND char_length(state) <= 50
    AND char_length(city) <= 100
    AND char_length(address) <= 300
    AND char_length(area_atendimento) <= 2000
    AND char_length(pix_key) <= 200
    AND char_length(crp_number) <= 30
);

-- Regras de tamanho antigas, criadas sem conferir as linhas que já existiam.
ALTER TABLE public.appointments VALIDATE CONSTRAINT appointments_proposal_notes_tamanho;
ALTER TABLE public.appointments VALIDATE CONSTRAINT appointments_session_summary_tamanho;
ALTER TABLE public.group_testimonials VALIDATE CONSTRAINT group_testimonials_texto_tamanho;
ALTER TABLE public.mensagens VALIDATE CONSTRAINT mensagens_conteudo_tamanho;
ALTER TABLE public.notifications VALIDATE CONSTRAINT notifications_textos_tamanho;
ALTER TABLE public.private_journals VALIDATE CONSTRAINT private_journals_texto_tamanho;
ALTER TABLE public.session_feedback VALIDATE CONSTRAINT session_feedback_textos_tamanho;

-- 5. Permissões mínimas ------------------------------------------------------
-- O app só lê e grava linhas. TRUNCATE não passa pelas políticas (RLS).
REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES FROM authenticated;

-- Sem política de gravação, a permissão de gravar não serve para nada
-- (e viraria acesso se o RLS da tabela fosse desligado por engano).
DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT c.relname,
           NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid) AS sem_politica
    FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND c.relrowsecurity
      AND NOT EXISTS (SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid AND p.polcmd <> 'r')
  LOOP
    IF t.sem_politica THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t.relname);
    ELSE
      EXECUTE format('REVOKE INSERT, UPDATE, DELETE ON public.%I FROM anon, authenticated', t.relname);
    END IF;
  END LOOP;
END $$;

-- Funções auxiliares que estavam abertas a visitante sem login. As de gatilho
-- continuam disparando sem EXECUTE.
REVOKE ALL ON FUNCTION public.guard_emergency_request_extension() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.guard_profile_client_write() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.normalize_phone_column() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.add_business_days(timestamptz, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cpf_sha256(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.crp_access_for(text, timestamptz, timestamptz, timestamptz, timestamptz) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.crp_key(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.safe_inet(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_valid_br_phone(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.normalize_signup_invite_code(text) FROM PUBLIC, anon;

-- 6. Políticas repetidas ou avaliadas linha a linha --------------------------
DROP POLICY IF EXISTS "Psychologists can insert their own presence" ON public.psychologist_presence;
DROP POLICY IF EXISTS "Psychologists can update their own presence" ON public.psychologist_presence;

ALTER POLICY "patients: select (3 regras unificadas)" ON public.patients
  USING ((SELECT public.is_super_admin()) OR (SELECT auth.uid()) = user_id);
ALTER POLICY "patients: update (2 regras unificadas)" ON public.patients
  USING ((SELECT public.is_super_admin()) OR (SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT public.is_super_admin()) OR (SELECT auth.uid()) = user_id);
ALTER POLICY "Admins can delete patients" ON public.patients USING ((SELECT public.is_super_admin()));
ALTER POLICY "Admins can view testimonial reports" ON public.group_testimonial_reports USING ((SELECT public.is_super_admin()));
ALTER POLICY "Only admins can view the audit log" ON public.admin_audit_log USING ((SELECT public.is_super_admin()));
ALTER POLICY "Admins leem verificações de CRP" ON public.crp_verifications USING ((SELECT public.is_super_admin()));
ALTER POLICY "Admins leem pedidos de CRP" ON public.crp_change_requests USING ((SELECT public.is_super_admin()));
ALTER POLICY "Admins leem decisões" ON public.psychologist_decision_records USING ((SELECT public.is_super_admin()));
ALTER POLICY "Admins leem impedimentos" ON public.psychologist_signup_blocks USING ((SELECT public.is_super_admin()));

-- 7. Índices -----------------------------------------------------------------
-- Chaves estrangeiras sem índice.
CREATE INDEX IF NOT EXISTS crp_verifications_verified_by_idx ON public.crp_verifications (verified_by);
CREATE INDEX IF NOT EXISTS patients_identity_reviewed_by_idx ON public.patients (identity_reviewed_by);
CREATE INDEX IF NOT EXISTS psychologist_decision_records_decided_by_idx ON public.psychologist_decision_records (decided_by);
CREATE INDEX IF NOT EXISTS psychologist_signup_blocks_created_by_idx ON public.psychologist_signup_blocks (created_by);
CREATE INDEX IF NOT EXISTS psychologist_signup_blocks_decision_id_idx ON public.psychologist_signup_blocks (decision_id);
CREATE INDEX IF NOT EXISTS psychologists_crp_verified_by_idx ON public.psychologists (crp_verified_by);
CREATE INDEX IF NOT EXISTS testimonial_bans_blocked_by_idx ON public.testimonial_bans (blocked_by);
-- O diário é sempre lido por pessoa, do mais novo para o mais antigo.
CREATE INDEX IF NOT EXISTS private_journals_user_criado_idx ON public.private_journals (user_id, criado_em DESC);
-- Repetidos: outro índice da mesma tabela começa pela mesma coluna.
DROP INDEX IF EXISTS public.idx_private_journals_user_id;
DROP INDEX IF EXISTS public.idx_private_journals_humor;
DROP INDEX IF EXISTS public.idx_appointments_patient_id;
DROP INDEX IF EXISTS public.idx_appointments_psychologist_id;
DROP INDEX IF EXISTS public.idx_emergency_requests_accepted_by;
DROP INDEX IF EXISTS public.idx_emergency_requests_patient_id;
DROP INDEX IF EXISTS public.idx_emergency_requests_status;
DROP INDEX IF EXISTS public.idx_session_feedback_session_id;
DROP INDEX IF EXISTS public.idx_legal_acceptances_user;

-- 8. Chaves que travavam a exclusão de uma conta -----------------------------
ALTER TABLE public.support_tickets DROP CONSTRAINT IF EXISTS support_tickets_user_id_fkey,
  ADD CONSTRAINT support_tickets_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.suporte_psicologo DROP CONSTRAINT IF EXISTS suporte_psicologo_psicologo_id_fkey,
  ADD CONSTRAINT suporte_psicologo_psicologo_id_fkey FOREIGN KEY (psicologo_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.psychologists DROP CONSTRAINT IF EXISTS psychologists_reviewed_by_fkey,
  ADD CONSTRAINT psychologists_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;

-- 9. Rotinas -----------------------------------------------------------------
-- O histórico do pg_cron passava de 110 mil linhas e deixava lenta a tela de
-- rotinas do admin. Sucesso fica 3 dias (e sempre o último de cada rotina);
-- falha fica 14 dias.

CREATE OR REPLACE FUNCTION public.purge_cron_history()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_count integer := 0;
BEGIN
  BEGIN
    EXECUTE $q$
      DELETE FROM cron.job_run_details d
      WHERE (d.end_time < now() - interval '14 days'
             OR (d.status = 'succeeded' AND d.end_time < now() - interval '3 days'))
        AND d.runid NOT IN (SELECT max(runid) FROM cron.job_run_details GROUP BY jobid)
    $q$;
    GET DIAGNOSTICS v_count = ROW_COUNT;
  EXCEPTION WHEN undefined_table OR insufficient_privilege THEN
    RETURN 0;
  END;
  RETURN v_count;
END;
$function$;


-- A limpeza diária de cadastros recusados levava o segredo escrito no próprio
-- comando; passa a ler o mesmo segredo das outras rotinas.
DO $$
DECLARE
  v_job bigint;
BEGIN
  SELECT jobid INTO v_job FROM cron.job WHERE jobname = 'psychologist-cleanup-daily';
  IF v_job IS NOT NULL THEN
    PERFORM cron.alter_job(v_job, command := $cmd$
  SELECT net.http_post(
    url := 'https://ihrrgmmsfuvlasmzdmwf.supabase.co/functions/v1/psychologist-cleanup',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', public.internal_cron_secret()),
    body := '{"source": "cron"}'::jsonb
  );
  $cmd$);
  END IF;
END $$;
