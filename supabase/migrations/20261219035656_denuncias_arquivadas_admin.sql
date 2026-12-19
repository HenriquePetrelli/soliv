-- Moderação → Grupos de apoio: filtro "Denúncias arquivadas".
-- O admin vê cada denúncia arquivada (quem denunciou, motivo, detalhes,
-- quando arquivou e quem) e pode excluí-las. Só denúncias já arquivadas
-- ('dismissed') podem ser excluídas; as pendentes continuam valendo.

CREATE OR REPLACE FUNCTION public.get_admin_archived_testimonial_reports()
RETURNS TABLE(
  report_id uuid, testimonial_id uuid, group_nome text, texto text, anonimo boolean,
  autor_nome text, autor_email text,
  denunciante_nome text, denunciante_email text,
  reason text, details text, created_at timestamp with time zone,
  reviewed_at timestamp with time zone, reviewed_by_nome text
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_super_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied. Super admin privileges required.';
  END IF;

  RETURN QUERY
  SELECT
    r.id,
    t.id,
    g.nome,
    t.texto,
    t.anonimo,
    COALESCE(pa.full_name, pta.full_name),
    COALESCE(pta.email, ua.email)::text,
    COALESCE(pr.full_name, ptr.full_name),
    COALESCE(ptr.email, ur.email)::text,
    r.reason,
    r.details,
    r.created_at,
    r.reviewed_at,
    COALESCE(pv.full_name, uv.email)::text
  FROM public.group_testimonial_reports r
  JOIN public.group_testimonials t ON t.id = r.testimonial_id
  JOIN public.support_groups g ON g.id = t.group_id
  LEFT JOIN public.profiles pa ON pa.user_id = t.user_id
  LEFT JOIN public.patients pta ON pta.user_id = t.user_id
  LEFT JOIN auth.users ua ON ua.id = t.user_id
  LEFT JOIN public.profiles pr ON pr.user_id = r.reporter_id
  LEFT JOIN public.patients ptr ON ptr.user_id = r.reporter_id
  LEFT JOIN auth.users ur ON ur.id = r.reporter_id
  LEFT JOIN public.profiles pv ON pv.user_id = r.reviewed_by
  LEFT JOIN auth.users uv ON uv.id = r.reviewed_by
  WHERE r.status = 'dismissed'
  ORDER BY r.reviewed_at DESC NULLS LAST, r.created_at DESC;
END;
$function$;

-- Exclui denúncias arquivadas. p_report_ids NULL = todas as arquivadas.
-- Devolve quantas foram excluídas. Quem denunciou pode denunciar de novo
-- aquele depoimento depois disso.
CREATE OR REPLACE FUNCTION public.admin_delete_archived_testimonial_reports(p_report_ids uuid[] DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_admin uuid := auth.uid();
  v_count integer;
BEGIN
  IF NOT public.is_super_admin(v_admin) THEN
    RAISE EXCEPTION 'Access denied. Super admin privileges required.';
  END IF;

  DELETE FROM public.group_testimonial_reports
  WHERE status = 'dismissed'
    AND (p_report_ids IS NULL OR id = ANY (p_report_ids));
  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_count > 0 THEN
    BEGIN
      INSERT INTO public.admin_audit_log (admin_id, action, target_type, target_id, target_name, details)
      VALUES (
        v_admin,
        'delete_archived_testimonial_reports',
        'testimonial_report',
        CASE WHEN cardinality(p_report_ids) = 1 THEN p_report_ids[1] END,
        NULL,
        jsonb_build_object('quantidade', v_count, 'todas', p_report_ids IS NULL)
      );
    EXCEPTION WHEN others THEN
      RAISE WARNING 'admin_delete_archived_testimonial_reports: %', SQLERRM;
    END;
  END IF;

  RETURN v_count;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_admin_archived_testimonial_reports() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_delete_archived_testimonial_reports(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_archived_testimonial_reports() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_archived_testimonial_reports(uuid[]) TO authenticated;
