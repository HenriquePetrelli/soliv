import { describe, expect, it } from 'vitest';
import { NEUTRAL_TONE, habitIconColor, progressColor, quitTone } from '@/components/habits/habitVisuals';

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

  it('ícone neutro com a barra vazia e na cor da barra quando há progresso', () => {
    expect(habitIconColor('water', 0, 2000)).toBe(NEUTRAL_TONE.color);
    expect(habitIconColor('caffeine', 0, 400)).toBe(NEUTRAL_TONE.color);
    expect(habitIconColor('water', 500, 2000)).toBe(primary);
    expect(habitIconColor('water', 2000, 2000)).toBe(success);
    expect(habitIconColor('caffeine', 340, 400)).toBe(warning);
    expect(habitIconColor('caffeine', 401, 400)).toBe(danger);
  });

  it('largando: ícone na cor principal a partir de 1 dia', () => {
    expect(quitTone(0)).toBe(NEUTRAL_TONE);
    expect(quitTone(1).color).toBe(primary);
  });
});
