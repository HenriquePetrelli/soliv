-- Repasse mensal aos psicólogos, no 5º dia útil.
--
-- Regra: os atendimentos de 1º ao último dia do mês (horário de Brasília) são
-- pagos no 5º dia útil do mês seguinte. O que acontece a partir do dia 1º,
-- mesmo antes do 5º dia útil, já é do mês novo e só entra no repasse do mês
-- seguinte. Antes o fechamento era semanal (segundas).
--
-- 1. Calendário: dias úteis (segunda a sexta, fora feriados nacionais e dias
--    sem expediente bancário) e o 5º dia útil do mês. Mesma conta em
--    src/lib/payoutCalendar.ts, usada só para mostrar datas na tela.
-- 2. Fechamento: sync_psychologist_payments passa a levar ao livro só os
--    meses encerrados (até o último dia 1º, 0h em Brasília). Roda no dia 1º.
-- 3. Pagamento pelo Stripe: quem tem a conta de recebimento ativa recebe uma
--    transferência do Stripe no 5º dia útil (função stripe-monthly-payout).
--    Quem não tem continua no Pix confirmado pelo admin, como antes.

-- ---------------------------------------------------------------------------
-- 1. Calendário
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.easter_sunday(p_year integer)
RETURNS date
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public'
AS $function$
DECLARE
  a int := p_year % 19;
  b int := p_year / 100;
  c int := p_year % 100;
  d int := b / 4;
  e int := b % 4;
  f int := (b + 8) / 25;
  g int := (b - f + 1) / 3;
  h int := (19 * a + b - d - g + 15) % 30;
  i int := c / 4;
  k int := c % 4;
  l int := (32 + 2 * e + 2 * i - h - k) % 7;
  m int := (a + 11 * h + 22 * l) / 451;
