-- Relatar problema no SOS (report_sos_problem).
-- Rodar num banco com o schema aplicado; não grava nada (termina em ROLLBACK).
-- Cada conferência levanta exceção se falhar.
BEGIN;
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('a1000000-0000-4000-8000-000000000001', 'rel-pac@teste.invalid', '{"user_type":"patient","full_name":"Paciente Teste","cpf":"11122233396"}'),
  ('a1000000-0000-4000-8000-000000000002', 'rel-psi@teste.invalid', '{"user_type":"psychologist","full_name":"Psi Teste"}'),
  ('a1000000-0000-4000-8000-000000000003', 'rel-outro@teste.invalid', '{"user_type":"patient","full_name":"Estranho"}');
INSERT INTO public.psychologists (user_id, full_name, email, crp_number, cpf, approved, approval_status, crp_status, crp_verified_at) VALUES
  ('a1000000-0000-4000-8000-000000000002', 'Psi Teste', 'rel-psi@teste.invalid', '99/900011', '11144477735', true, 'approved', 'ativo', now());
DELETE FROM public.subscribers WHERE user_id = 'a1000000-0000-4000-8000-000000000001';
INSERT INTO public.subscribers (user_id, email, sos_used_this_month, sos_last_used)
  VALUES ('a1000000-0000-4000-8000-000000000001', 'rel-pac@teste.invalid', true, now());

