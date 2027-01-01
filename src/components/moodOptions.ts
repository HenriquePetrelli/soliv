import type { ComponentType } from 'react';
import { Smile, Heart, Meh, Frown, CloudRain } from 'lucide-react';

export interface MoodOption {
  value: number;
  label: string;
  Icon: ComponentType<{ className?: string }>;
  colorClass: string;       // text color
  bgClass: string;          // bg tint when selected
  borderClass: string;      // border color when selected
  tagClass: string;         // fundo da etiqueta do humor do dia
}

export const MOOD_OPTIONS: MoodOption[] = [
  { value: 5, label: 'Muito Bem', Icon: Heart,     colorClass: 'text-green-700 dark:text-green-400', bgClass: 'bg-green-50 dark:bg-green-950/30',   borderClass: 'border-green-500', tagClass: 'bg-green-100 dark:bg-green-950/50' },
  { value: 4, label: 'Bem',       Icon: Smile,     colorClass: 'text-blue-700 dark:text-blue-400', bgClass: 'bg-blue-50 dark:bg-blue-950/30',     borderClass: 'border-blue-500', tagClass: 'bg-blue-100 dark:bg-blue-950/50' },
  { value: 3, label: 'Neutro',    Icon: Meh,       colorClass: 'text-yellow-700 dark:text-yellow-400', bgClass: 'bg-yellow-50 dark:bg-yellow-950/30', borderClass: 'border-yellow-500', tagClass: 'bg-yellow-100 dark:bg-yellow-950/50' },
  { value: 2, label: 'Mal',       Icon: Frown,     colorClass: 'text-rose-700 dark:text-rose-400', bgClass: 'bg-rose-50 dark:bg-rose-950/30',     borderClass: 'border-rose-500', tagClass: 'bg-rose-100 dark:bg-rose-950/50' },
  { value: 1, label: 'Muito Mal', Icon: CloudRain, colorClass: 'text-red-700 dark:text-red-400', bgClass: 'bg-red-50 dark:bg-red-950/30',       borderClass: 'border-red-500', tagClass: 'bg-red-100 dark:bg-red-950/50' },
];

export const getMoodOptionByValue = (value: number | null) =>
  MOOD_OPTIONS.find((m) => m.value === value) || null;
