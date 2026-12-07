import { useEffect } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { flushPendingPractices, pendingPractices } from '@/lib/practiceSync';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Envia as práticas feitas sem internet quando a conexão volta (e ao abrir o
 * app) e avisa a pessoa se deu certo ou não.
 */
const PendingPracticeSync = () => {
  const { user } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    const sync = async () => {
      if (pendingPractices(userId).length === 0) return;
      const { saved, failed } = await flushPendingPractices(userId);
      if (cancelled) return;
      if (saved.length > 0) {
        toast.success(
          `${plural(saved.length, 'prática feita', 'práticas feitas')} sem internet ${saved.length === 1 ? 'foi registrada' : 'foram registradas'}.`,
        );
      }
      if (failed.length > 0) {
        toast.error(
          `Não conseguimos registrar ${plural(failed.length, 'prática feita', 'práticas feitas')} sem internet.`,
        );
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') void sync();
    };

    void sync();
    window.addEventListener('online', sync);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener('online', sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [userId]);

  return null;
};

export default PendingPracticeSync;
