-- Diminuir as vagas de uma empresa para menos do que o número de colaboradores
-- ativos deixava a empresa "acima do limite". Agora o banco recusa: é preciso
-- remover colaboradores antes de reduzir as vagas.

CREATE OR REPLACE FUNCTION public.organizations_seats_not_below_members()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_used integer;
BEGIN
  IF NEW.seats >= OLD.seats THEN
    RETURN NEW;
  END IF;

  SELECT count(*) INTO v_used FROM public.organization_members
  WHERE organization_id = NEW.id AND status = 'active' AND role = 'member';

  IF NEW.seats < v_used THEN
    RAISE EXCEPTION 'A empresa tem % colaboradores ativos. Remova % antes de reduzir para % vagas.',
      v_used, v_used - NEW.seats, NEW.seats
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.organizations_seats_not_below_members() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS organizations_seats_not_below_members ON public.organizations;
CREATE TRIGGER organizations_seats_not_below_members
  BEFORE UPDATE OF seats ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.organizations_seats_not_below_members();
