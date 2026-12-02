import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, PanelRightClose, PanelRightOpen, Plus, Sprout } from 'lucide-react';
import ExpandableCard from '@/components/ExpandableCard';
import { Button } from '@/components/ui/button';
import ProgressRing from '@/components/habits/ProgressRing';
import { HABIT_VISUALS } from '@/components/habits/habitVisuals';
import { dailySummary } from '@/components/habits/dailyHabit';
import { useHabitLogger } from '@/components/habits/useHabitLogger';
import { useHabits } from '@/hooks/useHabits';
import { useNow } from '@/hooks/useNow';
import {
  HABIT_CATALOG,
  formatBRL,
  formatHabitAmount,
  habitTitle,
  isLimitHabit,
  isQuitHabit,
  localDateString,
  onceEventFor,
  quickItemsFor,
  quitLabel,
  quitStats,
  totalsByDate,
} from '@/lib/habits';

const MAX_ON_HOME = 4;

/** Tela larga (1280px ou mais): só aí sobra espaço para a coluna lateral de
 * hábitos ao lado da nav lateral. Acompanha mudanças de tamanho da janela. */
const WIDE = '(min-width: 1280px)';
const useWideScreen = () => {
  const [wide, setWide] = useState(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(WIDE).matches,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(WIDE);
    const onChange = () => setWide(query.matches);
    onChange();
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);
  return wide;
};

interface HomeHabitsCardProps {
  /**
   * Na tela larga, vira um painel na coluna da direita da Home, com todos os
   * hábitos. Começa fechado, como uma faixa estreita com um botão que abre o
   * painel (assim os recursos ocupam a largura toda). No celular (e sem a
   * prop) continua o bloco que abre e fecha, fechado de início, com até 4.
   */
  panelOnDesktop?: boolean;
}

