import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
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

  it('já registrado: uma linha com "Alterar", sem as opções', () => {
    renderIn(<Mood initial={4} />);
    expect(screen.getByRole('heading', { name: 'Hoje você está Bem' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Alterar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ocultar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mal' })).not.toBeInTheDocument();
  });

  it('sem registro, mostra o botão "Ocultar"', () => {
    renderIn(<Mood />);
    expect(screen.getByRole('button', { name: 'Ocultar' })).toBeInTheDocument();
  });

  it('um toque registra e encolhe, sem caixa de recomendação', async () => {
    renderIn(<Mood />);
    fireEvent.click(screen.getByRole('button', { name: 'Mal' }));
    expect(await screen.findByRole('heading', { name: 'Hoje você está Mal' })).toBeInTheDocument();
    expect(logMood).toHaveBeenCalledWith(2);
    expect(screen.getByRole('button', { name: 'Alterar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Neutro' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('"Alterar" reabre as opções e vira "Ocultar"; escolher encolhe de novo', async () => {
    renderIn(<Mood initial={3} />);
    fireEvent.click(screen.getByRole('button', { name: 'Alterar' }));
    expect(screen.getByRole('button', { name: 'Ocultar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Neutro' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Bem' }));
    expect(await screen.findByRole('heading', { name: 'Hoje você está Bem' })).toBeInTheDocument();
    expect(logMood).toHaveBeenCalledWith(4);
    expect(screen.getByRole('button', { name: 'Alterar' })).toBeInTheDocument();
  });

  it('a mesma opção encolhe sem gravar de novo', () => {
    renderIn(<Mood initial={3} />);
    fireEvent.click(screen.getByRole('button', { name: 'Alterar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Neutro' }));
    expect(logMood).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Alterar' })).toBeInTheDocument();
  });

  describe('com o relógio parado', () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it('depois de "Alterar", 5 segundos sem escolher encolhem de novo', () => {
      renderIn(<Mood initial={3} />);
      fireEvent.click(screen.getByRole('button', { name: 'Alterar' }));
      act(() => void vi.advanceTimersByTime(4_900));
      expect(screen.getByRole('button', { name: 'Ocultar' })).toBeInTheDocument();
      act(() => void vi.advanceTimersByTime(200));
      expect(screen.getByRole('button', { name: 'Alterar' })).toBeInTheDocument();
    });

    it('sem registro hoje, as opções não fecham sozinhas', () => {
      renderIn(<Mood />);
      act(() => void vi.advanceTimersByTime(20_000));
      expect(screen.getByRole('button', { name: 'Neutro' })).toBeInTheDocument();
    });

    it('toque duplo em "Alterar" não oculta o humor', () => {
      const onToggle = vi.fn();
      window.addEventListener('moodToggleChanged', onToggle);
      renderIn(<Mood initial={3} />);
      fireEvent.click(screen.getByRole('button', { name: 'Alterar' }));
      fireEvent.click(screen.getByRole('button', { name: 'Ocultar' }));
      expect(onToggle).not.toHaveBeenCalled();
      window.removeEventListener('moodToggleChanged', onToggle);
    });
  });
});

const paid = (over: Record<string, unknown> = {}) => ({
  loading: false,
  subscribed: true,
  subscriptionTier: 'Completo',
  planLimits: { appointments: 1, sos_uses: 1 },
  planCanUseSos: true,
  planCanScheduleAppointment: true,
  extraCredits: { sos: 0, appointment: 0 },
  ...over,
});

describe('Disponível no mês, na Home', () => {
  const balance = () => within(screen.getByRole('group', { name: 'Saldo de atendimentos' }));
  const box = () => screen.getByTestId('home-allowance');

  it('Completo: total do mês e quantos de cada tipo, sem "ou" nem nome do plano', () => {
    subscription = paid({ subscriptionEnd: '2026-12-30T12:00:00Z' });
    renderIn(<HomeAllowanceLine />);
    expect(screen.queryByText(/Completo|Renova/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(box()).toHaveTextContent('2atendimentoseste mês');
    expect(screen.getByRole('button', { name: '1 SOS, do plano, este mês' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 consulta, do plano, este mês' })).toBeInTheDocument();
    expect(screen.queryByText('ou')).not.toBeInTheDocument();
  });

  it.each(['Essencial', 'Completo', 'Flex'])('%s sem avulso: não mostra os botões "Plano" e "Avulsos"', (subscriptionTier) => {
    subscription = paid({ subscriptionTier });
    renderIn(<HomeAllowanceLine />);
    expect(box()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Plano' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Avulsos' })).not.toBeInTheDocument();
  });

  it('o último avulso acaba com "Avulsos" marcado: volta para o plano, sem os botões', () => {
    subscription = paid({ extraCredits: { sos: 1, appointment: 0 } });
    const tree = () => <MemoryRouter><HomeAllowanceLine /></MemoryRouter>;
    const { rerender } = render(tree());
    expect(balance().getByRole('button', { name: 'Plano' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(balance().getByRole('button', { name: 'Avulsos' }));
    expect(box()).toHaveTextContent('1atendimentoavulso');
    subscription = paid();
    rerender(tree());
    expect(box()).toHaveTextContent('2atendimentoseste mês');
    expect(screen.queryByRole('button', { name: 'Avulsos' })).not.toBeInTheDocument();
  });

  it('"Plano" e "Avulsos" trocam o total e as quantidades', () => {
    subscription = paid({ extraCredits: { sos: 1, appointment: 3 } });
    renderIn(<HomeAllowanceLine />);
    fireEvent.click(balance().getByRole('button', { name: 'Avulsos' }));
    expect(box()).toHaveTextContent('4atendimentosavulsos');
    expect(screen.getByRole('button', { name: '1 SOS, avulso' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3 consultas, avulsas' })).toBeInTheDocument();
    fireEvent.click(balance().getByRole('button', { name: 'Plano' }));
    expect(box()).toHaveTextContent('2atendimentoseste mês');
  });

  it('só o SOS do mês usado: continua no plano, com 1 consulta', () => {
    subscription = paid({ planCanUseSos: false, extraCredits: { sos: 1, appointment: 0 } });
    renderIn(<HomeAllowanceLine />);
    expect(box()).toHaveTextContent('1atendimentoeste mês');
    expect(screen.getByRole('button', { name: '0 SOS, do plano, este mês' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 consulta, do plano, este mês' })).toBeInTheDocument();
  });

  it('cota toda usada: abre nos avulsos se houver; sem avulso, mostra zero', () => {
    const used = { planCanUseSos: false, planCanScheduleAppointment: false };
    subscription = paid({ ...used, extraCredits: { sos: 0, appointment: 3 } });
    const { unmount } = renderIn(<HomeAllowanceLine />);
    expect(screen.getByRole('button', { name: '0 SOS, avulso' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3 consultas, avulsas' })).toBeInTheDocument();
    unmount();
    subscription = paid(used);
    renderIn(<HomeAllowanceLine />);
    expect(box()).toHaveTextContent('0atendimentojá usado este mês');
    expect(screen.queryByRole('button', { name: 'Avulsos' })).not.toBeInTheDocument();
  });

  it('SOS abre a confirmação, sem sair da Home; consulta abre Consultas; trocar o saldo não abre nada', () => {
    const onPrompt = vi.fn();
    const stop = onSosPrompt(onPrompt);
    subscription = paid({ extraCredits: { sos: 2, appointment: 3 } });
    render(
      <MemoryRouter initialEntries={['/home']}>
        <HomeAllowanceLine />
        <Path />
      </MemoryRouter>,
    );
    fireEvent.click(balance().getByRole('button', { name: 'Avulsos' }));
    expect(onPrompt).not.toHaveBeenCalled();
    expect(screen.getByTestId('path')).toHaveTextContent('/home');
    fireEvent.click(screen.getByRole('button', { name: '2 SOS, avulsos' }));
    expect(onPrompt).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('path')).toHaveTextContent('/home');
    fireEvent.click(screen.getByRole('button', { name: '3 consultas, avulsas' }));
    expect(screen.getByTestId('path')).toHaveTextContent('/appointments');
    stop();
  });

  it('Essencial: no plano só o SOS; nos avulsos, os dois tipos', () => {
    subscription = paid({ subscriptionTier: 'Essencial', planLimits: { appointments: 0, sos_uses: 1 }, planCanScheduleAppointment: false, extraCredits: { sos: 0, appointment: 1 } });
    renderIn(<HomeAllowanceLine />);
    expect(box()).toHaveTextContent('1atendimentoeste mês');
    expect(screen.getByRole('button', { name: '1 SOS, do plano, este mês' })).toBeInTheDocument();
    expect(screen.queryByText(/consulta/)).not.toBeInTheDocument();
    fireEvent.click(balance().getByRole('button', { name: 'Avulsos' }));
    expect(screen.getByRole('button', { name: '0 SOS, avulso' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 consulta, avulsa' })).toBeInTheDocument();
  });

  describe('Flex: um atendimento no mês, SOS ou consulta', () => {
    const flex = (over: Record<string, unknown> = {}) => paid({ subscriptionTier: 'Flex', ...over });

    it('mostra um atendimento só, com "ou" entre as duas escolhas', () => {
      subscription = flex();
      renderIn(<HomeAllowanceLine />);
      expect(box()).toHaveTextContent('1atendimentoeste mês');
      expect(screen.getByText('ou')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'SOS, usar o atendimento do mês' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Consulta, usar o atendimento do mês' })).toBeInTheDocument();
    });

    it('"Avulsos" mostra o total e quantos de cada tipo, sem "ou"', () => {
      subscription = flex({ extraCredits: { sos: 1, appointment: 2 } });
      renderIn(<HomeAllowanceLine />);
      fireEvent.click(balance().getByRole('button', { name: 'Avulsos' }));
      expect(box()).toHaveTextContent('3atendimentosavulsos');
      expect(screen.queryByText('ou')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: '1 SOS, avulso' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: '2 consultas, avulsas' })).toBeInTheDocument();
      fireEvent.click(balance().getByRole('button', { name: 'Plano' }));
      expect(box()).toHaveTextContent('1atendimentoeste mês');
    });

    it('atendimento do mês usado: zero no plano, ou abre nos avulsos se houver', () => {
      const used = { planCanUseSos: false, planCanScheduleAppointment: false };
      subscription = flex(used);
      const { unmount } = renderIn(<HomeAllowanceLine />);
      expect(box()).toHaveTextContent('0atendimentojá usado este mês');
      unmount();
      subscription = flex({ ...used, extraCredits: { sos: 0, appointment: 1 } });
      renderIn(<HomeAllowanceLine />);
      expect(box()).toHaveTextContent('1atendimentoavulso');
      expect(screen.getByRole('button', { name: '1 consulta, avulsa' })).toBeInTheDocument();
    });

    it('SOS abre a confirmação e consulta abre Consultas', () => {
      const onPrompt = vi.fn();
      const stop = onSosPrompt(onPrompt);
      subscription = flex();
      render(
        <MemoryRouter initialEntries={['/home']}>
          <HomeAllowanceLine />
          <Path />
        </MemoryRouter>,
      );
      fireEvent.click(screen.getByRole('button', { name: /^SOS/ }));
      expect(onPrompt).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('path')).toHaveTextContent('/home');
      fireEvent.click(screen.getByRole('button', { name: /^Consulta/ }));
      expect(screen.getByTestId('path')).toHaveTextContent('/appointments');
      stop();
    });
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
