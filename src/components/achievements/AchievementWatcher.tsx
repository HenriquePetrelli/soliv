import { useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAchievements } from '@/hooks/useAchievements';
import { onAchievementCheckRequest } from '@/lib/achievementEvents';

/** Espera as gravações em sequência (ex.: vários toques seguidos) terminarem antes de conferir. */
const DEBOUNCE_MS = 700;

const Watcher = () => {
  const { loading, checkAchievements } = useAchievements();
  const checkRef = useRef(checkAchievements);
  checkRef.current = checkAchievements;
  const pending = useRef(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = onAchievementCheckRequest(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (loading) pending.current = true;
        else void checkRef.current();
      }, DEBOUNCE_MS);
    });
    return () => {
      clearTimeout(timer);
      off();
    };
  }, [loading]);

  // Pedido que chegou antes de as conquistas carregarem.
  useEffect(() => {
    if (!loading && pending.current) {
      pending.current = false;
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
