import { Ban, CigaretteOff, Coffee, Droplets, Footprints, Moon, Pill, Smartphone, Smile, UtensilsCrossed, WineOff, type LucideIcon } from 'lucide-react';
import { isLimitHabit, type HabitKind } from '@/lib/habits';

/** Ícone de cada hábito. A cor não é do hábito: vem do progresso (habitIconColor, quitTone). */
export const HABIT_ICONS: Record<HabitKind, LucideIcon> = {
  water: Droplets,
  sleep: Moon,
  movement: Footprints,
  caffeine: Coffee,
  meals: UtensilsCrossed,
  medication: Pill,
  screen_time: Smartphone,
  joy: Smile,
  quit_smoking: CigaretteOff,
  quit_alcohol: WineOff,
  quit_custom: Ban,
};

/** Cores do ícone e do quadrado atrás dele. */
export const NEUTRAL_TONE = { color: 'hsl(var(--icon-neutral))', soft: 'hsl(var(--icon-neutral-tile))' };
const PROGRESS_TONE = { color: 'hsl(var(--primary))', soft: 'hsl(var(--primary) / 0.1)' };

/** Hábito que a pessoa está largando: neutro no primeiro dia; depois, na cor da barra do próximo marco. */
export const quitTone = (days: number) => (days > 0 ? PROGRESS_TONE : NEUTRAL_TONE);

/**
 * Meta do dia cumprida. Hábito de limite (cafeína, tela) não conta: ficar
 * dentro do limite só se confirma quando o dia termina.
 */
export const isGoalReached = (kind: HabitKind, total: number, goal: number) => !isLimitHabit(kind) && total >= goal;

/** A partir daqui, um hábito de limite avisa que o limite está perto. */
export const NEAR_LIMIT = 0.8;

/**
 * Cor da barra de progresso, igual em todos os hábitos:
 * - principal: em andamento;
 * - verde: meta cumprida (ou dia encerrado dentro do limite);
 * - amarela: perto do limite (só cafeína e tela);
 * - vermelha: passou do limite. Meta ainda não cumprida nunca fica vermelha.
 */
export const progressColor = (kind: HabitKind, total: number, goal: number, dayEnded = false) => {
  if (isLimitHabit(kind)) {
    if (total > goal) return 'hsl(var(--progress-danger))';
    if (dayEnded) return 'hsl(var(--progress-success))';
    return total >= goal * NEAR_LIMIT ? 'hsl(var(--progress-warning))' : 'hsl(var(--primary))';
  }
  return total >= goal ? 'hsl(var(--progress-success))' : 'hsl(var(--primary))';
};

/** Ícone do hábito do dia: neutro com a barra vazia; com progresso, na mesma cor da barra. */
export const habitIconColor = (kind: HabitKind, total: number, goal: number) =>
  total > 0 ? progressColor(kind, total, goal) : NEUTRAL_TONE.color;
