import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { fakeDb, fakeSupabase } from './fakeSupabase';

vi.mock('@/integrations/supabase/client', () => ({ supabase: fakeSupabase }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'pac-1' } }) }));
vi.mock('@/components/sos/FeedbackModal', () => ({ FeedbackModal: () => <div>avaliação aberta</div> }));
const appointments = vi.hoisted(() => ({ list: [] as unknown[] }));
vi.mock('@/hooks/useAppointments', () => ({ useAppointments: () => ({ fetchAppointmentHistory: async () => appointments.list }) }));

import { CareHistory } from '@/components/care/CareHistory';
import { appointmentToCare, careToCsv, filterCare, rangeLabel, sosToCare, type SosCareRow } from '@/lib/careHistory';

const local = (day: number, hour = 12) => new Date(2026, 11, day, hour).toISOString();
const sos = (id: string, over: Partial<SosCareRow> = {}): SosCareRow => ({
  id, created_at: local(20), accepted_at: null, accepted_by: null, started_at: null, ended_at: null, status: 'completed', duration: 900,
  end_reason: 'completed_by_psychologist', ended_by_type: 'psychologist', crisis_resolved: true, channel: 'video', video_room_id: null, ...over,
});
const appointment = (id: string, day: number, over = {}) => ({
  id, scheduled_at: local(day), status: 'completed', appointment_type: 'regular', duration: 50, psychologist: { full_name: 'Ana', specialization: 'Clínica' }, ...over,
});

beforeEach(() => {
  appointments.list = [appointment('a1', 10), appointment('a2', 15, { psychologist: { full_name: 'Bruno' }, status: 'cancelled' }), appointment('a3', 30, { status: 'scheduled' })];
  fakeDb.tables = {
    psychologists: [{ user_id: 'psi-1', full_name: 'Carla', specialization: 'TCC' }],
    emergency_requests: [
      { ...sos('s1', { accepted_by: 'psi-1', accepted_at: local(20), channel: 'text' }), patient_id: 'pac-1' },
      { ...sos('s2', { created_at: local(5), status: 'cancelled', duration: null, end_reason: 'expired' }), patient_id: 'pac-1' },
      { ...sos('s3', { status: 'pending' }), patient_id: 'pac-1' },
      { ...sos('s4'), patient_id: 'outro' },
    ],
    session_feedback: [],
  };
});

describe('regras do histórico de atendimentos', () => {
  const items = [5, 10, 15].map((d) => appointmentToCare(appointment(`x${d}`, d) as never));

  it('período inclui o primeiro e o último dia inteiros', () => {
    const range = { from: new Date(2026, 11, 5), to: new Date(2026, 11, 10) };
    expect(filterCare(items, { psychologist: 'all', range }).map((i) => i.id)).toEqual(['x5', 'x10']);
    const late = [appointmentToCare({ ...appointment('tarde', 10), scheduled_at: local(10, 23) } as never)];
    expect(filterCare(late, { psychologist: 'all', range })).toHaveLength(1);
    expect(filterCare(items, { psychologist: 'all', range: { from: new Date(2026, 11, 10) } }).map((i) => i.id)).toEqual(['x10']);
    expect(rangeLabel(range)).toBe('05/12/2026 a 10/12/2026');
  });

  it('avaliar SOS: só atendido, recente e sem queda do psicólogo', () => {
    const psychologists = new Map([['psi-1', { full_name: 'Carla', specialization: null }]]);
    const now = new Date(local(21)).getTime();
    const ok = { accepted_by: 'psi-1', started_at: local(20), video_room_id: 'sala' };
    expect(sosToCare(sos('1', ok), psychologists, now).canRate).toBe(true);
    expect(sosToCare(sos('2', { ...ok, end_reason: 'psychologist_dropped' }), psychologists, now).canRate).toBe(false);
    expect(sosToCare(sos('3', { ...ok, created_at: new Date(2026, 9, 1).toISOString() }), psychologists, now).canRate).toBe(false);
  });

  it('o arquivo tem as mesmas colunas nos dois tipos', () => {
    const header = (csv: string) => csv.split('\n')[0];
    expect(header(careToCsv(items))).toBe(header(careToCsv([sosToCare(sos('1'), new Map())])));
  });
});

describe('tela do histórico', () => {
  for (const [kind, name] of [['appointment', 'Ana'], ['sos', 'Carla']] as const) {
    it(`${kind}: filtros, arquivos e detalhes`, async () => {
      render(<CareHistory kind={kind} />);
      expect((await screen.findAllByText(name)).length).toBeGreaterThan(0);
      expect(screen.getByRole('combobox', { name: 'Psicólogo' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Filtrar por período' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'PDF' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'CSV' })).toBeEnabled();
      expect(screen.getAllByRole('button', { name: 'Detalhes' })).toHaveLength(2);
      fireEvent.click(screen.getAllByRole('button', { name: 'Detalhes' })[0]);
      const dialog = within(await screen.findByRole('dialog'));
      for (const label of ['Data e hora', 'Status', 'Psicólogo', 'Formato', 'Duração']) expect(dialog.getByText(label)).toBeInTheDocument();
    });
  }

  it('SOS sem psicólogo diz que não houve atendimento', async () => {
    render(<CareHistory kind="sos" />);
    expect((await screen.findAllByText('Sem atendimento')).length).toBeGreaterThan(0);
  });

  it('SOS recente: relata o problema pelos detalhes', async () => {
    const now = new Date().toISOString();
    const report = vi.fn((_params: unknown) => ({ data: { ok: true, refunded: false }, error: null }));
    fakeDb.rpcHandlers.report_sos_problem = (_db, params) => report(params);
    fakeDb.tables.emergency_requests = [
      { ...sos('s9', { accepted_by: 'psi-1', created_at: now, started_at: now }), patient_id: 'pac-1' },
    ];
    render(<CareHistory kind="sos" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Detalhes' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Relatar problema' }));
    expect(await screen.findByText('Relatar problema no SOS')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/O que aconteceu/), { target: { value: 'caiu' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar relato' }));
    await waitFor(() => expect(report).toHaveBeenCalledWith({ p_request_id: 's9', p_details: 'caiu' }));
  });
});
