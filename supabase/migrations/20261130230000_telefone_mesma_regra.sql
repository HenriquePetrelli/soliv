-- Telefone: a mesma regra do app (supabase/functions/_shared/phone.ts) no banco.
-- DDD de 11 a 99 sem zero, e depois 8 dígitos (fixo) ou 9 começando com 9 (celular).
--
-- Antes, a tabela patients aceitava qualquer texto (a edição pelo admin gravava
-- com máscara) e psychologists aceitava 11 dígitos sem o 9 do celular. Agora as
-- duas tabelas guardam só dígitos e recusam telefone inválido quando ele muda.
-- Telefone antigo fora da regra continua lá até alguém mudá-lo (não some dado).

CREATE OR REPLACE FUNCTION public.is_valid_br_phone(p_phone text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path TO ''
AS $$
  SELECT COALESCE(p_phone ~ '^[1-9]{2}([0-9]{8}|9[0-9]{8})$', false);
$$;

GRANT EXECUTE ON FUNCTION public.is_valid_br_phone(text) TO anon, authenticated, service_role;

-- Tira a máscara e confere. Só recusa quando o número muda, para não travar a
-- edição de outros campos de quem tem telefone antigo fora da regra.
CREATE OR REPLACE FUNCTION public.normalize_phone_column()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  NEW.phone := NULLIF(regexp_replace(COALESCE(NEW.phone, ''), '\D', '', 'g'), '');
  IF NEW.phone IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.phone IS DISTINCT FROM NULLIF(regexp_replace(COALESCE(OLD.phone, ''), '\D', '', 'g'), ''))
     AND NOT public.is_valid_br_phone(NEW.phone) THEN
    RAISE EXCEPTION 'Digite um telefone válido com DDD.' USING ERRCODE = 'P0001', HINT = 'invalid_phone';
  END IF;
  RETURN NEW;
END;
$$;

-- Telefones já gravados com máscara passam a ficar só com dígitos.
UPDATE public.patients
SET phone = NULLIF(regexp_replace(phone, '\D', '', 'g'), '')
WHERE phone ~ '\D' OR phone = '';

DROP TRIGGER IF EXISTS patients_normalize_phone ON public.patients;
CREATE TRIGGER patients_normalize_phone
  BEFORE INSERT OR UPDATE OF phone ON public.patients
  FOR EACH ROW EXECUTE FUNCTION public.normalize_phone_column();

-- Psicólogo: o gatilho substitui o CHECK mais frouxo.
ALTER TABLE public.psychologists DROP CONSTRAINT IF EXISTS psychologists_phone_digits;

DROP TRIGGER IF EXISTS psychologists_normalize_phone ON public.psychologists;
CREATE TRIGGER psychologists_normalize_phone
  BEFORE INSERT OR UPDATE OF phone ON public.psychologists
  FOR EACH ROW EXECUTE FUNCTION public.normalize_phone_column();

-- Cadastro do psicólogo: confere com a mesma regra antes de criar o perfil.
CREATE OR REPLACE FUNCTION public.create_psychologist_profile(
  p_user_id uuid,
  p_full_name text,
  p_email text,
  p_crp_number text,
  p_specialization text,
  p_bio text,
  p_state text,
  p_city text,
  p_address text DEFAULT NULL,
  p_document_url text DEFAULT NULL,
  p_cpf text DEFAULT NULL,
  p_area_atendimento text DEFAULT NULL,
  p_phone text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_phone text := NULLIF(regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g'), '');
  v_result json;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;
  IF v_phone IS NOT NULL AND NOT public.is_valid_br_phone(v_phone) THEN
    RETURN json_build_object('success', false, 'error', 'Telefone inválido', 'user_id', p_user_id);
  END IF;

  v_result := public.create_psychologist_profile_unchecked(
    p_user_id, p_full_name, p_email, p_crp_number, p_specialization, p_bio, p_state, p_city,
    p_address, p_document_url, p_cpf, p_area_atendimento
  );

  IF (v_result ->> 'success')::boolean AND v_phone IS NOT NULL THEN
    UPDATE public.psychologists SET phone = v_phone WHERE user_id = p_user_id;
  END IF;
  RETURN v_result;
END;
$function$;
