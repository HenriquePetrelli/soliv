import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import {
  installFunctionErrorHook,
  isSessionRevoked,
  markSignedOutElsewhere,
  onSessionCheckRequest,
  takeSignOutNotice,
} from '@/lib/sessionRevoked';

installFunctionErrorHook();

const CHECK_EVERY_MS = 60 * 1000;
const MIN_GAP_MS = 15 * 1000;

/**
 * Quem sai da conta em um aparelho sai em todos. Os outros aparelhos ficavam
 * com o app aberto até o token expirar, só mostrando "Erro ao verificar
 * assinatura". Este vigia confere ao abrir, ao voltar para o app, a cada
 * minuto e quando uma chamada é recusada; com a sessão encerrada no servidor,
 * sai da conta aqui também e avisa o motivo na tela de login.
 */
const SessionRevokedWatcher = () => {
  const { user, signOut } = useAuth();
  const signOutRef = useRef(signOut);
  signOutRef.current = signOut;
  const lastCheckRef = useRef(0);
  const signingOutRef = useRef(false);

  // Aviso depois do recarregamento que leva para a tela de login.
  useEffect(() => {
    const notice = takeSignOutNotice();
    if (notice === 'signed-out-elsewhere') {
      toast.info('Você saiu da conta em outro aparelho. Entre de novo para continuar.');
    } else if (notice === 'everywhere-failed') {
      toast.warning(
        'Você saiu deste aparelho, mas não conseguimos desconectar os outros (sem conexão com o servidor). Entre e tente "Sair de todos os aparelhos" de novo.',
      );
    }
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    signingOutRef.current = false;

    const check = async (force = false) => {
      if (signingOutRef.current) return;
      if (!force && typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!force && Date.now() - lastCheckRef.current < MIN_GAP_MS) return;
      lastCheckRef.current = Date.now();
      if (!(await isSessionRevoked())) return;
      if (signingOutRef.current) return;
      signingOutRef.current = true;
      markSignedOutElsewhere();
      await signOutRef.current();
    };

    void check(true);
    const timer = window.setInterval(() => void check(), CHECK_EVERY_MS);
    const onWake = () => void check();
    window.addEventListener('focus', onWake);
    document.addEventListener('visibilitychange', onWake);
    // Várias chamadas recusadas juntas pedem uma conferência só.
    const offRequest = onSessionCheckRequest(() => {
      if (Date.now() - lastCheckRef.current < 3000) return;
      void check(true);
    });
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onWake);
      document.removeEventListener('visibilitychange', onWake);
      offRequest();
    };
  }, [user?.id]);

  return null;
};

export default SessionRevokedWatcher;
