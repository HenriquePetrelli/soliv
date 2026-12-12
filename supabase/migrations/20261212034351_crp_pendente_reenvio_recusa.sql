-- CRP pendente, reenvio do CRP e recusa corrigível ou por fraude.
--
-- Antes:
-- - o CRP só era exigido na aprovação: quem depois ficava com o CRP
--   irregular, não encontrado ou sem conferência seguia atendendo SOS e
--   recebendo consultas;
-- - o psicólogo recusado não conseguia reenviar o CRP (a conta já tinha
--   cadastro) e tudo era apagado 3 dias depois, junto com o histórico das
--   consultas ao CFP (a prova do motivo da recusa);
-- - não havia como trocar o CRP (mudança de região) com o cadastro ativo.
--
-- Agora:
-- 1. psychologists.crp_access diz o que o psicólogo aprovado pode fazer:
--    - liberado: CRP ATIVO conferido no CFP nos últimos 195 dias (180 da
--      rotina + 15 de folga para o admin), ou dentro do aviso de 7 dias
--      (crp_grace_until);
--    - so_agendadas: pediu troca de CRP; segue só com as consultas já
--      marcadas até crp_scheduled_grace_until (3 dias úteis);
--    - suspenso: sem SOS, sem consultas novas e sem as já marcadas (as
--      futuras são canceladas, com a consulta do mês devolvida ao paciente).
--    É recalculado a cada gravação e de hora em hora (prazos que vencem).
-- 2. O psicólogo reenvia o CRP pela função psychologist-management
--    (action=crp-resubmit): cadastro recusado como corrigível volta para
--    análise; cadastro aprovado fica pendente até o admin conferir no CFP.
-- 3. Recusa tem tipo: corrigivel (CRP irregular, não encontrado, documento
--    ilegível: dá para reenviar por 90 dias) ou fraude (documento falso,
--    CRP de outra pessoa: CPF/CRP impedidos de novo cadastro por 12 meses).
-- 4. Registro mínimo da decisão guardado por 5 anos, mesmo depois de a
--    conta ser apagada (LGPD art. 7º VI e IX, art. 16 II): nome, CRP,
--    motivo, quem decidiu e as consultas ao CFP. Documento, CPF, endereço,
--    bio e login são apagados.

-- 1. Colunas novas ---------------------------------------------------------
ALTER TABLE public.psychologists
  ADD COLUMN IF NOT EXISTS crp_access text NOT NULL DEFAULT 'liberado',
  ADD COLUMN IF NOT EXISTS crp_grace_until timestamptz,
  ADD COLUMN IF NOT EXISTS crp_scheduled_grace_until timestamptz,
  ADD COLUMN IF NOT EXISTS crp_pending_reason text,
  ADD COLUMN IF NOT EXISTS crp_previous_number text,
  ADD COLUMN IF NOT EXISTS crp_change_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS crp_resubmissions integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS rejection_kind text;

ALTER TABLE public.psychologists DROP CONSTRAINT IF EXISTS psychologists_crp_access_check;
ALTER TABLE public.psychologists
  ADD CONSTRAINT psychologists_crp_access_check CHECK (crp_access IN ('liberado', 'so_agendadas', 'suspenso'));
ALTER TABLE public.psychologists DROP CONSTRAINT IF EXISTS psychologists_crp_pending_reason_check;
ALTER TABLE public.psychologists
  ADD CONSTRAINT psychologists_crp_pending_reason_check
  CHECK (crp_pending_reason IS NULL OR crp_pending_reason IN ('rotina', 'troca', 'reenvio', 'admin', 'vencido'));
ALTER TABLE public.psychologists DROP CONSTRAINT IF EXISTS psychologists_rejection_kind_check;
ALTER TABLE public.psychologists
  ADD CONSTRAINT psychologists_rejection_kind_check CHECK (rejection_kind IS NULL OR rejection_kind IN ('corrigivel', 'fraude'));

COMMENT ON COLUMN public.psychologists.crp_access IS
  'liberado (SOS e consultas), so_agendadas (troca de CRP: só as já marcadas, até crp_scheduled_grace_until) ou suspenso. Calculado: não gravar.';
