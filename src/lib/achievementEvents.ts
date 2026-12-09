// Aviso de "algo mudou, confira as conquistas": quem grava (hábitos, diário,
// questionários, metas…) dispara; o AchievementWatcher confere na hora, e a
// conquista aparece logo depois da ação que a desbloqueou.

const EVENT = 'soliv:achievement-check';

export const requestAchievementCheck = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
};

export const onAchievementCheckRequest = (listener: () => void) => {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
};
