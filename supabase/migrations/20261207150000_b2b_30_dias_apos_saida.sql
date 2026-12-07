-- B2B: 30 dias de acesso depois que o benefício da empresa acaba.
--
-- Antes, quando o benefício acabava, o plano caía na hora (ou no fim do mês,
-- no desligamento pelo RH) e as consultas agendadas eram canceladas no mesmo
-- instante. Agora, de qualquer jeito que o benefício termine, a pessoa
-- continua com o plano da empresa (consulta agendada e SOS, com as cotas do
-- mês) por 30 dias a contar do fim:
--
--   * a própria pessoa sai do benefício (leave_organization);
--   * o RH desliga pelo e-mail (remove_organization_member_by_email);
--   * o admin remove o colaborador pelo painel;
--   * o admin pausa ou encerra o contrato da empresa;
--   * o contrato vence (organizations.ends_on).
--
-- Passados os 30 dias, a rotina diária expire-organization-entitlements tira o
-- plano e só então as consultas marcadas para depois disso são canceladas
-- (cancel_appointments_on_plan_end, como já era). Consulta marcada para
-- dentro dos 30 dias acontece normalmente. Agendar para depois do fim do
-- acesso é recusado na hora (edge function appointments).
--
-- A vaga continua sendo liberada na hora em que a pessoa sai.

-- ===========================================================================
-- Quando o contrato da empresa deixou de estar ativo
-- ===========================================================================
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS ended_at timestamptz;

COMMENT ON COLUMN public.organizations.ended_at IS
  'Quando o contrato passou de ativo para pausado ou encerrado. Os colaboradores mantêm o plano por 30 dias a partir daí.';

-- Contratos já pausados ou encerrados: a última alteração é a melhor data que há.
UPDATE public.organizations
SET ended_at = updated_at
WHERE status <> 'active' AND ended_at IS NULL;

/** Dias de acesso depois que o benefício da empresa termina. */
CREATE OR REPLACE FUNCTION public.organization_grace_days()
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $function$ SELECT 30 $function$;

-- authenticated: o gatilho de saída roda como quem atualiza (o admin pelo painel).
REVOKE ALL ON FUNCTION public.organization_grace_days() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.organization_grace_days() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_organization_ended_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status = 'active' THEN
    NEW.ended_at := NULL;
  ELSIF OLD.status = 'active' OR NEW.ended_at IS NULL THEN
    -- Ativo → pausado/encerrado. Pausado → encerrado mantém a data original.
    NEW.ended_at := now();
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_organization_ended_at() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_organization_ended_at() TO service_role;

DROP TRIGGER IF EXISTS set_organization_ended_at ON public.organizations;
CREATE TRIGGER set_organization_ended_at
  BEFORE UPDATE OF status ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_organization_ended_at();

-- ===========================================================================
-- Saída do colaborador: 30 dias a partir da saída, em qualquer caminho
-- ===========================================================================
CREATE OR REPLACE FUNCTION public.set_organization_member_access_until()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.status = 'removed' AND OLD.status IS DISTINCT FROM 'removed' THEN
    NEW.removed_at := COALESCE(NEW.removed_at, now());
    -- Nunca menos de 30 dias; se quem desligou já deu mais, vale o maior.
    NEW.access_until := GREATEST(
      NEW.access_until,
      (NEW.removed_at AT TIME ZONE 'America/Sao_Paulo')::date + public.organization_grace_days()
    );
  ELSIF NEW.status = 'active' THEN
    NEW.access_until := NULL;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_organization_member_access_until() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_organization_member_access_until() TO service_role;

DROP TRIGGER IF EXISTS set_organization_member_access_until ON public.organization_members;
CREATE TRIGGER set_organization_member_access_until
  BEFORE UPDATE OF status ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.set_organization_member_access_until();

/**
 * Desligamento pelo RH. O acesso vai por mais 30 dias e a vaga fica livre na
 * hora. A resposta não diz se havia alguém com aquele e-mail no benefício.
 */
