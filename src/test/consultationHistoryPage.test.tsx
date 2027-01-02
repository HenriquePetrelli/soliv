import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
vi.mock('@/components/ExtraPurchaseDialog', () => ({ default: () => null }));
vi.mock('@/components/PatientBottomNav', () => ({ default: () => null }));
vi.mock('@/components/appointments/AppointmentScheduler', () => ({ AppointmentScheduler: () => null }));
vi.mock('@/components/appointments/UpcomingAppointments', () => ({ UpcomingAppointments: () => null }));
vi.mock('@/components/appointments/AppointmentHistory', () => ({ AppointmentHistory: () => <div>lista do histórico</div> }));
vi.mock('@/contexts/SubscriptionContext', () => ({
  useSubscription: () => ({ subscriptionTier: null, extraCredits: { sos: 0, appointment: 0 }, checkSubscription: vi.fn() }),
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'pac-1' } }) }));
vi.mock('@/components/sos/SosHistoryPanel', () => ({ SosHistoryPanel: ({ patientId }: { patientId: string }) => <div>sos de {patientId}</div> }));
vi.mock('@/hooks/useActivityFeed', () => ({
  useActivityFeed: () => ({
    loading: false,
    items: [
      { id: '1', name: 'SOS de Emergência', date: '2027-01-02T12:00:00Z', category: 'activity', icon: 'sos' },
      { id: '2', name: 'Respiração Guiada', date: '2027-01-02T12:00:00Z', category: 'activity', icon: 'breathing' },
    ],
  }),
}));

import ActivityHistory from '@/pages/ActivityHistory';
import Appointments from '@/pages/Appointments';
import ConsultationHistory from '@/pages/ConsultationHistory';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/appointments" element={<Appointments />} />
        <Route path="/statistics" element={<div>meu progresso</div>} />
        <Route path="/statistics/consultations" element={<ConsultationHistory />} />
      </Routes>
    </MemoryRouter>,
  );

describe('histórico de consultas em Meu progresso', () => {
  it('Consultas só tem o botão, que abre o histórico e volta para Consultas', () => {
    renderAt('/appointments');
    expect(screen.queryByText('lista do histórico')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver histórico de consultas' }));
    expect(screen.getByText('lista do histórico')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.getByRole('button', { name: 'Ver histórico de consultas' })).toBeInTheDocument();
  });

  it('filtra por consulta agendada ou SOS', () => {
    renderAt('/statistics/consultations');
    expect(screen.getByText('lista do histórico')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'SOS' }));
    expect(screen.getByText('sos de pac-1')).toBeInTheDocument();
    expect(screen.queryByText('lista do histórico')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Consultas agendadas' }));
    expect(screen.getByText('lista do histórico')).toBeInTheDocument();
  });

  it('o Histórico completo não mostra o SOS', () => {
    render(<MemoryRouter><ActivityHistory /></MemoryRouter>);
    expect(screen.getByText('Respiração Guiada')).toBeInTheDocument();
    expect(screen.queryByText(/SOS/)).not.toBeInTheDocument();
  });

  it('aberto por Meu progresso, volta para Meu progresso', () => {
    renderAt('/statistics/consultations');
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.getByText('meu progresso')).toBeInTheDocument();
  });
});
