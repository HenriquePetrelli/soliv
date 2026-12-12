import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fakeDb, fakeSupabase } from './fakeSupabase';

vi.mock('@/integrations/supabase/client', () => ({ supabase: fakeSupabase }));
const toastMock = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMock }));

import LoginForm from '@/components/LoginForm';

const renderLogin = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<LoginForm onForgotPassword={() => {}} onSignUp={() => {}} />} />
        <Route path="/admin/verificacao" element={<p>Painel admin</p>} />
        <Route path="/home" element={<p>Home do paciente</p>} />
        <Route path="/psicologo/concluir-cadastro" element={<p>Concluir cadastro</p>} />
        <Route path="/psicologo/reenviar-crp" element={<p>Reenviar CRP</p>} />
      </Routes>
    </MemoryRouter>,
  );

const login = (email: string) => {
  fireEvent.change(screen.getByLabelText(/e-?mail/i), { target: { value: email } });
  fireEvent.change(screen.getByLabelText(/^senha$/i), { target: { value: 'segredo123' } });
  fireEvent.submit(screen.getByLabelText(/^senha$/i).closest('form')!);
};

beforeEach(() => {
  fakeDb.tables = {};
  fakeDb.rpcHandlers = {};
  fakeDb.currentUserId = null;
  fakeDb.loginUsers = {};
  fakeDb.loginErrors = {};
  fakeDb.bannedEmails = new Set();
  fakeDb.functionHandlers = {};
  toastMock.success.mockClear();
  toastMock.error.mockClear();
});

