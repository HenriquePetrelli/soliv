// Aviso de "algo mudou, confira as conquistas": quem grava (hábitos, diário,
// questionários, metas, práticas, consultas…) dispara; o AchievementWatcher
// confere na hora, e a conquista aparece logo depois da ação que a desbloqueou.

const CHECK = 'soliv:achievement-check';
const UNLOCK = 'soliv:achievement-unlock';

export const requestAchievementCheck = () => {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHECK));
};

/** Conquistas que não saem dos dados (ex.: "Seus Padrões", "Comer com Atenção"). */
export const requestAchievementUnlock = (title: string) => {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent<string>(UNLOCK, { detail: title }));
};

export const onAchievementCheckRequest = (listener: () => void) => {
  window.addEventListener(CHECK, listener);
  return () => window.removeEventListener(CHECK, listener);
};

export const onAchievementUnlockRequest = (listener: (title: string) => void) => {
  const handler = (e: Event) => listener((e as CustomEvent<string>).detail);
  window.addEventListener(UNLOCK, handler);
  return () => window.removeEventListener(UNLOCK, handler);
};