COMMENT ON COLUMN public.psychologists.crp_grace_until IS 'Aviso: segue liberado até aqui mesmo sem CRP conferido.';
COMMENT ON COLUMN public.psychologists.crp_scheduled_grace_until IS 'Troca de CRP: as consultas já marcadas seguem até aqui.';
COMMENT ON COLUMN public.psychologists.crp_pending_reason IS
  'Por que o CRP está pendente: rotina (CFP mostrou irregular/não encontrado), troca (pediu troca), reenvio (reenviou o mesmo CRP), admin (admin alterou o número), vencido (sem conferência há mais de 195 dias).';
COMMENT ON COLUMN public.psychologists.rejection_kind IS 'corrigivel (pode reenviar o CRP por 90 dias) ou fraude (CPF/CRP impedidos por 12 meses).';

-- 2. Dias úteis (seg a sex; feriados não contam) ----------------------------
CREATE OR REPLACE FUNCTION public.add_business_days(p_from timestamptz, p_days integer)
RETURNS timestamptz
LANGUAGE plpgsql IMMUTABLE
SET search_path TO ''
AS $$
DECLARE
  v timestamptz := p_from;
  n integer := 0;
BEGIN
  WHILE n < p_days LOOP
    v := v + interval '1 day';
    IF extract(isodow FROM v AT TIME ZONE 'America/Sao_Paulo') < 6 THEN
      n := n + 1;
    END IF;
  END LOOP;
  RETURN v;
END;
$$;

-- 3. Cálculo do acesso -------------------------------------------------------
-- Mesmo prazo de _shared/crp.ts → CRP_SUSPEND_AFTER_DAYS.
CREATE OR REPLACE FUNCTION public.crp_access_for(
  p_status text,
  p_verified_at timestamptz,
  p_grace_until timestamptz,
  p_scheduled_grace_until timestamptz,
  p_now timestamptz DEFAULT now()
)
RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path TO ''
AS $$
  SELECT CASE
    WHEN p_status = 'ativo' AND p_verified_at IS NOT NULL AND p_verified_at >= p_now - interval '195 days' THEN 'liberado'
    WHEN p_grace_until IS NOT NULL AND p_grace_until > p_now THEN 'liberado'
    WHEN p_scheduled_grace_until IS NOT NULL AND p_scheduled_grace_until > p_now THEN 'so_agendadas'
    ELSE 'suspenso'
  END;
$$;

-- 4. Gatilho: protege as colunas novas e recalcula o acesso -------------------
-- Nome com "c_": roda depois de a_guard_psychologist_client_write e de
-- b_guard_psychologist_crp_verification (que zera a verificação quando o
-- número do CRP muda).
CREATE OR REPLACE FUNCTION public.set_psychologist_crp_access()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  -- Pelo app (conta do próprio psicólogo) nada disto muda: só pelas funções do servidor.
  IF current_user = 'authenticated' AND NOT public.is_super_admin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.crp_grace_until := NULL;
      NEW.crp_scheduled_grace_until := NULL;
      NEW.crp_pending_reason := NULL;
      NEW.crp_previous_number := NULL;
      NEW.crp_change_requested_at := NULL;
      NEW.crp_resubmissions := 0;
      NEW.rejection_kind := NULL;
    ELSE
      NEW.crp_grace_until := OLD.crp_grace_until;
      NEW.crp_scheduled_grace_until := OLD.crp_scheduled_grace_until;
      NEW.crp_pending_reason := OLD.crp_pending_reason;
      NEW.crp_previous_number := OLD.crp_previous_number;
      NEW.crp_change_requested_at := OLD.crp_change_requested_at;
      NEW.crp_resubmissions := OLD.crp_resubmissions;
      NEW.rejection_kind := OLD.rejection_kind;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Admin mudou o número sem ser um pedido de troca: pendente até conferir.
    IF NEW.crp_number IS DISTINCT FROM OLD.crp_number AND NEW.crp_pending_reason IS NULL
       AND NEW.approval_status = 'approved' THEN
      NEW.crp_pending_reason := 'admin';
      NEW.crp_previous_number := COALESCE(NEW.crp_previous_number, OLD.crp_number);
    END IF;
    -- Número novo num cadastro que atendia: as consultas já marcadas seguem
    -- por 3 dias úteis enquanto o admin confere (correção de digitação ou
    -- troca de região não cancelam a agenda na hora).
    IF NEW.crp_number IS DISTINCT FROM OLD.crp_number
       AND NEW.approval_status = 'approved'
       AND OLD.crp_access = 'liberado'
       AND NEW.crp_scheduled_grace_until IS NULL THEN
      NEW.crp_scheduled_grace_until := public.add_business_days(now(), 3);
      NEW.crp_grace_until := NULL;
    END IF;

    -- Conferido ATIVO no CFP: pendência resolvida, prazos de aviso encerrados.
    IF NEW.crp_status = 'ativo'
       AND NEW.crp_verified_at IS NOT NULL
       AND NEW.crp_verified_at IS DISTINCT FROM OLD.crp_verified_at THEN
      NEW.crp_pending_reason := NULL;
      NEW.crp_grace_until := NULL;
      NEW.crp_scheduled_grace_until := NULL;
    -- Conferido e o CFP não mostrou ATIVO: fica pendente (motivo rotina).
    ELSIF NEW.crp_status IN ('irregular', 'nao_encontrado')
       AND NEW.crp_verified_at IS DISTINCT FROM OLD.crp_verified_at THEN
      NEW.crp_pending_reason := COALESCE(NEW.crp_pending_reason, 'rotina');
      -- O aviso de 7 dias era para quem ainda não tinha sido conferido.
      NEW.crp_grace_until := NULL;
    END IF;
  END IF;

  NEW.crp_access := public.crp_access_for(
    NEW.crp_status, NEW.crp_verified_at, NEW.crp_grace_until, NEW.crp_scheduled_grace_until, now()
  );
  IF NEW.crp_access <> 'liberado' AND NEW.crp_pending_reason IS NULL AND NEW.approval_status = 'approved' THEN
    NEW.crp_pending_reason := 'vencido';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_psychologist_crp_access() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS c_set_psychologist_crp_access ON public.psychologists;
