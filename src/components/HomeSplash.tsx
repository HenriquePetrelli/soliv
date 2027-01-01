import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import SplashScreen from '@/components/SplashScreen';
import { useAuth } from '@/contexts/AuthContext';
import { finishHomeSplash, resetHomeSplash, useHomeSplashPending } from '@/lib/homeSplash';

/** Tela inicial de cada tipo de conta. */
const HOME_PATHS = new Set(['/home', '/psychologist-dashboard', '/admin-dashboard']);
/** Telas por onde se passa antes da inicial (apresentação, login, cadastro, código do admin). */
const ENTRY_PATHS = /^\/($|entrar|signup-type|patient-signup|psychologist-signup|psicologo\/(concluir-cadastro|reenviar-crp)|admin\/verificacao|reset-password)/;

/** Depois do login a abertura fica pelo menos isto, para não só piscar. */
const MIN_VISIBLE_MS = 700;
/** Se a tela inicial demorar demais (internet ruim), sai e deixa o skeleton dela. */
const MAX_VISIBLE_MS = 10_000;
const FADE_MS = 250;

/** Cobre a primeira tela inicial com a abertura até ela estar pronta. */
const HomeSplash = () => {
  const { pathname } = useLocation();
  const { user, loading } = useAuth();
  const pending = useHomeSplashPending();
  const covering = pending && HOME_PATHS.has(pathname) && (loading || Boolean(user));

  const [mounted, setMounted] = useState(covering);
  // Ao abrir o app direto na tela inicial, a abertura já vem do index.html:
  // não precisa do tempo mínimo.
  const shownAt = useRef(covering ? -Infinity : 0);
  if (covering && !mounted) {
    shownAt.current = performance.now();
    setMounted(true);
  }

  useEffect(() => {
    if (loading) return;
    if (!user) resetHomeSplash();
    // Abriu o app por um link de outra tela: a Home vem depois, com o skeleton.
    else if (!HOME_PATHS.has(pathname) && !ENTRY_PATHS.test(pathname)) finishHomeSplash();
  }, [loading, user, pathname]);

  useEffect(() => {
    if (!covering) return;
    const timer = setTimeout(finishHomeSplash, MAX_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [covering]);

  const [fading, setFading] = useState(false);
  useEffect(() => {
    if (covering || !mounted) {
      setFading(false);
      return;
    }
    const hold = Math.max(0, MIN_VISIBLE_MS - (performance.now() - shownAt.current));
    const fade = setTimeout(() => setFading(true), hold);
    const remove = setTimeout(() => setMounted(false), hold + FADE_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(remove);
    };
  }, [covering, mounted]);

  if (!mounted) return null;
  return (
    <SplashScreen
      className={fading ? 'pointer-events-none opacity-0 transition-opacity duration-200 motion-reduce:transition-none' : undefined}
    />
  );
};

export default HomeSplash;
