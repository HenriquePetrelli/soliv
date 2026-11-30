-- E-mail da conta: quando a pessoa troca o e-mail (depois de confirmar pelo
-- link), a cópia em patients.email e psychologists.email não mudava. A tela do
-- paciente nunca atualizava essa cópia e a do psicólogo só atualizava se a
-- página ficasse aberta até a confirmação. Agora o banco acompanha o login.

CREATE OR REPLACE FUNCTION public.sync_profile_email_from_auth()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.email IS NULL OR NEW.email IS NOT DISTINCT FROM OLD.email THEN
    RETURN NEW;
  END IF;
  -- A cópia tem índice único: se colidir com um registro antigo, a troca do
  -- login segue mesmo assim (só fica o aviso no log).
  BEGIN
    UPDATE public.patients SET email = NEW.email
    WHERE user_id = NEW.id AND email IS DISTINCT FROM NEW.email;
  EXCEPTION WHEN unique_violation THEN
    RAISE WARNING 'sync_profile_email_from_auth (patients): %', SQLERRM;
  END;
  BEGIN
    UPDATE public.psychologists SET email = NEW.email
    WHERE user_id = NEW.id AND email IS DISTINCT FROM NEW.email;
  EXCEPTION WHEN unique_violation THEN
    RAISE WARNING 'sync_profile_email_from_auth (psychologists): %', SQLERRM;
  END;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.sync_profile_email_from_auth() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_email_changed_sync_profile ON auth.users;
CREATE TRIGGER on_auth_user_email_changed_sync_profile
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_email_from_auth();

-- Acerta quem já trocou o e-mail antes desta correção.
UPDATE public.patients p SET email = u.email
FROM auth.users u
WHERE u.id = p.user_id AND u.email IS NOT NULL AND p.email IS DISTINCT FROM u.email
  AND NOT EXISTS (SELECT 1 FROM public.patients o WHERE o.email = u.email);

UPDATE public.psychologists p SET email = u.email
FROM auth.users u
WHERE u.id = p.user_id AND u.email IS NOT NULL AND p.email IS DISTINCT FROM u.email
  AND NOT EXISTS (SELECT 1 FROM public.psychologists o WHERE o.email = u.email);
