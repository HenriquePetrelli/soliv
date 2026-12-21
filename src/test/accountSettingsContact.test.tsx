import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { fakeDb, fakeSupabase } from './fakeSupabase';

const USER_ID = 'p0000000-0000-0000-0000-000000000001';
const toastSpy = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({ supabase: fakeSupabase }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: toastSpy }) }));
vi.mock('@/lib/currentUser', () => ({
  getSessionUser: async () => ({ data: { user: { id: USER_ID, email: 'ana@teste.local', user_metadata: { full_name: 'Ana Teste' } } }, error: null }),
}));
vi.mock('@/components/DeleteAccountCard', () => ({ default: () => null }));

import AccountSettings from '@/pages/AccountSettings';
import { formatPhone, isValidPhone, phoneDigits } from '@/lib/phone';

beforeEach(() => {
  toastSpy.mockClear();
  fakeDb.currentUserId = USER_ID;
  fakeDb.authUpdates = [];
  fakeDb.seed('profiles', [{ user_id: USER_ID, full_name: 'Ana Teste', user_type: 'patient' }]);
  fakeDb.seed('patients', [{ user_id: USER_ID, full_name: 'Ana Teste', email: 'ana@teste.local', state: 'SP', city: 'Campinas', phone: '11987654321' }]);
  fakeDb.seed('brazilian_states', [{ abbreviation: 'SP', name: 'São Paulo' }, { abbreviation: 'RJ', name: 'Rio de Janeiro' }]);
  fakeDb.seed('brazilian_cities', [{ name: 'Campinas', state: 'SP' }, { name: 'São Paulo', state: 'SP' }]);
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <AccountSettings />
    </MemoryRouter>,
  );

describe('telefone', () => {
  it('máscara, dígitos e validação', () => {
    expect(formatPhone('11987654321')).toBe('(11) 98765-4321');
    expect(formatPhone('1133334444')).toBe('(11) 3333-4444');
    expect(formatPhone('119')).toBe('(11) 9');
    expect(phoneDigits('(11) 98765-4321')).toBe('11987654321');
    expect(isValidPhone('(11) 98765-4321')).toBe(true);
    expect(isValidPhone('(11) 3333-4444')).toBe(true);
    expect(isValidPhone('(11) 88765-4321')).toBe(false);
    expect(isValidPhone('(01) 3333-4444')).toBe(false);
    expect(isValidPhone('1198765')).toBe(false);
  });
});

describe('alterar dados da conta do paciente', () => {
  it('mostra estado, cidade e telefone atuais', async () => {
    renderPage();
    expect(await screen.findByLabelText('Telefone')).toHaveValue('(11) 98765-4321');
    await waitFor(() => expect(screen.getByLabelText('Estado')).toHaveTextContent('São Paulo'));
    expect(screen.getByLabelText('Cidade')).toHaveTextContent('Campinas');
  });

  it('salva o telefone novo só com dígitos', async () => {
    renderPage();
    const phone = await screen.findByLabelText('Telefone');
    fireEvent.change(phone, { target: { value: '21 99999 0000' } });
    expect(phone).toHaveValue('(21) 99999-0000');
    fireEvent.click(screen.getByRole('button', { name: /Salvar Informações/ }));
    await waitFor(() => expect(fakeDb.rows('patients')[0].phone).toBe('21999990000'));
    expect(fakeDb.rows('patients')[0]).toMatchObject({ state: 'SP', city: 'Campinas' });
    expect(fakeDb.authUpdates).toEqual([]);
    expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ title: 'Dados atualizados' }));
  });

  it('salva telefone fixo', async () => {
    renderPage();
    const phone = await screen.findByLabelText('Telefone');
    fireEvent.change(phone, { target: { value: '2133334444' } });
    expect(phone).toHaveValue('(21) 3333-4444');
    fireEvent.click(screen.getByRole('button', { name: /Salvar Informações/ }));
    await waitFor(() => expect(fakeDb.rows('patients')[0].phone).toBe('2133334444'));
  });

  it.each([['incompleto', '11 9999'], ['celular sem o 9', '11887654321'], ['DDD com zero', '0133334444'], ['vazio', '']])('telefone %s não salva', async (_label, value) => {
    renderPage();
    const phone = await screen.findByLabelText('Telefone');
    fireEvent.change(phone, { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Informações/ }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ description: 'Digite um telefone válido com DDD.' })));
    expect(fakeDb.rows('patients')[0].phone).toBe('11987654321');
  });

  it('e-mail novo pede confirmação pelo link', async () => {
    renderPage();
    const email = await screen.findByLabelText('Email');
    fireEvent.change(email, { target: { value: ' Nova@Teste.local ' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Informações/ }));
    await waitFor(() => expect(fakeDb.authUpdates).toEqual([{ email: 'nova@teste.local' }]));
    expect(await screen.findByText(/Confirmação pendente para nova@teste.local/)).toBeInTheDocument();
  });

  it('nome novo vai também para o login, que a barra lateral usa', async () => {
    renderPage();
    const name = await screen.findByLabelText('Nome Completo');
    fireEvent.change(name, { target: { value: 'Rodrigo Teste' } });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Informações/ }));
    await waitFor(() => expect(fakeDb.authUpdates).toEqual([{ data: { full_name: 'Rodrigo Teste' } }]));
    expect(fakeDb.rows('profiles')[0].full_name).toBe('Rodrigo Teste');
    expect(fakeDb.rows('patients')[0].full_name).toBe('Rodrigo Teste');
  });
});
