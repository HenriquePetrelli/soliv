import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { fakeDb, fakeSupabase } from './fakeSupabase';

const sonnerError = vi.fn();
const toastSpy = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: fakeSupabase }));
vi.mock('sonner', () => ({ toast: { error: (...a: unknown[]) => sonnerError(...a), success: vi.fn() } }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: toastSpy }) }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ signOut: vi.fn() }) }));
vi.mock('@/components/PushNotificationToggle', () => ({ PushNotificationToggle: () => null }));
vi.mock('@/components/ThemeToggle', () => ({ ThemeToggle: () => null }));
vi.mock('@/components/StateCityFields', () => ({ default: () => null }));

import { EditPatientModal } from '@/components/admin/EditPatientModal';
import PsychologistProfile from '@/pages/PsychologistProfile';
import type { AdminPatient } from '@/hooks/usePatientManagement';

const PSY = 'c0000000-0000-0000-0000-00000000000c';

beforeEach(() => {
  sonnerError.mockClear();
  toastSpy.mockClear();
  fakeDb.writes = [];
  fakeDb.rpcHandlers = {};
  fakeDb.functionHandlers = {};
});

describe('admin: editar telefone do paciente', () => {
  const patient = {
    id: 'pac-1', full_name: 'Ana Teste', email: 'ana@teste.local', cpf: '52998224725',
    phone: '11987654321', state: 'SP', city: 'Campinas',
  } as unknown as AdminPatient;
  let sent: Record<string, unknown>[];

  beforeEach(() => {
    sent = [];
    fakeDb.functionHandlers['admin-update-patient'] = (body) => {
      sent.push(body);
      return { data: { message: 'Paciente atualizado' }, error: null };
    };
  });

  const renderModal = () => render(<EditPatientModal open onOpenChange={vi.fn()} patient={patient} onSaved={vi.fn()} />);
  const save = () => fireEvent.click(screen.getByRole('button', { name: /Salvar/ }));

  it('mostra o telefone atual com máscara', () => {
    renderModal();
    expect(screen.getByLabelText('Telefone')).toHaveValue('(11) 98765-4321');
  });

  it('salva o telefone novo só com dígitos', async () => {
    renderModal();
    const phone = screen.getByLabelText('Telefone');
    fireEvent.change(phone, { target: { value: '2133334444' } });
    expect(phone).toHaveValue('(21) 3333-4444');
    save();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].phone).toBe('2133334444');
  });

  it.each([['incompleto', '11 9999'], ['celular sem o 9', '11887654321'], ['DDD com zero', '0133334444']])(
    'telefone %s não é enviado',
    async (_label, value) => {
      renderModal();
      fireEvent.change(screen.getByLabelText('Telefone'), { target: { value } });
      save();
      await waitFor(() => expect(sonnerError).toHaveBeenCalledWith('Digite um telefone válido com DDD'));
      expect(sent).toHaveLength(0);
    },
  );

  it('telefone em branco pode ser salvo (apaga o telefone)', async () => {
    renderModal();
    fireEvent.change(screen.getByLabelText('Telefone'), { target: { value: '' } });
    save();
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].phone).toBe('');
  });
});

describe('psicólogo: editar telefone no Perfil', () => {
  beforeEach(() => {
    fakeDb.currentUserId = PSY;
    (fakeSupabase.auth as Record<string, unknown>).getSession = async () => ({
      data: { session: { user: { id: PSY, email: 'psi@teste.local' } } },
      error: null,
    });
    fakeDb.seed('psychologists', [{ user_id: PSY, full_name: 'Psi Teste', specialization: 'Ansiedade', bio: 'Bio', state: 'SP', city: 'Campinas', phone: '11987654321' }]);
    fakeDb.rpcHandlers.get_my_psychologist_private = (db) => ({ data: [{ phone: db.rows('psychologists')[0].phone }], error: null });
  });

  const renderPage = () =>
    render(
      <MemoryRouter>
        <PsychologistProfile />
      </MemoryRouter>,
    );

  const startEditing = async () => {
    const phone = await screen.findByLabelText('Telefone');
    await waitFor(() => expect(phone).toHaveValue('(11) 98765-4321'));
    fireEvent.click(screen.getByRole('button', { name: 'Editar telefone' }));
    return phone;
  };
  const save = (phone: HTMLElement) => fireEvent.click(phone.parentElement!.querySelector('button')!);

  it('salva o telefone novo só com dígitos', async () => {
    renderPage();
    const phone = await startEditing();
    fireEvent.change(phone, { target: { value: '21 3333 4444' } });
    expect(phone).toHaveValue('(21) 3333-4444');
    save(phone);
    await waitFor(() => expect(fakeDb.rows('psychologists')[0].phone).toBe('2133334444'));
    expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ title: 'Telefone atualizado' }));
  });

  it.each([['incompleto', '11 9999'], ['celular sem o 9', '11887654321'], ['vazio', '']])(
    'telefone %s não salva',
    async (_label, value) => {
      renderPage();
      const phone = await startEditing();
      fireEvent.change(phone, { target: { value } });
      save(phone);
      await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ title: 'Digite um telefone válido com DDD' })));
      expect(fakeDb.rows('psychologists')[0].phone).toBe('11987654321');
    },
  );
});