/** Card "Meus hábitos" da Home: o dia de hoje num relance, com registro rápido. */
const HomeHabitsCard = ({ panelOnDesktop = false }: HomeHabitsCardProps = {}) => {
  const navigate = useNavigate();
  const { habits, eventsByHabit, loading, error, logIntake, deleteEvent } = useHabits();
  const log = useHabitLogger(logIntake, deleteEvent);
  const now = useNow(60_000);
  const wide = useWideScreen();
  const asPanel = panelOnDesktop && wide;
  const [panelOpen, setPanelOpen] = useState(false);

  // Sem hábitos, nada aqui: o card "Melhorar hábitos" em Seus recursos leva à tela.
  if (loading || error || habits.length === 0) return null;

  const today = localDateString();
  const shown = asPanel ? habits : habits.slice(0, MAX_ON_HOME);

  // Fechado, o subtítulo já resume o dia (como o "Humor de hoje").
  const summary = shown
          .slice(0, 2)
          .map((habit) => {
            if (isQuitHabit(habit.kind)) {
              const days = quitStats(habit, now).days;
              return `${days} ${days === 1 ? 'dia' : 'dias'} ${quitLabel(habit)}`;
            }
            const goal = habit.daily_goal ?? HABIT_CATALOG[habit.kind].defaultGoal!;
            const total = totalsByDate(eventsByHabit.get(habit.id) ?? []).get(today) ?? 0;
            const name = habit.kind === 'medication' ? habitTitle(habit) : HABIT_CATALOG[habit.kind].shortName;
            return `${name}: ${HABIT_CATALOG[habit.kind].unit === 'count' ? total : formatHabitAmount(habit.kind, total)} de ${formatHabitAmount(habit.kind, goal)}`;
          })
          .join(' · ');

  const list = (
    <ul className={asPanel ? 'divide-y divide-border/60' : 'space-y-2'}>
          {shown.map((habit) => {
            const { icon: Icon, color, soft } = HABIT_VISUALS[habit.kind];
            const events = eventsByHabit.get(habit.id) ?? [];

            if (isQuitHabit(habit.kind)) {
              const stats = quitStats(habit, now);
              return (
                <li key={habit.id} className={asPanel ? 'py-1' : undefined}>
                  <button
                    type="button"
                    onClick={() => navigate(`/habitos/${habit.id}`)}
                    className="flex w-full items-center gap-3 rounded-xl p-2 text-left hover:bg-muted/50"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: soft }}>
                      <Icon className="h-5 w-5" style={{ color }} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-foreground">
                        {stats.days} {stats.days === 1 ? 'dia' : 'dias'} {quitLabel(habit)}
                      </span>
                      {stats.moneySaved > 0 && (
                        <span className="block text-xs text-muted-foreground">{formatBRL(stats.moneySaved)} economizados</span>
                      )}
                    </span>
                  </button>
                </li>
              );
            }

            const goal = habit.daily_goal ?? HABIT_CATALOG[habit.kind].defaultGoal!;
            const total = totalsByDate(events).get(today) ?? 0;
            // O botão rápido da Home: o próximo ainda não feito (refeição, dose) ou o primeiro.
            const items = quickItemsFor(habit);
            const quick = items.find((item) => !onceEventFor(events, item, today));
            const over = isLimitHabit(habit.kind) && total > goal;
            return (
              <li key={habit.id} className={`flex items-center gap-3 rounded-xl p-2 ${asPanel ? 'py-3' : ''}`}>
                <button type="button" onClick={() => navigate(`/habitos/${habit.id}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <ProgressRing value={total / goal} color={over ? 'hsl(0 72% 46%)' : color} size={40} stroke={4} label={`${habitTitle(habit)}: ${Math.round((total / goal) * 100)}%`}>
                    <Icon className="h-4 w-4" style={{ color }} aria-hidden="true" />
                  </ProgressRing>
                  <span className="min-w-0">
                    {/* Na coluna lateral (estreita) o nome quebra em até 2 linhas em vez de cortar. */}
                    <span className={`block font-semibold leading-snug text-foreground ${asPanel ? 'line-clamp-2' : 'truncate'}`}>{habitTitle(habit)}</span>
                    <span className={`block text-xs ${asPanel ? 'line-clamp-2' : 'truncate'} ${over ? 'text-destructive' : 'text-muted-foreground'}`}>{dailySummary(habit, total)}</span>
                  </span>
                </button>
                {quick && (
                  <Button
                    size="sm"
                    variant="secondary"
                    className={`shrink-0 gap-1 rounded-full ${asPanel ? 'max-w-[40%]' : 'max-w-[45%]'}`}
                    onClick={() => log(habit, events, quick)}
                    aria-label={`Registrar ${quick.label} em ${habitTitle(habit)}`}
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{quick.label}</span>
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
  );

  const seeAll = (
    <Button variant="ghost" size="sm" className="mt-2 w-full gap-1 text-primary" onClick={() => navigate('/habitos')}>
      Ver todos os hábitos
      <ChevronRight className="h-4 w-4" aria-hidden="true" />
    </Button>
  );

  if (asPanel && !panelOpen) {
    return (
      <button
        type="button"
        onClick={() => setPanelOpen(true)}
        aria-expanded={false}
        aria-controls="habitos-painel"
        aria-label={`Abrir Meus hábitos (${habits.length})`}
        title="Abrir Meus hábitos"
        className="group flex w-16 flex-col items-center gap-2 rounded-2xl border border-border bg-card px-1.5 py-4 text-primary shadow-sm transition-colors hover:border-primary/30 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="relative grid h-10 w-10 place-items-center rounded-xl bg-primary/10">
          <Sprout className="h-5 w-5" aria-hidden="true" />
          <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-semibold leading-none text-primary-foreground ring-2 ring-card">
            {habits.length}
          </span>
        </span>
        <span className="text-center text-[11px] font-semibold leading-tight text-foreground">
          Meus
          <br />
          hábitos
        </span>
        <PanelRightOpen className="mt-1 h-4 w-4 opacity-70 transition-opacity group-hover:opacity-100" aria-hidden="true" />
      </button>
    );
  }

  if (asPanel) {
    return (
      <section
        id="habitos-painel"
        aria-labelledby="habitos-titulo"
        className="flex h-full w-[340px] flex-col rounded-2xl border border-border bg-card p-4 shadow-sm animate-fade-in lg:p-5"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 id="habitos-titulo" className="text-base font-semibold text-foreground">
            Meus hábitos <span className="ml-1 text-xs font-normal text-muted-foreground">Hoje</span>
          </h2>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
            onClick={() => setPanelOpen(false)}
            aria-expanded={true}
            aria-controls="habitos-painel"
            aria-label="Fechar Meus hábitos"
            title="Fechar"
          >
            <PanelRightClose className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        {list}
        <div className="mt-auto pt-2">{seeAll}</div>
      </section>
    );
  }

  return (
    <ExpandableCard title="Meus hábitos" subtitle={summary}>
      {list}
      {seeAll}
    </ExpandableCard>
  );
};

export default HomeHabitsCard;
