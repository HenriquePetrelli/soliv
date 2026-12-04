import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { fakeDb, fakeSupabase } from './fakeSupabase';

vi.mock('@/integrations/supabase/client', () => ({ supabase: fakeSupabase }));

import AdminCareList from '@/components/admin/care/AdminCareList';
import { SosHistoryPanel } from '@/components/sos/SosHistoryPanel';
import { SOS_HISTORY_SELECT } from '@/lib/sosHistory';

const listRow = (id: string, voided_at: string | null) => ({
  id,
  scheduled_at: '2026-11-20T13:00:00Z',
  status: 'completed',
  voided_at,
  psychologist_id: 'psi-1',
  psychologist_name: 'Beto',
  patient_id: 'pac-1',
  patient_name: 'Ana',
  call_seconds: 600,
  transcription_consent: false,
  has_transcript: false,
  patient_rating: null,
  psychologist_rating: null,
});

beforeEach(() => {
  fakeDb.tables = {};
  fakeDb.rpcHandlers = {
    admin_list_appointments: () => ({
      data: { total: 2, rows: [listRow('apt-ok', null), listRow('apt-void', '2026-12-01T12:00:00Z')] },
      error: null,
    }),
  };
});

describe('selo Anulado', () => {
  it('lista de atendimentos do admin: anulado no lugar do status', async () => {
    render(<AdminCareList kind="appointment" title="Consultas" onSelect={() => {}} />);
    const list = await screen.findByTestId('admin-care-list');
    const items = within(list).getAllByRole('listitem');
    expect(within(items[0]).getByText('Realizada')).toBeInTheDocument();
    expect(within(items[0]).queryByTestId('voided-badge')).toBeNull();
    expect(within(items[1]).getByTestId('voided-badge')).toHaveTextContent('Anulado');
    expect(within(items[1]).queryByText('Realizada')).toBeNull();
  });

  it('histórico de SOS do paciente: busca voided_at e mostra o selo', async () => {
    expect(SOS_HISTORY_SELECT).toContain('voided_at');
    fakeDb.tables.emergency_requests = [
      { id: 'sos-1', patient_id: 'pac-1', created_at: '2026-11-21T10:00:00Z', status: 'completed', voided_at: '2026-12-01T12:00:00Z' },
      { id: 'sos-2', patient_id: 'pac-1', created_at: '2026-11-20T10:00:00Z', status: 'completed', voided_at: null },
    ];
    render(<SosHistoryPanel patientId="pac-1" />);
    expect(await screen.findByTestId('voided-badge')).toBeInTheDocument();
    expect(screen.getAllByTestId('voided-badge')).toHaveLength(1);
  });
});
