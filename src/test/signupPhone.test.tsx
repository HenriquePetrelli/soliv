import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { fakeDb, fakeSupabase } from './fakeSupabase';

const toastError = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: fakeSupabase }));
vi.mock('sonner', () => ({ toast: { error: (...args: unknown[]) => toastError(...args), success: vi.fn() } }));
// A lista de sintomas abre num modal; aqui basta um botão que escolhe um.
vi.mock('@/components/ui/multi-select-modal', () => ({
  default: ({ onSelectionChange }: { onSelectionChange: (v: string[]) => void }) => (
    <button type="button" onClick={() => onSelectionChange(['Ansiedade'])}>escolher sintoma</button>
  ),
}));

import SignUpForm from '@/components/SignUpForm';
import { resetSignupInviteCache } from '@/lib/signupInvite';

const signUp = vi.fn();

beforeEach(() => {
  toastError.mockClear();
  signUp.mockReset();
  signUp.mockResolvedValue({ data: { user: { id: 'novo', identities: [{}] }, session: null }, error: null });
  (fakeSupabase.auth as Record<string, unknown>).signUp = signUp;
  resetSignupInviteCache();
  fakeDb.rpcHandlers = { signup_invite_required: () => ({ data: false, error: null }) };
  fakeDb.seed('brazilian_states', [{ abbreviation: 'SP', name: 'São Paulo' }]);
  fakeDb.seed('brazilian_cities', [{ name: 'Campinas', state: 'SP' }]);
});

const renderForm = () =>
  render(
    <MemoryRouter>
      <SignUpForm userType="patient" />
    </MemoryRouter>,
  );

/** Preenche tudo, menos o telefone. */
const fillEverythingButPhone = async (container: HTMLElement) => {
  fireEvent.change(screen.getByLabelText(/Nome/), { target: { value: 'Ana Teste' } });
  fireEvent.change(screen.getByLabelText(/^E-?mail/i), { target: { value: 'ana@teste.local' } });
  fireEvent.change(screen.getByLabelText('CPF'), { target: { value: '52998224725' } });
  // Estado e cidade pelo preenchimento automático do navegador.
  fireEvent.change(container.querySelector('input[name="address-state"]')!, { target: { value: 'SP' } });
  fireEvent.change(container.querySelector('input[name="address-city"]')!, { target: { value: 'Campinas' } });
  await waitFor(() => expect(screen.getByLabelText('Estado')).toHaveTextContent('São Paulo'));
  await waitFor(() => expect(screen.getByLabelText('Cidade')).toHaveTextContent('Campinas'));
  fireEvent.click(screen.getByText('escolher sintoma'));
  fireEvent.change(screen.getByLabelText(/^Senha/), { target: { value: 'SenhaForte#2026' } });
  fireEvent.change(screen.getByLabelText(/Confirmar senha/i), { target: { value: 'SenhaForte#2026' } });
  for (const box of screen.getAllByRole('checkbox')) fireEvent.click(box);
};

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

describe('cadastro do paciente: telefone', () => {
  it('máscara de celular e de fixo enquanto digita', async () => {
    renderForm();
    const phone = await screen.findByLabelText('Telefone');
    fireEvent.change(phone, { target: { value: '11987654321' } });
    expect(phone).toHaveValue('(11) 98765-4321');
    fireEvent.change(phone, { target: { value: '1133334444' } });
    expect(phone).toHaveValue('(11) 3333-4444');
  });

  it('telefone válido vai para o cadastro só com dígitos', async () => {
    const { container } = renderForm();
    await fillEverythingButPhone(container);
    fireEvent.change(screen.getByLabelText('Telefone'), { target: { value: '(21) 3333-4444' } });
    submit();
    await waitFor(() => expect(signUp).toHaveBeenCalledTimes(1));
    expect(signUp.mock.calls[0][0].options.data).toMatchObject({ phone: '2133334444', state: 'SP', city: 'Campinas' });
  });

  it.each([
    ['incompleto', '11 9999'],
    ['celular sem o 9', '11 88765 4321'],
    ['DDD com zero', '01 3333 4444'],
  ])('telefone %s não cria a conta', async (_label, value) => {
    const { container } = renderForm();
    await fillEverythingButPhone(container);
    const phone = screen.getByLabelText('Telefone');
    fireEvent.change(phone, { target: { value } });
    submit();
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Digite um telefone válido com DDD.'));
    expect(phone.className).toContain('border-destructive');
    expect(signUp).not.toHaveBeenCalled();
  });

  it('sem telefone também não cria a conta (mesmo se o navegador deixar enviar)', async () => {
    const { container } = renderForm();
    await fillEverythingButPhone(container);
    // Envia direto, sem a checagem do atributo required do navegador.
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() => expect(screen.getByLabelText('Telefone').className).toContain('border-destructive'));
    expect(signUp).not.toHaveBeenCalled();
  });
});

describe('cadastro do paciente: proteção contra robôs', () => {
  it('manda o comprovante da verificação', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'chave-publica');
    window.turnstile = { remove: vi.fn(), render: (_el: HTMLElement, o: { callback: (t: string) => void }) => { setTimeout(() => o.callback('comprovante'), 0); return 'w'; } } as never;
    const { container } = renderForm();
    await fillEverythingButPhone(container);
    fireEvent.change(screen.getByLabelText('Telefone'), { target: { value: '(21) 3333-4444' } });
    submit();
    await waitFor(() => expect(signUp).toHaveBeenCalledTimes(1));
    expect(signUp.mock.calls[0][0].options.captchaToken).toBe('comprovante');
    vi.unstubAllEnvs();
    delete window.turnstile;
  });
});
