import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { useState } from 'react';

const logMood = vi.fn(async () => true);
vi.mock('@/hooks/useMoodLog', () => ({ useMoodLog: () => ({ logMood, saving: false }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

let subscription: Record<string, unknown> | null = null;
vi.mock('@/contexts/SubscriptionContext', () => ({ useOptionalSubscription: () => subscription }));

import MoodCheckIn from '@/components/home/MoodCheckIn';
import HomeAllowanceLine from '@/components/home/HomeAllowanceLine';
import { onSosPrompt } from '@/lib/sosPrompt';

const Path = () => <span data-testid="path">{useLocation().pathname}</span>;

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

  it('já registrado: o título diz o humor e as opções seguem à vista', () => {
    renderIn(<Mood initial={4} />);
    expect(screen.getByRole('heading', { name: 'Hoje você está: Bem' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bem' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Mal' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Ocultar' })).toBeInTheDocument();
  });

  it('sem registro, mostra o botão "Ocultar"', () => {
    renderIn(<Mood />);
    expect(screen.getByRole('button', { name: 'Ocultar' })).toBeInTheDocument();
  });

  it('um toque registra e marca a opção, sem caixa de recomendação', async () => {
    renderIn(<Mood />);
    fireEvent.click(screen.getByRole('button', { name: 'Mal' }));
    expect(await screen.findByRole('heading', { name: 'Hoje você está: Mal' })).toBeInTheDocument();
    expect(logMood).toHaveBeenCalledWith(2);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('a mesma opção não grava de novo; outra troca', async () => {
    renderIn(<Mood initial={3} />);
    fireEvent.click(screen.getByRole('button', { name: 'Neutro' }));
    expect(logMood).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Bem' }));
    await waitFor(() => expect(logMood).toHaveBeenCalledWith(4));
    expect(await screen.findByRole('heading', { name: 'Hoje você está: Bem' })).toBeInTheDocument();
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
    expect(screen.getByRole('button', { name: '1 SOS, disponível este mês' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 consulta, disponível este mês' })).toBeInTheDocument();
  });

  it('cota usada e avulsos comprados', () => {
    subscription = paid({ planCanUseSos: false, planCanScheduleAppointment: false, extraCredits: { sos: 0, appointment: 3 } });
    renderIn(<HomeAllowanceLine />);
    expect(screen.getByRole('button', { name: '0 SOS, cota do mês já usada' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '0 consulta, cota do mês já usada' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3 avulsos, consultas compradas' })).toBeInTheDocument();
  });

  it('SOS abre a confirmação, sem sair da Home; consulta e avulsos abrem Consultas', () => {
    const onPrompt = vi.fn();
    const stop = onSosPrompt(onPrompt);
    subscription = paid({ extraCredits: { sos: 0, appointment: 3 } });
    for (const [name, path] of [[/SOS/, '/home'], [/consulta,/, '/appointments'], [/avulsos/, '/appointments']] as const) {
      const { unmount } = render(
        <MemoryRouter initialEntries={['/home']}>
          <HomeAllowanceLine />
          <Path />
        </MemoryRouter>,
      );
      fireEvent.click(screen.getByRole('button', { name }));
      expect(screen.getByTestId('path')).toHaveTextContent(path);
      unmount();
    }
    expect(onPrompt).toHaveBeenCalledTimes(1);
    stop();
  });

  it('só avulsos de SOS: abre a confirmação do SOS', () => {
    const onPrompt = vi.fn();
    const stop = onSosPrompt(onPrompt);
    subscription = paid({ extraCredits: { sos: 2, appointment: 0 } });
    renderIn(<HomeAllowanceLine />);
    fireEvent.click(screen.getByRole('button', { name: '2 avulsos, SOS comprados' }));
    expect(onPrompt).toHaveBeenCalledTimes(1);
    stop();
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
