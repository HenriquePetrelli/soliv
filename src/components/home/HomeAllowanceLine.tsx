import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, CalendarCheck, Sparkles, type LucideIcon } from 'lucide-react';
import SosIcon from '@/components/icons/SosIcon';
import { useOptionalSubscription } from '@/contexts/SubscriptionContext';
import { homeAllowance, type HomeAllowance } from '@/lib/homeAllowance';
import { hasPaidPlan } from '@/lib/plans';
import { openSosPrompt } from '@/lib/sosPrompt';
import { homeLayoutHint } from '@/lib/homeLayoutHint';
import { cn } from '@/lib/utils';
import { HomeAllowanceSkeleton } from '@/components/skeletons/PageSkeletons';

/*
 * O que ainda dá para usar, no topo da home: um cartão com o total de
 * atendimentos e, embaixo, quantos são SOS e quantos são consulta. "Plano"
 * (cota do mês) e "Avulsos" (comprados, não vencem) trocam o que ele mostra.
 * Abre no plano; com a cota toda usada e avulso disponível, abre nos avulsos.
 * Sem nenhum avulso, os dois botões somem: só há o saldo do plano.
 * - Completo: 1 SOS e 1 consulta. Essencial: só o SOS no plano.
 * - Flex: o atendimento do mês é um só, usado como SOS ou como consulta; as
 *   duas escolhas ficam ligadas por "ou", sem quantidade.
 * O SOS abre a confirmação do SOS (nunca pede direto) e a consulta abre
 * Consultas. Zerado fica apagado, mas continua tocável: as duas telas oferecem
 * o avulso quando a cota acabou. Nome e renovação do plano ficam em Planos,
 * não aqui. No plano grátis, um convite discreto para os planos.
 */

type Source = 'plan' | 'extra';
type Kind = 'sos' | 'appointment';

const KIND: Record<Kind, { icon: LucideIcon; one: string; many: string; choice: string; extra: string; extras: string }> = {
  sos: { icon: SosIcon, one: 'SOS', many: 'SOS', choice: 'SOS', extra: 'avulso', extras: 'avulsos' },
  appointment: { icon: CalendarCheck, one: 'consulta', many: 'consultas', choice: 'Consulta', extra: 'avulsa', extras: 'avulsas' },
};

