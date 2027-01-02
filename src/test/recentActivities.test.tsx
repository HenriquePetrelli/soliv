import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { fakeSupabase } from './fakeSupabase';

vi.mock('@/integrations/supabase/client', () => ({ supabase: fakeSupabase }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'pac-1' } }) }));
vi.mock('@/components/progress/MoodTrendChart', () => ({ MoodTrendChart: () => null }));
vi.mock('@/components/goals/WeeklyGoalsSection', () => ({ default: () => null }));
vi.mock('@/components/progress/InsightsCard', () => ({ default: () => null }));
vi.mock('@/components/progress/QuestionnairesCard', () => ({ default: () => null }));
vi.mock('@/hooks/useActivityFeed', () => {
  const date = '2027-01-02T12:00:00Z';
  const items = [
    { id: '1', name: 'SOS de Emergência', date, category: 'activity', icon: 'sos' },
    { id: '2', name: 'Consulta com Psicólogo', date, category: 'activity', icon: 'appointment' },
    { id: '3', name: 'Registro de Humor', date, category: 'activity', icon: 'mood' },
  ];
  return { useActivityFeed: () => ({ loading: false, items }) };
});

import Statistics from '@/pages/Statistics';

describe('Atividades recentes', () => {
  it('não mostra SOS nem consultas', async () => {
    render(<MemoryRouter><Statistics /></MemoryRouter>);
    expect(await screen.findByText('Registro de Humor')).toBeInTheDocument();
    expect(screen.queryByText('SOS de Emergência')).not.toBeInTheDocument();
    expect(screen.queryByText('Consulta com Psicólogo')).not.toBeInTheDocument();
  });
});
