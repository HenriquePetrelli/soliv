-- O app passou a se chamar Veliv. Estas funções mostram o nome em mensagens
-- ao usuário; recriadas iguais, só com o nome novo. (As migrations antigas
-- ficam como estão: já foram aplicadas.)

CREATE OR REPLACE FUNCTION public.guard_testimonial_ban()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_until timestamptz;
BEGIN
  -- Só o próprio autor é barrado: admin (editando pela moderação), rotinas
  -- e o service role seguem livres.
  IF auth.uid() IS NULL OR NEW.user_id IS DISTINCT FROM auth.uid() THEN
    RETURN NEW;
  END IF;
  IF NOT public.testimonial_ban_active(NEW.user_id) THEN
    RETURN NEW;
  END IF;
  SELECT blocked_until INTO v_until FROM public.testimonial_bans WHERE user_id = NEW.user_id;
  RAISE EXCEPTION 'TESTIMONIAL_BLOCKED'
    USING ERRCODE = '42501',
          DETAIL = COALESCE(to_char(v_until AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'indefinite'),
          HINT = 'Seu depoimento foge dos padrões do Veliv e a criação de depoimentos está bloqueada.';
END;
$function$;


CREATE OR REPLACE FUNCTION public.detach_psychologist_from_appointments(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_name text;
  r record;
  v_cancelled integer := 0;
  v_refunded boolean;
BEGIN
  SELECT full_name INTO v_name FROM public.psychologists WHERE user_id = p_user_id;

  FOR r IN
    SELECT a.id, a.patient_id,
           CASE WHEN a.status = 'reschedule_proposed' AND a.proposed_scheduled_at IS NOT NULL
                THEN a.proposed_scheduled_at ELSE a.scheduled_at END AS starts_at
    FROM public.appointments a
    -- Todas as ativas, também a que já começou ou ainda não foi fechada pela
    -- rotina: sem psicólogo, ela não teria como acontecer nem ser fechada.
    WHERE a.psychologist_id = p_user_id
      AND a.status IN ('pending', 'scheduled', 'confirmed', 'reschedule_proposed', 'in_progress')
    FOR UPDATE
  LOOP
    UPDATE public.appointments
    SET status = 'cancelled',
        cancelled_at = now(),
        cancellation_reason = 'O psicólogo não atende mais pelo Veliv'
    WHERE id = r.id;

    v_refunded := public.release_appointment_quota(r.id);

    INSERT INTO public.notifications (patient_id, appointment_id, title, message, status, push, link)
    VALUES (
      r.patient_id, r.id, 'Consulta cancelada',
      'A consulta de ' || public.format_br_datetime(r.starts_at)
        || CASE WHEN v_name IS NOT NULL THEN ' com ' || v_name ELSE '' END
        || ' foi cancelada: o psicólogo não atende mais pelo Veliv.'
        || CASE WHEN v_refunded THEN ' A consulta do mês voltou para você.' ELSE '' END
        || ' Você pode agendar com outro profissional.',
      'unread', true, '/appointments'
    );
    v_cancelled := v_cancelled + 1;
  END LOOP;

  -- O nome fica na consulta para o histórico do paciente.
  UPDATE public.appointments
  SET psychologist_name = COALESCE(psychologist_name, v_name)
  WHERE psychologist_id = p_user_id;

  -- Anotações privadas são do psicólogo: saem com ele.
  DELETE FROM public.appointment_private_notes WHERE psychologist_id = p_user_id;

  RETURN v_cancelled;
END;
$function$;

CREATE OR REPLACE FUNCTION public.notify_psychologist_pix_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.pix_key IS NOT DISTINCT FROM OLD.pix_key AND NEW.pix_type IS NOT DISTINCT FROM OLD.pix_type THEN
    RETURN NEW;
  END IF;
  -- Primeiro cadastro da chave não é troca.
  IF OLD.pix_key IS NULL OR btrim(OLD.pix_key) = '' THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.security_audit_log (user_id, action, table_name, record_id, old_values, new_values)
  VALUES (
    auth.uid(), 'pix_key_changed', 'psychologists', NEW.id,
    jsonb_build_object('pix_type', OLD.pix_type, 'pix_key_end', right(OLD.pix_key, 4)),
    jsonb_build_object('pix_type', NEW.pix_type, 'pix_key_end', right(COALESCE(NEW.pix_key, ''), 4))
  );

  IF NEW.user_id IS NOT NULL THEN
    INSERT INTO public.notifications (patient_id, title, message, status, push, link)
    VALUES (
      NEW.user_id,
      'Sua chave Pix foi alterada',
      'A chave Pix dos seus repasses foi alterada agora. Se não foi você, troque sua senha e fale com o suporte do Veliv.',
      'unread', true, '/psychologist-payments'
    );
  END IF;
  RETURN NEW;
END;
$function$;
