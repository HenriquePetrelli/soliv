-- Correções da auditoria de RLS (30/11/2026).
--
-- 1. Bloqueio de login no servidor. Antes o próprio app contava as senhas
--    erradas chamando login_register_failure, que qualquer pessoa podia chamar
--    sem login: dava para pausar a conta de outra pessoa sem nem tentar uma
--    senha, e quem chamasse a API de login direto não era contado. Agora quem
--    conta é o hook "Password Verification Attempt" do Supabase Auth, no momento
--    em que a senha é conferida; login_register_failure passa a só informar.
--    O endereço de rede usado nos limites de tentativas vinha do primeiro valor
--    do X-Forwarded-For, que o cliente escolhe; agora vem do cf-connecting-ip,
--    que a Cloudflare preenche e não deixa forjar.
-- 3. CPF do paciente não muda pelo app depois de preenchido (a verificação de
--    identidade confere o documento com esse CPF). O admin segue podendo mudar.
-- 4. profiles: o app não muda mais registration_status, user_type nem, depois
--    da aprovação, CRP e CPF. Saem os dois gatilhos prevent_user_type_change,
--    que não faziam nada. A regra de UPDATE deixa de ler a própria tabela:
--    ela dava erro de recursão e nenhuma edição de perfil pelo app funcionava.
-- 5. admin_users: a lista de admins exige o login completo do admin (com MFA),
--    como o resto do painel; cada um segue vendo a própria linha.
--    Conquistas: só vão de "não" para "sim", e a data é a do servidor.

-- ---------------------------------------------------------------------------
-- 1a. Endereço de rede de quem chama, para os limites de tentativas.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_client_key()
RETURNS text
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_headers json;
  v_ip text;
  v_xff text[];
BEGIN
  IF auth.uid() IS NOT NULL THEN
    RETURN auth.uid()::text;
  END IF;
  BEGIN
    v_headers := NULLIF(current_setting('request.headers', true), '')::json;
  EXCEPTION WHEN others THEN
    v_headers := NULL;
  END;
  -- cf-connecting-ip: a Cloudflare grava o endereço real e recusa o pedido se o
  -- cliente tentar mandar esse cabeçalho. No X-Forwarded-For, só o último valor
  -- é do proxy; os anteriores vêm do cliente.
  v_xff := string_to_array(COALESCE(v_headers ->> 'x-forwarded-for', ''), ',');
  v_ip := COALESCE(
    NULLIF(btrim(v_headers ->> 'cf-connecting-ip'), ''),
    NULLIF(btrim(v_xff[array_length(v_xff, 1)]), '')
  );
  RETURN COALESCE(v_ip, 'anon');
END;
$function$;

