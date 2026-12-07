import { Link } from 'react-router-dom';
import { CalendarCheck, ChevronRight, Sparkles, Ticket, type LucideIcon } from 'lucide-react';
import SosIcon from '@/components/icons/SosIcon';
import { useOptionalSubscription } from '@/contexts/SubscriptionContext';
import { homeAllowance } from '@/lib/homeAllowance';
import { hasPaidPlan } from '@/lib/plans';
import { cn } from '@/lib/utils';

/*
 * Resumo do plano no topo da home: um cartão com o nome do plano (e quando
 * renova, ou de qual empresa ele vem) e, ao lado, o que ainda dá para usar
 * no mês: SOS, consulta agendada (Flex e Completo) e os avulsos comprados.
 * Cada item tem número em destaque e uma legenda curta; o que já foi usado
 * fica apagado. No plano grátis, um convite discreto para os planos.
 */

/** "30 de dez." */
const dayMonth = (iso: string | null) => {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' }).format(date);
};

interface StatProps {
  label: string;
  value: number;
  caption: string;
  /** Legenda curta para o celular, onde três itens dividem a largura. */
  short: string;
  icon: LucideIcon | typeof SosIcon;
  tile: string;
  used?: boolean;
  testId?: string;
}

const Stat = ({ label, value, caption, short, icon: Icon, tile, used, testId }: StatProps) => (
  <div data-testid={testId} className={cn('flex min-w-0 items-center gap-3 px-3 py-3 sm:px-4', used && 'opacity-60')}>
    <span className={cn('hidden h-9 w-9 shrink-0 place-items-center rounded-lg sm:grid', tile)}>
      <Icon className="h-[1.125rem] w-[1.125rem]" aria-hidden="true" />
    </span>
    <p className="min-w-0">
      <span className="flex items-baseline gap-1.5">
        <span className="text-xl font-semibold leading-none tabular-nums text-foreground">{value}</span>
        <span className="truncate text-sm font-medium text-foreground">{label}</span>
      </span>
      <span className="mt-1 block truncate text-xs text-muted-foreground">
        <span className="sm:hidden">{short}</span>
        <span className="hidden sm:inline">{caption}</span>
      </span>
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

  const end = dayMonth(subscription.subscriptionEnd);
  const fromCompany = subscription.entitlementSource === 'organization';
  // Plano da empresa com data para acabar (saída ou fim do contrato): o fim é a
  // meia-noite seguinte ao último dia, então mostra o dia anterior.
  const companyLastDay = fromCompany && subscription.subscriptionEnd
    ? new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'America/Sao_Paulo' }).format(
        new Date(new Date(subscription.subscriptionEnd).getTime() - 1),
      )
    : null;
  const planNote = fromCompany
    ? `Benefício ${subscription.organizationName ? `da ${subscription.organizationName}` : 'da empresa'}${companyLastDay ? ` até ${companyLastDay}` : ''}`
    : end
      ? subscription.cancelAtPeriodEnd
        ? `Ativo até ${end}`
        : `Renova em ${end}`
      : null;

  const stats: StatProps[] = [
    {
      label: 'SOS',
      value: sos,
      caption: sos > 0 ? 'disponível este mês' : 'cota do mês já usada',
      short: sos > 0 ? 'este mês' : 'já usado',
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
      short: appointments > 0 ? 'este mês' : 'já usada',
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
      short: 'comprados',
      icon: Ticket,
      tile: 'bg-primary/10 text-primary',
      testId: 'home-allowance-extras',
    });
  }

  return (
    <section
      aria-label="Seu plano"
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm sm:flex sm:items-stretch"
    >
      <Link
        to="/subscription-plans"
        className="group flex items-center justify-between gap-3 border-b border-border px-4 py-3 transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none sm:w-56 sm:shrink-0 sm:border-b-0 sm:border-r"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-foreground sm:text-base">Plano {subscription.subscriptionTier}</span>
          {planNote && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{planNote}</span>}
        </span>
        <ChevronRight
          className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
          aria-hidden="true"
        />
      </Link>
      <div
        className="grid flex-1 divide-x divide-border"
        style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}
      >
        {stats.map((stat) => (
          <Stat key={stat.caption + stat.label} {...stat} />
        ))}
      </div>
    </section>
  );
};

export default HomeAllowanceLine;