CREATE TRIGGER c_set_psychologist_crp_access
  BEFORE INSERT OR UPDATE ON public.psychologists
  FOR EACH ROW EXECUTE FUNCTION public.set_psychologist_crp_access();

-- 5. Consultas abertas quando o acesso cai ------------------------------------
-- Pedidos ainda não aceitos são recusados; com o psicólogo suspenso, as já
-- marcadas também são canceladas. A consulta do mês (ou o crédito avulso)
-- volta para o paciente, que é avisado.
CREATE OR REPLACE FUNCTION public.crp_release_open_appointments(p_user_id uuid, p_include_scheduled boolean)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  a record;
  v_count integer := 0;
  v_new_status text;
BEGIN
  FOR a IN
    SELECT id, patient_id, scheduled_at, status
    FROM public.appointments
    WHERE psychologist_id = p_user_id
      AND scheduled_at > now()
      AND (
        status IN ('pending', 'reschedule_proposed')
        OR (p_include_scheduled AND status IN ('scheduled', 'confirmed'))
      )
    FOR UPDATE
  LOOP
    v_new_status := CASE WHEN a.status IN ('pending', 'reschedule_proposed') THEN 'declined' ELSE 'cancelled' END;
    UPDATE public.appointments SET status = v_new_status, updated_at = now() WHERE id = a.id;
    PERFORM public.release_appointment_quota(a.id);
    INSERT INTO public.notifications (patient_id, appointment_id, title, message, status, push, link)
    VALUES (
      a.patient_id,
      a.id,
      'Consulta cancelada',
      'A consulta de ' || public.format_br_datetime(a.scheduled_at)
        || ' foi cancelada porque o psicólogo está com o cadastro em revisão. A consulta voltou para você: marque outro horário com outro psicólogo.',
      'unread',
      true,
      '/home'
    );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.crp_release_open_appointments(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.crp_release_open_appointments(uuid, boolean) TO service_role;

CREATE OR REPLACE FUNCTION public.on_psychologist_crp_access_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_released integer;
BEGIN
  IF NEW.approval_status <> 'approved' OR NEW.crp_access = OLD.crp_access THEN
    RETURN NEW;
  END IF;

  IF NEW.crp_access = 'liberado' THEN
    INSERT INTO public.notifications (patient_id, title, message, status, push, link)
    VALUES (NEW.user_id, 'CRP conferido', 'Seu CRP foi conferido no CFP. SOS e consultas liberados.', 'unread', true, '/psychologist-dashboard');
    RETURN NEW;
  END IF;

  v_released := public.crp_release_open_appointments(NEW.user_id, NEW.crp_access = 'suspenso');

  INSERT INTO public.notifications (patient_id, title, message, status, push, link)
  VALUES (
    NEW.user_id,
    CASE WHEN NEW.crp_access = 'suspenso' THEN 'Atendimentos suspensos: confira seu CRP' ELSE 'Troca de CRP em análise' END,
    CASE
      WHEN NEW.crp_access = 'suspenso' THEN
        'Seu CRP precisa ser conferido no CFP. Até lá você não recebe SOS nem consultas'
        || CASE WHEN v_released > 0 THEN ' e ' || v_released || ' consulta(s) futura(s) foram canceladas' ELSE '' END
        || '. Reenvie o CRP pelo app.'
      ELSE
        'Enquanto conferimos o novo CRP, você não recebe SOS nem pedidos novos. As consultas já marcadas seguem até '
        || public.format_br_datetime(NEW.crp_scheduled_grace_until) || '.'
    END,
    'unread',
    true,
    '/psicologo/crp'
  );
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.on_psychologist_crp_access_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS z_psychologist_crp_access_change ON public.psychologists;
CREATE TRIGGER z_psychologist_crp_access_change
  AFTER UPDATE ON public.psychologists
  FOR EACH ROW EXECUTE FUNCTION public.on_psychologist_crp_access_change();

-- 6. Prazos que vencem sozinhos: recalcula de hora em hora -------------------
CREATE OR REPLACE FUNCTION public.refresh_psychologist_crp_access()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_count integer;
BEGIN
  -- O gatilho c_ recalcula crp_access; aqui só toca quem mudaria.
  UPDATE public.psychologists p
  SET updated_at = now()
  WHERE p.crp_access IS DISTINCT FROM public.crp_access_for(
    p.crp_status, p.crp_verified_at, p.crp_grace_until, p.crp_scheduled_grace_until, now()
  );
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.refresh_psychologist_crp_access() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refresh_psychologist_crp_access() TO service_role;

DO $$
BEGIN
  PERFORM cron.unschedule('refresh-psychologist-crp-access');
EXCEPTION WHEN OTHERS THEN NULL;
END $$;
SELECT cron.schedule('refresh-psychologist-crp-access', '7 * * * *', $$SELECT public.refresh_psychologist_crp_access();$$);

-- 7. Quem pode atender ------------------------------------------------------
-- SOS (fila, aceitar, chamada) e consultas novas: só com o CRP liberado.
CREATE OR REPLACE FUNCTION public.psychologist_can_attend(p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.psychologists p
    WHERE p.user_id = p_user_id
      AND p.approved = true
      AND p.approval_status = 'approved'
      AND p.crp_access = 'liberado'
      AND (
        COALESCE(p.is_blocked, false) = false
        OR (p.blocked_until IS NOT NULL AND p.blocked_until < now())
      )
  );
$$;

-- Consultas já marcadas (iniciar, concluir): liberado ou em troca de CRP.
CREATE OR REPLACE FUNCTION public.psychologist_can_hold_scheduled(p_user_id uuid DEFAULT auth.uid())
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.psychologists p
    WHERE p.user_id = p_user_id
      AND p.approved = true
      AND p.approval_status = 'approved'
      AND p.crp_access IN ('liberado', 'so_agendadas')
      AND (
        COALESCE(p.is_blocked, false) = false
        OR (p.blocked_until IS NOT NULL AND p.blocked_until < now())
      )
  );
