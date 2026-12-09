import { useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAchievements } from '@/hooks/useAchievements';
import { onAchievementCheckRequest, onAchievementUnlockRequest } from '@/lib/achievementEvents';

/** Espera as gravações em sequência (ex.: vários toques seguidos) terminarem antes de conferir. */
const DEBOUNCE_MS = 700;
/** Ao voltar para o app: confere de novo se passou esse tempo (dias sem o hábito contam sozinhos). */
const RESUME_CHECK_MS = 30 * 60 * 1000;

const Watcher = () => {
  const { loading, checkAchievements, unlockAchievement } = useAchievements();
  const checkRef = useRef(checkAchievements);
  checkRef.current = checkAchievements;
  const unlockRef = useRef(unlockAchievement);
  unlockRef.current = unlockAchievement;
  const loadingRef = useRef(loading);
  loadingRef.current = loading;
  const pendingCheck = useRef(false);
  const pendingUnlocks = useRef(new Set<string>());
  const lastCheck = useRef(0);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      if (loadingRef.current) {
        pendingCheck.current = true;
        return;
      }
      lastCheck.current = Date.now();
      void checkRef.current();
    };
    const offCheck = onAchievementCheckRequest(() => {
      clearTimeout(timer);
      timer = setTimeout(run, DEBOUNCE_MS);
    });
    const offUnlock = onAchievementUnlockRequest((title) => {
      if (loadingRef.current) pendingUnlocks.current.add(title);
      else void unlockRef.current(title);
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck.current > RESUME_CHECK_MS) run();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      offCheck();
      offUnlock();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Pedidos que chegaram antes de as conquistas carregarem.
  useEffect(() => {
    if (loading) return;
    pendingUnlocks.current.forEach((title) => void unlockRef.current(title));
    pendingUnlocks.current.clear();
    if (pendingCheck.current) {
      pendingCheck.current = false;
      lastCheck.current = Date.now();
      void checkRef.current();
    }
  }, [loading]);

  return null;
};

/** Confere as conquistas logo depois de cada ação do paciente, em qualquer tela. */
const AchievementWatcher = () => {
  const { user, userType } = useAuth();
  if (!user || userType !== 'patient') return null;
  return <Watcher key={user.id} />;
};

export default AchievementWatcher;
