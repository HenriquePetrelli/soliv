import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import StreakCard from '@/components/progress/StreakCard';
import { streakStartLabel } from '@/lib/streakStart';

describe('dias seguidos', () => {
  it('conta o início a partir do último dia de uso', () => {
    expect(streakStartLabel(1, '2027-01-02')).toBe('2 de janeiro');
    expect(streakStartLabel(5, '2027-01-02')).toBe('29 de dezembro');
    expect(streakStartLabel(128, '2027-01-02')).toBe('28 de agosto');
  });

  it('não tem limite e mostra o ano depois de um ano', () => {
    expect(streakStartLabel(366, '2027-01-02')).toBe('2 de janeiro de 2026');
    render(<StreakCard days={1234} lastActiveDate="2027-01-02" />);
    expect(screen.getByText('1234')).toBeInTheDocument();
    expect(screen.getByText('Desde 18 de agosto de 2023')).toBeInTheDocument();
  });

  it('sem sequência ou sem data, não inventa um início', () => {
    const { rerender } = render(<StreakCard days={0} lastActiveDate="2027-01-02" />);
    expect(screen.getByText('Use o app hoje para começar a sequência')).toBeInTheDocument();
    rerender(<StreakCard days={1} lastActiveDate={null} />);
    expect(screen.getByText('dia seguido')).toBeInTheDocument();
    expect(screen.getByText('Continue firme na sua jornada')).toBeInTheDocument();
  });
});
