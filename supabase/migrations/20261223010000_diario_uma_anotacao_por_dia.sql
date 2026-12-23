-- Diário: 1 anotação por dia (eram 2). Quem já escreveu hoje edita a que existe.
-- O dia conta no horário de Brasília. Anotações antigas não mudam, nem os
-- dias que já têm duas. O gatilho é o mesmo; só a função é trocada.
CREATE OR REPLACE FUNCTION public.enforce_journal_daily_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
DECLARE
  v_day date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF current_user <> 'authenticated' THEN
    RETURN NEW;
  END IF;
  NEW.criado_em := now();
  -- Dois envios ao mesmo tempo não passam do limite.
  PERFORM pg_advisory_xact_lock(hashtextextended('private_journals:' || NEW.user_id::text, 0));
  IF EXISTS (
    SELECT 1 FROM public.private_journals
    WHERE user_id = NEW.user_id
      AND (criado_em AT TIME ZONE 'America/Sao_Paulo')::date = v_day
  ) THEN
    RAISE EXCEPTION 'É permitida apenas uma anotação por dia. Você pode editar a que já foi cadastrada hoje.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
