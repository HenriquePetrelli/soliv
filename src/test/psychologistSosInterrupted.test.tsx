import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { fakeDb, fakeSupabase } from './fakeSupabase';

vi.mock('@/integrations/supabase/client', () => ({ supabase: fakeSupabase }));
vi.mock('@/lib/currentUser', () => ({ getSessionUser: async () => ({ data: { user: { id: 'psi-1' } } }) }));
vi.mock('@/hooks/usePsychologistSchedule', () => ({
  usePsychologistSchedule: () => ({ fetchAppointmentHistory: async () => ({ appointments: [] }), updateAppointment: vi.fn() }),
}));
vi.mock('@/components/psychologist/PostCrisisPlanSummary', () => ({ default: () => null }));
vi.mock('@/components/calls/CallTranscriptSection', () => ({ default: () => null }));

import ConsultationHistory from '@/components/psychologist/ConsultationHistory';

describe('histórico do psicólogo: SOS interrompido', () => {
  it('confirma a interrupção e o SOS fica anulado', async () => {
    const now = new Date().toISOString();
    const report = vi.fn((_params: unknown) => ({ data: { ok: true, refunded: true }, error: null }));
    fakeDb.rpcHandlers.report_sos_problem = (_db, params) => report(params);
    fakeDb.tables = {
      emergency_requests: [
        { id: 's1', accepted_by: 'psi-1', status: 'completed', created_at: now, started_at: now, voided_at: null, patient_details: { full_name: 'Paula' } },
      ],
      session_feedback: [],
    };
    render(<ConsultationHistory />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Ver' }))[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'SOS interrompido' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirmar interrupção' }));
    await waitFor(() => expect(report).toHaveBeenCalledWith({ p_request_id: 's1', p_details: undefined }));
    expect((await screen.findAllByTestId('voided-badge')).length).toBeGreaterThan(0);
  });
});
