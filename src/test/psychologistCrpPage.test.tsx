import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  state: null as unknown,
  resubmit: vi.fn(),
  signOut: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: { user: { id: 'u1' } } } }),
      signOut: mocks.signOut,
    },
    rpc: () => Promise.resolve({ data: mocks.state, error: null }),
  },
}));
vi.mock('@/services/psychologist.service', () => ({ PsychologistService: { resubmitCrp: mocks.resubmit } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import PsychologistCrp from '@/pages/PsychologistCrp';

const approved = {
  crp_number: '08/09958',
  approval_status: 'approved',
  crp_access: 'liberado',
  crp_status: 'ativo',
  crp_situacao: 'ATIVO',
  crp_verified_at: new Date().toISOString(),
  crp_grace_until: null,
  crp_scheduled_grace_until: null,
  crp_pending_reason: null,
  crp_previous_number: null,
  crp_change_requested_at: null,
  crp_resubmissions: 0,
  rejection_kind: null,
  rejection_reason: null,
  rejected_at: null,
  open_request: false,
};

const file = new File(['x'], 'crp.pdf', { type: 'application/pdf' });

describe('Tela Meu CRP', () => {
  beforeEach(() => {
    mocks.resubmit.mockReset();
    mocks.signOut.mockClear();
  });

  it('número novo: avisa que SOS e pedidos novos param, e envia a troca', async () => {
    mocks.state = approved;
    mocks.resubmit.mockResolvedValue({ success: true, kind: 'troca' });
    render(<MemoryRouter><PsychologistCrp /></MemoryRouter>);

    const input = await screen.findByLabelText(/Número do CRP/);
    expect(input).toHaveValue('08/09958');
    fireEvent.change(input, { target: { value: '06/123456' } });
    expect(screen.getByText(/não recebe SOS nem pedidos novos/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Documento do CRP'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar novo CRP' }));
    await waitFor(() => expect(mocks.resubmit).toHaveBeenCalledWith('06/123456', file));
    expect(await screen.findByText(/Recebemos o novo CRP/)).toBeInTheDocument();
  });

  it('recusado corrigível (fora do painel): reenvia e sai da conta até a nova análise', async () => {
    mocks.state = { ...approved, approval_status: 'rejected', crp_access: 'suspenso', rejection_kind: 'corrigivel', rejected_at: new Date().toISOString(), rejection_reason: 'CRP cancelado no CFP' };
    mocks.resubmit.mockResolvedValue({ success: true, kind: 'reenvio_cadastro' });
    render(<MemoryRouter><PsychologistCrp standalone /></MemoryRouter>);

    expect(await screen.findByText(/Motivo: CRP cancelado no CFP/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Documento do CRP'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar CRP' }));
    expect(await screen.findByText(/voltou para análise/)).toBeInTheDocument();
    expect(mocks.signOut).toHaveBeenCalled();
  });

  it('recusado por fraude: sem formulário', async () => {
    mocks.state = { ...approved, approval_status: 'rejected', rejection_kind: 'fraude', rejected_at: new Date().toISOString() };
    render(<MemoryRouter><PsychologistCrp standalone /></MemoryRouter>);
    expect(await screen.findByText(/não pode ser reenviado/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Número do CRP/)).not.toBeInTheDocument();
  });

  it('CRP sem região: não envia', async () => {
    mocks.state = approved;
    render(<MemoryRouter><PsychologistCrp /></MemoryRouter>);
    const input = await screen.findByLabelText(/Número do CRP/);
    fireEvent.change(input, { target: { value: '9958' } });
    fireEvent.change(screen.getByLabelText('Documento do CRP'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: /Enviar/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('região');
    expect(mocks.resubmit).not.toHaveBeenCalled();
  });
});
