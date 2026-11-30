-- O hook "Password Verification Attempt" não está disponível no plano atual
-- do Supabase (a API recusa com entitlement_required). Sem ele, ninguém
-- contava as senhas erradas depois de 20261130210000. Volta a contagem pelo
-- app em login_register_failure, como antes, com uma diferença: o limite por
-- endereço de rede usa request_client_key (cf-connecting-ip), que o cliente
-- não consegue forjar.
--
-- hook_password_verification_attempt continua criada, sem uso: basta ligar o
-- hook em Auth > Hooks se o plano mudar. Nesse caso, esta função volta a só
-- informar (senão cada erro conta duas vezes).

CREATE OR REPLACE FUNCTION public.login_register_failure(p_email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_hash text := public.login_email_hash(p_email);
  v_row public.login_failures;
  v_lock int;
BEGIN
  IF COALESCE(btrim(p_email), '') = '' OR length(p_email) > 320 THEN
    RETURN jsonb_build_object('locked', false, 'retry_after_seconds', 0, 'remaining', 5);
  END IF;

  -- Contra quem enche a tabela com e-mails inventados: limite por endereço de rede.
  IF NOT public.check_rate_limit('login-falha:' || public.request_client_key(), 60, 900) THEN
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
