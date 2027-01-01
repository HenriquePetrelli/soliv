import { useEffect, useState } from 'react';
import { homeLayoutHint } from '@/lib/homeLayoutHint';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronRight, ChevronsLeft, ChevronsRight, Plus, Sprout } from 'lucide-react';
import ExpandableCard from '@/components/ExpandableCard';
import { Button } from '@/components/ui/button';
import { MATCH_MOOD_HEIGHT } from '@/components/home/homeStrip';
import ProgressRing from '@/components/habits/ProgressRing';
import { HABIT_ICONS, habitIconColor, progressColor, quitTone } from '@/components/habits/habitVisuals';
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
const useMinWidth = (media: string) => {
  const [matches, setMatches] = useState(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(media).matches,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(media);
    const onChange = () => setMatches(query.matches);
    onChange();
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, [media]);
  return matches;
};

interface HomeHabitsCardProps {
  /**
   * Na tela larga, vira um painel na coluna da direita da Home, com todos os
   * hábitos. Começa aberto; fechado, vira uma faixa estreita com um botão que
   * abre o painel. Abaixo disso (e sem a prop) é o bloco que abre e fecha, no
   * meio da Home. Começa fechado; aberto, mostra 4 e "Exibir todos" abre o
   * resto ali mesmo.
   */
  panelOnDesktop?: boolean;
  /** Avisa quando a primeira busca terminou (com ou sem hábitos). */
  onLoaded?: () => void;
}

