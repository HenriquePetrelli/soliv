import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';


const signOutMock = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      signOut: (...args: unknown[]) => signOutMock(...args),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      getSession: () => Promise.resolve({ data: { session: null } }),
    },
  },
}));
vi.mock('@/lib/pushToken', () => ({ deactivateStoredPushToken: () => Promise.resolve() }));

import { AuthProvider, useAuth } from '@/contexts/AuthContext';

const LogoutButton = () => {
  const { signOut } = useAuth();
  return <button onClick={() => signOut()}>Sair</button>;
};

const LogoutEverywhereButton = () => {
  const { signOut } = useAuth();
  return <button onClick={() => signOut({ everywhere: true })}>Sair de todos</button>;
};

describe('sair da conta', () => {
  beforeEach(() => {
    signOutMock.mockReset();
    Object.defineProperty(window, 'location', { value: { href: '/psychologist-dashboard' }, writable: true });
  });

  it('"Sair" encerra só a sessão deste aparelho', async () => {
    signOutMock.mockResolvedValue({ error: null });
    render(
      <AuthProvider>
        <LogoutButton />
      </AuthProvider>,
    );
    fireEvent.click(screen.getByText('Sair'));
    await waitFor(() => expect(window.location.href).toBe('/'));
    expect(signOutMock).toHaveBeenCalledTimes(1);
    expect(signOutMock).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('"Sair de todos os aparelhos" encerra a sessão em todos', async () => {
    signOutMock.mockResolvedValue({ error: null });
    render(
      <AuthProvider>
        <LogoutEverywhereButton />
      </AuthProvider>,
    );
    fireEvent.click(screen.getByText('Sair de todos'));
    await waitFor(() => expect(window.location.href).toBe('/'));
    expect(signOutMock).toHaveBeenCalledTimes(1);
    expect(signOutMock).toHaveBeenCalledWith({ scope: 'global' });
    expect(sessionStorage.getItem('veliv:signed-out-elsewhere')).toBeNull();
  });

  it('"Sair de todos" com o servidor fora: sai deste aparelho e avisa que os outros podem seguir conectados', async () => {
    signOutMock.mockResolvedValueOnce({ error: { status: 500, message: 'falhou' } }).mockResolvedValueOnce({ error: null });
    render(
      <AuthProvider>
        <LogoutEverywhereButton />
      </AuthProvider>,
    );
    fireEvent.click(screen.getByText('Sair de todos'));
    await waitFor(() => expect(window.location.href).toBe('/'));
    expect(signOutMock).toHaveBeenNthCalledWith(1, { scope: 'global' });
    expect(signOutMock).toHaveBeenNthCalledWith(2, { scope: 'local' });
    expect(sessionStorage.getItem('veliv:signed-out-elsewhere')).toBe('everywhere-failed');
    sessionStorage.clear();
  });

  it('handler direto (onClick={signOut}) recebe o evento e sai só deste aparelho', async () => {
    signOutMock.mockResolvedValue({ error: null });
    const Direct = () => {
      const { signOut } = useAuth();
      return <button onClick={signOut as unknown as React.MouseEventHandler}>Direto</button>;
    };
    render(
      <AuthProvider>
        <Direct />
      </AuthProvider>,
    );
    fireEvent.click(screen.getByText('Direto'));
    await waitFor(() => expect(window.location.href).toBe('/'));
    expect(signOutMock).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('quando dá certo, sai só uma vez', async () => {
    signOutMock.mockResolvedValue({ error: null });
    render(
      <AuthProvider>
        <LogoutButton />
      </AuthProvider>,
    );
    fireEvent.click(screen.getByText('Sair'));
    await waitFor(() => expect(window.location.href).toBe('/'));
    expect(signOutMock).toHaveBeenCalledTimes(1);
  });
});

describe('sair da conta sem resposta do servidor', () => {
  beforeEach(() => {
    signOutMock.mockReset();
    Object.defineProperty(window, 'location', { value: { href: '/profile' }, writable: true });
  });

  it('mostra "Saindo da conta..." na hora e sai mesmo se o servidor não responder', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    signOutMock.mockReturnValue(new Promise(() => {}));
    render(
      <AuthProvider>
        <LogoutButton />
      </AuthProvider>,
    );
    fireEvent.click(screen.getByText('Sair'));
    expect(await screen.findByText('Saindo da conta...')).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(4000);
    await waitFor(() => expect(window.location.href).toBe('/'));
    vi.useRealTimers();
  });
});