-- ---------------------------------------------------------------------------
-- 1b. Hook do Supabase Auth: roda a cada senha conferida.
--     Entrada: {"user_id": uuid, "valid": bool}.
--     Saída: {"decision": "continue"} ou {"decision": "reject", "message": ...}.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.hook_password_verification_attempt(event jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_email text;
  v_hash text;
  v_row public.login_failures;
  v_lock int;
BEGIN
  SELECT u.email INTO v_email FROM auth.users u WHERE u.id = (event ->> 'user_id')::uuid;
  IF v_email IS NULL THEN
    RETURN jsonb_build_object('decision', 'continue');
  END IF;
  v_hash := public.login_email_hash(v_email);

  -- Conta pausada: recusa até com a senha certa, sem contar de novo.
  SELECT * INTO v_row FROM public.login_failures WHERE email_hash = v_hash;
  IF v_row.locked_until IS NOT NULL AND v_row.locked_until > now() THEN
    RETURN jsonb_build_object(
      'decision', 'reject',
      'message', 'Muitas tentativas de login. Tente de novo em alguns minutos ou use "Esqueceu a senha?".',
      'should_logout_user', false
    );
  END IF;

  IF COALESCE((event ->> 'valid')::boolean, false) THEN
    DELETE FROM public.login_failures WHERE email_hash = v_hash;
    RETURN jsonb_build_object('decision', 'continue');
  END IF;

  -- Senha errada: conta mais um erro (zera depois de 1 hora sem erro).
  INSERT INTO public.login_failures AS f (email_hash, failures, last_failed_at)
  VALUES (v_hash, 1, now())
  ON CONFLICT (email_hash) DO UPDATE SET
    failures = CASE WHEN f.last_failed_at < now() - interval '1 hour' THEN 1 ELSE f.failures + 1 END,
    last_failed_at = now()
  RETURNING * INTO v_row;

  v_lock := public.login_lock_seconds(v_row.failures);
  IF v_lock > 0 THEN
    UPDATE public.login_failures SET locked_until = now() + make_interval(secs => v_lock)
    WHERE email_hash = v_hash;
  END IF;

  -- Limpeza de vez em quando (linhas paradas há mais de um dia).
  IF random() < 0.01 THEN
    DELETE FROM public.login_failures
    WHERE last_failed_at < now() - interval '1 day'
      AND (locked_until IS NULL OR locked_until < now());
  END IF;

  -- "continue" com senha errada: o Auth responde "senha incorreta" como sempre.
  RETURN jsonb_build_object('decision', 'continue');
EXCEPTION WHEN others THEN
  -- Um erro aqui não pode impedir todo mundo de entrar.
  RAISE WARNING 'hook_password_verification_attempt: %', SQLERRM;
  RETURN jsonb_build_object('decision', 'continue');
END;
$function$;
REVOKE ALL ON FUNCTION public.hook_password_verification_attempt(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hook_password_verification_attempt(jsonb) TO supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- 1c. login_register_failure só informa (o hook já contou o erro).
--     Mantém o nome e o formato porque versões antigas do app ainda chamam.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.login_register_failure(p_email text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_row public.login_failures;
BEGIN
  SELECT * INTO v_row FROM public.login_failures
  WHERE email_hash = public.login_email_hash(p_email);

  IF v_row.locked_until IS NOT NULL AND v_row.locked_until > now() THEN
    RETURN jsonb_build_object(
      'locked', true,
      'retry_after_seconds', ceil(extract(epoch FROM v_row.locked_until - now()))::int,
      'remaining', 0
    );
  END IF;
  IF v_row.email_hash IS NULL OR v_row.last_failed_at < now() - interval '1 hour' THEN
    RETURN jsonb_build_object('locked', false, 'retry_after_seconds', 0, 'remaining', 5);
  END IF;
  RETURN jsonb_build_object('locked', false, 'retry_after_seconds', 0, 'remaining', GREATEST(5 - v_row.failures, 0));
END;
$function$;
REVOKE ALL ON FUNCTION public.login_register_failure(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.login_register_failure(text) TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. CPF do paciente fixo depois de preenchido (pelo app).
-- ---------------------------------------------------------------------------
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
    RETURN NEW;
  END IF;
  NEW.user_id := OLD.user_id;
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

-- ---------------------------------------------------------------------------
-- 4. profiles: campos que só o sistema e o admin mudam.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_profile_client_write()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user <> 'authenticated' OR public.is_super_admin() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.user_type = 'admin' THEN
      NEW.user_type := 'patient';
    END IF;
    NEW.registration_status := 'pending';
    RETURN NEW;
  END IF;
  NEW.user_id := OLD.user_id;
  NEW.user_type := OLD.user_type;
  NEW.registration_status := OLD.registration_status;
  NEW.created_at := OLD.created_at;
  IF OLD.registration_status = 'approved' THEN
    NEW.crp := OLD.crp;
    NEW.cpf := OLD.cpf;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS a_guard_profile_client_write ON public.profiles;
CREATE TRIGGER a_guard_profile_client_write
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile_client_write();

-- A regra antiga conferia user_type lendo a própria profiles dentro da regra,
-- e o Postgres recusava toda edição de perfil pelo app ("infinite recursion
-- detected in policy"). O gatilho acima já trava user_type.
DROP POLICY IF EXISTS "Users can update their own profile (restricted)" ON public.profiles;
CREATE POLICY "Users can update their own profile (restricted)"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP TRIGGER IF EXISTS prevent_privilege_escalation ON public.profiles;
DROP TRIGGER IF EXISTS prevent_user_type_change_trigger ON public.profiles;
DROP FUNCTION IF EXISTS public.prevent_user_type_change();

-- ---------------------------------------------------------------------------
-- 5a. admin_users: lista completa só com o login completo do admin.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Only super admins can view admin_users" ON public.admin_users;
CREATE POLICY "Only super admins can view admin_users"
  ON public.admin_users
  FOR SELECT
  TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_super_admin()));

-- ---------------------------------------------------------------------------
-- 5b. Conquistas: só vão de "não" para "sim", com a hora do servidor.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_patient_achievement_client_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;
  NEW.id := OLD.id;
  NEW.user_id := OLD.user_id;
  NEW.title := OLD.title;
  NEW.description := OLD.description;
  NEW.icon := OLD.icon;
  NEW.created_at := OLD.created_at;
  IF OLD.achieved THEN
    NEW.achieved := true;
    NEW.achieved_at := OLD.achieved_at;
  ELSIF NEW.achieved THEN
    NEW.achieved_at := now();
  ELSE
    NEW.achieved_at := OLD.achieved_at;
  END IF;
  RETURN NEW;
END;
$function$;
