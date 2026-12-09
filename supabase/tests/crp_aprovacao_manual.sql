-- Aprovação do psicólogo e confirmação manual do CRP
-- (migration 20261208220000_crp_confirmacao_manual.sql).
-- Rodar num banco com o schema aplicado; cada bloco levanta exceção se falhar.

-- 1. Só a service role executa aprovar/recusar.
DO $$ BEGIN
  IF has_function_privilege('authenticated', 'public.handle_psychologist_approval(uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FALHOU: authenticated ainda executa handle_psychologist_approval'; END IF;
  IF has_function_privilege('anon', 'public.handle_psychologist_approval(uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FALHOU: anon executa handle_psychologist_approval'; END IF;
  IF NOT has_function_privilege('service_role', 'public.handle_psychologist_approval(uuid,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FALHOU: service_role sem EXECUTE em handle_psychologist_approval'; END IF;
  IF has_function_privilege('authenticated', 'public.handle_psychologist_rejection(uuid,uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FALHOU: authenticated ainda executa handle_psychologist_rejection'; END IF;
  IF NOT has_function_privilege('service_role', 'public.handle_psychologist_rejection(uuid,uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'FALHOU: service_role sem EXECUTE em handle_psychologist_rejection'; END IF;
  RAISE NOTICE 'ok 1/5 permissões';
END $$;

-- 2..4. A aprovação exige CRP ativo e conferido nos últimos 30 dias.
DO $$
DECLARE pid uuid := gen_random_uuid(); uid uuid := gen_random_uuid(); ok boolean;
BEGIN
  INSERT INTO auth.users(id) VALUES (uid);
  INSERT INTO public.psychologists(id, user_id, full_name, crp_number) VALUES (pid, uid, 'Teste', '08/09958');

  ok := false;
  BEGIN PERFORM public.handle_psychologist_approval(pid, uid); EXCEPTION WHEN others THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FALHOU: aprovou sem CRP verificado'; END IF;
  RAISE NOTICE 'ok 2/5 sem verificação não aprova';

  UPDATE public.psychologists SET crp_status = 'ativo', crp_verified_at = now() - interval '31 days' WHERE id = pid;
  ok := false;
  BEGIN PERFORM public.handle_psychologist_approval(pid, uid); EXCEPTION WHEN others THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FALHOU: aprovou com verificação de 31 dias'; END IF;
  RAISE NOTICE 'ok 3/5 verificação vencida não aprova';

  UPDATE public.psychologists SET crp_status = 'ativo', crp_verified_at = now() WHERE id = pid;
  PERFORM public.handle_psychologist_approval(pid, uid);
  IF (SELECT approval_status FROM public.psychologists WHERE id = pid) <> 'approved' THEN
    RAISE EXCEPTION 'FALHOU: não aprovou com CRP ativo e recente'; END IF;
  RAISE NOTICE 'ok 4/5 CRP ativo recente aprova';
END $$;

-- 5. Confirmação manual exige justificativa; leitura pelo atalho não.
DO $$
DECLARE pid uuid := (SELECT id FROM public.psychologists LIMIT 1); ok boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.crp_verifications(psychologist_id, crp_number, status, context, method, notes)
    VALUES (pid, '08/09958', 'ativo', 'aprovacao', 'manual', '  curto  ');
  EXCEPTION WHEN check_violation THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FALHOU: manual aceitou justificativa curta'; END IF;

  INSERT INTO public.crp_verifications(psychologist_id, crp_number, status, context, method, notes)
  VALUES (pid, '08/09958', 'ativo', 'aprovacao', 'manual', 'Busca por nome no CFP, 08ª Região, ATIVO');
  INSERT INTO public.crp_verifications(psychologist_id, crp_number, status, context)
  VALUES (pid, '08/09958', 'ativo', 'rotina');
  IF (SELECT method FROM public.crp_verifications WHERE notes IS NULL LIMIT 1) <> 'atalho' THEN
    RAISE EXCEPTION 'FALHOU: método padrão não é atalho'; END IF;
  RAISE NOTICE 'ok 5/5 justificativa obrigatória no manual';
END $$;
