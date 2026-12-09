import { describe, it, expect, vi, beforeEach } from 'vitest';

type Opts = { id: string; onDismiss?: () => void; onAutoClose?: () => void };
const shown: Opts[] = [];

vi.mock('sonner', () => ({
  toast: {
    custom: (_render: unknown, opts: Opts) => {
      shown.push(opts);
      return opts.id;
    },
    dismiss: vi.fn(),
  },
}));

import { celebrateAchievement, __resetAchievementQueue } from '@/components/achievements/celebrateAchievement';

const a = (title: string) => ({ title, description: 'd', icon: 'habit_first' });

describe('fila de avisos de conquista', () => {
  beforeEach(() => {
    shown.length = 0;
    __resetAchievementQueue();
    vi.useFakeTimers();
  });

  it('mostra uma por vez, a próxima só depois que a anterior some', () => {
    celebrateAchievement(a('Primeira'));
    celebrateAchievement(a('Segunda'));
    celebrateAchievement(a('Terceira'));
    expect(shown.map((s) => s.id)).toEqual(['achievement-Primeira']);

    shown[0].onAutoClose?.();
    vi.advanceTimersByTime(400);
    expect(shown.map((s) => s.id)).toEqual(['achievement-Primeira', 'achievement-Segunda']);

    shown[1].onDismiss?.();
    vi.advanceTimersByTime(400);
    expect(shown).toHaveLength(3);
  });

  it('não repete a mesma conquista que já está na fila', () => {
    celebrateAchievement(a('Primeira'));
    celebrateAchievement(a('Primeira'));
    shown[0].onAutoClose?.();
    vi.advanceTimersByTime(400);
    expect(shown).toHaveLength(1);
  });
});
