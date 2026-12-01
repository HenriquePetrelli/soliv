import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { useState } from 'react';

const logMood = vi.fn(async () => true);
vi.mock('@/hooks/useMoodLog', () => ({ useMoodLog: () => ({ logMood, saving: false }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

let subscription: Record<string, unknown> | null = null;
vi.mock('@/contexts/SubscriptionContext', () => ({ useOptionalSubscription: () => subscription }));

import MoodCheckin from '@/components/home/MoodCheckin';
import HomeAllowanceLine from '@/components/home/HomeAllowanceLine';

const Mood = ({ initial = null }: { initial?: number | null }) => {
  const [value, setValue] = useState<number | null>(initial);
  return <MoodCheckin currentValue={value} onMoodSelected={setValue} />;
};

const renderIn = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('Humor do dia na Home', () => {
  beforeEach(() => logMood.mockClear());

  it('mostra as cinco opções sem precisar abrir nada', () => {
    renderIn(<Mood />);
    expect(screen.getByRole('heading', { name: 'Como você está agora?' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(5);
  });

  it('num dia pesado, sugere respirar ou escrever e lembra o SOS e o CVV', async () => {
    renderIn(<Mood />);
    fireEvent.click(screen.getByRole('radio', { name: 'Mal' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Mal' })).toHaveAttribute('aria-checked', 'true'));
    expect(logMood).toHaveBeenCalledWith(2);
    expect(screen.getByRole('link', { name: /Respirar 1 minuto/ })).toHaveAttribute('href', '/breathing');
    expect(screen.getByRole('link', { name: /Escrever o que sente/ })).toHaveAttribute('href', '/journal');
    expect(screen.getByRole('link', { name: '188' })).toHaveAttribute('href', 'tel:188');
  });

  it('num dia bom, sugere guardar o que foi bom, sem o aviso de crise', () => {
    renderIn(<Mood initial={5} />);
    expect(screen.getByRole('heading', { name: 'Seu humor de hoje' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Anotar no diário/ })).toHaveAttribute('href', '/journal');
    expect(screen.queryByRole('link', { name: '188' })).not.toBeInTheDocument();
  });

  it('tocar de novo na mesma opção não grava outra vez; outra opção troca', async () => {
    renderIn(<Mood initial={3} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Neutro' }));
    expect(logMood).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('radio', { name: 'Bem' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Bem' })).toHaveAttribute('aria-checked', 'true'));
    expect(logMood).toHaveBeenCalledWith(4);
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

describe('Selos do plano na Home', () => {
  it('plano com SOS e consulta: diz o que ainda está disponível no mês', () => {
    subscription = paid();
    renderIn(<HomeAllowanceLine />);
    expect(screen.getByText('1 SOS disponível')).toBeInTheDocument();
    expect(screen.getByText('1 consulta disponível')).toBeInTheDocument();
  });

  it('cota usada e avulsos comprados', () => {
    subscription = paid({ planCanUseSos: false, planCanScheduleAppointment: false, extraCredits: { sos: 0, appointment: 2 } });
    renderIn(<HomeAllowanceLine />);
    expect(screen.getByText('SOS do mês usado')).toBeInTheDocument();
    expect(screen.getByText('Consulta do mês usada')).toBeInTheDocument();
    expect(screen.getByTestId('home-allowance-extras')).toHaveTextContent('+ 2 consultas avulsas');
  });

  it('plano Essencial (sem consulta agendada) não mostra o selo de consulta', () => {
    subscription = paid({ subscriptionTier: 'Essencial', planLimits: { appointments: 0, sos_uses: 1 } });
    renderIn(<HomeAllowanceLine />);
    expect(screen.getByText('1 SOS disponível')).toBeInTheDocument();
    expect(screen.queryByText(/consulta/)).not.toBeInTheDocument();
  });

  it('plano grátis: convite discreto para os planos', () => {
    subscription = paid({ subscribed: false, subscriptionTier: null });
    renderIn(<HomeAllowanceLine />);
    expect(screen.getByRole('link', { name: /Plano grátis/ })).toHaveAttribute('href', '/subscription-plans');
  });
});
