-- Ajustes do CRP pendente (validação de 12/12):
-- 1. Conferido e o CFP não mostrou ATIVO durante a troca de CRP: suspende na
--    hora (antes, as consultas já marcadas seguiam até o fim dos 3 dias úteis
--    mesmo com o CRP novo irregular).
-- 2. A pendência é resolvida também quando muda só a situação (não só a data
--    da consulta ao CFP).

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
       AND (NEW.crp_verified_at IS DISTINCT FROM OLD.crp_verified_at OR NEW.crp_status IS DISTINCT FROM OLD.crp_status) THEN
      NEW.crp_pending_reason := NULL;
      NEW.crp_grace_until := NULL;
      NEW.crp_scheduled_grace_until := NULL;
    -- Conferido e o CFP não mostrou ATIVO: fica pendente (motivo rotina).
    ELSIF NEW.crp_status IN ('irregular', 'nao_encontrado')
       AND (NEW.crp_verified_at IS DISTINCT FROM OLD.crp_verified_at OR NEW.crp_status IS DISTINCT FROM OLD.crp_status) THEN
      NEW.crp_pending_reason := COALESCE(NEW.crp_pending_reason, 'rotina');
      -- O CFP já respondeu: sem aviso de 7 dias e sem prazo das consultas
      -- marcadas (CRP não ativo não atende; as futuras são canceladas).
      NEW.crp_grace_until := NULL;
      NEW.crp_scheduled_grace_until := NULL;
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
