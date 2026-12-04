import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { fakeDb, fakeSupabase } from './fakeSupabase';

vi.mock('@/integrations/supabase/client', () => ({ supabase: fakeSupabase }));
const toast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));

import AdminCareVoidSection from '@/components/admin/care/AdminCareVoidSection';
import { describeVoidEffects, type CareVoidStatus } from '@/lib/adminCare';

const base: CareVoidStatus = {
  kind: 'appointment',
  status: 'completed',
  can_void: true,
  voided_at: null,
  void_reason: null,
  voided_by_email: null,
  payout: 'paid',
  payout_amount: 85,
  restore: 'courtesy_credit',
};

const calls: { fn: string; params: Record<string, unknown> }[] = [];

beforeEach(() => {
  calls.length = 0;
  toast.mockReset();
  fakeDb.tables = {};
  fakeDb.rpcHandlers = {
    admin_care_void_status: (_db, params) => {
      calls.push({ fn: 'admin_care_void_status', params });
      return { data: base, error: null };
    },
    admin_void_care: (_db, params) => {
      calls.push({ fn: 'admin_void_care', params });
      return {
        data: { ...base, voided_at: '2026-12-04T15:00:00Z', void_reason: params.p_reason, voided_by_email: 'admin@soliv.dev' },
        error: null,
      };
    },
  };
});

describe('efeitos da anulação', () => {
  it('repasse: fora, sai ou vira desconto', () => {
    expect(describeVoidEffects({ ...base, payout: 'not_counted', payout_amount: null }).payout).toMatch(/não vai entrar/);
    expect(describeVoidEffects({ ...base, payout: 'pending' }).payout).toMatch(/sai do repasse.*R\$\s?85,00/);
    expect(describeVoidEffects(base).payout).toMatch(/descontado do próximo repasse/);
  });

  it('paciente: avulso, cota do mês, cortesia ou já devolvido', () => {
    expect(describeVoidEffects({ ...base, restore: 'extra_credit' }).patient).toMatch(/avulso/);
    expect(describeVoidEffects({ ...base, restore: 'quota' }).patient).toMatch(/a consulta do mês volta/);
    expect(describeVoidEffects(base).patient).toMatch(/uma consulta de cortesia/);
    expect(describeVoidEffects({ ...base, kind: 'sos', restore: 'already_returned' }).patient).toMatch(/já tinha voltado/);
  });
});

describe('seção de auditoria no detalhe do atendimento', () => {
  it('pede motivo, mostra o efeito e anula', async () => {
    render(<AdminCareVoidSection kind="appointment" id="apt-1" />);
    fireEvent.click(await screen.findByRole('button', { name: /Anular atendimento/ }));

    expect(await screen.findByText(/descontado do próximo repasse/)).toBeInTheDocument();
    expect(screen.getByText(/uma consulta de cortesia/)).toBeInTheDocument();

    const confirm = screen.getAllByRole('button', { name: /Anular atendimento/ }).at(-1)!;
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: 'curto' } });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: '  Transcrição mostra que não houve atendimento  ' } });
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);

    expect(await screen.findByTestId('care-voided')).toHaveTextContent('Transcrição mostra que não houve atendimento');
    expect(calls.find((c) => c.fn === 'admin_void_care')?.params).toEqual({
      p_kind: 'appointment',
      p_id: 'apt-1',
      p_reason: 'Transcrição mostra que não houve atendimento',
    });
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Atendimento anulado' })));
  });

  it('já anulado: mostra quando, quem e o motivo, sem botão', async () => {
    fakeDb.rpcHandlers.admin_care_void_status = () => ({
      data: { ...base, voided_at: '2026-12-01T12:00:00Z', void_reason: 'Paciente não foi atendido', voided_by_email: 'admin@soliv.dev' },
      error: null,
    });
    render(<AdminCareVoidSection kind="sos" id="sos-1" />);
    expect(await screen.findByTestId('care-voided')).toHaveTextContent('admin@soliv.dev');
    expect(screen.queryByRole('button', { name: /Anular/ })).toBeNull();
  });

  it('não concluído: explica e não oferece anular', async () => {
    fakeDb.rpcHandlers.admin_care_void_status = () => ({ data: { ...base, status: 'cancelled', can_void: false }, error: null });
    render(<AdminCareVoidSection kind="appointment" id="apt-2" />);
    expect(await screen.findByText(/Só atendimentos concluídos/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Anular/ })).toBeNull();
  });
});
