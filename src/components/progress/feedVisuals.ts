import {
  Activity,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  Flag,
  Leaf,
  Music,
  RotateCcw,
  Smile,
  Users,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { HABIT_ICONS } from '@/components/habits/habitVisuals';
import type { FeedIcon } from '@/lib/activityFeed';
import SosIcon from '@/components/icons/SosIcon';

const PRIMARY = { color: 'hsl(var(--primary))', soft: 'hsl(var(--primary) / 0.1)' };

const ACTIVITY_VISUALS: Record<string, { icon: LucideIcon; color: string; soft: string }> = {
  breathing: { icon: Wind, ...PRIMARY },
  sound: { icon: Music, ...PRIMARY },
  journal: { icon: BookOpen, ...PRIMARY },
  group: { icon: Users, ...PRIMARY },
  appointment: { icon: CalendarCheck, ...PRIMARY },
  sos: { icon: SosIcon, color: 'hsl(var(--destructive))', soft: 'hsl(var(--destructive) / 0.1)' },
  mood: { icon: Smile, ...PRIMARY },
  mindful: { icon: Leaf, ...PRIMARY },
  challenge: { icon: Flag, ...PRIMARY },
  questionnaire: { icon: ClipboardList, ...PRIMARY },
  craving: { icon: Wind, color: 'hsl(var(--sos-secondary))', soft: 'hsl(var(--sos-secondary) / 0.12)' },
  relapse: { icon: RotateCcw, color: 'hsl(var(--sos-secondary))', soft: 'hsl(var(--sos-secondary) / 0.12)' },
  other: { icon: Activity, ...PRIMARY },
};

/** Ícone e cores de um item do histórico (hábitos na cor principal, como as outras atividades). */
export const feedVisual = (icon: FeedIcon) => {
  const habitIcon = (HABIT_ICONS as Record<string, LucideIcon>)[icon];
  return habitIcon ? { icon: habitIcon, ...PRIMARY } : ACTIVITY_VISUALS[icon] ?? ACTIVITY_VISUALS.other;
};
