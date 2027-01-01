import { describe, expect, it } from 'vitest';
import { NEUTRAL_TONE, SUCCESS_TONE, habitTone, isGoalReached, progressColor } from '@/components/habits/habitVisuals';

const primary = 'hsl(var(--primary))';
const success = 'hsl(var(--progress-success))';
const warning = 'hsl(var(--progress-warning))';
const danger = 'hsl(var(--progress-danger))';

describe('cores dos hábitos', () => {
  it('meta: cor principal em andamento e verde ao cumprir, nunca vermelha', () => {
    expect(progressColor('water', 0, 2000)).toBe(primary);
    expect(progressColor('water', 1999, 2000)).toBe(primary);
    expect(progressColor('water', 2000, 2000)).toBe(success);
    expect(progressColor('water', 100, 2000, true)).toBe(primary);
  });

  it('limite: amarela perto do limite e vermelha só depois dele', () => {
    expect(progressColor('caffeine', 100, 400)).toBe(primary);
    expect(progressColor('caffeine', 320, 400)).toBe(warning);
    expect(progressColor('caffeine', 400, 400)).toBe(warning);
    expect(progressColor('caffeine', 401, 400)).toBe(danger);
    expect(progressColor('caffeine', 400, 400, true)).toBe(success);
  });

  it('ícone neutro, na cor principal só com sucesso', () => {
    expect(habitTone(isGoalReached('water', 500, 2000))).toBe(NEUTRAL_TONE);
    expect(habitTone(isGoalReached('water', 2000, 2000))).toBe(SUCCESS_TONE);
    expect(habitTone(isGoalReached('caffeine', 0, 400))).toBe(NEUTRAL_TONE);
  });
});
