import { Flame } from 'lucide-react';
import { streakStartLabel } from '@/lib/streakStart';

/** Dias seguidos de uso, sem meta nem limite: o número e desde quando. */
const StreakCard = ({ days, lastActiveDate }: { days: number; lastActiveDate?: string | null }) => {
  const start = streakStartLabel(days, lastActiveDate);
  const subtitle =
    days < 1 ? 'Use o app hoje para começar a sequência' : start ? `Desde ${start}` : 'Continue firme na sua jornada';

  return (
    <div className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
      <p className="flex min-w-0 flex-1 items-center gap-3">
        <span className="shrink-0 text-5xl font-bold leading-none tabular-nums text-primary">{days}</span>{' '}
        <span className="min-w-0">
          <span className="block font-semibold leading-tight text-foreground">{days === 1 ? 'dia seguido' : 'dias seguidos'}</span>{' '}
          <span className="block break-words text-sm text-muted-foreground">{subtitle}</span>
        </span>
      </p>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10">
        <Flame className="h-5 w-5 text-primary" aria-hidden="true" />
      </span>
    </div>
  );
};

export default StreakCard;
