-- Admin edita um depoimento em análise (3+ denúncias pendentes): a edição é a
-- revisão da moderação. As denúncias pendentes são arquivadas junto, e o
-- texto novo volta a aparecer para todos. Antes, a edição salvava o texto,
-- mas o depoimento seguia escondido até alguém arquivar as denúncias à parte.

CREATE OR REPLACE FUNCTION public.admin_update_testimonial(p_testimonial_id uuid, p_texto text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_super_admin(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied. Super admin privileges required.';
  END IF;

  IF p_texto IS NULL OR length(trim(p_texto)) = 0 THEN
    RAISE EXCEPTION 'O texto do depoimento não pode ficar vazio.';
  END IF;

  UPDATE public.group_testimonials
  SET texto = p_texto
  WHERE id = p_testimonial_id;

  UPDATE public.group_testimonial_reports
  SET status = 'dismissed', reviewed_at = now(), reviewed_by = auth.uid()
  WHERE testimonial_id = p_testimonial_id AND status = 'pending';
END;
$function$;
