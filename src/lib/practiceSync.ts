import { supabase } from '@/integrations/supabase/client';
import { recordGoalActivity, todayLocal } from '@/hooks/useWeeklyGoals';
import { requestAchievementCheck } from '@/lib/achievementEvents';

/**
 * Registro de práticas (respiração, sons) que funciona sem internet.
 *
 * Antes, terminar uma prática offline chamava o servidor, a chamada falhava e
 * o erro só ia para o console: o tempo se perdia e ninguém avisava. Agora a
 * prática fica guardada neste aparelho e é enviada quando a conexão volta
 * (`PendingPracticeSync`), com a data e o dia em que foi feita de verdade.
 */

export type PracticeTimeType = 'breathing' | 'sound';

export interface PendingPractice {
  id: string;
  userId: string;
  activityName: string;
  /** Quando a prática terminou (ISO). */
  date: string;
  /** Dia do aparelho em que terminou, para a meta da semana. */
  localDate: string;
  timeType?: PracticeTimeType;
  minutes?: number;
  /** Passos já gravados: uma nova tentativa não soma de novo. */
  done: Step[];
  attempts: number;
}

type Step = 'recent' | 'quarterly' | 'time' | 'goal';

export type RecordResult = 'saved' | 'queued' | 'failed';

const STORAGE_KEY = 'praticas:pendentes';
/** Erros que não são de rede (ex.: sessão inválida): desiste depois disso. */
export const MAX_ATTEMPTS = 5;

const GOAL_CATEGORIES: Array<{ prefix: string; category: string }> = [
  { prefix: 'Respiração Guiada', category: 'breathing' },
  { prefix: 'Sons Terapêuticos', category: 'sound' },
];

class NetworkError extends Error {}

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

const looksLikeNetworkError = (message: string | undefined) =>
  /failed to fetch|network|load failed|fetch failed|timed? ?out/i.test(message ?? '');

const readQueue = (): PendingPractice[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeQueue = (queue: PendingPractice[]) => {
  try {
    if (queue.length === 0) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(queue.slice(-100)));
  } catch {
    /* armazenamento cheio ou bloqueado: nada a fazer */
  }
};

const saveEntry = (entry: PendingPractice) => {
  const queue = readQueue();
  const index = queue.findIndex((e) => e.id === entry.id);
  if (index >= 0) queue[index] = entry;
  else queue.push(entry);
  writeQueue(queue);
};

const removeEntry = (id: string) => writeQueue(readQueue().filter((e) => e.id !== id));

export const pendingPractices = (userId: string) => readQueue().filter((e) => e.userId === userId);

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const callRpc = async (fn: string, args: Record<string, unknown>) => {
  if (isOffline()) throw new NetworkError('offline');
  let error: { message?: string } | null = null;
  try {
    ({ error } = await supabase.rpc(fn as never, args as never));
  } catch (e) {
    throw new NetworkError(e instanceof Error ? e.message : String(e));
  }
  if (error) {
    if (isOffline() || looksLikeNetworkError(error.message)) throw new NetworkError(error.message);
    throw new Error(error.message);
  }
};

/**
 * Grava os passos que faltam, guardando o progresso depois de cada um.
 * Lança NetworkError (sem internet) ou Error (o servidor recusou).
 */
const send = async (entry: PendingPractice, persist: boolean) => {
  const mark = (step: Step) => {
    entry.done = [...entry.done, step];
    if (persist) saveEntry(entry);
  };
  const args = { p_patient_id: entry.userId, p_activity_name: entry.activityName, p_activity_date: entry.date };

  if (!entry.done.includes('recent')) {
    await callRpc('add_patient_activity', args);
    mark('recent');
  }
  if (!entry.done.includes('quarterly')) {
    await callRpc('add_quarterly_activity', args);
    mark('quarterly');
  }
  if (entry.timeType && entry.minutes && !entry.done.includes('time')) {
    await callRpc('update_patient_activity_time', {
      p_patient_id: entry.userId,
      p_activity_type: entry.timeType,
      p_duration_minutes: entry.minutes,
    });
    mark('time');
  }
  const goal = GOAL_CATEGORIES.find((r) => entry.activityName.startsWith(r.prefix));
  if (goal && !entry.done.includes('goal')) {
    // A meta da semana é um extra: se falhar, não segura o registro do tempo.
    await recordGoalActivity(goal.category, entry.localDate);
    mark('goal');
  }
};

/**
 * Registra uma prática. Sem internet, guarda no aparelho e devolve 'queued';
 * se o servidor recusar, devolve 'failed'.
 */
export const recordPractice = async (
  userId: string,
  practice: { activityName: string; timeType?: PracticeTimeType; minutes?: number },
): Promise<RecordResult> => {
  const now = new Date();
  const entry: PendingPractice = {
    id: newId(),
    userId,
    activityName: practice.activityName,
    date: now.toISOString(),
    localDate: todayLocal(now),
    timeType: practice.timeType,
    minutes: practice.minutes,
    done: [],
    attempts: 0,
  };
  try {
    await send(entry, false);
    requestAchievementCheck();
    return 'saved';
  } catch (e) {
    if (e instanceof NetworkError) {
      saveEntry(entry);
      return 'queued';
    }
    console.error('Error recording practice:', e);
    return 'failed';
  }
};

let flushing: Promise<{ saved: PendingPractice[]; failed: PendingPractice[] }> | null = null;

/**
 * Envia as práticas guardadas deste usuário. `saved` foram registradas agora;
 * `failed` o servidor recusou vezes demais e foram descartadas.
 */
export const flushPendingPractices = (userId: string) => {
  if (flushing) return flushing;
  flushing = (async () => {
    const saved: PendingPractice[] = [];
    const failed: PendingPractice[] = [];
    for (const entry of pendingPractices(userId)) {
      if (isOffline()) break;
      try {
        await send(entry, true);
        removeEntry(entry.id);
        saved.push(entry);
      } catch (e) {
        if (e instanceof NetworkError) break;
        console.error('Error syncing practice:', e);
        entry.attempts += 1;
        if (entry.attempts >= MAX_ATTEMPTS) {
          removeEntry(entry.id);
          failed.push(entry);
        } else {
          saveEntry(entry);
        }
      }
    }
    if (saved.length > 0) requestAchievementCheck();
    return { saved, failed };
  })().finally(() => {
    flushing = null;
  });
  return flushing;
};
