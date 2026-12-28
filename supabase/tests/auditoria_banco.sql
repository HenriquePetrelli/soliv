-- Regressão da auditoria do banco de 2026-12-28 (regras do SOS, conferência de
-- participante, cadastro do psicólogo, e-mail, limites e permissões).
-- Rodar num banco com o schema aplicado; não grava nada (termina em ROLLBACK).
-- Cada bloco levanta exceção se falhar.
BEGIN;

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('a0000000-0000-4000-8000-000000000001', 'aud-paciente@teste.invalid', '{"user_type":"patient","full_name":"Paciente Teste","cpf":"11122233396"}'),
  ('a0000000-0000-4000-8000-000000000002', 'aud-psi@teste.invalid', '{"user_type":"psychologist","full_name":"Psi Teste"}'),
  ('a0000000-0000-4000-8000-000000000003', 'aud-psi2@teste.invalid', '{"user_type":"psychologist","full_name":"Psi Dois"}'),
  ('a0000000-0000-4000-8000-000000000004', 'aud-estranho@teste.invalid', '{"user_type":"patient","full_name":"Estranho"}');

INSERT INTO public.psychologists (user_id, full_name, email, crp_number, cpf, approved, approval_status, crp_status, crp_verified_at) VALUES
  ('a0000000-0000-4000-8000-000000000002', 'Psi Teste', 'aud-psi@teste.invalid', '99/900001', '11144477735', true, 'approved', 'ativo', now());
INSERT INTO public.psychologists (user_id, full_name, email, crp_number, cpf) VALUES
  ('a0000000-0000-4000-8000-000000000003', 'Psi Dois', 'aud-psi2@teste.invalid', '99/900002', '52998224725');

INSERT INTO public.emergency_requests (id, patient_id, status) VALUES
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'pending');
-- Consulta de um psicólogo que excluiu a conta.
INSERT INTO public.appointments (id, patient_id, psychologist_id, scheduled_at, status, appointment_type) VALUES
  ('c0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', NULL, now() - interval '1 hour', 'completed', 'regular'),
  ('c0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', NULL, now() + interval '3 days', 'scheduled', 'regular'),
  ('c0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001', NULL, now() + interval '5 minutes', 'scheduled', 'regular');

CREATE FUNCTION pg_temp.entrar(p_id uuid) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', jsonb_build_object(
    'sub', p_id, 'role', 'authenticated', 'aal', 'aal1',
    'email', (SELECT email FROM auth.users WHERE id = p_id))::text, true);
