import { supabase } from '@/integrations/supabase/client';

/**
 * "Sair" em um aparelho encerra a sessão de todos (signOut global), mas os
 * outros aparelhos continuam com o token de acesso, que vale até expirar
 * (cerca de 1 h): o app seguia aberto e só as funções que conferem a sessão
 * no servidor (ex.: check-subscription) falhavam.
 *
 * Confere no servidor se a sessão deste aparelho ainda existe. Só responde
 * `true` quando o servidor diz que a sessão acabou; sem internet ou com o
 * servidor fora do ar responde `false` (não tira ninguém da conta por isso).
 */
export const isSessionRevoked = async (): Promise<boolean> => {
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) return false;
    const { error } = await supabase.auth.getUser();
    if (!error) return false;
    const { status, code } = error as { status?: number; code?: string };
    return (
      code === 'session_not_found' ||
      code === 'user_not_found' ||
      code === 'refresh_token_not_found' ||
      status === 401 ||
      status === 403
    );
  } catch {
    return false;
  }
};

const CHECK_EVENT = 'soliv:session-check';

/** Pede ao SessionRevokedWatcher uma conferência agora (ex.: depois de uma chamada recusada). */
export const requestSessionCheck = () => {
  try {
    window.dispatchEvent(new Event(CHECK_EVENT));
  } catch {
    /* fora do navegador */
  }
};

export const onSessionCheckRequest = (handler: () => void) => {
  window.addEventListener(CHECK_EVENT, handler);
  return () => window.removeEventListener(CHECK_EVENT, handler);
};

const NOTICE_KEY = 'soliv:signed-out-elsewhere';

export const markSignedOutElsewhere = () => {
  try {
    sessionStorage.setItem(NOTICE_KEY, '1');
  } catch {
    /* armazenamento bloqueado */
  }
};

/** Lê (e apaga) o aviso de "saiu em outro aparelho", mostrado depois do recarregamento. */
export const takeSignedOutElsewhere = (): boolean => {
  try {
    const value = sessionStorage.getItem(NOTICE_KEY);
    sessionStorage.removeItem(NOTICE_KEY);
    return value === '1';
  } catch {
    return false;
  }
};

let invokeHookInstalled = false;

/**
 * Qualquer edge function recusada (todas conferem a sessão no servidor) pede
 * uma conferência da sessão: com a conta encerrada em outro aparelho, a
 * pessoa sai daqui na hora, em vez de ver erros soltos em cada tela
 * (pagamentos, consultas, agenda, permissões...). As consultas diretas ao
 * banco não percebem a saída, por isso o gancho fica nas edge functions.
 * `supabase.functions` cria um cliente novo a cada acesso: o gancho vai no
 * protótipo (vale para todos).
 */
export const installFunctionErrorHook = () => {
  if (invokeHookInstalled) return;
  try {
    const proto = Object.getPrototypeOf(supabase.functions) as {
      invoke?: (...args: unknown[]) => Promise<{ error?: unknown }>;
    } | null;
    const original = proto?.invoke;
    if (!proto || typeof original !== 'function') return;
    invokeHookInstalled = true;
    proto.invoke = async function (this: unknown, ...args: unknown[]) {
      const result = await original.apply(this, args);
      const status = (result?.error as { context?: { status?: unknown } } | undefined)?.context?.status;
      if (typeof status === 'number' && (status === 401 || status === 403 || status >= 500)) {
        requestSessionCheck();
      }
      return result;
    };
  } catch {
    /* sem o gancho: as conferências periódicas continuam */
  }
};
