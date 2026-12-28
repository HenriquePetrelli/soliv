import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const auth = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  signOut: vi.fn(),
}));
const invoke = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth, functions: { invoke }, rpc: vi.fn().mockResolvedValue({ data: null, error: null }) },
}));
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMock }));

import { getCaptchaToken, isCaptchaError } from '@/lib/captcha';
import { CONTENT_SECURITY_POLICY } from '@/lib/contentSecurityPolicy';
import LoginForm from '@/components/LoginForm';
import PasswordResetModal from '@/components/PasswordResetModal';
import DeleteAccountCard from '@/components/DeleteAccountCard';

type Options = Record<string, (...args: unknown[]) => unknown> & { action: string };
const remove = vi.fn();
const useTurnstile = (run: (options: Options) => void) => {
  const renderWidget = vi.fn((_el: HTMLElement, options: Options) => {
    setTimeout(() => run(options), 0);
    return 'w1';
  });
  window.turnstile = { render: renderWidget, remove } as never;
  return renderWidget;
};

beforeEach(() => {
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'chave-publica');
  Object.values(auth).forEach((fn) => fn.mockReset());
  invoke.mockReset();
  toastMock.error.mockReset();
  remove.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  delete window.turnstile;
});

describe('proteção contra robôs', () => {
  it('desligada: não pede verificação', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'off');
    const widget = useTurnstile((o) => o.callback('t'));
    expect(await getCaptchaToken('login')).toBeUndefined();
    expect(widget).not.toHaveBeenCalled();
  });

  it('invisível: devolve o comprovante e limpa a tela', async () => {
    useTurnstile((o) => o.callback('comprovante'));
    expect(await getCaptchaToken('login')).toBe('comprovante');
    await waitFor(() => expect(remove).toHaveBeenCalledWith('w1'));
    expect(screen.queryByText('Confirme que você não é um robô')).toBeNull();
  });

  it('falha da Cloudflare não trava o envio', async () => {
    useTurnstile((o) => o['error-callback']('300010'));
    expect(await getCaptchaToken('login')).toBeUndefined();
  });

  it('quando precisa da pessoa, mostra a janela e deixa cancelar', async () => {
    useTurnstile((o) => o['before-interactive-callback']());
    const token = getCaptchaToken('login');
    const dialog = await screen.findByRole('dialog', { name: 'Confirme que você não é um robô' });
    expect(dialog).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await token).toBeUndefined();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('o login manda o comprovante, um novo a cada tentativa', async () => {
    let n = 0;
    useTurnstile((o) => o.callback(`t${++n}`));
    auth.signInWithPassword.mockResolvedValue({ data: {}, error: { code: 'captcha_failed', message: 'captcha protection: request disallowed' } });
    render(<MemoryRouter><LoginForm onForgotPassword={() => {}} onSignUp={() => {}} /></MemoryRouter>);
    fireEvent.change(screen.getByLabelText(/e-?mail/i), { target: { value: 'ana@x.com' } });
    fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'segredo123' } });
    for (const count of [1, 2]) {
      fireEvent.submit(screen.getByLabelText(/^senha$/i).closest('form')!);
      await waitFor(() => expect(toastMock.error).toHaveBeenCalledTimes(count));
    }
    expect(auth.signInWithPassword.mock.calls.map(([arg]) => arg.options)).toEqual([{ captchaToken: 't1' }, { captchaToken: 't2' }]);
    expect(toastMock.error).toHaveBeenLastCalledWith(expect.stringContaining('não é um robô'));
  });

  it('"esqueci a senha" manda o comprovante', async () => {
    useTurnstile((o) => o.callback('t'));
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    render(<PasswordResetModal open onOpenChange={() => {}} />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ana@x.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar Link' }));
    await waitFor(() => expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('ana@x.com', expect.objectContaining({ captchaToken: 't' })));
  });

  it('ao conferir a senha atual, recusa por robô não vira "senha incorreta"', async () => {
    useTurnstile((o) => o.callback('t'));
    auth.signInWithPassword.mockResolvedValue({ error: { code: 'captcha_failed', message: 'x' } });
    render(<DeleteAccountCard email="p@x.com" />);
    fireEvent.click(screen.getByRole('button', { name: /excluir minha conta/i }));
    fireEvent.change(screen.getByLabelText('Sua senha'), { target: { value: 'certa' } });
    fireEvent.change(screen.getByLabelText(/digite excluir/i), { target: { value: 'excluir' } });
    fireEvent.click(screen.getByRole('button', { name: /^excluir conta$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('não é um robô');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('senha errada não é confundida com recusa por robô', () => {
    expect(isCaptchaError({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe(false);
    expect(isCaptchaError(null)).toBe(false);
  });

  it('a política de segurança do site libera a verificação', () => {
    const directive = (name: string) => CONTENT_SECURITY_POLICY.split('; ').find((d) => d.startsWith(name));
    expect(directive('script-src')).toContain('https://challenges.cloudflare.com');
    expect(directive('frame-src')).toContain('https://challenges.cloudflare.com');
  });
});
