-- Telefone do psicólogo: pedido no cadastro e editável em "Perfil".
-- Fica fechado como CPF, e-mail e Pix: o paciente lê a tabela psychologists
-- para escolher com quem agendar, então a coluna não ganha leitura para
-- anon/authenticated. O próprio psicólogo lê pelo get_my_psychologist_private.

ALTER TABLE public.psychologists
  ADD COLUMN IF NOT EXISTS phone text
  CONSTRAINT psychologists_phone_digits CHECK (phone ~ '^[1-9]{2}[0-9]{8,9}$');

REVOKE SELECT (phone) ON public.psychologists FROM anon, authenticated;

-- Leitura dos dados privados do próprio psicólogo, agora com o telefone.
DROP FUNCTION IF EXISTS public.get_my_psychologist_private();
CREATE FUNCTION public.get_my_psychologist_private()
RETURNS TABLE(email text, pix_key text, pix_type text, cpf text, phone text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT p.email, p.pix_key, p.pix_type, p.cpf, p.phone
  FROM public.psychologists p
  WHERE p.user_id = auth.uid();
$function$;

REVOKE ALL ON FUNCTION public.get_my_psychologist_private() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_psychologist_private() TO authenticated, service_role;

-- Cadastro: o mesmo de antes, mais o telefone (opcional para não quebrar
-- quem já começou o cadastro antes desta mudança).
DROP FUNCTION IF EXISTS public.create_psychologist_profile(uuid, text, text, text, text, text, text, text, text, text, text, text);
CREATE FUNCTION public.create_psychologist_profile(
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
  IF v_phone IS NOT NULL AND v_phone !~ '^[1-9]{2}[0-9]{8,9}$' THEN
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

REVOKE ALL ON FUNCTION public.create_psychologist_profile(uuid, text, text, text, text, text, text, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_psychologist_profile(uuid, text, text, text, text, text, text, text, text, text, text, text, text) TO authenticated, service_role;