describe('login', () => {
  it('admin (sem linha em profiles) vai para o código de verificação, sem toast de erro', async () => {
    fakeDb.loginUsers['admin@veliv.com'] = { id: 'admin-1' };
    fakeDb.rpcHandlers.is_super_admin = (_db, params) => ({ data: params.user_id_param === 'admin-1', error: null });
    renderLogin();
    login('admin@veliv.com');
    expect(await screen.findByText('Painel admin')).toBeInTheDocument();
    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it('paciente segue para a home', async () => {
    fakeDb.loginUsers['ana@x.com'] = { id: 'p1' };
    fakeDb.rpcHandlers.is_super_admin = () => ({ data: false, error: null });
    fakeDb.seed('profiles', [{ user_id: 'p1', user_type: 'patient', full_name: 'Ana' }]);
    renderLogin();
    login('ana@x.com');
    expect(await screen.findByText('Home do paciente')).toBeInTheDocument();
  });

  it('conta sem perfil e sem ser admin: avisa e não deixa a sessão aberta', async () => {
    fakeDb.loginUsers['orfa@x.com'] = { id: 'o1' };
    fakeDb.rpcHandlers.is_super_admin = () => ({ data: false, error: null });
    renderLogin();
    login('orfa@x.com');
    await waitFor(() => expect(toastMock.error).toHaveBeenCalled());
    expect(fakeDb.currentUserId).toBeNull();
  });

  it('e-mail com espaço e maiúscula entra normalmente', async () => {
    fakeDb.loginUsers['ana@x.com'] = { id: 'p1' };
    fakeDb.rpcHandlers.is_super_admin = () => ({ data: false, error: null });
    fakeDb.seed('profiles', [{ user_id: 'p1', user_type: 'patient', full_name: 'Ana' }]);
    renderLogin();
    login('  Ana@X.com ');
    expect(await screen.findByText('Home do paciente')).toBeInTheDocument();
  });

  it('psicólogo que confirmou o e-mail e ainda não enviou o documento vai concluir o cadastro', async () => {
    fakeDb.loginUsers['psi@x.com'] = { id: 's1' };
    fakeDb.rpcHandlers.is_super_admin = () => ({ data: false, error: null });
    fakeDb.seed('profiles', [{ user_id: 's1', user_type: 'psychologist', full_name: 'Psi' }]);
    renderLogin();
    login('psi@x.com');
    expect(await screen.findByText('Concluir cadastro')).toBeInTheDocument();
  });

  const rejectedState = (kind: 'corrigivel' | 'fraude') => ({
    data: {
      is_admin: false,
      profile: { user_type: 'psychologist', full_name: 'Psi' },
      patient: null,
      psychologist: { approved: false, approval_status: 'rejected', is_blocked: false, blocked_until: null, blocked_reason: null, rejection_kind: kind, rejected_at: '2026-12-01T00:00:00Z' },
      registration: { status: 'rejected', rejected_at: '2026-12-01T00:00:00Z', rejection_reason: 'CRP cancelado' },
      rejection: { is_rejected: true, should_show_rejection_message: true, should_cleanup: false },
    },
    error: null,
  });

  it('recusa corrigível: entra para reenviar o CRP (mesmo depois de 3 dias)', async () => {
    fakeDb.loginUsers['rec@x.com'] = { id: 'r1' };
    fakeDb.rpcHandlers.get_login_state = () => rejectedState('corrigivel');
    renderLogin();
    login('rec@x.com');
    expect(await screen.findByText('Reenviar CRP')).toBeInTheDocument();
    expect(toastMock.error).not.toHaveBeenCalled();
  });

  it('recusa por fraude: só o aviso, e sai da conta', async () => {
    fakeDb.loginUsers['fra@x.com'] = { id: 'f1' };
    fakeDb.rpcHandlers.get_login_state = () => rejectedState('fraude');
    renderLogin();
    login('fra@x.com');
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(expect.stringContaining('não foi aprovado'), expect.anything()));
    expect(screen.queryByText('Reenviar CRP')).not.toBeInTheDocument();
  });

  it('senha errada sem bloqueio: mensagem de senha incorreta', async () => {
    fakeDb.rpcHandlers.login_register_failure = () => ({ data: { locked: false, retry_after_seconds: 0, remaining: 3 }, error: null });
    renderLogin();
    login('ana@x.com');
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith('E-mail ou senha incorretos.'));
  });

  it('última tentativa antes do bloqueio: avisa', async () => {
    fakeDb.rpcHandlers.login_register_failure = () => ({ data: { locked: false, retry_after_seconds: 0, remaining: 1 }, error: null });
    renderLogin();
    login('ana@x.com');
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(expect.stringMatching(/Mais uma tentativa errada/), expect.anything()));
  });

  it('5ª senha errada pausa o login com prazo e trava o botão', async () => {
    fakeDb.rpcHandlers.login_register_failure = () => ({ data: { locked: true, retry_after_seconds: 60, remaining: 0 }, error: null });
    renderLogin();
    login('ana@x.com');
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith(expect.stringMatching(/Muitas tentativas de login.*1 minuto/), expect.anything()),
    );
    expect(await screen.findByRole('button', { name: /Tente de novo em 1:00|Tente de novo em 0:5/ })).toBeDisabled();
  });

  it('conta já pausada: nem confere a senha', async () => {
    fakeDb.loginUsers['ana@x.com'] = { id: 'p1' };
    fakeDb.rpcHandlers.login_lock_status = () => ({ data: { locked: true, retry_after_seconds: 300 }, error: null });
    renderLogin();
    login('ana@x.com');
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(expect.stringMatching(/5 minutos/), expect.anything()));
    expect(fakeDb.currentUserId).toBeNull();
  });

  it('servidor recusa a conta pausada (hook de senha): mostra o prazo, não erro genérico', async () => {
    fakeDb.loginUsers['ana@x.com'] = { id: 'p1' };
    fakeDb.loginErrors['ana@x.com'] = { message: 'Muitas tentativas de login.', status: 400 };
    let calls = 0;
    // 1ª consulta (antes de conferir a senha): livre; depois da recusa: pausada.
    fakeDb.rpcHandlers.login_lock_status = () => {
      calls += 1;
      return { data: calls === 1 ? { locked: false, retry_after_seconds: 0 } : { locked: true, retry_after_seconds: 300 }, error: null };
    };
    renderLogin();
    login('ana@x.com');
    await waitFor(() => expect(toastMock.error).toHaveBeenCalledWith(expect.stringMatching(/Muitas tentativas de login.*5 minutos/), expect.anything()));
    expect(fakeDb.currentUserId).toBeNull();
  });

  it('conta bloqueada pelo admin: a mensagem de erro traz o motivo escrito pelo admin', async () => {
    fakeDb.bannedEmails.add('ana@x.com');
    fakeDb.functionHandlers['account-block-status'] = () => ({
      data: { block: { is_blocked: true, blocked_until: null, blocked_reason: 'Mensagens ofensivas no grupo' } },
      error: null,
    });
    renderLogin();
    login('ana@x.com');
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith(
        'Sua conta está bloqueada. Motivo: Mensagens ofensivas no grupo',
        expect.anything(),
      ),
    );
  });

  it('conta bloqueada sem conseguir o motivo: mensagem genérica', async () => {
    fakeDb.bannedEmails.add('ana@x.com');
    renderLogin();
    login('ana@x.com');
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith(expect.stringMatching(/bloqueada.*fale com o suporte/), expect.anything()),
    );
  });

  it('psicólogo bloqueado que ainda consegue a sessão: motivo na mensagem e sai da conta', async () => {
    fakeDb.loginUsers['psi-bloq@x.com'] = { id: 's-bloq' };
    fakeDb.rpcHandlers.get_login_state = () => ({
      data: {
        is_admin: false,
        profile: { user_type: 'psychologist' },
        patient: null,
        psychologist: { approved: true, approval_status: 'approved', is_blocked: true, blocked_until: null, blocked_reason: 'CRP irregular' },
        registration: null,
        rejection: null,
      },
      error: null,
    });
    renderLogin();
    login('psi-bloq@x.com');
    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith('Sua conta está bloqueada. Motivo: CRP irregular', expect.anything()),
    );
    expect(fakeDb.currentUserId).toBeNull();
  });
});
