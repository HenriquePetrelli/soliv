import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';

const signOut = vi.fn(async () => {});
const auth = { user: { id: 'u1' } as { id: string } | null, signOut };
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth }));

const toastInfo = vi.fn();
vi.mock('sonner', () => ({ toast: { info: (...a: unknown[]) => toastInfo(...a) } }));

const getSession = vi.fn();
const getUser = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { getSession: () => getSession(), getUser: () => getUser() } },
}));

import SessionRevokedWatcher from '@/components/SessionRevokedWatcher';
import { isSessionRevoked, requestSessionCheck } from '@/lib/sessionRevoked';

describe('sair em um aparelho encerra os outros', () => {
  beforeEach(() => {
    signOut.mockClear();
    toastInfo.mockClear();
    getSession.mockReset();
    getUser.mockReset();
    sessionStorage.clear();
    getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
  });

  it('sessão encerrada no servidor: sai da conta neste aparelho e avisa depois', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { status: 403, code: 'session_not_found' } });
    const view = render(<SessionRevokedWatcher />);
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    view.unmount();
    // Depois do recarregamento, a tela de login mostra o motivo uma vez.
    render(<SessionRevokedWatcher />);
    expect(toastInfo).toHaveBeenCalledWith(expect.stringContaining('outro aparelho'));
  });

  it('sessão válida: continua logado', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    render(<SessionRevokedWatcher />);
    await waitFor(() => expect(getUser).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 10));
    expect(signOut).not.toHaveBeenCalled();
  });

  it('sem internet não tira ninguém da conta', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { name: 'AuthRetryableFetchError', status: 0 } });
    expect(await isSessionRevoked()).toBe(false);
    getUser.mockRejectedValue(new Error('offline'));
    expect(await isSessionRevoked()).toBe(false);
  });

  it('pedido de conferência (chamada recusada) confere na hora', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });
    render(<SessionRevokedWatcher />);
    await waitFor(() => expect(getUser).toHaveBeenCalledTimes(1));
    getUser.mockResolvedValue({ data: { user: null }, error: { status: 403, code: 'session_not_found' } });
    const now = Date.now();
    const spy = vi.spyOn(Date, 'now').mockReturnValue(now + 5000);
    requestSessionCheck();
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    spy.mockRestore();
  });
});
