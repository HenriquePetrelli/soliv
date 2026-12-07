-- Código da empresa (B2B): 5 tentativas erradas bloqueiam por 5 minutos
--
-- O problema: na tela "Benefício da empresa" (conta já logada) o código errado
-- nunca era contado. join_organization só LIA o contador
-- (organization_code_attempt_allowed), e quem contava o erro era
-- check_organization_code, chamada apenas na tela de cadastro. Resultado: dava
-- para errar o código quantas vezes quisesse e a mensagem de "Muitas
-- tentativas" nunca aparecia.
--
-- Agora, nas duas telas (cadastro e benefício):
--   * só código ERRADO conta (código certo nunca gasta tentativa);
--   * 5 erros em 5 minutos bloqueiam o código por 5 minutos, contados a partir
--     do 5º erro; o 5º erro já mostra a mensagem de bloqueio;
--   * a chave é a conta (logada) ou o IP (cadastro).

-- Conta um código errado. Devolve true se, com este erro, o limite foi
-- atingido; nesse caso a janela recomeça agora, para o bloqueio durar
-- p_block_seconds inteiros a partir do último erro.
CREATE OR REPLACE FUNCTION public.register_code_failure(p_key text, p_max_failures int, p_block_seconds int)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_now timestamptz := now();
  v_count integer;
BEGIN
  INSERT INTO public.rate_limits (key, window_start, count)
  VALUES (p_key, v_now, 1)
  ON CONFLICT (key) DO UPDATE SET
    count = CASE
      WHEN public.rate_limits.window_start <= v_now - make_interval(secs => p_block_seconds) THEN 1
      ELSE public.rate_limits.count + 1
    END,
    window_start = CASE
      WHEN public.rate_limits.window_start <= v_now - make_interval(secs => p_block_seconds) THEN v_now
      ELSE public.rate_limits.window_start
    END
  RETURNING count INTO v_count;

  IF v_count >= p_max_failures THEN
    UPDATE public.rate_limits SET window_start = v_now WHERE key = p_key;
    RETURN true;
  END IF;
  RETURN false;
END;
$function$;

REVOKE ALL ON FUNCTION public.register_code_failure(text, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_code_failure(text, int, int) TO service_role;

-- Ainda pode tentar? (só lê)
CREATE OR REPLACE FUNCTION public.organization_code_attempt_allowed()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT NOT public.rate_limit_reached('codigo-empresa:' || public.request_client_key(), 5, 300);
$function$;

REVOKE ALL ON FUNCTION public.organization_code_attempt_allowed() FROM PUBLIC, anon, authenticated;

-- Tela de cadastro: confere o código antes de criar a conta.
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
  IF public.rate_limit_reached(v_key, 5, 300) THEN
    RETURN jsonb_build_object('valid', false, 'error', 'too_many_attempts');
  END IF;
  SELECT * INTO v_org FROM public.organizations WHERE invite_code = public.normalize_invite_code(p_code);
  IF NOT FOUND THEN
    IF public.register_code_failure(v_key, 5, 300) THEN
      RETURN jsonb_build_object('valid', false, 'error', 'too_many_attempts');
    END IF;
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

-- Tela "Benefício da empresa": agora conta o código errado.
CREATE OR REPLACE FUNCTION public.join_organization(p_code text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_key text;
  v_result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;
  v_key := 'codigo-empresa:' || public.request_client_key();
  IF public.rate_limit_reached(v_key, 5, 300) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  END IF;
  v_result := public.join_organization_for_user(auth.uid(), p_code);
  IF v_result ->> 'error' = 'invalid_code' AND public.register_code_failure(v_key, 5, 300) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'too_many_attempts');
  END IF;
  RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.join_organization(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_organization(text) TO authenticated;

-- Zera os contadores da regra antiga (20 em 15 min).
DELETE FROM public.rate_limits WHERE key LIKE 'codigo-empresa:%';
