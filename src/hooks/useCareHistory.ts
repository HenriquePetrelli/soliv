import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { useAppointments, type Appointment } from '@/hooks/useAppointments';
import {
  SOS_CARE_SELECT,
  appointmentToCare,
  isFinished,
  sosToCare,
  type CareHistoryItem,
  type CareKind,
  type SosCareRow,
} from '@/lib/careHistory';

const MAX_ITEMS = 200;

/** Histórico do paciente (consultas agendadas ou SOS) e as notas que ele deu. */
export const useCareHistory = (kind: CareKind) => {
  const { user } = useAuth();
  const { toast } = useToast();
  const { fetchAppointmentHistory } = useAppointments();
  const [loaded, setLoaded] = useState<Partial<Record<CareKind, CareHistoryItem[]>>>({});
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const userId = user?.id;

  const loadRatings = useCallback(
    async (items: CareHistoryItem[]) => {
      const sessionIds = items.map((i) => i.sessionId).filter((id): id is string => !!id);
      if (!userId || sessionIds.length === 0) return;
      const { data } = await supabase
        .from('session_feedback')
        .select('session_id, rating')
        .eq('user_id', userId)
        .in('session_id', sessionIds);
      setRatings((current) => ({ ...current, ...Object.fromEntries((data ?? []).map((f) => [f.session_id, f.rating])) }));
    },
    [userId],
  );

  const loadSos = async (patientId: string): Promise<CareHistoryItem[]> => {
    const { data, error } = await supabase
      .from('emergency_requests')
      .select(SOS_CARE_SELECT)
      .eq('patient_id', patientId)
      .order('created_at', { ascending: false })
      .limit(MAX_ITEMS);
    if (error) throw error;
    const rows = (data ?? []) as unknown as SosCareRow[];
    const ids = [...new Set(rows.map((r) => r.accepted_by).filter((id): id is string => !!id))];
    const { data: psychologists } = ids.length
      ? await supabase.from('psychologists').select('user_id, full_name, specialization').in('user_id', ids)
      : { data: [] };
    const byId = new Map((psychologists ?? []).map((p) => [p.user_id, p]));
    return rows.map((row) => sosToCare(row, byId));
  };

  useEffect(() => {
    if (!userId || loaded[kind]) return;
    let cancelled = false;
    (async () => {
      let items: CareHistoryItem[] = [];
      try {
        items =
          kind === 'sos'
            ? await loadSos(userId)
            : (((await fetchAppointmentHistory(1, MAX_ITEMS)) ?? []) as Appointment[]).map((a) => appointmentToCare(a));
      } catch (error) {
        console.error('Erro ao carregar o histórico de SOS:', error);
        toast({ title: 'Erro', description: 'Erro ao carregar histórico', variant: 'destructive' });
      }
      if (cancelled) return;
      items = items.filter(isFinished);
      setLoaded((current) => ({ ...current, [kind]: items }));
      void loadRatings(items);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cada tipo é buscado uma vez; as funções mudam a cada render
  }, [kind, userId]);

  const items = loaded[kind];
  return { items: items ?? [], loading: !items, ratings, reloadRatings: () => loadRatings(items ?? []) };
};
