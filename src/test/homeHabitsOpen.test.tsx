import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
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
  it.each([390, 768, 1024, 1279])('vem fechado em %ipx', (width) => {
    viewAt(width);
    expect(screen.getByRole('button', { name: 'Expandir' })).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('fora da lateral, abre e fecha pelo botão', () => {
    viewAt(1190);
    fireEvent.click(screen.getByRole('button', { name: 'Expandir' }));
    expect(screen.getByRole('list')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Recolher' }));
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('ao mudar de posição, volta ao início dela: lateral aberta, meio fechado', () => {
    let wide = true;
    const listeners = new Set<() => void>();
    window.matchMedia = ((query: string) => ({
      ...original(query),
      get matches() { return wide; },
      addEventListener: (_: string, fn: () => void) => listeners.add(fn),
      removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    })) as unknown as typeof window.matchMedia;
    const resize = (next: boolean) => act(() => { wide = next; listeners.forEach((fn) => fn()); });
    render(<MemoryRouter><HomeHabitsCard panelOnDesktop /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar Meus hábitos' }));
    resize(false);
    fireEvent.click(screen.getByRole('button', { name: 'Expandir' }));
    resize(true);
    expect(screen.getByRole('button', { name: 'Fechar Meus hábitos' })).toBeInTheDocument();
    resize(false);
    expect(screen.getByRole('button', { name: 'Expandir' })).toBeInTheDocument();
  });

  it('vem aberto no painel da tela larga e pode ser fechado', () => {
    viewAt(1440);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar Meus hábitos' }));
    expect(screen.getByRole('button', { name: /Abrir Meus hábitos/ })).toBeInTheDocument();
  });
});
