import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useState } from 'react';

const logMood = vi.fn(async () => true);
vi.mock('@/hooks/useMoodLog', () => ({ useMoodLog: () => ({ logMood, saving: false }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

let subscription: Record<string, unknown> | null = null;
vi.mock('@/contexts/SubscriptionContext', () => ({ useOptionalSubscription: () => subscription }));

import MoodCheckIn from '@/components/home/MoodCheckIn';
import HomeAllowanceLine from '@/components/home/HomeAllowanceLine';

const Mood = ({ initial = null }: { initial?: number | null }) => {
  const [value, setValue] = useState<number | null>(initial);
  return <MoodCheckIn currentValue={value} onMoodSelected={setValue} />;
};

const renderIn = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('Humor do dia na Home', () => {
  beforeEach(() => logMood.mockClear());

  it('sem registro hoje: as cinco opções à vista, sem abrir nada', () => {
    renderIn(<Mood />);
    expect(screen.getByRole('heading', { name: 'Como você está hoje?' })).toBeInTheDocument();
    for (const label of ['Muito Bem', 'Bem', 'Neutro', 'Mal', 'Muito Mal']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
  });

  it('tem "Ocultar" no canto; ao alterar, dá lugar a "Cancelar"', () => {
    renderIn(<Mood initial={4} />);
    fireEvent.click(screen.getByRole('button', { name: 'Alterar' }));
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ocultar' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByText(/Hoje:/)).toBeInTheDocument();
  });

  it('sem registro, mostra o botão "Ocultar"', () => {
    renderIn(<Mood />);
    expect(screen.getByRole('button', { name: 'Ocultar' })).toBeInTheDocument();
  });

  it('um toque registra e vira a linha "Hoje: …", sem caixa de recomendação', async () => {
    renderIn(<Mood />);
    fireEvent.click(screen.getByRole('button', { name: 'Mal' }));
    await waitFor(() => expect(screen.getByText('Mal')).toBeInTheDocument());
    expect(logMood).toHaveBeenCalledWith(2);
    expect(screen.getByText(/Hoje:/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Alterar' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByText(/registrado/i)).not.toBeInTheDocument();
  });

  it('"Alterar" reabre as opções; a mesma opção não grava de novo, outra troca', async () => {
    renderIn(<Mood initial={3} />);
    fireEvent.click(screen.getByRole('button', { name: 'Alterar' }));
    expect(screen.getByRole('button', { name: 'Neutro' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Neutro' }));
    expect(logMood).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Alterar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bem' }));
    await waitFor(() => expect(logMood).toHaveBeenCalledWith(4));
    expect(await screen.findByText('Bem')).toBeInTheDocument();
  });
});

const paid = (over: Record<string, unknown> = {}) => ({
  loading: false,
  subscribed: true,
  subscriptionTier: 'Flex',
  planLimits: { appointments: 1, sos_uses: 1 },
  planCanUseSos: true,
  planCanScheduleAppointment: true,
  extraCredits: { sos: 0, appointment: 0 },
  ...over,
});

describe('Disponível no mês, na Home', () => {
  it('plano com SOS e consulta: o que está disponível no mês, sem dados do plano', () => {
    subscription = paid({ subscriptionEnd: '2026-12-30T12:00:00Z' });
    renderIn(<HomeAllowanceLine />);
    expect(screen.queryByText(/Plano|Renova/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByTestId('home-allowance')).toHaveTextContent('1SOS');
    expect(screen.getByText('consulta')).toBeInTheDocument();
    expect(screen.getAllByText('disponível este mês')).toHaveLength(2);
  });

  it('cota usada e avulsos comprados', () => {
    subscription = paid({ planCanUseSos: false, planCanScheduleAppointment: false, extraCredits: { sos: 0, appointment: 3 } });
    renderIn(<HomeAllowanceLine />);
    expect(screen.getByTestId('home-allowance')).toHaveTextContent('0SOS');
    expect(screen.getAllByText('cota do mês já usada')).toHaveLength(2);
    expect(screen.getByTestId('home-allowance-extras')).toHaveTextContent('3avulsos');
    expect(screen.getByTestId('home-allowance-extras')).toHaveTextContent('consultas compradas');
  });

  it('plano Essencial (sem consulta agendada) não mostra a consulta', () => {
    subscription = paid({ subscriptionTier: 'Essencial', planLimits: { appointments: 0, sos_uses: 1 } });
    renderIn(<HomeAllowanceLine />);
    expect(screen.getByTestId('home-allowance')).toHaveTextContent('1SOS');
    expect(screen.queryByText('consulta')).not.toBeInTheDocument();
  });

  it('plano da empresa: também não mostra o benefício', () => {
    subscription = paid({ entitlementSource: 'organization', organizationName: 'Acme', subscriptionEnd: '2027-01-07T03:00:00Z' });
    renderIn(<HomeAllowanceLine />);
    expect(screen.getByTestId('home-allowance')).toBeInTheDocument();
    expect(screen.queryByText(/Benefício|Acme/)).not.toBeInTheDocument();
  });

  it('plano grátis: convite para conhecer os planos', () => {
    subscription = paid({ subscribed: false, subscriptionTier: null });
    renderIn(<HomeAllowanceLine />);
    expect(screen.getByText('Plano grátis')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Conhecer os planos/ })).toHaveAttribute('href', '/subscription-plans');
  });
});