$$;
-- Roda um comando como a pessoa logada; devolve o código do erro ou 'ok:<linhas>'.
CREATE FUNCTION pg_temp.tenta(p_id uuid, p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE n integer; r text;
BEGIN
  PERFORM pg_temp.entrar(p_id);
  BEGIN
    SET LOCAL ROLE authenticated;
    EXECUTE p_sql;
    GET DIAGNOSTICS n = ROW_COUNT;
    r := 'ok:' || n;
  EXCEPTION WHEN others THEN
    r := SQLSTATE;
  END;
  RESET ROLE;
  RETURN r;
END $$;
CREATE FUNCTION pg_temp.confere(p_nome text, p_ok boolean, p_veio text DEFAULT '') RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: % (veio %)', p_nome, p_veio; END IF;
  RAISE NOTICE 'ok %', p_nome;
END $$;

DO $$
DECLARE
  pac uuid := 'a0000000-0000-4000-8000-000000000001';
  psi uuid := 'a0000000-0000-4000-8000-000000000002';
  psi2 uuid := 'a0000000-0000-4000-8000-000000000003';
  est uuid := 'a0000000-0000-4000-8000-000000000004';
  sos text := '''b0000000-0000-4000-8000-000000000001''';
  r text;
BEGIN
  PERFORM pg_temp.confere('psicólogo do teste está apto', public.psychologist_can_attend(psi));

  -- 1. SOS livre na fila: o psicólogo vê, mas não cancela, não edita e não aceita direto.
  r := pg_temp.tenta(psi, 'SELECT 1 FROM public.emergency_requests WHERE id = ' || sos);
  PERFORM pg_temp.confere('psicólogo vê a fila', r = 'ok:1', r);
  r := pg_temp.tenta(psi, 'UPDATE public.emergency_requests SET status = ''cancelled'' WHERE id = ' || sos);
  PERFORM pg_temp.confere('psicólogo não cancela SOS que não aceitou', r <> 'ok:1', r);
  r := pg_temp.tenta(psi, 'UPDATE public.emergency_requests SET expires_at = now() WHERE id = ' || sos);
  PERFORM pg_temp.confere('psicólogo não edita SOS que não aceitou', r <> 'ok:1', r);
  r := pg_temp.tenta(psi, 'UPDATE public.emergency_requests SET status = ''accepted'', accepted_by = auth.uid() WHERE id = ' || sos);
  PERFORM pg_temp.confere('aceitar só pela edge function', r <> 'ok:1', r);
  PERFORM pg_temp.confere('SOS segue pendente', (SELECT status = 'pending' FROM public.emergency_requests WHERE id = 'b0000000-0000-4000-8000-000000000001'));

  -- Fluxo normal: aceite pelo servidor, início e fim pelo app.
  UPDATE public.emergency_requests SET status = 'accepted', accepted_by = psi, accepted_at = now()
    WHERE id = 'b0000000-0000-4000-8000-000000000001';
  r := pg_temp.tenta(pac, 'UPDATE public.emergency_requests SET status = ''in_progress'', started_at = now() WHERE id = ' || sos);
  PERFORM pg_temp.confere('paciente inicia a chamada', r = 'ok:1', r);
  r := pg_temp.tenta(psi, 'UPDATE public.emergency_requests SET ended_by = ''' || pac || ''' WHERE id = ' || sos);
  PERFORM pg_temp.confere('ninguém encerra em nome de outro', r = '42501', r);
  r := pg_temp.tenta(psi, 'UPDATE public.emergency_requests SET patient_details = ''{"a":1}''::jsonb WHERE id = ' || sos);
  PERFORM pg_temp.confere('dados do servidor travados no SOS', r = '42501', r);
  r := pg_temp.tenta(psi, 'UPDATE public.emergency_requests SET status = ''completed'', ended_at = now(), ended_by = auth.uid(), ended_by_type = ''psychologist'', end_reason = ''completed'', duration = 10, crisis_resolved = true, end_notes = ''ok'' WHERE id = ' || sos);
  PERFORM pg_temp.confere('psicólogo encerra o próprio atendimento', r = 'ok:1', r);

  -- O paciente cancela o próprio pedido ainda na fila (mesmos campos do app).
  INSERT INTO public.emergency_requests (id, patient_id, status) VALUES ('b0000000-0000-4000-8000-000000000002', est, 'pending');
  r := pg_temp.tenta(est, 'UPDATE public.emergency_requests SET status = ''cancelled'', ended_at = now(), ended_by = auth.uid(), ended_by_type = ''patient'', end_reason = ''cancelled_by_patient'' WHERE id = ''b0000000-0000-4000-8000-000000000002'' AND status = ''pending''');
  PERFORM pg_temp.confere('paciente cancela o próprio pedido', r = 'ok:1', r);

  -- 2. Consulta sem psicólogo: quem não participa não passa.
  r := pg_temp.tenta(est, 'SELECT public.report_consultation_problem(''c0000000-0000-4000-8000-000000000001'', null)');
  PERFORM pg_temp.confere('estranho não relata problema', r = '42501', r);
  r := pg_temp.tenta(est, 'SELECT public.cancel_appointment(''c0000000-0000-4000-8000-000000000002'', null)');
  PERFORM pg_temp.confere('estranho não cancela consulta', r = '42501', r);
  r := pg_temp.tenta(est, 'SELECT public.get_or_create_appointment_webrtc_session(''c0000000-0000-4000-8000-000000000003'')');
  PERFORM pg_temp.confere('estranho não abre a sala', r = 'P0001', r);
  r := pg_temp.tenta(est, 'SELECT public.notify_consultation_waiting(''c0000000-0000-4000-8000-000000000003'')');
  PERFORM pg_temp.confere('estranho não manda aviso', r = '42501', r);
  PERFORM pg_temp.confere('nada mudou nas consultas', (SELECT count(*) = 0 FROM public.appointments WHERE id::text LIKE 'c0000000-%' AND status = 'cancelled'));
  r := pg_temp.tenta(pac, 'SELECT public.cancel_appointment(''c0000000-0000-4000-8000-000000000002'', null)');
  PERFORM pg_temp.confere('paciente cancela a própria consulta', r = 'ok:1', r);
  r := pg_temp.tenta(pac, 'SELECT public.report_consultation_problem(''c0000000-0000-4000-8000-000000000001'', null)');
  PERFORM pg_temp.confere('paciente relata problema', r = 'ok:1', r);

  -- 3. Cadastro de psicólogo e dados travados.
  r := pg_temp.tenta(est, 'INSERT INTO public.psychologists (user_id, full_name, email, crp_number) VALUES (auth.uid(), ''X'', ''x@x.invalid'', ''99/900003'')');
  PERFORM pg_temp.confere('sem cadastro direto de psicólogo', r = '42501', r);
  r := pg_temp.tenta(est, 'INSERT INTO public.psychologist_registrations (user_id) VALUES (auth.uid())');
  PERFORM pg_temp.confere('sem inscrição direta', r = '42501', r);
  r := pg_temp.tenta(psi2, 'UPDATE public.psychologists SET crp_number = ''99/999999'', cpf = ''1'', email = ''outro@teste.invalid'', bio = ''nova'' WHERE user_id = auth.uid()');
  PERFORM pg_temp.confere('psicólogo pendente não troca CRP, CPF nem e-mail, mas edita a bio',
    (SELECT crp_number = '99/900002' AND cpf = '52998224725' AND email = 'aud-psi2@teste.invalid' AND bio = 'nova' FROM public.psychologists WHERE user_id = psi2), r);
  r := pg_temp.tenta(pac, 'UPDATE public.patients SET email = ''outro@teste.invalid'', city = ''Santos'' WHERE user_id = auth.uid()');
  PERFORM pg_temp.confere('paciente não troca o e-mail da ficha, mas edita a cidade',
    (SELECT email = 'aud-paciente@teste.invalid' AND city = 'Santos' FROM public.patients WHERE user_id = pac), r);
  UPDATE auth.users SET email = 'aud-novo@teste.invalid' WHERE id = pac;
  PERFORM pg_temp.confere('e-mail trocado no login chega à ficha',
    (SELECT email = 'aud-novo@teste.invalid' FROM public.patients WHERE user_id = pac));

  -- 4. Limites.
  r := pg_temp.tenta(pac, 'INSERT INTO public.support_tickets (user_id, email, description) VALUES (auth.uid(), ''a@a.invalid'', repeat(''x'', 5001))');
  PERFORM pg_temp.confere('chamado de suporte grande demais', r = '23514', r);
  FOR i IN 1..5 LOOP
    r := pg_temp.tenta(pac, 'INSERT INTO public.support_tickets (user_id, email, description) VALUES (auth.uid(), ''a@a.invalid'', ''oi'')');
    PERFORM pg_temp.confere('chamado ' || i, r = 'ok:1', r);
  END LOOP;
  r := pg_temp.tenta(pac, 'INSERT INTO public.support_tickets (user_id, email, description) VALUES (auth.uid(), ''a@a.invalid'', ''oi'')');
  PERFORM pg_temp.confere('sexto chamado na mesma hora é recusado', r = 'P0001', r);
  r := pg_temp.tenta(pac, 'INSERT INTO public.fcm_tokens (user_id, token) VALUES (auth.uid(), ''abc'')');
  PERFORM pg_temp.confere('aparelho só por register_push_token', r = '42501', r);
  r := pg_temp.tenta(pac, 'SELECT public.register_push_token(repeat(''t'', 40))');
  PERFORM pg_temp.confere('register_push_token funciona', r = 'ok:1', r);

  -- 5. Presença do psicólogo segue funcionando com uma política só.
  r := pg_temp.tenta(psi, 'INSERT INTO public.psychologist_presence (psychologist_id, last_online) VALUES (auth.uid(), now())');
  PERFORM pg_temp.confere('psicólogo fica online', r = 'ok:1', r);
  r := pg_temp.tenta(psi, 'UPDATE public.psychologist_presence SET last_online = now() WHERE psychologist_id = auth.uid()');
  PERFORM pg_temp.confere('sinal de presença', r = 'ok:1', r);
  r := pg_temp.tenta(psi, 'INSERT INTO public.psychologist_presence (psychologist_id, last_online) VALUES (''' || est || ''', now())');
  PERFORM pg_temp.confere('presença só em nome próprio', r = '42501', r);
  r := pg_temp.tenta(psi, 'DELETE FROM public.psychologist_presence WHERE psychologist_id = auth.uid()');
  PERFORM pg_temp.confere('psicólogo fica offline', r = 'ok:1', r);
END $$;

-- 6. Permissões.
DO $$
DECLARE v text;
BEGIN
  SELECT string_agg(c.relname, ', ') INTO v FROM pg_class c
  WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
    AND (has_table_privilege('authenticated', c.oid, 'TRUNCATE') OR has_table_privilege('anon', c.oid, 'TRUNCATE'));
  PERFORM pg_temp.confere('ninguém do app esvazia tabela', v IS NULL, v);
  SELECT string_agg(p.oid::regprocedure::text, ', ') INTO v FROM pg_proc p
  WHERE p.pronamespace = 'public'::regnamespace AND has_function_privilege('anon', p.oid, 'EXECUTE')
    AND p.proname NOT IN ('check_organization_code', 'check_signup_invite_code', 'signup_invite_required',
                          'login_lock_status', 'login_register_failure', 'admin_mfa_required');
  PERFORM pg_temp.confere('visitante só chama as funções do cadastro e do login', v IS NULL, v);
  PERFORM pg_temp.confere('rotinas sem segredo escrito no comando',
    NOT EXISTS (SELECT 1 FROM cron.job WHERE command ~ 'x-cron-secret' AND command !~ 'internal_cron_secret'));
END $$;

ROLLBACK;
