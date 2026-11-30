import { supabase } from '@/integrations/supabase/client';

/**
 * Bloqueio temporário do login por conta depois de senhas erradas seguidas
 * (quem conta os erros é o hook de senha do Supabase Auth, no banco;
 * login_lock_status / login_register_failure só informam). Se o banco
 * não responder, o login segue normal: o bloqueio protege a conta, não pode
 * impedir ninguém de entrar.
 */
export interface LoginThrottle {
  locked: boolean;
  retryAfterSeconds: number;
  /** Tentativas erradas que ainda faltam até o bloqueio (só depois de um erro). */
  remaining?: number;
}

const OPEN: LoginThrottle = { locked: false, retryAfterSeconds: 0 };

const parse = (data: unknown): LoginThrottle => {
  const d = (data ?? {}) as { locked?: unknown; retry_after_seconds?: unknown; remaining?: unknown };
  return {
    locked: d.locked === true,
    retryAfterSeconds: typeof d.retry_after_seconds === 'number' ? Math.max(0, d.retry_after_seconds) : 0,
    remaining: typeof d.remaining === 'number' ? d.remaining : undefined,
  };
};

export const getLoginLock = async (email: string): Promise<LoginThrottle> => {
  try {
    const { data, error } = await supabase.rpc('login_lock_status', { p_email: email });
    return error || !data ? OPEN : parse(data);
  } catch {
    return OPEN;
  }
};

export const registerLoginFailure = async (email: string): Promise<LoginThrottle> => {
  try {
    const { data, error } = await supabase.rpc('login_register_failure', { p_email: email });
    return error || !data ? OPEN : parse(data);
  } catch {
    return OPEN;
  }
};

export const clearLoginFailures = async (): Promise<void> => {
  try {
    await supabase.rpc('login_clear_failures');
  } catch {
    // sem problema: o contador zera sozinho depois de 1 hora
  }
};

/** "1 minuto", "5 minutos", "45 segundos". */
export const formatWait = (seconds: number): string => {
  if (seconds < 60) return `${Math.max(1, Math.ceil(seconds))} segundos`;
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? '1 minuto' : `${minutes} minutos`;
};

export const loginLockedMessage = (seconds: number): string =>
  `Muitas tentativas de login. Por segurança, pausamos o acesso a esta conta. Tente de novo em ${formatWait(seconds)} ou use "Esqueceu a senha?".`;

export const LAST_ATTEMPT_MESSAGE =
  'E-mail ou senha incorretos. Mais uma tentativa errada pausa o login por alguns minutos. Se não lembrar a senha, use "Esqueceu a senha?".';

/** "0:45", "4:59": contagem no botão enquanto o login está pausado. */
export const formatCountdown = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
