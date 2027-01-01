import { useSyncExternalStore } from 'react';

/**
 * A tela de abertura (dente-de-leão e "veliv") também é o carregamento da
 * primeira tela inicial: quem acabou de entrar, ou reabriu o app já logado, vê
 * a abertura até a Home estar pronta. Depois disso, voltar para a Home mostra
 * o skeleton, como nas outras telas.
 */
let pending = true;
const listeners = new Set<() => void>();

const set = (next: boolean) => {
  if (pending === next) return;
  pending = next;
  listeners.forEach((notify) => notify());
};

/** A tela inicial já tem o que mostrar: a abertura pode sair. */
export const finishHomeSplash = () => set(false);

/** Ninguém logado: a próxima entrada volta a mostrar a abertura. */
export const resetHomeSplash = () => set(true);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Se a primeira tela inicial desta entrada ainda está carregando. */
export const useHomeSplashPending = () => useSyncExternalStore(subscribe, () => pending, () => pending);