$$;

REVOKE EXECUTE ON FUNCTION public.psychologist_can_hold_scheduled(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.psychologist_can_hold_scheduled(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.sos_push_tokens()
RETURNS text[]
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(array_agg(DISTINCT t.token), ARRAY[]::text[])
  FROM public.psychologists p
  JOIN public.fcm_tokens t ON t.user_id = p.user_id AND t.is_active IS NOT FALSE
  LEFT JOIN public.psychologist_presence pp ON pp.psychologist_id = p.user_id
  WHERE p.approved = true
    AND p.approval_status = 'approved'
    AND p.crp_access = 'liberado'
    AND (COALESCE(p.is_blocked, false) = false OR (p.blocked_until IS NOT NULL AND p.blocked_until < now()))
    AND pp.current_emergency_id IS NULL
    AND NOT public.psychologist_in_consultation(p.user_id);
$$;

CREATE OR REPLACE FUNCTION public.count_available_psychologists()
RETURNS integer
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT count(*)::int
  FROM public.psychologist_presence pp
  JOIN public.psychologists p ON p.user_id = pp.psychologist_id
  WHERE pp.last_online > now() - interval '3 minutes'
    AND pp.current_emergency_id IS NULL
    AND p.approved = true
    AND p.approval_status = 'approved'
    AND p.crp_access = 'liberado'
    AND (
      COALESCE(p.is_blocked, false) = false
      OR (p.blocked_until IS NOT NULL AND p.blocked_until < now())
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.psychologist_id = pp.psychologist_id
        AND a.status = 'in_progress'
        AND now() BETWEEN a.scheduled_at - interval '10 minutes'
                      AND a.scheduled_at + make_interval(mins => COALESCE(a.duration, 50) + 15)
    );
$$;

-- O paciente filtra a lista de psicólogos pelo acesso (não revela o motivo).
GRANT SELECT (crp_access) ON public.psychologists TO authenticated;

-- 8. Pedidos de CRP (reenvio e troca): histórico que fica ----------------------
CREATE TABLE IF NOT EXISTS public.crp_change_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  psychologist_id uuid REFERENCES public.psychologists(id) ON DELETE SET NULL,
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('reenvio_cadastro', 'troca', 'reenvio')),
  previous_crp text,
  new_crp text NOT NULL,
  document_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolution text CHECK (resolution IS NULL OR resolution IN ('ativo', 'irregular', 'nao_encontrado', 'recusado', 'substituido'))
);

