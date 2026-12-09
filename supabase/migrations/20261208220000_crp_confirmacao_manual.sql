-- Confirmação manual do CRP e fechamento da aprovação direta por RPC.
--
-- 1. O admin pode confirmar o CRP como ATIVO sem o atalho do navegador
--    (conferiu o CFP por conta própria). Fica registrado como "manual", com a
--    justificativa obrigatória, para a auditoria distinguir das leituras
--    automáticas da tabela do CFP.
--
-- 2. handle_psychologist_approval / handle_psychologist_rejection são
--    SECURITY DEFINER, não conferem quem chama e nunca tiveram o EXECUTE
--    revogado: qualquer conta logada podia chamar
--    supabase.rpc('handle_psychologist_approval', { psychologist_id, admin_id })
--    e aprovar o próprio cadastro (ou recusar o de outra pessoa), sem passar
--    pela função psychologist-management nem pela exigência do CRP ativo.
--    Agora só a service role executa, e a própria aprovação exige o CRP
--    ATIVO numa consulta dos últimos 30 dias (mesma regra de
--    _shared/crp.ts → CRP_APPROVAL_MAX_AGE_DAYS).

-- 1. Como a consulta foi feita.
ALTER TABLE public.crp_verifications
  ADD COLUMN IF NOT EXISTS method text NOT NULL DEFAULT 'atalho';

ALTER TABLE public.crp_verifications DROP CONSTRAINT IF EXISTS crp_verifications_method_check;
ALTER TABLE public.crp_verifications
  ADD CONSTRAINT crp_verifications_method_check
  CHECK (method IN ('atalho', 'manual'));

-- Confirmação manual sempre com justificativa.
ALTER TABLE public.crp_verifications DROP CONSTRAINT IF EXISTS crp_verifications_manual_notes_check;
ALTER TABLE public.crp_verifications
  ADD CONSTRAINT crp_verifications_manual_notes_check
  CHECK (method <> 'manual' OR length(btrim(coalesce(notes, ''))) >= 10);

COMMENT ON COLUMN public.crp_verifications.method IS
  'atalho = linha lida da tabela do CFP pelo atalho do navegador; manual = admin confirmou por conta própria, com justificativa em notes.';

-- 2. Aprovação: só service role, e só com CRP ativo e recente.
CREATE OR REPLACE FUNCTION public.handle_psychologist_approval(
  psychologist_id uuid,
  admin_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  psych_record RECORD;
BEGIN
  SELECT * INTO psych_record
  FROM public.psychologists
  WHERE id = psychologist_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Psicólogo não encontrado';
  END IF;

  IF psych_record.crp_status IS DISTINCT FROM 'ativo'
     OR psych_record.crp_verified_at IS NULL
     OR psych_record.crp_verified_at < now() - interval '30 days' THEN
    RAISE EXCEPTION 'CRP sem verificação ativa no CFP nos últimos 30 dias';
  END IF;

  UPDATE public.psychologists
  SET
    approval_status = 'approved',
    approved = true,
    reviewed_at = now(),
    reviewed_by = admin_id
  WHERE id = psychologist_id;

  INSERT INTO public.psychologist_registrations (
    user_id,
    status,
    reviewed_at,
    reviewed_by
  ) VALUES (
    psych_record.user_id,
    'approved',
    now(),
    admin_id
  ) ON CONFLICT (user_id) DO UPDATE
  SET
    status = 'approved',
    reviewed_at = now(),
    reviewed_by = admin_id;

  INSERT INTO public.profiles (
    user_id,
    user_type,
    full_name,
    crp
  ) VALUES (
    psych_record.user_id,
    'psychologist',
    psych_record.full_name,
    psych_record.crp_number
  ) ON CONFLICT (user_id) DO UPDATE
  SET
    user_type = 'psychologist',
    full_name = psych_record.full_name,
    crp = psych_record.crp_number;

  UPDATE auth.users
  SET raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb) ||
    jsonb_build_object(
      'account_type', 'psychologist',
      'account_status', 'approved',
      'full_name', psych_record.full_name,
      'crp', psych_record.crp_number
    )
  WHERE id = psych_record.user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_psychologist_approval(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_psychologist_approval(uuid, uuid) TO service_role;

DO $$
BEGIN
  IF to_regprocedure('public.handle_psychologist_rejection(uuid, uuid, text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.handle_psychologist_rejection(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.handle_psychologist_rejection(uuid, uuid, text) TO service_role;
  END IF;
END;
$$;