BEGIN
  RETURN make_date(p_year, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
END;
$function$;

-- Feriados nacionais e dias sem expediente bancário.
CREATE OR REPLACE FUNCTION public.is_bank_holiday(p_date date)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public'
AS $function$
DECLARE
  y int := extract(year FROM p_date)::int;
  easter date := public.easter_sunday(y);
BEGIN
  RETURN p_date IN (
    make_date(y, 1, 1),    -- Confraternização Universal
    easter - 48,           -- Carnaval (segunda)
    easter - 47,           -- Carnaval (terça)
    easter - 2,            -- Sexta-feira Santa
    make_date(y, 4, 21),   -- Tiradentes
    make_date(y, 5, 1),    -- Dia do Trabalho
    easter + 60,           -- Corpus Christi
    make_date(y, 9, 7),    -- Independência
    make_date(y, 10, 12),  -- Nossa Senhora Aparecida
    make_date(y, 11, 2),   -- Finados
    make_date(y, 11, 15),  -- Proclamação da República
    make_date(y, 11, 20),  -- Consciência Negra
    make_date(y, 12, 25)   -- Natal
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.is_business_day(p_date date)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT extract(isodow FROM p_date) < 6 AND NOT public.is_bank_holiday(p_date);
$function$;

-- N-ésimo dia útil do mês de p_month (qualquer dia do mês serve).
CREATE OR REPLACE FUNCTION public.nth_business_day(p_month date, p_n integer DEFAULT 5)
RETURNS date
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT d::date
  FROM generate_series(date_trunc('month', p_month::timestamp), date_trunc('month', p_month::timestamp) + interval '1 month - 1 day', interval '1 day') AS d
  WHERE public.is_business_day(d::date)
  ORDER BY d
  OFFSET greatest(p_n - 1, 0)
  LIMIT 1;
$function$;

CREATE OR REPLACE FUNCTION public.fifth_business_day(p_month date)
RETURNS date
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT public.nth_business_day(p_month, 5);
$function$;

-- Dias em que a rotina paga pelo Stripe: o 5º dia útil e, para o que falhou
-- (ex.: saldo do Stripe ainda não disponível), os 3 dias úteis seguintes.
CREATE OR REPLACE FUNCTION public.is_payout_window(p_date date)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public'
AS $function$
  SELECT public.is_business_day(p_date)
     AND p_date BETWEEN public.nth_business_day(p_date, 5) AND public.nth_business_day(p_date, 8);
$function$;

REVOKE ALL ON FUNCTION public.easter_sunday(integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_bank_holiday(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_business_day(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.nth_business_day(date, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.fifth_business_day(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.is_payout_window(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.easter_sunday(integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_bank_holiday(date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_business_day(date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.nth_business_day(date, integer) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.fifth_business_day(date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_payout_window(date) TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Fechamento mensal
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.sync_psychologist_payments()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  -- Meses encerrados: até o dia 1º do mês atual, 0h em Brasília. O que é do
  -- mês atual (inclusive entre o dia 1º e o 5º dia útil) fica para o próximo
  -- fechamento. O que ficou de fora de fechamentos anteriores também entra.
  v_cutoff timestamptz := (date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')) AT TIME ZONE 'America/Sao_Paulo';
  r record;
BEGIN
  CREATE TEMP TABLE IF NOT EXISTS _new_payout_items (
    source_type text, psychologist_user_id uuid, amount numeric
  ) ON COMMIT DROP;
  TRUNCATE _new_payout_items;

  WITH inserted AS (
    INSERT INTO public.payout_items (source_type, source_id, psychologist_user_id, amount, occurred_at)
    SELECT 'appointment', a.id, a.psychologist_id, 85.00, a.scheduled_at
    FROM public.appointments a
    WHERE a.status = 'completed'
      AND a.appointment_type = 'regular'
      AND a.scheduled_at < v_cutoff
      AND public.appointment_call_connected(a.video_room_id)
    UNION ALL
    SELECT 'sos', e.id, e.accepted_by, 40.00, e.started_at
    FROM public.emergency_requests e
    WHERE e.status = 'completed'
      AND e.accepted_by IS NOT NULL
      AND e.started_at IS NOT NULL
      AND e.started_at < v_cutoff
      AND public.sos_call_payable(e.id)
    ON CONFLICT DO NOTHING
    RETURNING source_type, psychologist_user_id, amount
  )
  INSERT INTO _new_payout_items SELECT * FROM inserted;

  -- Pendente sempre a partir do livro (também corrige diferenças antigas).
  FOR r IN
    SELECT DISTINCT psychologist_user_id FROM public.payout_items WHERE paid_at IS NULL AND NOT backfilled
    UNION
    SELECT p.user_id FROM public.psychologist_payments pp JOIN public.psychologists p ON p.id = pp.psychologist_id
    WHERE COALESCE(pp.total_pending_amount, 0) <> 0
  LOOP
    PERFORM public.recompute_psychologist_pending(r.psychologist_user_id);
  END LOOP;

  FOR r IN
    SELECT p.id AS psychologist_id,
           count(*) FILTER (WHERE n.source_type = 'appointment')::int AS scheduled_count,
           count(*) FILTER (WHERE n.source_type = 'sos')::int AS emergency_count,
           sum(n.amount) FILTER (WHERE n.source_type = 'appointment') AS scheduled_amount,
           sum(n.amount) FILTER (WHERE n.source_type = 'sos') AS emergency_amount,
           sum(n.amount) AS total
    FROM _new_payout_items n
    JOIN public.psychologists p ON p.user_id = n.psychologist_user_id
    GROUP BY p.id
  LOOP
    INSERT INTO public.payment_logs (psychologist_id, admin_id, action, scheduled_count, emergency_count, details)
    VALUES (
      r.psychologist_id,
      '00000000-0000-0000-0000-000000000000',
      'sync_update',
      r.scheduled_count,
      r.emergency_count,
      jsonb_build_object(
        'period_end', v_cutoff,
        'payout_date', public.fifth_business_day((v_cutoff AT TIME ZONE 'America/Sao_Paulo')::date),
        'scheduled_amount', COALESCE(r.scheduled_amount, 0),
        'emergency_amount', COALESCE(r.emergency_amount, 0),
        'total_amount', r.total
      )
    );
  END LOOP;
END;
$function$;
REVOKE ALL ON FUNCTION public.sync_psychologist_payments() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_psychologist_payments() TO service_role;

-- Prévia do mês em andamento para o próprio psicólogo (entra no próximo
-- fechamento). Mesmos critérios do fechamento; só leitura.
CREATE OR REPLACE FUNCTION public.get_my_current_month_payout_preview()
RETURNS TABLE(scheduled_count integer, emergency_count integer, total_amount numeric)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH bounds AS (
    SELECT (date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')) AT TIME ZONE 'America/Sao_Paulo' AS starts
  ),
  items AS (
    SELECT 'appointment'::text AS source_type, 85.00::numeric AS amount
    FROM public.appointments a, bounds b
    WHERE a.psychologist_id = auth.uid()
      AND a.status = 'completed'
      AND a.appointment_type = 'regular'
      AND a.scheduled_at >= b.starts
      AND public.appointment_call_connected(a.video_room_id)
    UNION ALL
    SELECT 'sos', 40.00
    FROM public.emergency_requests e, bounds b
    WHERE e.accepted_by = auth.uid()
      AND e.status = 'completed'
      AND e.started_at >= b.starts
      AND public.sos_call_payable(e.id)
  )
  SELECT count(*) FILTER (WHERE source_type = 'appointment')::int,
         count(*) FILTER (WHERE source_type = 'sos')::int,
         COALESCE(sum(amount), 0)
  FROM items;
$function$;
REVOKE ALL ON FUNCTION public.get_my_current_month_payout_preview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_current_month_payout_preview() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Pagamento pelo Stripe
-- ---------------------------------------------------------------------------
-- Três passos, para nunca pagar duas vezes:
--   reserve_stripe_payout   separa os itens pendentes num registro "em envio"
--                           (stripe_transfer_processing); eles saem do
--                           pendente e o admin não consegue pagá-los por Pix;
--   (a função cria a transferência no Stripe, com transfer_group = id do registro)
--   finalize_stripe_payout  transferência feita: vira payment_confirmed;
--   revert_stripe_payout    o Stripe recusou: os itens voltam ao pendente.
-- Registro que ficou "em envio" (a função caiu no meio) é retomado na próxima
-- execução, procurando a transferência pelo transfer_group antes de criar.

CREATE UNIQUE INDEX IF NOT EXISTS payment_logs_stripe_transfer_unique
  ON public.payment_logs ((details->>'stripe_transfer_id'))
  WHERE details ? 'stripe_transfer_id';

CREATE OR REPLACE FUNCTION public.reserve_stripe_payout(p_psychologist_id uuid, p_stripe_account_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid;
  v_sched integer;
  v_sos integer;
  v_total numeric;
  v_log_id uuid;
BEGIN
  SELECT user_id INTO v_user_id FROM public.psychologists WHERE id = p_psychologist_id;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Psicólogo não encontrado' USING ERRCODE = 'P0002';
  END IF;

  -- Mesma trava da confirmação manual: um pagamento de cada vez por psicólogo.
  PERFORM 1 FROM public.psychologist_payments WHERE psychologist_id = p_psychologist_id FOR UPDATE;
  PERFORM public.recompute_psychologist_pending(v_user_id);

  SELECT count(*) FILTER (WHERE source_type = 'appointment')::int,
         count(*) FILTER (WHERE source_type = 'sos')::int,
         COALESCE(sum(amount), 0)
    INTO v_sched, v_sos, v_total
  FROM public.payout_items
  WHERE psychologist_user_id = v_user_id AND paid_at IS NULL AND NOT backfilled;

  IF v_total <= 0 THEN
    RETURN NULL;
  END IF;

  INSERT INTO public.payment_logs (psychologist_id, admin_id, action, amount_paid, scheduled_count, emergency_count, details)
  VALUES (
    p_psychologist_id, '00000000-0000-0000-0000-000000000000', 'stripe_transfer_processing', v_total, v_sched, v_sos,
    jsonb_build_object('method', 'stripe', 'stripe_account_id', p_stripe_account_id, 'started_at', now())
  )
  RETURNING id INTO v_log_id;

  UPDATE public.payout_items
  SET paid_at = now(), payment_log_id = v_log_id
  WHERE psychologist_user_id = v_user_id AND paid_at IS NULL AND NOT backfilled;

  PERFORM public.recompute_psychologist_pending(v_user_id);

  RETURN jsonb_build_object(
    'payment_log_id', v_log_id,
    'amount', v_total,
    'scheduled_count', v_sched,
    'emergency_count', v_sos
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.finalize_stripe_payout(p_payment_log_id uuid, p_transfer_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  l public.payment_logs%ROWTYPE;
BEGIN
  SELECT * INTO l FROM public.payment_logs WHERE id = p_payment_log_id FOR UPDATE;
  IF NOT FOUND OR l.action <> 'stripe_transfer_processing' THEN
    RETURN false;
  END IF;

  UPDATE public.payment_logs
  SET action = 'payment_confirmed',
      details = details || jsonb_build_object('stripe_transfer_id', p_transfer_id, 'confirmed_at', now())
  WHERE id = p_payment_log_id;

  UPDATE public.psychologist_payments
  SET total_paid_amount = COALESCE(total_paid_amount, 0) + l.amount_paid,
      scheduled_paid_count = COALESCE(scheduled_paid_count, 0) + COALESCE(l.scheduled_count, 0),
      emergency_paid_count = COALESCE(emergency_paid_count, 0) + COALESCE(l.emergency_count, 0),
      updated_at = now()
  WHERE psychologist_id = l.psychologist_id;

  RETURN true;
END;
$function$;

CREATE OR REPLACE FUNCTION public.revert_stripe_payout(p_payment_log_id uuid, p_error text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  l public.payment_logs%ROWTYPE;
  v_user_id uuid;
BEGIN
  SELECT * INTO l FROM public.payment_logs WHERE id = p_payment_log_id FOR UPDATE;
  IF NOT FOUND OR l.action <> 'stripe_transfer_processing' THEN
    RETURN false;
  END IF;

  UPDATE public.payout_items
  SET paid_at = NULL, payment_log_id = NULL
  WHERE payment_log_id = p_payment_log_id;

  UPDATE public.payment_logs
  SET action = 'stripe_transfer_failed',
      details = details || jsonb_build_object('error', left(COALESCE(p_error, ''), 500), 'failed_at', now())
  WHERE id = p_payment_log_id;

  SELECT user_id INTO v_user_id FROM public.psychologists WHERE id = l.psychologist_id;
  IF v_user_id IS NOT NULL THEN
    PERFORM public.recompute_psychologist_pending(v_user_id);
  END IF;
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.reserve_stripe_payout(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finalize_stripe_payout(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.revert_stripe_payout(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_stripe_payout(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.finalize_stripe_payout(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.revert_stripe_payout(uuid, text) TO service_role;

-- ---------------------------------------------------------------------------
-- 4. Rotinas
-- ---------------------------------------------------------------------------
-- Fechamento: dia 1º, 0h10 em Brasília (3h10 UTC). Substitui a semanal.
-- Pagamento pelo Stripe: dias úteis às 9h17 em Brasília (12h17 UTC), mas só
-- chama a função dentro da janela do 5º ao 8º dia útil.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE NOTICE 'pg_cron ausente: rotinas do repasse mensal não agendadas';
    RETURN;
  END IF;

  PERFORM cron.unschedule(jobname) FROM cron.job
  WHERE jobname IN ('weekly-payment-sync', 'monthly-payment-close', 'monthly-stripe-payout');

  PERFORM cron.schedule('monthly-payment-close', '10 3 1 * *', 'SELECT public.sync_psychologist_payments();');

  PERFORM cron.schedule(
    'monthly-stripe-payout',
    '17 12 * * 1-5',
    $cron$
    SELECT net.http_post(
      url := 'https://ihrrgmmsfuvlasmzdmwf.supabase.co/functions/v1/stripe-monthly-payout',
      headers := '{"Content-Type": "application/json", "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlocnJnbW1zZnV2bGFzbXpkbXdmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTM1NDMzMDcsImV4cCI6MjA2OTExOTMwN30.6hRDCL5alu-Bs4kT4jKYJW3G3zmeBJDZB5udruQzOFU"}'::jsonb
        || jsonb_build_object('x-cron-secret', public.internal_cron_secret()),
      body := '{"source": "monthly_cron"}'::jsonb
    )
    WHERE public.is_payout_window((now() AT TIME ZONE 'America/Sao_Paulo')::date);
    $cron$
  );
END $$;
