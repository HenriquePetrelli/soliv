import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HomeHabitsCard from '@/components/habits/HomeHabitsCard';

const habit = { id: 'a', user_id: 'u', kind: 'water', title: null, daily_goal: 2000, settings: {}, archived_at: null };
vi.mock('@/hooks/useHabits', () => ({
  useHabits: () => ({ habits: [habit], eventsByHabit: new Map(), loading: false, error: null, logIntake: vi.fn(), deleteEvent: vi.fn() }),
}));

const original = window.matchMedia;
const viewAt = (width: number) => {
  window.matchMedia = ((query: string) => ({
    ...original(query),
    matches: width >= Number(/min-width: (\d+)px/.exec(query)?.[1] ?? Infinity),
  })) as typeof window.matchMedia;
  render(<MemoryRouter><HomeHabitsCard panelOnDesktop /></MemoryRouter>);
};
afterEach(() => { window.matchMedia = original; });

describe('"Meus hábitos" na Home', () => {
  it.each([390, 768])('vem fechado em %ipx', (width) => {
    viewAt(width);
    expect(screen.getByRole('button', { name: 'Expandir' })).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('vem aberto no computador e pode ser fechado', () => {
    viewAt(1190);
    expect(screen.getByRole('list')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Recolher' }));
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('vem aberto no painel da tela larga e pode ser fechado', () => {
    viewAt(1440);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar Meus hábitos' }));
    expect(screen.getByRole('button', { name: /Abrir Meus hábitos/ })).toBeInTheDocument();
  });
});
