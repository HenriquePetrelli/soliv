-- Cadastro do psicólogo: dois anexos obrigatórios.
--
-- Antes havia um campo só ("identidade, CNH ou CRP") e o cadastro passava com
-- qualquer um deles. Agora: document_url = documento do CRP e
-- identity_document_url = identidade (RG) ou CNH. O banco recusa o cadastro
-- novo sem os dois. Cadastros já existentes ficam como estão (sem o segundo).

-- 1. Coluna nova (sem GRANT de leitura: só o servidor/admin lê, como document_url).
ALTER TABLE public.psychologists ADD COLUMN IF NOT EXISTS identity_document_url text;
COMMENT ON COLUMN public.psychologists.document_url IS 'Documento do CRP (cadastros até 2026-12: CRP, identidade ou CNH)';
COMMENT ON COLUMN public.psychologists.identity_document_url IS 'Identidade (RG) ou CNH do psicólogo';

-- 2. O link é de um arquivo que existe na pasta da própria conta?
CREATE OR REPLACE FUNCTION public.is_own_signup_document(p_user_id uuid, p_url text)
RETURNS boolean
LANGUAGE sql STABLE
SECURITY DEFINER
SET search_path TO ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM storage.objects o
    WHERE o.bucket_id = 'documents'
      AND o.name = split_part(p_url, '/storage/v1/object/public/documents/', 2)
      AND (storage.foldername(o.name))[1] = p_user_id::text
  );
$$;
REVOKE EXECUTE ON FUNCTION public.is_own_signup_document(uuid, text) FROM PUBLIC, anon, authenticated;

-- 3. Cadastro pelo app exige os dois. A versão antiga sai para não haver duas
--    funções com o mesmo nome (e para ninguém cadastrar pela que não confere).
DROP FUNCTION IF EXISTS public.create_psychologist_profile(uuid, text, text, text, text, text, text, text, text, text, text, text, text);
CREATE OR REPLACE FUNCTION public.create_psychologist_profile(
  p_user_id uuid, p_full_name text, p_email text, p_crp_number text, p_specialization text, p_bio text,
  p_state text, p_city text, p_address text DEFAULT NULL, p_document_url text DEFAULT NULL,
  p_cpf text DEFAULT NULL, p_area_atendimento text DEFAULT NULL, p_phone text DEFAULT NULL,
  p_identity_document_url text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_phone text := NULLIF(regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g'), '');
  v_result json;
  v_status text;
BEGIN
  IF auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;
  IF v_phone IS NOT NULL AND NOT public.is_valid_br_phone(v_phone) THEN
    RETURN json_build_object('success', false, 'error', 'Telefone inválido', 'user_id', p_user_id);
  END IF;

  SELECT approval_status INTO v_status FROM public.psychologists WHERE user_id = p_user_id;
  IF v_status IN ('approved', 'rejected') THEN
    RETURN json_build_object('success', false, 'error', 'Esta conta já tem um cadastro analisado. Para trocar o CRP, use "Reenviar CRP" no app.', 'user_id', p_user_id);
  END IF;
  IF p_document_url IS NOT DISTINCT FROM p_identity_document_url
     OR NOT public.is_own_signup_document(p_user_id, p_document_url)
     OR NOT public.is_own_signup_document(p_user_id, p_identity_document_url) THEN
    RETURN json_build_object('success', false, 'error', 'Anexe os dois documentos: o do CRP e a identidade (RG) ou CNH. Se o app só pedir um, atualize o app.', 'user_id', p_user_id);
  END IF;
  IF public.psychologist_signup_blocked(p_cpf, p_crp_number) THEN
    RETURN json_build_object('success', false, 'error', 'Não foi possível concluir o cadastro com estes dados. Fale com o suporte.', 'user_id', p_user_id);
  END IF;

  v_result := public.create_psychologist_profile_unchecked(
    p_user_id, p_full_name, p_email, p_crp_number, p_specialization, p_bio, p_state, p_city,
    p_address, p_document_url, p_cpf, p_area_atendimento
  );

  IF (v_result ->> 'success')::boolean THEN
    UPDATE public.psychologists
    SET identity_document_url = p_identity_document_url,
        phone = COALESCE(v_phone, phone)
    WHERE user_id = p_user_id;
  END IF;
  RETURN v_result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_psychologist_profile(uuid, text, text, text, text, text, text, text, text, text, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_psychologist_profile(uuid, text, text, text, text, text, text, text, text, text, text, text, text, text) TO authenticated, service_role;

-- 4. Depois da aprovação, a identidade também não muda pelo app (como o CRP).
CREATE OR REPLACE FUNCTION public.guard_psychologist_client_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user <> 'authenticated' OR public.is_super_admin() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.approved := false;
    NEW.approval_status := 'pending';
    NEW.is_blocked := false;
    NEW.blocked_at := NULL;
    NEW.blocked_until := NULL;
    NEW.blocked_reason := NULL;
    NEW.average_rating := 0;
    NEW.ratings_count := 0;
    NEW.total_appointments := 0;
    NEW.reviewed_at := NULL;
    NEW.reviewed_by := NULL;
    NEW.rejected_at := NULL;
    NEW.rejection_reason := NULL;
    RETURN NEW;
  END IF;
  NEW.user_id := OLD.user_id;
  NEW.approved := OLD.approved;
  NEW.approval_status := OLD.approval_status;
  NEW.is_blocked := OLD.is_blocked;
  NEW.blocked_at := OLD.blocked_at;
  NEW.blocked_until := OLD.blocked_until;
  NEW.blocked_reason := OLD.blocked_reason;
  NEW.average_rating := OLD.average_rating;
  NEW.ratings_count := OLD.ratings_count;
  NEW.total_appointments := OLD.total_appointments;
  NEW.reviewed_at := OLD.reviewed_at;
  NEW.reviewed_by := OLD.reviewed_by;
  NEW.rejected_at := OLD.rejected_at;
  NEW.rejection_reason := OLD.rejection_reason;
  IF OLD.approved THEN
    NEW.crp_number := OLD.crp_number;
    NEW.cpf := OLD.cpf;
    -- O documento que o admin conferiu na aprovação não muda pelo app.
    NEW.document_url := OLD.document_url;
    NEW.identity_document_url := OLD.identity_document_url;
    NEW.documents := OLD.documents;
  END IF;
  RETURN NEW;
END;
$function$;
