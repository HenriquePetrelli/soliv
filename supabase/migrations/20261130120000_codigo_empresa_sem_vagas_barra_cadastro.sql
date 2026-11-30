-- Código da empresa sem vagas: antes a tela de cadastro aceitava o código e a
-- conta era criada (o vínculo falhava em silêncio). Agora:
--   1. check_organization_code devolve 'no_seats' quando as vagas acabaram, e a
--      tela mostra o erro antes de criar a conta;
--   2. o cadastro com um código de empresa sem vagas é recusado no banco
--      (quem pulasse a tela, ou duas pessoas disputando a última vaga).

CREATE OR REPLACE FUNCTION public.organization_has_free_seat(p_org uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT (
    SELECT count(*) FROM public.organization_members m
    WHERE m.organization_id = o.id AND m.status = 'active' AND m.role = 'member'
  ) < o.seats
  FROM public.organizations o
  WHERE o.id = p_org;
$function$;

REVOKE ALL ON FUNCTION public.organization_has_free_seat(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.check_organization_code(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_org public.organizations%ROWTYPE;
  v_today date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_key text := 'codigo-empresa:' || public.request_client_key();
BEGIN
  IF public.rate_limit_reached(v_key, 20, 900) THEN
    RETURN jsonb_build_object('valid', false, 'error', 'too_many_attempts');
  END IF;
  SELECT * INTO v_org FROM public.organizations WHERE invite_code = public.normalize_invite_code(p_code);
  IF NOT FOUND THEN
    PERFORM public.check_rate_limit(v_key, 20, 900);
    RETURN jsonb_build_object('valid', false, 'error', 'invalid_code');
  END IF;
  IF v_org.status <> 'active' OR v_org.starts_on > v_today OR (v_org.ends_on IS NOT NULL AND v_org.ends_on < v_today) THEN
    RETURN jsonb_build_object('valid', false, 'error', 'inactive');
  END IF;
  IF NOT COALESCE(public.organization_has_free_seat(v_org.id), false) THEN
    RETURN jsonb_build_object('valid', false, 'error', 'no_seats');
  END IF;
  RETURN jsonb_build_object('valid', true, 'organization', v_org.name, 'tier', v_org.plan_tier, 'domain', v_org.allowed_email_domain);
END;
$function$;

REVOKE ALL ON FUNCTION public.check_organization_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.check_organization_code(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.join_organization_on_signup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_code text := COALESCE(NEW.raw_user_meta_data ->> 'organization_code', '');
  v_org public.organizations%ROWTYPE;
BEGIN
  -- No cadastro e de novo quando o e-mail é confirmado (empresas com domínio
  -- só aceitam e-mail confirmado).
  IF TG_OP = 'UPDATE' AND NOT (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL) THEN
    RETURN NEW;
  END IF;
  IF v_code = '' THEN
    RETURN NEW;
  END IF;

  -- No cadastro: empresa sem vagas recusa a conta inteira (fica de fora do
  -- bloco abaixo, que engole os erros). Na confirmação do e-mail não barra:
  -- a conta já existe e a confirmação tem de passar.
  IF TG_OP = 'INSERT' THEN
    SELECT * INTO v_org FROM public.organizations
    WHERE invite_code = public.normalize_invite_code(v_code)
    FOR UPDATE;
    IF FOUND AND NOT COALESCE(public.organization_has_free_seat(v_org.id), false) THEN
      RAISE EXCEPTION 'organization_no_seats' USING ERRCODE = 'P0001';
    END IF;
  END IF;

  BEGIN
    PERFORM public.join_organization_for_user(NEW.id, v_code);
  EXCEPTION WHEN others THEN
    RAISE WARNING 'join_organization_on_signup: %', SQLERRM;
  END;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.join_organization_on_signup() FROM PUBLIC, anon, authenticated;
