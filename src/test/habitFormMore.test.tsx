import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import HabitForm from '@/components/habits/HabitForm';

describe('formulário dos novos hábitos', () => {
  it('remédio: nome obrigatório; meta = número de horários, em ordem', () => {
    const onSubmit = vi.fn();
    render(<HabitForm kind="medication" saving={false} onSubmit={onSubmit} />);

    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Informe o nome do remédio.');

    fireEvent.change(screen.getByLabelText('Nome do remédio'), { target: { value: 'Sertralina' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar horário' }));
    fireEvent.change(screen.getByLabelText('Horário da dose 2'), { target: { value: '07:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'medication',
        title: 'Sertralina',
        daily_goal: 2,
        settings: { times: ['07:30', '08:00'] },
        reminders_enabled: true,
      }),
    );
  });

  it('cafeína: limite e horário do último café', () => {
    const onSubmit = vi.fn();
    render(<HabitForm kind="caffeine" saving={false} onSubmit={onSubmit} />);
    expect(screen.getByLabelText('Limite por dia')).toHaveValue(400);
    fireEvent.change(screen.getByLabelText('Último café do dia até'), { target: { value: '15:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ daily_goal: 400, settings: { cutoff_time: '15:00' } }));
  });

  it('tela: lembrete 1 hora antes de dormir', () => {
    const onSubmit = vi.fn();
    render(<HabitForm kind="screen_time" saving={false} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Que horas você costuma dormir?'), { target: { value: '23:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ daily_goal: 120, reminder_start: '22:30', settings: { bedtime: '23:30' } }),
    );
  });

  it('algo que me faz bem: precisa de ao menos uma atividade', () => {
    const onSubmit = vi.fn();
    render(<HabitForm kind="joy" saving={false} onSubmit={onSubmit} />);
    for (const name of ['Leitura', 'Ouvir música', 'Caminhada', 'Cozinhar']) {
      fireEvent.click(screen.getByRole('button', { name }));
    }
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha ao menos uma atividade.');
    fireEvent.change(screen.getByLabelText('Outra atividade'), { target: { value: 'Tricô' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ daily_goal: 1, settings: { activities: ['Tricô'] } }));
  });

  it('refeições: um horário por refeição, com lembrete ligado; a meta é o número de refeições', () => {
    const onSubmit = vi.fn();
    render(<HabitForm kind="meals" saving={false} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText('Horário do almoço'), { target: { value: '13:00' } });
    fireEvent.click(screen.getByRole('switch', { name: 'Lanche' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Jantar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'meals',
        reminders_enabled: true,
        reminder_start: '00:00',
        daily_goal: 3,
        settings: { meal_times: { breakfast: '08:00', lunch: '13:00', snack: '16:00' } },
      }),
    );
    expect(screen.queryByLabelText('Meta diária')).not.toBeInTheDocument();
  });

  it('refeições: pede ao menos uma refeição', () => {
    const onSubmit = vi.fn();
    render(<HabitForm kind="meals" saving={false} onSubmit={onSubmit} />);
    for (const name of ['Café da manhã', 'Almoço', 'Jantar']) fireEvent.click(screen.getByRole('switch', { name }));
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText('Escolha ao menos uma refeição.')).toBeInTheDocument();
  });

  it('refeições: ao editar um hábito antigo sem refeições, abre com café, almoço e jantar; desligar tudo não salva', () => {
    const onSubmit = vi.fn();
    const habit = {
      id: 'h1', user_id: 'u1', kind: 'meals' as const, title: null, daily_goal: 3, quit_started_at: null, best_streak_seconds: 0,
      settings: { meal_times: {} }, reminders_enabled: true, reminder_start: '00:00', reminder_end: '23:59',
      reminder_interval_minutes: null, timezone: 'America/Sao_Paulo', archived_at: null, created_at: '2026-10-01T00:00:00Z',
    };
    render(<HabitForm kind="meals" habit={habit} saving={false} onSubmit={onSubmit} />);
    for (const name of ['Café da manhã', 'Almoço', 'Jantar']) expect(screen.getByRole('switch', { name })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Lanche' })).not.toBeChecked();
    for (const name of ['Café da manhã', 'Almoço', 'Jantar']) fireEvent.click(screen.getByRole('switch', { name }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Escolha ao menos uma refeição.');
  });
});