CREATE INDEX IF NOT EXISTS idx_crp_change_requests_psychologist
  ON public.crp_change_requests (psychologist_id, created_at DESC);

ALTER TABLE public.crp_change_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins leem pedidos de CRP" ON public.crp_change_requests;
CREATE POLICY "Admins leem pedidos de CRP"
  ON public.crp_change_requests FOR SELECT TO authenticated
  USING (public.is_super_admin());
REVOKE ALL ON public.crp_change_requests FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.crp_change_requests FROM authenticated;

-- Fecha o pedido em aberto quando o admin confere o CRP.
CREATE OR REPLACE FUNCTION public.resolve_crp_change_requests()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  UPDATE public.crp_change_requests
  SET resolved_at = NEW.verified_at, resolution = NEW.status
  WHERE psychologist_id = NEW.psychologist_id
    AND resolved_at IS NULL
    AND new_crp = NEW.crp_number;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.resolve_crp_change_requests() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS resolve_crp_change_requests ON public.crp_verifications;
CREATE TRIGGER resolve_crp_change_requests
  AFTER INSERT ON public.crp_verifications
  FOR EACH ROW EXECUTE FUNCTION public.resolve_crp_change_requests();

-- 9. Histórico das consultas ao CFP não some com o cadastro ------------------
ALTER TABLE public.crp_verifications ALTER COLUMN psychologist_id DROP NOT NULL;
ALTER TABLE public.crp_verifications DROP CONSTRAINT IF EXISTS crp_verifications_psychologist_id_fkey;
ALTER TABLE public.crp_verifications
  ADD CONSTRAINT crp_verifications_psychologist_id_fkey
  FOREIGN KEY (psychologist_id) REFERENCES public.psychologists(id) ON DELETE SET NULL;

-- 10. Registro mínimo da decisão (5 anos) ------------------------------------
CREATE TABLE IF NOT EXISTS public.psychologist_decision_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  psychologist_id uuid,
  full_name text,
  crp_number text,
  decision text NOT NULL CHECK (decision IN ('recusa_corrigivel', 'recusa_fraude', 'exclusao_sem_reenvio', 'exclusao_fraude', 'exclusao_admin')),
  reason text CHECK (reason IS NULL OR length(reason) <= 2000),
  decided_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  decided_at timestamptz NOT NULL DEFAULT now(),
  retain_until timestamptz NOT NULL DEFAULT (now() + interval '5 years')
);

CREATE INDEX IF NOT EXISTS idx_psychologist_decision_records_user ON public.psychologist_decision_records (user_id);
CREATE INDEX IF NOT EXISTS idx_psychologist_decision_records_retain ON public.psychologist_decision_records (retain_until);

COMMENT ON TABLE public.psychologist_decision_records IS
  'Prova mínima de recusas e exclusões de psicólogos (nome, CRP, motivo, quem decidiu), guardada por 5 anos mesmo depois de a conta ser apagada.';

ALTER TABLE public.psychologist_decision_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins leem decisões" ON public.psychologist_decision_records;
CREATE POLICY "Admins leem decisões"
  ON public.psychologist_decision_records FOR SELECT TO authenticated
  USING (public.is_super_admin());
REVOKE ALL ON public.psychologist_decision_records FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.psychologist_decision_records FROM authenticated;

