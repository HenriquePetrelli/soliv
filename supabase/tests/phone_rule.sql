-- Teste da regra do telefone no banco (migration 20261130230000_telefone_mesma_regra.sql).
-- É a mesma regra de supabase/functions/_shared/phone.ts.
--   supabase start
--   psql "$(supabase status -o env | grep DB_URL | cut -d= -f2- | tr -d '"')" -f supabase/tests/phone_rule.sql
-- Tudo roda numa transação desfeita no final; qualquer falha interrompe com
-- "FALHOU: ...".

\set ON_ERROR_STOP on
BEGIN;

CREATE FUNCTION pg_temp.check(ok boolean, msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT ok THEN RAISE EXCEPTION 'FALHOU: %', msg; END IF;
  RAISE NOTICE 'ok: %', msg;
END $$;

CREATE FUNCTION pg_temp.rejects(q text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE q;
  RETURN false;
EXCEPTION WHEN raise_exception THEN
  RETURN SQLERRM = 'Digite um telefone válido com DDD.';
END $$;

-- 1. A regra
SELECT pg_temp.check(public.is_valid_br_phone('11987654321'), 'celular com 9 vale');
SELECT pg_temp.check(public.is_valid_br_phone('1133334444'), 'fixo com 8 dígitos vale');
SELECT pg_temp.check(NOT public.is_valid_br_phone('11887654321'), 'celular sem o 9 não vale');
SELECT pg_temp.check(NOT public.is_valid_br_phone('0133334444'), 'DDD com zero não vale');
SELECT pg_temp.check(NOT public.is_valid_br_phone('113333444'), 'curto demais não vale');
SELECT pg_temp.check(NOT public.is_valid_br_phone('119876543210'), 'longo demais não vale');
SELECT pg_temp.check(NOT public.is_valid_br_phone(NULL), 'vazio não vale');

-- 2. O gatilho das tabelas patients e psychologists
SELECT pg_temp.check(
  EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'patients_normalize_phone')
  AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'psychologists_normalize_phone'),
  'gatilho nas duas tabelas');

CREATE TEMP TABLE phone_t (id int PRIMARY KEY, city text, phone text);
INSERT INTO phone_t VALUES (1, 'A', '11987654321'), (2, 'B', '123');
CREATE TRIGGER phone_t_normalize BEFORE INSERT OR UPDATE OF phone ON phone_t
  FOR EACH ROW EXECUTE FUNCTION public.normalize_phone_column();

UPDATE phone_t SET phone = '(21) 3333-4444' WHERE id = 1;
SELECT pg_temp.check((SELECT phone FROM phone_t WHERE id = 1) = '2133334444', 'salva só dígitos');
UPDATE phone_t SET phone = '' WHERE id = 1;
SELECT pg_temp.check((SELECT phone FROM phone_t WHERE id = 1) IS NULL, 'vazio vira NULL');
SELECT pg_temp.check(pg_temp.rejects($q$UPDATE phone_t SET phone = '11 9999' WHERE id = 1$q$), 'telefone novo inválido é recusado');
SELECT pg_temp.check(pg_temp.rejects($q$INSERT INTO phone_t VALUES (3, 'C', '11887654321')$q$), 'cadastro com celular sem 9 é recusado');
UPDATE phone_t SET city = 'X', phone = '123' WHERE id = 2;
SELECT pg_temp.check((SELECT city FROM phone_t WHERE id = 2) = 'X', 'telefone antigo fora da regra não trava a edição de outros campos');

ROLLBACK;
