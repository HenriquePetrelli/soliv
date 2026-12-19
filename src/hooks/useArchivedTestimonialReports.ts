import { useCallback, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { getFriendlyErrorMessage } from '@/utils/errorMessage';

/** Uma denúncia de depoimento que o admin arquivou (manteve o depoimento). */
export interface ArchivedTestimonialReport {
  report_id: string;
  testimonial_id: string;
  group_nome: string;
  texto: string;
  anonimo: boolean;
  autor_nome: string | null;
  autor_email: string | null;
  denunciante_nome: string | null;
  denunciante_email: string | null;
  reason: string;
  details: string | null;
  created_at: string;
  reviewed_at: string | null;
  reviewed_by_nome: string | null;
}

/** Moderação → Grupos de apoio → "Denúncias arquivadas": lista e exclui.
 * Só carrega quando o filtro é aberto (`load`). */
export const useArchivedTestimonialReports = () => {
  const [reports, setReports] = useState<ArchivedTestimonialReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();

  /** `silent`: recarrega sem voltar ao esqueleto (depois de excluir). */
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data, error } = await supabase.rpc('get_admin_archived_testimonial_reports');
      if (error) throw error;
      setReports((data ?? []) as ArchivedTestimonialReport[]);
    } catch (error) {
      console.error('Erro ao carregar denúncias arquivadas:', error);
      toast({
        title: 'Erro',
        description: getFriendlyErrorMessage(error, 'Não foi possível carregar as denúncias arquivadas.'),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  /** Exclui as denúncias arquivadas indicadas; sem ids, exclui todas. */
  const deleteArchived = async (reportIds?: string[]): Promise<boolean> => {
    setDeleting(true);
    try {
      const { data, error } = await supabase.rpc('admin_delete_archived_testimonial_reports', {
        p_report_ids: reportIds,
      });
      if (error) throw error;
      const n = typeof data === 'number' ? data : 0;
      toast({ title: n === 1 ? 'Denúncia arquivada excluída' : `${n} denúncias arquivadas excluídas` });
      await load(true);
      return true;
    } catch (error) {
      console.error('Erro ao excluir denúncias arquivadas:', error);
      toast({
        title: 'Erro',
        description: getFriendlyErrorMessage(error, 'Não foi possível excluir as denúncias arquivadas.'),
        variant: 'destructive',
      });
      return false;
    } finally {
      setDeleting(false);
    }
  };

  return { reports, loading, deleting, load, deleteArchived };
};