/** Card "Meus hábitos" da Home: o dia de hoje num relance, com registro rápido. */
const HomeHabitsCard = ({ panelOnDesktop = false, onLoaded }: HomeHabitsCardProps = {}) => {
  const navigate = useNavigate();
  const { habits, eventsByHabit, loading, error, logIntake, deleteEvent } = useHabits();
  const log = useHabitLogger(logIntake, deleteEvent);
  useEffect(() => {
    if (loading) return;
    homeLayoutHint.hasHabits = habits.length > 0;
    onLoaded?.();
  }, [loading, habits.length, onLoaded]);
  const now = useNow(60_000);
  const wide = useMinWidth(WIDE);
  const asPanel = panelOnDesktop && wide;
  // Na lateral começa aberto; no meio da Home, fechado. Depois que a pessoa
  // abre ou fecha, vale a escolha dela (até sair da tela).
  const [openChoice, setOpenChoice] = useState<boolean | null>(null);
  const panelOpen = openChoice ?? asPanel;
  // Mudou de posição (janela redimensionada, tablet girado): volta ao início dela.
  const [lastAsPanel, setLastAsPanel] = useState(asPanel);
  if (lastAsPanel !== asPanel) {
    setLastAsPanel(asPanel);
    setOpenChoice(null);
  }
  // Fora da coluna lateral: lista curta até tocar em "Exibir todos".
  const [showAll, setShowAll] = useState(false);

  // Sem hábitos, nada aqui: o card "Melhorar hábitos" em Seus recursos leva à tela.
  if (loading || error || habits.length === 0) return null;

  const today = localDateString();
  const shown = asPanel || showAll ? habits : habits.slice(0, MAX_ON_HOME);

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
            const Icon = HABIT_ICONS[habit.kind];
            const events = eventsByHabit.get(habit.id) ?? [];

            if (isQuitHabit(habit.kind)) {
              const stats = quitStats(habit, now);
              const { color, soft } = quitTone(stats.days);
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
                  <ProgressRing value={total / goal} color={progressColor(habit.kind, total, goal)} size={40} stroke={4} label={`${habitTitle(habit)}: ${Math.round((total / goal) * 100)}%`}>
                    <Icon className="h-4 w-4" style={{ color: habitIconColor(habit.kind, total, goal) }} aria-hidden="true" />
                  </ProgressRing>
                  <span className="min-w-0">
                    {/* Na coluna lateral (estreita) o nome quebra em até 2 linhas em vez de cortar. */}
                    <span className={`block font-semibold leading-snug text-foreground ${asPanel ? 'line-clamp-2' : 'truncate'}`}>{habitTitle(habit)}</span>
                    <span className={`block text-xs ${asPanel ? 'line-clamp-2' : 'truncate'} ${over ? 'text-[hsl(var(--progress-danger))]' : 'text-muted-foreground'}`}>{dailySummary(habit, total)}</span>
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

  if (asPanel) {
    // A faixa (fechado) e o painel (aberto) ficam na mesma célula da grade e
    // trocam por fade, enquanto a caixa cresce: a largura vai de 88 a 340px e
    // a lista abre de altura 0 até a dela (grid-rows 0fr → 1fr). O painel tem
    // largura fixa de 340px por dentro, então o texto não se rearruma durante
    // a animação; a caixa só recorta.
    // Fechado, tem a mesma altura do cartão de humor ao lado (MATCH_MOOD_HEIGHT);
    // por isso o painel escondido encolhe as margens para caber em 56px.
    const ease = 'duration-300 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none';
    return (
      <div
        className={`grid ${MATCH_MOOD_HEIGHT} overflow-hidden rounded-2xl border border-border bg-card shadow-sm transition-[width] ${ease} ${
          panelOpen ? 'w-[340px]' : 'w-[88px]'
        }`}
      >
        <button
          type="button"
          onClick={() => setOpenChoice(true)}
          aria-expanded={false}
          aria-controls="habitos-painel"
          aria-label={`Abrir Meus hábitos (${habits.length})`}
          title="Abrir Meus hábitos"
          tabIndex={panelOpen ? -1 : 0}
          aria-hidden={panelOpen}
          className={`group flex w-[88px] items-center justify-center gap-1 self-stretch px-2 py-1 text-[hsl(var(--icon-neutral))] transition-[opacity,visibility,background-color] [grid-area:1/1] hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${ease} ${
            panelOpen ? 'invisible opacity-0' : 'visible opacity-100 delay-100'
          }`}
        >
          {/* Flecha à esquerda do ícone, na mesma linha: o painel abre para a esquerda. */}
          <ChevronsLeft
            className="h-5 w-5 shrink-0 opacity-80 transition-[opacity,transform] group-hover:-translate-x-0.5 group-hover:opacity-100"
            aria-hidden="true"
          />
          <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[hsl(var(--resource-tile))] text-[hsl(var(--resource-icon))]">
            <Sprout className="h-5 w-5" aria-hidden="true" />
            <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-semibold leading-none text-primary-foreground ring-2 ring-card">
              {habits.length}
            </span>
          </span>
        </button>

        <section
          id="habitos-painel"
          aria-labelledby="habitos-titulo"
          aria-hidden={!panelOpen}
          className={`flex w-[340px] flex-col px-4 transition-[opacity,visibility,padding] [grid-area:1/1] lg:px-5 ${ease} ${
            panelOpen ? 'visible py-4 opacity-100 [transition-delay:100ms,100ms,0ms]' : 'invisible py-[11px] opacity-0'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 id="habitos-titulo" className="text-base font-semibold text-foreground">
              Meus hábitos <span className="ml-1 text-xs font-normal text-muted-foreground">Hoje</span>
            </h2>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 rounded-full text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              onClick={() => setOpenChoice(false)}
              aria-expanded={true}
              aria-controls="habitos-painel"
              aria-label="Fechar Meus hábitos"
              title="Fechar"
              tabIndex={panelOpen ? 0 : -1}
            >
              <ChevronsRight className="h-5 w-5" aria-hidden="true" />
            </Button>
          </div>
          <div className={`grid transition-[grid-template-rows] ${ease} ${panelOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
            <div className="min-h-0 overflow-hidden">
              <div className="pt-2">{list}</div>
              <div className="pt-2">{seeAll}</div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <ExpandableCard title="Meus hábitos" subtitle={summary} open={panelOpen} onOpenChange={setOpenChoice}>
      {list}
      {habits.length > MAX_ON_HOME && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 w-full gap-1 text-primary"
          aria-expanded={showAll}
          onClick={() => setShowAll((all) => !all)}
        >
          {showAll ? 'Exibir menos' : `Exibir todos (${habits.length})`}
          <ChevronDown className={`h-4 w-4 transition-transform ${showAll ? 'rotate-180' : ''}`} aria-hidden="true" />
        </Button>
      )}
    </ExpandableCard>
  );
};

export default HomeHabitsCard;
