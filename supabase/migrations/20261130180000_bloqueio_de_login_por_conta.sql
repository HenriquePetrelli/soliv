-- Login: bloqueio temporário por conta depois de senhas erradas seguidas,
-- como nos apps grandes (Microsoft, Apple, bancos). Antes só valia o limite do
-- Supabase Auth, que conta por endereço de rede e é alto: o aviso "Muitas
-- tentativas" só aparecia depois de dezenas de senhas erradas.
--
-- Regra (progressiva):
--   * 4ª senha errada: o app avisa que a próxima bloqueia.
--   * 5ª: login desta conta pausado por 1 minuto; 6ª: 5 min; 7ª: 15 min; 8ª em diante: 30 min.
--   * O contador zera ao entrar com sucesso ou depois de 1 hora sem erro.
-- Vale para qualquer e-mail digitado, exista a conta ou não, para a resposta
-- não revelar quais e-mails têm cadastro. O e-mail fica guardado só como hash.

CREATE TABLE IF NOT EXISTS public.login_failures (
  email_hash text PRIMARY KEY,
  failures int NOT NULL DEFAULT 0,
  last_failed_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz
);
ALTER TABLE public.login_failures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.login_failures FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.login_email_hash(p_email text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$ SELECT md5('soliv-login:' || lower(btrim(COALESCE(p_email, '')))); $$;
REVOKE ALL ON FUNCTION public.login_email_hash(text) FROM PUBLIC, anon, authenticated;

-- Duração do bloqueio pelo número de erros seguidos (0 = sem bloqueio).
CREATE OR REPLACE FUNCTION public.login_lock_seconds(p_failures int)
RETURNS int LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  SELECT CASE
    WHEN p_failures < 5 THEN 0
    WHEN p_failures = 5 THEN 60
    WHEN p_failures = 6 THEN 300
    WHEN p_failures = 7 THEN 900
    ELSE 1800
  END;
$$;
REVOKE ALL ON FUNCTION public.login_lock_seconds(int) FROM PUBLIC, anon, authenticated;

-- Antes de conferir a senha: a conta está pausada? {locked, retry_after_seconds}
CREATE OR REPLACE FUNCTION public.login_lock_status(p_email text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_until timestamptz;
BEGIN
  SELECT locked_until INTO v_until
  FROM public.login_failures
  WHERE email_hash = public.login_email_hash(p_email);

  IF v_until IS NOT NULL AND v_until > now() THEN
    RETURN jsonb_build_object('locked', true, 'retry_after_seconds', ceil(extract(epoch FROM v_until - now()))::int);
  END IF;
  RETURN jsonb_build_object('locked', false, 'retry_after_seconds', 0);
END;
$function$;
REVOKE ALL ON FUNCTION public.login_lock_status(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.login_lock_status(text) TO anon, authenticated, service_role;

-- Senha errada: conta mais um erro e devolve
-- {locked, retry_after_seconds, remaining (tentativas até o bloqueio)}.
CREATE OR REPLACE FUNCTION public.login_register_failure(p_email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_hash text := public.login_email_hash(p_email);
  v_row public.login_failures;
  v_ip text;
  v_lock int;
BEGIN
  IF COALESCE(btrim(p_email), '') = '' OR length(p_email) > 320 THEN
    RETURN jsonb_build_object('locked', false, 'retry_after_seconds', 0, 'remaining', 5);
  END IF;

  -- Contra quem enche a tabela com e-mails inventados: limite por endereço de rede.
  BEGIN
    v_ip := split_part(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ',', 1);
  EXCEPTION WHEN others THEN
    v_ip := NULL;
  END;
  IF NOT public.check_rate_limit('login-falha:' || COALESCE(NULLIF(btrim(v_ip), ''), 'anon'), 60, 900) THEN
    RETURN public.login_lock_status(p_email) || jsonb_build_object('remaining', 0);
  END IF;

  INSERT INTO public.login_failures AS f (email_hash, failures, last_failed_at)
  VALUES (v_hash, 1, now())
  ON CONFLICT (email_hash) DO UPDATE SET
    -- Ainda bloqueada (chamada fora do app): não conta de novo.
    failures = CASE
      WHEN f.locked_until IS NOT NULL AND f.locked_until > now() THEN f.failures
      WHEN f.last_failed_at < now() - interval '1 hour' THEN 1
      ELSE f.failures + 1
    END,
    last_failed_at = now()
  RETURNING * INTO v_row;

  IF v_row.locked_until IS NULL OR v_row.locked_until <= now() THEN
    v_lock := public.login_lock_seconds(v_row.failures);
    IF v_lock > 0 THEN
      UPDATE public.login_failures SET locked_until = now() + make_interval(secs => v_lock)
      WHERE email_hash = v_hash
      RETURNING * INTO v_row;
    END IF;
  END IF;

  -- Limpeza de vez em quando (linhas paradas há mais de um dia).
  IF random() < 0.01 THEN
    DELETE FROM public.login_failures
    WHERE last_failed_at < now() - interval '1 day'
      AND (locked_until IS NULL OR locked_until < now());
  END IF;

  IF v_row.locked_until IS NOT NULL AND v_row.locked_until > now() THEN
    RETURN jsonb_build_object(
      'locked', true,
      'retry_after_seconds', ceil(extract(epoch FROM v_row.locked_until - now()))::int,
      'remaining', 0
    );
  END IF;
  RETURN jsonb_build_object('locked', false, 'retry_after_seconds', 0, 'remaining', GREATEST(5 - v_row.failures, 0));
END;
$function$;
REVOKE ALL ON FUNCTION public.login_register_failure(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.login_register_failure(text) TO anon, authenticated, service_role;

-- Entrou com sucesso: zera o contador da própria conta.
CREATE OR REPLACE FUNCTION public.login_clear_failures()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  DELETE FROM public.login_failures
  WHERE email_hash = public.login_email_hash(auth.jwt() ->> 'email');
$function$;
REVOKE ALL ON FUNCTION public.login_clear_failures() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.login_clear_failures() TO authenticated, service_role;
