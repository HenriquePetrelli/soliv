import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { toast } from 'sonner';
import AuthLinkNotice, { AUTH_LINK_INVALID_MESSAGE, AUTH_LINK_USED_MESSAGE, readAuthLinkError } from '@/components/AuthLinkNotice';

describe('aviso de link de e-mail vencido ou já usado', () => {
  beforeEach(() => {
    vi.mocked(toast.error).mockClear();
    window.history.replaceState(null, '', '/');
  });

  it('entende o erro que o Supabase devolve no endereço', () => {
    expect(readAuthLinkError('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired', ''))
      .toEqual({ message: AUTH_LINK_USED_MESSAGE });
    expect(readAuthLinkError('', '?error=server_error&error_code=unexpected_failure')).toEqual({ message: AUTH_LINK_INVALID_MESSAGE });
    expect(readAuthLinkError('#access_token=abc&type=signup', '')).toBeNull();
    expect(readAuthLinkError('', '')).toBeNull();
  });

  it('link de confirmação já usado: avisa e limpa o erro do endereço', () => {
    window.history.replaceState(null, '', '/entrar#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
    render(<AuthLinkNotice />);
    expect(toast.error).toHaveBeenCalledWith(AUTH_LINK_USED_MESSAGE, expect.anything());
    expect(window.location.pathname).toBe('/entrar');
    expect(window.location.hash).toBe('');
  });

  it('sem erro no endereço, não mostra nada', () => {
    window.history.replaceState(null, '', '/entrar');
    render(<AuthLinkNotice />);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('a tela de nova senha trata o próprio erro', () => {
    window.history.replaceState(null, '', '/reset-password#error=access_denied&error_code=otp_expired');
    render(<AuthLinkNotice />);
    expect(toast.error).not.toHaveBeenCalled();
    expect(window.location.hash).toContain('otp_expired');
  });
});