CREATE OR REPLACE FUNCTION public.remove_organization_member_by_email(p_org uuid, p_email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_until date := (now() AT TIME ZONE 'America/Sao_Paulo')::date + public.organization_grace_days();
BEGIN
  IF NOT (public.is_organization_manager(p_org) OR public.is_super_admin()) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = 'insufficient_privilege';
  END IF;

  UPDATE public.organization_members m
  SET status = 'removed', removed_at = now()
  FROM auth.users u
  WHERE m.organization_id = p_org
    AND m.role = 'member'
    AND m.status = 'active'
    AND u.id = m.user_id
    AND lower(u.email) = lower(btrim(p_email));

  RETURN jsonb_build_object('ok', true, 'access_until', v_until);
END;
$function$;

REVOKE ALL ON FUNCTION public.remove_organization_member_by_email(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_organization_member_by_email(uuid, text) TO authenticated;

-- ===========================================================================
-- Plano da empresa: ativo, ou até 30 dias depois do fim
-- ===========================================================================
-- ends_on devolvido = último dia de acesso (o menor entre os prazos que
-- valem: saída do colaborador, contrato pausado/encerrado, contrato vencido).
-- NULL = sem data para acabar.
CREATE OR REPLACE FUNCTION public.organization_entitlement_internal(p_user_id uuid)
RETURNS TABLE (tier text, organization_id uuid, organization_name text, ends_on date)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  WITH t AS (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS today)
  SELECT public.normalize_plan_tier(o.plan_tier), o.id, o.name, x.access_until
  FROM public.organization_members m
  JOIN public.organizations o ON o.id = m.organization_id
  CROSS JOIN t
  CROSS JOIN LATERAL (
    SELECT LEAST(
      CASE WHEN m.status = 'removed' THEN
        COALESCE(
          m.access_until,
          (m.removed_at AT TIME ZONE 'America/Sao_Paulo')::date + public.organization_grace_days(),
          t.today - 1
        )
      END,
      CASE WHEN o.status <> 'active' THEN
        (COALESCE(o.ended_at, o.updated_at) AT TIME ZONE 'America/Sao_Paulo')::date + public.organization_grace_days()
      END,
      o.ends_on + public.organization_grace_days()
    ) AS access_until
  ) x
  WHERE m.user_id = p_user_id
    AND m.role = 'member'
    AND m.status IN ('active', 'removed')
    AND o.starts_on <= t.today
    AND (x.access_until IS NULL OR x.access_until >= t.today)
  ORDER BY public.plan_tier_rank(o.plan_tier) DESC,
           (m.status = 'active' AND o.status = 'active') DESC,
           x.access_until DESC NULLS FIRST
  LIMIT 1
$function$;

REVOKE ALL ON FUNCTION public.organization_entitlement_internal(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.organization_entitlement_internal(uuid) TO service_role;

-- ===========================================================================
-- Plano da empresa em `subscribers`: fim do acesso no horário de Brasília
-- ===========================================================================
CREATE OR REPLACE FUNCTION public.apply_organization_entitlement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  ent record;
  v_rank_stripe integer;
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT * INTO ent FROM public.organization_entitlement_internal(NEW.user_id);

  -- Plano do Stripe nesta escrita. As funções do Stripe (check-subscription,
  -- stripe-webhook, cancel-subscription) gravam entitlement_source = 'stripe';
  -- linhas antigas, sem origem, também contam como Stripe.
  IF NEW.subscribed AND NEW.subscription_tier IS NOT NULL AND COALESCE(NEW.entitlement_source, 'stripe') = 'stripe' THEN
    v_rank_stripe := public.plan_tier_rank(NEW.subscription_tier);
  ELSE
    v_rank_stripe := 0;
  END IF;

  IF ent.tier IS NOT NULL AND public.plan_tier_rank(ent.tier) > v_rank_stripe THEN
    NEW.subscribed := true;
    NEW.subscription_tier := ent.tier;
    NEW.plan_limits := public.plan_tier_limits(ent.tier);
    -- Meia-noite de Brasília do dia seguinte ao último dia de acesso (antes
    -- era meia-noite UTC, que cortava as últimas 3 horas do último dia).
    NEW.subscription_end := CASE WHEN ent.ends_on IS NULL THEN NULL
                                 ELSE (ent.ends_on + 1)::timestamp AT TIME ZONE 'America/Sao_Paulo' END;
    NEW.entitlement_source := 'organization';
    NEW.organization_id := ent.organization_id;
  ELSIF v_rank_stripe > 0 THEN
    NEW.entitlement_source := 'stripe';
    NEW.organization_id := NULL;
  ELSIF NEW.entitlement_source = 'organization' THEN
    -- Era da empresa e não é mais (saiu, contrato pausado ou vencido).
    NEW.subscribed := false;
    NEW.subscription_tier := NULL;
    NEW.plan_limits := public.plan_tier_limits(NULL);
    NEW.subscription_end := NULL;
    NEW.entitlement_source := NULL;
    NEW.organization_id := NULL;
  END IF;

  RETURN NEW;
END;
$function$;

-- ===========================================================================
-- Aviso ao colaborador: o benefício acabou, mas vale por mais 30 dias
-- ===========================================================================
CREATE OR REPLACE FUNCTION public.notify_organization_benefit_ending(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  ent record;
BEGIN
  SELECT * INTO ent FROM public.organization_entitlement_internal(p_user_id);
  -- Sem benefício (ou benefício sem data para acabar): nada a avisar.
  IF ent.tier IS NULL OR ent.ends_on IS NULL THEN
    RETURN;
  END IF;
  -- Um aviso só por fim de benefício.
  IF EXISTS (
    SELECT 1 FROM public.notifications
    WHERE patient_id = p_user_id AND title = 'Benefício da empresa terminando'
      AND created_at > now() - interval '1 day'
  ) THEN
    RETURN;
  END IF;
  INSERT INTO public.notifications (patient_id, title, message, status, push, link)
  VALUES (
    p_user_id,
    'Benefício da empresa terminando',
    'O benefício da ' || ent.organization_name || ' terminou. Você continua com o plano ' || ent.tier
      || ' até ' || to_char(ent.ends_on, 'DD/MM/YYYY')
      || ': até lá dá para usar o SOS e agendar consultas para até essa data.',
    'unread',
    true,
    '/beneficio-empresa'
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.notify_organization_benefit_ending(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.notify_organization_benefit_ending(uuid) TO service_role;

-- Colaborador saiu ou foi desligado.
CREATE OR REPLACE FUNCTION public.organization_member_left_notify()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.role = 'member' AND NEW.status = 'removed' AND OLD.status IS DISTINCT FROM 'removed' THEN
    PERFORM public.notify_organization_benefit_ending(NEW.user_id);
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.organization_member_left_notify() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.organization_member_left_notify() TO service_role;

DROP TRIGGER IF EXISTS organization_member_left_notify ON public.organization_members;
CREATE TRIGGER organization_member_left_notify
  AFTER UPDATE OF status ON public.organization_members
  FOR EACH ROW EXECUTE FUNCTION public.organization_member_left_notify();

-- Contrato da empresa pausado ou encerrado.
CREATE OR REPLACE FUNCTION public.organization_ended_notify()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF OLD.status = 'active' AND NEW.status <> 'active' THEN
    PERFORM public.notify_organization_benefit_ending(m.user_id)
    FROM public.organization_members m
    WHERE m.organization_id = NEW.id AND m.role = 'member' AND m.status = 'active';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.organization_ended_notify() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.organization_ended_notify() TO service_role;

DROP TRIGGER IF EXISTS organization_ended_notify ON public.organizations;
CREATE TRIGGER organization_ended_notify
  AFTER UPDATE OF status ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.organization_ended_notify();

-- ===========================================================================
-- Aviso de consulta marcada para depois do fim do plano: vale também para o
-- plano da empresa (antes, só para assinatura que não ia renovar)
-- ===========================================================================
CREATE OR REPLACE FUNCTION public.warn_appointments_before_plan_end()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  r record;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT s.user_id, s.subscription_end, s.entitlement_source, a.id AS appointment_id,
           CASE WHEN a.status = 'reschedule_proposed' AND a.proposed_scheduled_at IS NOT NULL
                THEN a.proposed_scheduled_at ELSE a.scheduled_at END AS starts_at
    FROM public.subscribers s
    JOIN public.appointments a ON a.patient_id = s.user_id
    WHERE s.subscribed
      AND (s.cancel_at_period_end OR s.entitlement_source = 'organization')
      AND public.plan_tier_has_appointments(s.subscription_tier)
      AND s.subscription_end > now()
      AND s.subscription_end <= now() + interval '3 days'
      AND a.appointment_type = 'regular'
      AND a.extra_credit_id IS NULL
      AND a.status IN ('pending', 'scheduled', 'confirmed', 'reschedule_proposed')
      AND CASE WHEN a.status = 'reschedule_proposed' AND a.proposed_scheduled_at IS NOT NULL
               THEN a.proposed_scheduled_at ELSE a.scheduled_at END >= s.subscription_end
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.patient_id = s.user_id AND n.appointment_id = a.id
          AND n.title = 'Consulta depois do fim do plano'
      )
  LOOP
    INSERT INTO public.notifications (patient_id, appointment_id, title, message, status, push, link)
    VALUES (
      r.user_id, r.appointment_id, 'Consulta depois do fim do plano',
      'Seu plano termina em ' || to_char(r.subscription_end AT TIME ZONE 'America/Sao_Paulo', 'DD/MM')
        || '. A consulta de ' || public.format_br_datetime(r.starts_at)
        || CASE WHEN r.entitlement_source = 'organization'
                THEN ' será cancelada se você não tiver um plano até lá.'
                ELSE ' será cancelada se o plano não for renovado.' END,
      'unread', true, '/subscription-plans'
    );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$function$;

-- ===========================================================================
-- Quem saiu nos últimos 30 dias (antes desta regra) recebe o restante do prazo
-- ===========================================================================
UPDATE public.organization_members
SET access_until = GREATEST(
  access_until,
  (removed_at AT TIME ZONE 'America/Sao_Paulo')::date + public.organization_grace_days()
)
WHERE role = 'member'
  AND status = 'removed'
  AND removed_at IS NOT NULL
  AND removed_at > now() - make_interval(days => public.organization_grace_days() + 1);

-- O UPDATE acima não muda `status`, então os gatilhos de recálculo não rodam:
-- recalcula quem pode ter voltado a ter o plano (saída ou contrato recentes).
SELECT public.refresh_subscriber_entitlement(m.user_id)
FROM public.organization_members m
JOIN public.organizations o ON o.id = m.organization_id
WHERE m.role = 'member'
  AND (
    (m.status = 'removed' AND m.removed_at > now() - make_interval(days => public.organization_grace_days() + 1))
    OR (o.status <> 'active' AND o.ended_at > now() - make_interval(days => public.organization_grace_days() + 1))
    OR (o.ends_on IS NOT NULL AND o.ends_on >= (now() AT TIME ZONE 'America/Sao_Paulo')::date - public.organization_grace_days() - 1)
  );