-- 11. Impedimento de novo cadastro (fraude, 12 meses) --------------------------
CREATE TABLE IF NOT EXISTS public.psychologist_signup_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- SHA-256 de "veliv-cpf:" + só os dígitos do CPF (o CPF em si não fica).
  cpf_sha256 text,
  -- Região e número do CRP, normalizados ("8/9958"); o CRP é público no CFP.
  crp_key text,
  reason text,
  decision_id uuid REFERENCES public.psychologist_decision_records(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  blocked_until timestamptz NOT NULL DEFAULT (now() + interval '12 months'),
  CHECK (cpf_sha256 IS NOT NULL OR crp_key IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_psychologist_signup_blocks_cpf ON public.psychologist_signup_blocks (cpf_sha256);
CREATE INDEX IF NOT EXISTS idx_psychologist_signup_blocks_crp ON public.psychologist_signup_blocks (crp_key);

ALTER TABLE public.psychologist_signup_blocks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins leem impedimentos" ON public.psychologist_signup_blocks;
CREATE POLICY "Admins leem impedimentos"
  ON public.psychologist_signup_blocks FOR SELECT TO authenticated
  USING (public.is_super_admin());
REVOKE ALL ON public.psychologist_signup_blocks FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.psychologist_signup_blocks FROM authenticated;

-- Chave do CRP: região e número sem zeros à esquerda ("08/09958" → "8/9958";
-- só o número → "/9958"). Mesma regra de _shared/crp.ts → crpKey.
CREATE OR REPLACE FUNCTION public.crp_key(p_crp text)
RETURNS text
LANGUAGE plpgsql IMMUTABLE
SET search_path TO ''
AS $$
DECLARE
  g text[];
  v_region text;
  v_number text;
BEGIN
  SELECT array_agg(m[1]) INTO g FROM regexp_matches(COALESCE(p_crp, ''), '(\d+)', 'g') AS m;
  IF g IS NULL OR array_length(g, 1) = 0 THEN
    RETURN NULL;
  END IF;
  IF array_length(g, 1) = 1 THEN
    v_region := '';
    v_number := g[1];
  ELSE
    v_region := COALESCE(NULLIF(ltrim(g[1], '0'), ''), '');
    v_number := array_to_string(g[2:], '');
  END IF;
  v_number := COALESCE(NULLIF(ltrim(v_number, '0'), ''), '0');
  RETURN v_region || '/' || v_number;
END;
$$;

CREATE OR REPLACE FUNCTION public.cpf_sha256(p_cpf text)
RETURNS text
LANGUAGE sql IMMUTABLE
SET search_path TO ''
AS $$
  SELECT CASE
    WHEN NULLIF(regexp_replace(COALESCE(p_cpf, ''), '\D', '', 'g'), '') IS NULL THEN NULL
    ELSE encode(extensions.digest('veliv-cpf:' || regexp_replace(p_cpf, '\D', '', 'g'), 'sha256'), 'hex')
  END;
$$;

-- CPF ou CRP impedido (recusa por fraude nos últimos 12 meses)?
CREATE OR REPLACE FUNCTION public.psychologist_signup_blocked(p_cpf text, p_crp text)
RETURNS boolean
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.psychologist_signup_blocks b
    WHERE b.blocked_until > now()
      AND (
        (b.cpf_sha256 IS NOT NULL AND b.cpf_sha256 = public.cpf_sha256(p_cpf))
        OR (b.crp_key IS NOT NULL AND b.crp_key = public.crp_key(p_crp))
      )
  );
$$;

REVOKE EXECUTE ON FUNCTION public.psychologist_signup_blocked(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.psychologist_signup_blocked(text, text) TO service_role;

-- Cadastro pelo app: impedido por fraude não entra, e o cadastro que já foi
-- analisado (aprovado ou recusado) não é regravado por aqui. Antes, como a
-- função roda com permissão total, ela pulava a proteção da tabela: o
-- psicólogo aprovado trocava o próprio CRP e o documento. Troca e reenvio
-- agora passam por psychologist-management (action=crp-resubmit).
CREATE OR REPLACE FUNCTION public.create_psychologist_profile(
  p_user_id uuid, p_full_name text, p_email text, p_crp_number text, p_specialization text, p_bio text,
  p_state text, p_city text, p_address text DEFAULT NULL, p_document_url text DEFAULT NULL,
  p_cpf text DEFAULT NULL, p_area_atendimento text DEFAULT NULL, p_phone text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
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
  IF public.psychologist_signup_blocked(p_cpf, p_crp_number) THEN
    RETURN json_build_object('success', false, 'error', 'Não foi possível concluir o cadastro com estes dados. Fale com o suporte.', 'user_id', p_user_id);
  END IF;

  v_result := public.create_psychologist_profile_unchecked(
    p_user_id, p_full_name, p_email, p_crp_number, p_specialization, p_bio, p_state, p_city,
    p_address, p_document_url, p_cpf, p_area_atendimento
  );

  IF (v_result ->> 'success')::boolean AND v_phone IS NOT NULL THEN
    UPDATE public.psychologists SET phone = v_phone WHERE user_id = p_user_id;
  END IF;
  RETURN v_result;
END;
$$;

-- 12. Recusa com tipo -------------------------------------------------------
DROP FUNCTION IF EXISTS public.handle_psychologist_rejection(uuid, uuid, text);
CREATE OR REPLACE FUNCTION public.handle_psychologist_rejection(
  psychologist_id uuid,
  admin_id uuid,
  rejection_reason text DEFAULT NULL,
  rejection_kind text DEFAULT 'corrigivel'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  psych_record RECORD;
  v_decision_id uuid;
BEGIN
  IF rejection_kind NOT IN ('corrigivel', 'fraude') THEN
    RAISE EXCEPTION 'Tipo de recusa inválido';
  END IF;

  SELECT * INTO psych_record FROM public.psychologists WHERE id = psychologist_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Psicólogo não encontrado';
  END IF;

  UPDATE public.psychologists
  SET
    approval_status = 'rejected',
    approved = false,
    reviewed_at = now(),
    reviewed_by = admin_id,
    rejection_reason = handle_psychologist_rejection.rejection_reason,
    rejection_kind = handle_psychologist_rejection.rejection_kind,
    rejected_at = now()
  WHERE id = psychologist_id;

  INSERT INTO public.psychologist_registrations (user_id, status, reviewed_at, reviewed_by, rejection_reason, rejected_at)
  VALUES (psych_record.user_id, 'rejected', now(), admin_id, handle_psychologist_rejection.rejection_reason, now())
  ON CONFLICT (user_id) DO UPDATE
  SET status = 'rejected', reviewed_at = now(), reviewed_by = admin_id,
      rejection_reason = handle_psychologist_rejection.rejection_reason, rejected_at = now();

  UPDATE public.crp_change_requests
  SET resolved_at = now(), resolution = 'recusado'
  WHERE crp_change_requests.psychologist_id = handle_psychologist_rejection.psychologist_id AND resolved_at IS NULL;

  INSERT INTO public.psychologist_decision_records (user_id, psychologist_id, full_name, crp_number, decision, reason, decided_by)
  VALUES (
    psych_record.user_id, psych_record.id, psych_record.full_name, psych_record.crp_number,
    CASE WHEN rejection_kind = 'fraude' THEN 'recusa_fraude' ELSE 'recusa_corrigivel' END,
    left(handle_psychologist_rejection.rejection_reason, 2000), admin_id
  )
  RETURNING id INTO v_decision_id;

  IF rejection_kind = 'fraude' THEN
    INSERT INTO public.psychologist_signup_blocks (cpf_sha256, crp_key, reason, decision_id, created_by)
    VALUES (
      public.cpf_sha256(psych_record.cpf),
      public.crp_key(psych_record.crp_number),
      left(handle_psychologist_rejection.rejection_reason, 2000),
      v_decision_id,
      admin_id
    );
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_psychologist_rejection(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_psychologist_rejection(uuid, uuid, text, text) TO service_role;

-- 13. Login: a recusa corrigível não some em 3 dias ---------------------------
-- should_show_rejection_message: mostra o motivo (e, se corrigível, o reenvio)
-- enquanto o cadastro existir; should_cleanup não é mais usado pelo app.
CREATE OR REPLACE FUNCTION public.get_psychologist_rejection_status_unchecked(p_user_id uuid)
RETURNS TABLE(is_rejected boolean, rejected_at timestamptz, rejection_reason text, should_show_rejection_message boolean, should_cleanup boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  r RECORD;
BEGIN
  SELECT p.approval_status = 'rejected' AS rejected, p.rejected_at, p.rejection_reason
  INTO r
  FROM public.psychologists p
  WHERE p.user_id = p_user_id;

  IF NOT FOUND OR NOT r.rejected THEN
    RETURN QUERY SELECT false, NULL::timestamptz, NULL::text, false, false;
    RETURN;
  END IF;
  RETURN QUERY SELECT true, r.rejected_at, r.rejection_reason, true, false;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_login_state()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  RETURN jsonb_build_object(
    'is_admin', EXISTS (SELECT 1 FROM public.admin_users au WHERE au.user_id = v_uid AND au.is_active = true),
    'admin_verified', public.is_super_admin(v_uid),
    'admin_mfa_required', public.admin_mfa_required(),
    'profile', (
      SELECT jsonb_build_object('user_type', p.user_type::text, 'full_name', p.full_name)
      FROM public.profiles p WHERE p.user_id = v_uid LIMIT 1
    ),
    'patient', (
      SELECT jsonb_build_object('is_blocked', pt.is_blocked, 'blocked_until', pt.blocked_until, 'blocked_reason', pt.blocked_reason, 'blocked_at', pt.blocked_at)
      FROM public.patients pt WHERE pt.user_id = v_uid LIMIT 1
    ),
    'psychologist', (
      SELECT jsonb_build_object(
        'approved', ps.approved, 'approval_status', ps.approval_status,
        'is_blocked', ps.is_blocked, 'blocked_until', ps.blocked_until, 'blocked_reason', ps.blocked_reason, 'blocked_at', ps.blocked_at,
        'rejection_kind', ps.rejection_kind, 'rejected_at', ps.rejected_at)
      FROM public.psychologists ps WHERE ps.user_id = v_uid LIMIT 1
    ),
    'registration', (
      SELECT jsonb_build_object('status', r.status, 'rejected_at', r.rejected_at, 'rejection_reason', r.rejection_reason)
      FROM public.psychologist_registrations r WHERE r.user_id = v_uid LIMIT 1
    ),
    'rejection', (
      SELECT to_jsonb(x) FROM public.get_psychologist_rejection_status_unchecked(v_uid) x LIMIT 1
    )
  );
END;
$$;

-- Situação do CRP do próprio psicólogo (as colunas de verificação não são
-- legíveis pela tabela).
CREATE OR REPLACE FUNCTION public.get_my_crp_state()
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'crp_number', p.crp_number,
    'approval_status', p.approval_status,
    'crp_access', p.crp_access,
    'crp_status', p.crp_status,
    'crp_situacao', p.crp_situacao,
    'crp_verified_at', p.crp_verified_at,
    'crp_grace_until', p.crp_grace_until,
    'crp_scheduled_grace_until', p.crp_scheduled_grace_until,
    'crp_pending_reason', p.crp_pending_reason,
    'crp_previous_number', p.crp_previous_number,
    'crp_change_requested_at', p.crp_change_requested_at,
    'crp_resubmissions', p.crp_resubmissions,
    'rejection_kind', p.rejection_kind,
    'rejection_reason', p.rejection_reason,
    'rejected_at', p.rejected_at,
    'open_request', EXISTS (
      SELECT 1 FROM public.crp_change_requests r
      WHERE r.psychologist_id = p.id AND r.resolved_at IS NULL
    )
  )
  FROM public.psychologists p
  WHERE p.user_id = auth.uid();
$$;

REVOKE EXECUTE ON FUNCTION public.get_my_crp_state() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_crp_state() TO authenticated;

-- 14. Quem já está aprovado: 7 dias de aviso -----------------------------------
-- Aprovados sem CRP ativo conferido nos últimos 195 dias seguem liberados por
-- 7 dias (aviso no app); depois, suspensos até o admin conferir.
UPDATE public.psychologists
SET crp_grace_until = now() + interval '7 days',
    crp_pending_reason = CASE WHEN crp_status IN ('irregular', 'nao_encontrado') THEN 'rotina' ELSE 'vencido' END
WHERE approval_status = 'approved'
  AND public.crp_access_for(crp_status, crp_verified_at, NULL, NULL, now()) <> 'liberado';

INSERT INTO public.notifications (patient_id, title, message, status, push, link)
SELECT user_id,
  'Confira seu CRP em até 7 dias',
  'Precisamos conferir seu CRP no CFP. Se ele não estiver ativo até ' || public.format_br_datetime(crp_grace_until)
    || ', SOS e consultas ficam suspensos. Se mudou de região ou regularizou, reenvie pelo app.',
  'unread', true, '/psicologo/crp'
FROM public.psychologists
WHERE approval_status = 'approved' AND crp_grace_until IS NOT NULL;

-- Recalcula todos (o gatilho preenche crp_access).
UPDATE public.psychologists SET updated_at = updated_at;
