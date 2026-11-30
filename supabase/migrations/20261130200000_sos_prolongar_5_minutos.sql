-- SOS: o psicólogo pode prolongar o atendimento por mais 5 minutos.
--
-- Só o psicólogo que atende, uma vez por atendimento, e só nos últimos 5
-- minutos do tempo normal (antes de ele acabar). O tempo a mais não muda nada
-- no dinheiro: o SOS já é descontado do paciente por atendimento (e não por
-- minuto) e o repasse do psicólogo também é por atendimento — o tempo extra
-- não é pago ao psicólogo nem descontado do paciente.
--
-- O limite da chamada continua em `time_limit_seconds` (cronômetro de vídeo,
-- chat, rotina de fim do SOS e as telas leem dali); `extension_seconds` guarda
-- quanto disso é tempo extra, para o histórico e para o admin.

ALTER TABLE public.emergency_requests
  ADD COLUMN IF NOT EXISTS extension_seconds integer NOT NULL DEFAULT 0
    CHECK (extension_seconds >= 0),
  ADD COLUMN IF NOT EXISTS extended_at timestamptz;

COMMENT ON COLUMN public.emergency_requests.extension_seconds IS
  'Tempo extra dado pelo psicólogo (já somado em time_limit_seconds). Não é pago ao psicólogo nem descontado do paciente.';

-- Pelo app ninguém grava o tempo extra direto: só a função abaixo.
CREATE OR REPLACE FUNCTION public.guard_emergency_request_extension()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;
  IF NEW.extension_seconds IS DISTINCT FROM OLD.extension_seconds
     OR NEW.extended_at IS DISTINCT FROM OLD.extended_at THEN
    RAISE EXCEPTION 'Alteração não permitida neste atendimento' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS guard_emergency_request_extension ON public.emergency_requests;
CREATE TRIGGER guard_emergency_request_extension
  BEFORE UPDATE ON public.emergency_requests
  FOR EACH ROW EXECUTE FUNCTION public.guard_emergency_request_extension();

CREATE OR REPLACE FUNCTION public.sos_extend_time(p_request_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_extra constant integer := 5 * 60;
  r public.emergency_requests%ROWTYPE;
  s public.webrtc_sessions%ROWTYPE;
  v_remaining numeric;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Não autenticado' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO r FROM public.emergency_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND OR r.accepted_by IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Só o psicólogo deste atendimento pode prolongar o tempo' USING ERRCODE = '42501';
  END IF;
  IF r.status NOT IN ('accepted', 'in_progress') THEN
    RAISE EXCEPTION 'O atendimento já terminou' USING ERRCODE = 'P0001';
  END IF;
  IF r.extension_seconds > 0 THEN
    RAISE EXCEPTION 'O atendimento já foi prolongado' USING ERRCODE = 'P0001';
  END IF;

  -- Tempo que falta, pela mesma conta que as telas mostram.
  IF r.channel = 'text' THEN
    IF r.started_at IS NULL THEN
      RAISE EXCEPTION 'O atendimento ainda não começou' USING ERRCODE = 'P0001';
    END IF;
    v_remaining := r.time_limit_seconds - EXTRACT(EPOCH FROM (now() - r.started_at));
  ELSE
    SELECT * INTO s FROM public.webrtc_sessions
    WHERE emergency_request_id = r.id
    ORDER BY created_at DESC LIMIT 1;
    IF NOT FOUND OR (s.connected_at IS NULL AND s.media_seconds = 0 AND s.media_tick_at IS NULL) THEN
      RAISE EXCEPTION 'O atendimento ainda não começou' USING ERRCODE = 'P0001';
    END IF;
    v_remaining := r.time_limit_seconds - s.media_seconds - CASE
      WHEN s.media_tick_at IS NOT NULL
        THEN LEAST(60, GREATEST(0, EXTRACT(EPOCH FROM (now() - s.media_tick_at))))
      ELSE 0
    END;
  END IF;

  IF v_remaining <= 0 THEN
    RAISE EXCEPTION 'O tempo do atendimento já acabou' USING ERRCODE = 'P0001';
  END IF;
  IF v_remaining > v_extra THEN
    RAISE EXCEPTION 'Só é possível prolongar nos últimos 5 minutos do atendimento' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.emergency_requests
  SET time_limit_seconds = time_limit_seconds + v_extra,
      extension_seconds = v_extra,
      extended_at = now(),
      updated_at = now()
  WHERE id = r.id
  RETURNING * INTO r;

  -- A rotina de fim do SOS lê o tempo restante gravado na sala de vídeo.
  IF s.id IS NOT NULL THEN
    UPDATE public.webrtc_sessions
    SET time_left_seconds = time_left_seconds + v_extra
    WHERE id = s.id AND time_left_seconds IS NOT NULL;
  END IF;

  INSERT INTO public.sos_trace_events (trace_id, emergency_request_id, session_id, event_type, actor_user_id, actor_type, message, metadata)
  VALUES ('req:' || r.id::text, r.id, s.id, 'time_extended', v_uid, 'psychologist',
          'Psicólogo prolongou o atendimento em 5 minutos (sem pagamento e sem desconto)',
          jsonb_build_object('extension_seconds', v_extra, 'remaining_before', round(v_remaining)));

  RETURN jsonb_build_object(
    'time_limit_seconds', r.time_limit_seconds,
    'extension_seconds', r.extension_seconds
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.sos_extend_time(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sos_extend_time(uuid) TO authenticated;
