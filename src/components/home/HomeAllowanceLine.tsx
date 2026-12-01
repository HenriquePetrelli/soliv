import { Link } from 'react-router-dom';
import { CalendarCheck, Sparkles } from 'lucide-react';
import SosIcon from '@/components/icons/SosIcon';
import { useOptionalSubscription } from '@/contexts/SubscriptionContext';
import { homeAllowance } from '@/lib/homeAllowance';
import { hasPaidPlan } from '@/lib/plans';
import { cn } from '@/lib/utils';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const Chip = ({ children, used, testId }: { children: React.ReactNode; used?: boolean; testId?: string }) => (
  <span
    data-testid={testId}
    className={cn(
      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium sm:text-sm',
      used
        ? 'border-border bg-muted text-muted-foreground [&_svg]:opacity-60'
        : 'border-primary/20 bg-primary/10 text-primary dark:bg-primary/20',
    )}
  >
    {children}
  </span>
);

/**
 * O que o plano ainda oferece neste mês, no topo da home, em selos: "1 SOS
 * disponível", "1 consulta disponível" e os avulsos comprados, se houver. No
 * plano grátis, um selo discreto para conhecer os planos.
 */
const HomeAllowanceLine = () => {
  const subscription = useOptionalSubscription();
  if (!subscription || subscription.loading) return null;

  if (!hasPaidPlan(subscription.subscribed, subscription.subscriptionTier)) {
    return (
      <div className="flex flex-wrap gap-2">
        <Link
          to="/subscription-plans"
          className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          Conhecer os planos
        </Link>
      </div>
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
  const extraParts = [
    extras.sos > 0 ? plural(extras.sos, 'SOS avulso', 'SOS avulsos') : null,
    extras.appointment > 0 ? plural(extras.appointment, 'consulta avulsa', 'consultas avulsas') : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-wrap gap-2" aria-label="O que seu plano ainda oferece neste mês">
      <Chip testId="home-allowance" used={sos === 0}>
        <SosIcon className="h-4 w-4" />
        {sos > 0 ? '1 SOS disponível' : 'SOS do mês usado'}
      </Chip>
      {appointments !== null && (
        <Chip used={appointments === 0}>
          <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {appointments > 0 ? '1 consulta disponível' : 'Consulta do mês usada'}
        </Chip>
      )}
      {extraParts.length > 0 && <Chip testId="home-allowance-extras">+ {extraParts.join(' e ')}</Chip>}
    </div>
  );
};

export default HomeAllowanceLine;
