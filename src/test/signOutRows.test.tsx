import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const signOut = vi.fn(async () => {});
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ signOut }) }));

import { SignOutRows } from '@/components/settings/SignOutRows';

describe('perfil: sair deste aparelho ou de todos', () => {
  beforeEach(() => signOut.mockClear());

  it('"Sair da conta" sai só deste aparelho, sem confirmação', () => {
    render(<SignOutRows />);
    fireEvent.click(screen.getByText('Sair da conta'));
    expect(signOut).toHaveBeenCalledWith();
  });

  it('"Sair de todos os aparelhos" pede confirmação antes', async () => {
    render(<SignOutRows />);
    fireEvent.click(screen.getByText('Sair de todos os aparelhos'));
    expect(signOut).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    expect(signOut).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Sair de todos os aparelhos'));
    fireEvent.click(await screen.findByRole('button', { name: 'Sair de todos' }));
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ everywhere: true }));
  });
});
