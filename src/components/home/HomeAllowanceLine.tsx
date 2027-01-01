import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, CalendarCheck, Sparkles, type LucideIcon } from 'lucide-react';
import SosIcon from '@/components/icons/SosIcon';
import { useOptionalSubscription } from '@/contexts/SubscriptionContext';
import { homeAllowance } from '@/lib/homeAllowance';
import { hasPaidPlan } from '@/lib/plans';
import { openSosPrompt } from '@/lib/sosPrompt';
import { homeLayoutHint } from '@/lib/homeLayoutHint';
import { cn } from '@/lib/utils';
import { HomeAllowanceSkeleton } from '@/components/skeletons/PageSkeletons';

/*
 * O que ainda dá para usar, no topo da home: um cartão de SOS e um de consulta
 * agendada. Em cada um, os botões "Plano" (cota do mês) e "Avulso" (comprados,
 * não vencem) trocam o número mostrado. Abre no do plano; com a cota usada e
 * avulso disponível, abre no avulso. O resto do cartão é tocável, com uma
 * flecha: o SOS abre a confirmação do SOS (nunca pede direto) e a consulta
 * abre Consultas. Zerado fica apagado, mas continua tocável: as duas telas
 * oferecem o avulso quando a cota acabou. Consulta só aparece se o plano tem
 * ou se há avulsa. Nome e renovação do plano ficam em Planos, não aqui. No
 * plano grátis, um convite discreto para os planos.
 */

type Source = 'plan' | 'extra';

interface StatProps {
  kind: 'sos' | 'appointment';
  /** Cota do mês; null: o plano não tem este atendimento. */
  plan: number | null;
  extra: number;
  onSelect: () => void;
}

const KIND: Record<StatProps['kind'], { icon: LucideIcon; one: string; many: string; extra: string; extras: string; group: string }> = {
  sos: { icon: SosIcon, one: 'SOS', many: 'SOS', extra: 'Avulso', extras: 'avulsos', group: 'Saldo de SOS' },
  appointment: { icon: CalendarCheck, one: 'consulta', many: 'consultas', extra: 'Avulsa', extras: 'avulsas', group: 'Saldo de consultas' },
};

const Stat = ({ kind, plan, extra, onSelect }: StatProps) => {
  const { icon: Icon, one, many, extra: extraLabel, extras, group } = KIND[kind];
  // null: a pessoa ainda não escolheu, vale o que dá para usar agora.
  const [picked, setPicked] = useState<Source | null>(null);
  const source: Source = plan === null ? 'extra' : picked ?? (plan === 0 && extra > 0 ? 'extra' : 'plan');
  const value = source === 'plan' ? plan ?? 0 : extra;
  const noun = value > 1 ? many : one;
  const sos = kind === 'sos';
  const detail = source === 'plan' ? 'do plano, este mês' : value > 1 ? extras : extraLabel.toLowerCase();

  const sourceButton = (id: Source, label: string) => (
    <button
      type="button"
      aria-pressed={source === id}
      onClick={() => setPicked(id)}
      className={cn(
        'relative z-10 h-8 rounded-[8px] border px-2 min-[375px]:px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3',
        source !== id && 'border-dashed bg-card hover:bg-muted',
        source !== id && (sos
          ? 'border-sos-secondary/70 text-sos-secondary-active dark:text-sos-secondary'
          : 'border-primary/60 text-primary'),
        source === id && (sos
          ? 'border-transparent bg-sos-secondary-active text-white dark:bg-sos-secondary dark:text-sos-secondary-foreground'
          : 'border-transparent bg-primary text-primary-foreground'),
      )}
    >
      {label}
    </button>
  );

  return (
    <div
      data-testid={sos ? 'home-allowance' : 'home-allowance-appointment'}
      className="group relative flex min-w-0 flex-col gap-2 rounded-2xl border border-border bg-card p-2.5 shadow-sm transition-colors hover:border-foreground/20 min-[375px]:p-3 sm:px-3.5"
    >
      <button
        type="button"
        onClick={onSelect}
        aria-label={`${value} ${noun}, ${detail}`}
        className="flex min-h-9 w-full min-w-0 items-center gap-1 text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring min-[375px]:gap-2 sm:min-h-7 sm:gap-2.5"
      >
        <Icon className={cn('h-4 w-4 shrink-0 min-[375px]:h-5 min-[375px]:w-5', !sos && 'text-primary', value === 0 && 'opacity-50')} aria-hidden="true" />
        <span className={cn('flex min-w-0 flex-1 items-center gap-1 min-[375px]:gap-1.5 whitespace-nowrap sm:items-baseline', value === 0 ? 'text-muted-foreground' : 'text-foreground')}>
          <span className="text-2xl font-semibold leading-none tabular-nums">{value}</span>
          {/* No celular o "este mês" fica logo abaixo do nome: ao lado não cabe. */}
          <span className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-2">
            <span className="text-[13px] font-medium leading-5 min-[375px]:text-sm sm:text-base">{noun}</span>
            {source === 'plan' && <span className="text-xs leading-4 text-muted-foreground sm:text-sm">este mês</span>}
          </span>
        </span>
        <ArrowUpRight
          className="h-4 w-4 shrink-0 self-start min-[375px]:h-5 min-[375px]:w-5 text-muted-foreground/75 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transition-none sm:self-center"
          aria-hidden="true"
        />
      </button>
      <div role="group" aria-label={group} className="flex gap-1.5">
        {plan !== null && sourceButton('plan', 'Plano')}
        {sourceButton('extra', extraLabel)}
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
    homeLayoutHint.allowanceItems = 0;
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

  const { sos, appointments, extras } = allowance;
  const showAppointments = appointments !== null || extras.appointment > 0;
  homeLayoutHint.allowanceItems = showAppointments ? 2 : 1;

  return (
    <section
      aria-label="Disponível para usar"
      className={cn('grid gap-2 sm:gap-3', showAppointments ? 'grid-cols-2' : 'grid-cols-1')}
    >
      <Stat kind="sos" plan={sos} extra={extras.sos} onSelect={openSosPrompt} />
      {showAppointments && (
        <Stat kind="appointment" plan={appointments} extra={extras.appointment} onSelect={() => navigate('/appointments')} />
      )}
    </section>
  );
};

export default HomeAllowanceLine;