-- Dados prontos, sem passar pelo fluxo da chamada.
SET LOCAL session_replication_role = replica;
INSERT INTO public.extra_credits (id, user_id, kind, amount_cents, price_tier, status, consumed_at, origin, granted_for) VALUES
  ('e1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'sos', 0, 'plan', 'consumed', now(), 'audit', gen_random_uuid());
INSERT INTO public.emergency_requests (id, patient_id, accepted_by, status, started_at, ended_at, end_reason, extra_credit_id) VALUES
  ('b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'completed', now() - interval '1 second', now(), 'completed_by_psychologist', NULL),
  ('b1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'completed', now() - interval '49 hours', now() - interval '48 hours', 'completed_by_psychologist', NULL),
  ('b1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'in_progress', now() - interval '1 minute', NULL, NULL, NULL),
  ('b1000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'completed', now() - interval '1 hour', now(), 'completed_by_psychologist', NULL),
  ('b1000000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'completed', now() - interval '1 hour', now(), 'completed_by_psychologist', 'e1000000-0000-4000-8000-000000000001'),
  ('b1000000-0000-4000-8000-000000000006', 'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'completed', now() - interval '1 hour', now(), 'connection_failure', NULL),
  ('b1000000-0000-4000-8000-000000000007', 'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'completed', now() - interval '1 hour', now(), 'connection_failure', NULL);
-- 1 a 5 e 7 conversaram mais de 5 min; o 6 caiu com 1 min (já devolvido ao encerrar).
INSERT INTO public.webrtc_sessions (id, patient_id, psychologist_id, emergency_request_id, status, connected_at, media_tracked, media_seconds)
SELECT gen_random_uuid(), patient_id, accepted_by, id, 'completed', now(), true, CASE WHEN id = 'b1000000-0000-4000-8000-000000000006' THEN 60 ELSE 900 END
FROM public.emergency_requests WHERE patient_id = 'a1000000-0000-4000-8000-000000000001';
INSERT INTO public.payout_items (source_type, source_id, psychologist_user_id, amount, occurred_at, paid_at) VALUES
  ('sos', 'b1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 40, now(), NULL),
  ('sos', 'b1000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000002', 40, now(), now());
SET LOCAL session_replication_role = origin;

CREATE FUNCTION pg_temp.tenta(p_id uuid, p_sql text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE r text;
BEGIN
  PERFORM set_config('request.jwt.claims', jsonb_build_object('sub', p_id, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  BEGIN
    SET LOCAL ROLE authenticated;
    EXECUTE p_sql INTO r;
  EXCEPTION WHEN others THEN r := SQLSTATE || ' ' || SQLERRM;
  END;
  RESET ROLE;
  RETURN COALESCE(r, 'nulo');
END $$;
CREATE FUNCTION pg_temp.relata(p_id uuid, n int) RETURNS text LANGUAGE sql AS $$
  SELECT pg_temp.tenta(p_id, format('SELECT public.report_sos_problem(%L, %L)', 'b1000000-0000-4000-8000-00000000000' || n, 'caiu'));
$$;
CREATE FUNCTION pg_temp.confere(p_nome text, p_ok boolean, p_veio text DEFAULT '') RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_ok IS NOT TRUE THEN RAISE EXCEPTION 'FALHOU: % (veio %)', p_nome, p_veio; END IF;
  RAISE NOTICE 'ok %', p_nome;
END $$;

DO $$
DECLARE
  pac uuid := 'a1000000-0000-4000-8000-000000000001';
  psi uuid := 'a1000000-0000-4000-8000-000000000002';
  est uuid := 'a1000000-0000-4000-8000-000000000003';
  sos1 uuid := 'b1000000-0000-4000-8000-000000000001';
  r text;
BEGIN
  r := pg_temp.relata(est, 1); PERFORM pg_temp.confere('quem não participou não relata', r LIKE '42501%', r);
  PERFORM pg_temp.confere('visitante sem login não chama a função', NOT has_function_privilege('anon', 'public.report_sos_problem(uuid,text)', 'EXECUTE'));
  r := pg_temp.relata(pac, 2); PERFORM pg_temp.confere('depois de 48h é recusado', r LIKE 'P0001%48h%', r);
  r := pg_temp.relata(pac, 3); PERFORM pg_temp.confere('SOS em andamento é recusado', r LIKE 'P0001%', r);

  r := pg_temp.relata(pac, 1); PERFORM pg_temp.confere('paciente relata', r LIKE '%"refunded": false%', r);
  PERFORM pg_temp.confere('psicólogo é avisado', EXISTS (SELECT 1 FROM public.notifications WHERE patient_id = psi AND title = 'Problema no SOS'));
  PERFORM pg_temp.confere('só o relato não devolve nada', (SELECT voided_at IS NULL FROM public.emergency_requests WHERE id = sos1)
    AND (SELECT sos_used_this_month FROM public.subscribers WHERE user_id = pac));
  r := pg_temp.tenta(psi, 'SELECT count(*) FROM public.appointment_problem_reports'); PERFORM pg_temp.confere('psicólogo lê o relato', r = '1', r);
  r := pg_temp.tenta(est, 'SELECT count(*) FROM public.appointment_problem_reports'); PERFORM pg_temp.confere('estranho não lê o relato', r = '0', r);

  r := pg_temp.relata(psi, 1); PERFORM pg_temp.confere('psicólogo confirma', r LIKE '%"refunded": true%', r);
  PERFORM pg_temp.confere('SOS anulado, status igual', (SELECT voided_at IS NOT NULL AND status = 'completed' FROM public.emergency_requests WHERE id = sos1));
  PERFORM pg_temp.confere('saiu do repasse', NOT EXISTS (SELECT 1 FROM public.payout_items WHERE source_id = sos1));
  PERFORM pg_temp.confere('SOS do mês voltou', (SELECT NOT sos_used_this_month FROM public.subscribers WHERE user_id = pac));
  PERFORM pg_temp.confere('paciente é avisado', EXISTS (SELECT 1 FROM public.notifications WHERE patient_id = pac AND title = 'SOS interrompido'));
  r := pg_temp.relata(psi, 1); PERFORM pg_temp.confere('não devolve duas vezes', r LIKE 'P0001%', r);

  r := pg_temp.relata(psi, 4); PERFORM pg_temp.confere('já pago é recusado', r LIKE 'P0001%repasse%', r);
  r := pg_temp.relata(psi, 5); PERFORM pg_temp.confere('avulso confirma', r LIKE '%"refunded": true%', r);
  PERFORM pg_temp.confere('SOS avulso voltou', (SELECT status = 'available' FROM public.extra_credits WHERE id = 'e1000000-0000-4000-8000-000000000001'));
  r := pg_temp.relata(psi, 6); PERFORM pg_temp.confere('queda rápida confirma', r LIKE '%"refunded": true%', r);
  PERFORM pg_temp.confere('o que já voltou não volta de novo', NOT EXISTS (SELECT 1 FROM public.extra_credits WHERE granted_for = 'b1000000-0000-4000-8000-000000000006'));
  PERFORM pg_temp.confere('queda depois de 5 min não conta como já devolvida', public.care_void_plan('sos', 'b1000000-0000-4000-8000-000000000007') ->> 'restore' = 'courtesy_credit');
  r := pg_temp.relata(psi, 7);
  PERFORM pg_temp.confere('sem SOS do mês a devolver, ganha crédito', EXISTS (SELECT 1 FROM public.extra_credits WHERE user_id = pac AND origin = 'audit' AND granted_for = 'b1000000-0000-4000-8000-000000000007'), r);
END $$;
ROLLBACK;
