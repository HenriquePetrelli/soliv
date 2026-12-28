import { Link } from 'react-router-dom';
import { CalendarCheck, Sparkles, Ticket, type LucideIcon } from 'lucide-react';
import SosIcon from '@/components/icons/SosIcon';
import { useOptionalSubscription } from '@/contexts/SubscriptionContext';
import { homeAllowance } from '@/lib/homeAllowance';
import { hasPaidPlan } from '@/lib/plans';
import { cn } from '@/lib/utils';

/*
 * O que ainda dá para usar no mês, no topo da home: SOS, consulta agendada
 * (Flex e Completo) e os avulsos comprados. Cada item tem número em destaque
 * e uma legenda, que quebra a linha quando falta largura (nunca é cortada); o
 * que já foi usado fica apagado. Nome e renovação do plano ficam em Planos,
 * não aqui. No plano grátis, um convite discreto para os planos.
 */

interface StatProps {
  label: string;
  value: number;
  caption: string;
  icon: LucideIcon | typeof SosIcon;
  tile: string;
  used?: boolean;
  testId?: string;
}

const Stat = ({ label, value, caption, icon: Icon, tile, used, testId }: StatProps) => (
  <div data-testid={testId} className={cn('flex min-w-0 items-start gap-3 px-3 py-3 sm:items-center sm:px-4', used && 'opacity-60')}>
    <span className={cn('hidden h-9 w-9 shrink-0 place-items-center rounded-lg sm:grid', tile)}>
      <Icon className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
    </span>
    <p className="min-w-0">
      <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
        <span className="text-xl font-semibold leading-none tabular-nums text-foreground">{value}</span>
        <span className="text-sm font-medium text-foreground">{label}</span>
      </span>
      <span className="mt-1 block text-balance text-xs text-muted-foreground">{caption}</span>
    </p>
  </div>
);

const HomeAllowanceLine = () => {
  const subscription = useOptionalSubscription();
  if (!subscription || subscription.loading) return null;

  if (!hasPaidPlan(subscription.subscribed, subscription.subscriptionTier)) {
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
  const extraTotal = extras.sos + extras.appointment;
  const extraCaption =
    extras.sos > 0 && extras.appointment > 0
      ? `${extras.sos} SOS e ${extras.appointment} ${extras.appointment === 1 ? 'consulta' : 'consultas'}`
      : extras.sos > 0
        ? extras.sos === 1 ? 'SOS comprado' : 'SOS comprados'
        : extras.appointment === 1 ? 'consulta comprada' : 'consultas compradas';

  const stats: StatProps[] = [
    {
      label: 'SOS',
      value: sos,
      caption: sos > 0 ? 'disponível este mês' : 'cota do mês já usada',
      icon: SosIcon,
      tile: 'bg-sos-soft',
      used: sos === 0,
      testId: 'home-allowance',
    },
  ];
  if (appointments !== null) {
    stats.push({
      label: 'consulta',
      value: appointments,
      caption: appointments > 0 ? 'disponível este mês' : 'cota do mês já usada',
      icon: CalendarCheck,
      tile: 'bg-primary/10 text-primary',
      used: appointments === 0,
    });
  }
  if (extraTotal > 0) {
    stats.push({
      label: extraTotal === 1 ? 'avulso' : 'avulsos',
      value: extraTotal,
      caption: extraCaption,
      icon: Ticket,
      tile: 'bg-primary/10 text-primary',
      testId: 'home-allowance-extras',
    });
  }

  return (
    <section
      aria-label="Disponível para usar"
      className="grid divide-x divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
      style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}
    >
      {stats.map((stat) => (
        <Stat key={stat.label} {...stat} />
      ))}
    </section>
  );
};

export default HomeAllowanceLine;
