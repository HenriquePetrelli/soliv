import { useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getSessionUser } from '@/lib/currentUser';
import { useToast } from '@/hooks/use-toast';
import { fromZonedTime } from 'date-fns-tz';
import { getFriendlyErrorMessage } from '@/utils/errorMessage';
import { requestAchievementCheck } from '@/lib/achievementEvents';

export const JOURNAL_LIMIT_MESSAGE =
  'É permitida apenas uma anotação por dia. Você pode editar a que já foi cadastrada hoje.';

const PATIENT_TIMEZONE = 'America/Sao_Paulo';

export interface JournalEntry {
  id: string;
  user_id: string;
  texto: string;
  humor: number;
  criado_em: string;
  atualizado_em: string;
}

/** Dia (AAAA-MM-DD) no horário de Brasília. */
const journalDay = (date: Date) => date.toLocaleDateString('en-CA', { timeZone: PATIENT_TIMEZONE });

/**
 * A anotação de hoje, se já houver (a mais recente). O dia é o de Brasília,
 * não o UTC, para a anotação perto da meia-noite contar no dia certo.
 */
const fetchTodayEntry = async (userId: string): Promise<JournalEntry | null> => {
  const today = journalDay(new Date());
  const start = fromZonedTime(`${today}T00:00:00`, PATIENT_TIMEZONE);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  const { data, error } = await supabase
    .from('private_journals')
    .select('*')
    .eq('user_id', userId)
    .gte('criado_em', start.toISOString())
    .lt('criado_em', end.toISOString())
    .order('criado_em', { ascending: false })
    .limit(1);
  if (error) throw error;
  return data?.[0] ?? null;
};

export const usePrivateJournal = () => {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const fetchEntries = useCallback(async (humorFilter?: number) => {
    setLoading(true);
    try {
      let query = supabase
        .from('private_journals')
        .select('*')
        .order('criado_em', { ascending: false });

      if (humorFilter !== undefined) {
        query = query.eq('humor', humorFilter);
      }

      const { data, error } = await query;

      if (error) throw error;

      setEntries(data || []);
    } catch (error) {
      console.error('Erro ao buscar entradas do diário:', error);
      toast({
        title: 'Erro',
        description: 'Não foi possível carregar as anotações do diário.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  /**
   * Confere no banco (a lista da tela pode estar filtrada por humor). Se a
   * conferência falhar, devolve null: ao salvar, o limite é conferido de novo.
   */
  const getTodayEntry = useCallback(async (): Promise<JournalEntry | null> => {
    try {
      const { data: { user } } = await getSessionUser();
      return user ? await fetchTodayEntry(user.id) : null;
    } catch (error) {
      console.error('Erro ao conferir a anotação de hoje:', error);
      return null;
    }
  }, []);

  /**
   * Cria a anotação. O id vem do aparelho (o mesmo em todas as tentativas):
   * se a resposta se perder e a pessoa salvar de novo, não vira anotação em
   * dobro (que ainda gastaria o limite do dia).
   */
  const createEntry = useCallback(async (texto: string, humor: number, draftId?: string) => {
    let id = draftId;
    try {
      const { data: { user } } = await getSessionUser();
      if (!user) throw new Error('Usuário não autenticado');

      if (id) {
        const { data: already } = await supabase.from('private_journals').select('*').eq('id', id).maybeSingle();
        // Rascunho que sobrou de outro dia (já salvo naquele dia): é anotação nova.
        if (already && journalDay(new Date(already.criado_em)) !== journalDay(new Date())) {
          id = undefined;
        } else if (already) {
          setEntries(prev => (prev.some(e => e.id === already.id) ? prev : [already, ...prev]));
          toast({ title: 'Anotação criada' });
          return already;
        }
      }

      // Aviso antecipado; o banco confere de novo (gatilho enforce_journal_daily_limit).
      if (await fetchTodayEntry(user.id)) throw new Error(JOURNAL_LIMIT_MESSAGE);

      const { data, error } = await supabase
        .from('private_journals')
        .insert({
          ...(id ? { id } : {}),
          user_id: user.id,
          texto,
          humor,
        })
        .select()
        .single();

      if (error) throw error;

      setEntries(prev => [data, ...prev]);
      toast({ title: 'Anotação criada' });
      requestAchievementCheck();

      return data;
    } catch (error) {
      // Um aviso só (antes o limite mostrava dois: o do limite e um genérico).
      console.error('Erro ao criar entrada:', error);
      const message = getFriendlyErrorMessage(error, 'Não foi possível criar a anotação.');
      toast({
        title: message === JOURNAL_LIMIT_MESSAGE ? 'Você já escreveu hoje' : 'Não foi possível salvar',
        description: message,
        variant: 'destructive',
      });
      throw error;
    }
  }, [toast]);

  const updateEntry = useCallback(async (id: string, texto: string, humor: number) => {
    try {
      const { data, error } = await supabase
        .from('private_journals')
        .update({ texto, humor })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      setEntries(prev => prev.map(entry => 
        entry.id === id ? data : entry
      ));

      toast({ title: 'Anotação atualizada' });

      return data;
    } catch (error) {
      console.error('Erro ao atualizar entrada:', error);
      toast({
        title: 'Erro',
        description: 'Não foi possível atualizar a anotação.',
        variant: 'destructive',
      });
      throw error;
    }
  }, [toast]);

  const deleteEntry = useCallback(async (id: string) => {
    try {
      const { error } = await supabase
        .from('private_journals')
        .delete()
        .eq('id', id);

      if (error) throw error;

      setEntries(prev => prev.filter(entry => entry.id !== id));
      toast({ title: 'Anotação excluída' });
    } catch (error) {
      console.error('Erro ao excluir entrada:', error);
      toast({
        title: 'Erro',
        description: 'Não foi possível excluir a anotação.',
        variant: 'destructive',
      });
      throw error;
    }
  }, [toast]);

  return {
    entries,
    loading,
    fetchEntries,
    getTodayEntry,
    createEntry,
    updateEntry,
    deleteEntry,
  };
};