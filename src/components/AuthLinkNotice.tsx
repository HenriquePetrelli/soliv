import { useEffect, useState } from 'react';
import { toast } from 'sonner';

/** Telas que já tratam o erro do link por conta própria. */
const HANDLED_PATHS = ['/reset-password'];

export const AUTH_LINK_USED_MESSAGE =
  'Este link expirou ou já foi usado. Se a sua conta já está confirmada, é só entrar com e-mail e senha. Se não, entre no app para receber um novo link.';
export const AUTH_LINK_INVALID_MESSAGE =
  'Não foi possível usar este link. Entre no app para receber um novo.';

const ERROR_KEYS = ['error', 'error_code', 'error_description'];

/**
 * Lê o erro que o Supabase devolve no endereço depois de um link de e-mail
 * (#error=access_denied&error_code=otp_expired). Devolve null quando não há erro.
 */
export const readAuthLinkError = (hash: string, search: string): { message: string } | null => {
  const fromHash = new URLSearchParams(hash.replace(/^#/, ''));
  const fromSearch = new URLSearchParams(search);
  const get = (key: string) => fromHash.get(key) ?? fromSearch.get(key);
  const error = get('error');
  const code = get('error_code');
  if (!error && !code) return null;
  const usedOrExpired = code === 'otp_expired' || error === 'access_denied';
  return { message: usedOrExpired ? AUTH_LINK_USED_MESSAGE : AUTH_LINK_INVALID_MESSAGE };
};

/**
 * Link de confirmação vencido ou já usado: antes o app ignorava o erro e, com
 * a pessoa logada, mandava para o início, parecendo que o link valia de novo.
 * Agora avisa e limpa o erro do endereço.
 */
export default function AuthLinkNotice() {
  // Lido na primeira renderização, antes de qualquer redirecionamento das rotas.
  const [linkError] = useState(() =>
    typeof window === 'undefined' || HANDLED_PATHS.includes(window.location.pathname)
      ? null
      : readAuthLinkError(window.location.hash, window.location.search),
  );

  useEffect(() => {
    if (!linkError) return;
    toast.error(linkError.message, { duration: 10000 });

    const url = new URL(window.location.href);
    ERROR_KEYS.forEach((key) => url.searchParams.delete(key));
    const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
    if (ERROR_KEYS.some((key) => hash.has(key))) url.hash = '';
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }, [linkError]);

  return null;
}
