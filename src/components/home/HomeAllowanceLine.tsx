import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, CalendarCheck, Sparkles, Ticket, type LucideIcon } from 'lucide-react';
import SosIcon from '@/components/icons/SosIcon';
import { useOptionalSubscription } from '@/contexts/SubscriptionContext';
import { homeAllowance } from '@/lib/homeAllowance';
import { hasPaidPlan } from '@/lib/plans';
import { openSosPrompt } from '@/lib/sosPrompt';
import { homeLayoutHint } from '@/lib/homeLayoutHint';
import { cn } from '@/lib/utils';
import { HomeAllowanceSkeleton } from '@/components/skeletons/PageSkeletons';

/*
 * O que ainda dá para usar no mês, no topo da home: SOS, consulta agendada
 * (Flex e Completo) e os avulsos comprados. Cada item é um cartão baixo,
 * tocável por inteiro, com uma flecha: o SOS abre a confirmação do SOS (nunca
 * pede direto) e os outros abrem Consultas. O que já foi usado fica apagado,
 * mas continua tocável: as duas telas oferecem o avulso quando a cota acabou.
 * Nome e renovação do plano ficam em Planos, não aqui. No plano grátis, um
 * convite discreto para os planos.
 */

interface StatProps {
  label: string;
  value: number;
  /** Detalhe lido pelo leitor de tela e mostrado ao parar o mouse. */
  hint: string;
  icon: LucideIcon | typeof SosIcon;
  onSelect: () => void;
  sos?: boolean;
  used?: boolean;
  testId?: string;
}

const Stat = ({ label, value, hint, icon: Icon, onSelect, sos, used, testId }: StatProps) => (
  <button
    type="button"
    data-testid={testId}
    onClick={onSelect}
    title={hint}
    aria-label={`${value} ${label}, ${hint}`}
    className="group relative flex min-h-12 min-w-0 flex-col justify-center gap-2 rounded-2xl border border-border bg-card px-2.5 py-2.5 text-left min-[360px]:px-3 shadow-sm transition-colors hover:border-foreground/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] sm:flex-row sm:items-center sm:justify-start sm:gap-2.5 sm:px-3.5"
  >
    <Icon className={cn('h-5 w-5 shrink-0', !sos && 'text-primary', used && 'opacity-50')} aria-hidden="true" />
    <span className={cn('flex min-w-0 flex-1 items-baseline gap-1 whitespace-nowrap min-[360px]:gap-1.5', used ? 'text-muted-foreground' : 'text-foreground')}>
      <span className="text-2xl font-semibold leading-none tabular-nums">{value}</span>
      <span className="text-sm font-medium sm:text-base">{label}</span>
    </span>
    <ArrowUpRight
      className="absolute right-2.5 top-2.5 h-5 w-5 shrink-0 text-muted-foreground/75 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transition-none sm:static"
      aria-hidden="true"
    />
  </button>
);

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
  const extraTotal = extras.sos + extras.appointment;
  const extraHint =
    extras.sos > 0 && extras.appointment > 0
      ? `${extras.sos} SOS e ${extras.appointment} ${extras.appointment === 1 ? 'consulta' : 'consultas'}`
      : extras.sos > 0
        ? extras.sos === 1 ? 'SOS comprado' : 'SOS comprados'
        : extras.appointment === 1 ? 'consulta comprada' : 'consultas compradas';

  const openAppointments = () => navigate('/appointments');

  const stats: StatProps[] = [
    {
      label: 'SOS',
      value: sos,
      hint: sos > 0 ? 'disponível este mês' : 'cota do mês já usada',
      icon: SosIcon,
      onSelect: openSosPrompt,
      sos: true,
      used: sos === 0,
      testId: 'home-allowance',
    },
  ];
  if (appointments !== null) {
    stats.push({
      label: 'consulta',
      value: appointments,
      hint: appointments > 0 ? 'disponível este mês' : 'cota do mês já usada',
      icon: CalendarCheck,
      onSelect: openAppointments,
      used: appointments === 0,
    });
  }
  if (extraTotal > 0) {
    stats.push({
      label: extraTotal === 1 ? 'avulso' : 'avulsos',
      value: extraTotal,
      hint: extraHint,
      icon: Ticket,
      // Só avulsos de SOS: nada a agendar.
      onSelect: extras.appointment > 0 ? openAppointments : openSosPrompt,
      testId: 'home-allowance-extras',
    });
  }

  homeLayoutHint.allowanceItems = stats.length;

  return (
    <section
      aria-label="Disponível para usar"
      className="grid gap-2 sm:gap-3"
      style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}
    >
      {stats.map((stat) => (
        <Stat key={stat.label} {...stat} />
      ))}
    </section>
  );
};

export default HomeAllowanceLine;