/** "Plano" / "Avulsos": escolhe qual saldo o cartão mostra. */
const SourceButton = ({ pressed, onClick, children }: { pressed: boolean; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-pressed={pressed}
    onClick={onClick}
    className={cn(
      'h-8 rounded-[8px] border px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-[375px]:px-2.5 sm:px-3',
      pressed
        ? 'border-transparent bg-primary text-primary-foreground'
        : 'border-dashed border-primary/60 bg-card text-primary hover:bg-muted',
    )}
  >
    {children}
  </button>
);

interface BalanceCardProps {
  allowance: HomeAllowance;
  onSelect: Record<Kind, () => void>;
}

const BalanceCard = ({ allowance, onSelect }: BalanceCardProps) => {
  const { sos, appointments, extras, shared } = allowance;
  const planTotal = shared ? Math.max(sos, appointments ?? 0) : sos + (appointments ?? 0);
  const extraTotal = extras.sos + extras.appointment;
  // null: a pessoa ainda não escolheu, vale o que dá para usar agora.
  const [picked, setPicked] = useState<Source | null>(null);
  const hasExtras = extraTotal > 0;
  const source: Source = !hasExtras ? 'plan' : picked ?? (planTotal === 0 ? 'extra' : 'plan');
  const fromPlan = source === 'plan';
  const value = fromPlan ? planTotal : extraTotal;
  const caption = fromPlan ? (planTotal > 0 ? 'este mês' : 'já usado este mês') : value === 1 ? 'avulso' : 'avulsos';
  /** Flex no plano: um ou outro. */
  const either = fromPlan && shared;
  // Essencial: o plano não tem consulta, só os avulsos podem ter.
  const showAppointments = !fromPlan || appointments !== null;

  const choice = (kind: Kind) => {
    const { icon: Icon, one, many, choice: choiceName, extra: extraOne, extras: extraMany } = KIND[kind];
    const isSos = kind === 'sos';
    const count = fromPlan ? (isSos ? sos : appointments ?? 0) : extras[kind];
    const off = either ? planTotal === 0 : count === 0;
    const name = either ? choiceName : `${count} ${count > 1 ? many : one}`;
    const detail = either
      ? planTotal > 0 ? 'usar o atendimento do mês' : 'atendimento do mês já usado'
      : fromPlan ? 'do plano, este mês' : count > 1 ? extraMany : extraOne;
    return (
      <button
        type="button"
        onClick={onSelect[kind]}
        aria-label={`${name}, ${detail}`}
        className={cn(
          'group flex min-w-0 items-center gap-1.5 bg-card px-1.5 py-2.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring min-[375px]:px-2 sm:gap-2.5 sm:px-3.5',
          !showAppointments ? 'rounded-[11px]' : isSos ? 'rounded-l-[11px]' : 'rounded-r-[11px] border-l border-border',
          // Espaço para o "ou" no meio.
          either && (isSos ? 'pr-5 min-[375px]:pr-5 sm:pr-7' : 'pl-5 min-[375px]:pl-5 sm:pl-7'),
        )}
      >
        <span
          className={cn(
            'grid h-7 w-7 shrink-0 place-items-center rounded-[10px] sm:h-9 sm:w-9',
            off ? 'bg-muted' : isSos ? 'bg-sos-soft' : 'bg-[hsl(var(--resource-tile))] text-[hsl(var(--resource-icon))]',
          )}
        >
          <Icon className={cn('h-4 w-4 sm:h-5 sm:w-5', off && 'opacity-50')} aria-hidden="true" />
        </span>
        <span className={cn('min-w-0 flex-1 whitespace-nowrap text-[13px] font-semibold min-[375px]:text-sm sm:text-base', off ? 'text-muted-foreground' : 'text-foreground')}>
          {name}
        </span>
        <ArrowUpRight
          className="h-4 w-4 shrink-0 text-muted-foreground/75 max-[359px]:hidden transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transition-none sm:h-5 sm:w-5"
          aria-hidden="true"
        />
      </button>
    );
  };

  return (
    <div data-testid="home-allowance" className="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-border bg-card p-2.5 shadow-sm min-[375px]:p-3 sm:px-3.5">
      <div className="flex min-h-10 items-center gap-1.5 min-[375px]:gap-2 sm:min-h-11 sm:gap-3">
        <p className={cn('flex min-w-0 flex-1 items-center gap-1.5 min-[375px]:gap-2 sm:gap-3', value === 0 ? 'text-muted-foreground' : 'text-foreground')}>
          <span className="grid h-9 min-w-9 shrink-0 place-items-center rounded-xl bg-muted px-1.5 text-[22px] font-semibold leading-none tabular-nums sm:h-11 sm:min-w-11">{value}</span>
          <span className="flex min-w-0 flex-col">
            <span className="text-[13px] font-semibold leading-5 max-[359px]:text-xs min-[375px]:text-sm sm:text-base">{value > 1 ? 'atendimentos' : 'atendimento'}</span>
            <span className="text-xs leading-4 text-muted-foreground">{caption}</span>
          </span>
        </p>
        {hasExtras && (
          <div role="group" aria-label="Saldo de atendimentos" className="flex shrink-0 gap-1.5">
            <SourceButton pressed={fromPlan} onClick={() => setPicked('plan')}>Plano</SourceButton>
            <SourceButton pressed={!fromPlan} onClick={() => setPicked('extra')}>Avulsos</SourceButton>
          </div>
        )}
      </div>
      <div className={cn('relative grid rounded-xl border border-border', showAppointments && 'grid-cols-2')}>
        {choice('sos')}
        {showAppointments && choice('appointment')}
        {either && (
          <span className="pointer-events-none absolute left-1/2 top-1/2 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-border bg-card text-xs font-semibold text-muted-foreground">
            ou
          </span>
        )}
      </div>
    </div>
  );
};

const HomeAllowanceLine = () => {
  const navigate = useNavigate();
  const subscription = useOptionalSubscription();
  if (!subscription) return null;
  // Só aparece se o saldo demorar mais que o resto da Home (HomeContent espera por ele).
  if (subscription.loading) return <HomeAllowanceSkeleton />;

  if (!hasPaidPlan(subscription.subscribed, subscription.subscriptionTier)) {
    homeLayoutHint.paidAllowance = false;
    return (
      <section
        aria-label="Seu plano"
        className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Plano grátis</p>
          <p className="mt-0.5 text-sm text-muted-foreground">SOS e consultas com psicólogo estão nos planos pagos.</p>
        </div>
        <Link
          to="/subscription-plans"
          className="inline-flex h-9 w-fit shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Conhecer os planos
        </Link>
      </section>
    );
  }

  const allowance = homeAllowance({
    subscribed: subscription.subscribed,
    subscriptionTier: subscription.subscriptionTier,
    planHasAppointments: subscription.planLimits.appointments > 0,
    planCanUseSos: subscription.planCanUseSos,
    planCanScheduleAppointment: subscription.planCanScheduleAppointment,
    extraCredits: subscription.extraCredits,
  });
  if (!allowance) return null;

  homeLayoutHint.paidAllowance = true;

  return (
    <section aria-label="Disponível para usar">
      <BalanceCard allowance={allowance} onSelect={{ sos: openSosPrompt, appointment: () => navigate('/appointments') }} />
    </section>
  );
};

export default HomeAllowanceLine;
