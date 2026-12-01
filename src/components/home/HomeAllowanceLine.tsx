import { Link } from 'react-router-dom';
import { CalendarCheck, Sparkles } from 'lucide-react';
import LifeRing from '@/components/icons/LifeRingIcon';
import { useOptionalSubscription } from '@/contexts/SubscriptionContext';
import { homeAllowance } from '@/lib/homeAllowance';
import { hasPaidPlan } from '@/lib/plans';
import { cn } from '@/lib/utils';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const Chip = ({ children, muted, testId }: { children: React.ReactNode; muted?: boolean; testId?: string }) => (
  <span
    data-testid={testId}
    className={cn(
      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium sm:text-sm',
      muted ? 'border-border bg-muted/60 text-muted-foreground' : 'border-primary/15 bg-accent text-accent-foreground',
    )}
  >
    {children}
  </span>
);

/**
 * O que o plano ainda oferece neste mês, no topo da home, em selos: "1 SOS
 * disponível", "1 consulta disponível" e os avulsos comprados, se houver. No
 * plano grátis, um convite discreto para conhecer os planos.
 */
const HomeAllowanceLine = () => {
  const subscription = useOptionalSubscription();
  if (!subscription || subscription.loading) return null;

  if (!hasPaidPlan(subscription.subscribed, subscription.subscriptionTier)) {
    return (
      <Link
        to="/subscription-plans"
        className="inline-flex w-fit items-center gap-1.5 rounded-full border border-primary/20 bg-card px-3 py-1 text-xs font-medium text-primary transition-colors hover:bg-accent sm:text-sm"
      >
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        Plano grátis · conhecer os planos
      </Link>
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
    <div className="flex flex-wrap items-center gap-2" aria-label="O que seu plano ainda oferece neste mês">
      <Chip testId="home-allowance" muted={sos === 0}>
        <LifeRing className="h-4 w-4" />
        {sos > 0 ? '1 SOS disponível' : 'SOS do mês usado'}
      </Chip>
      {appointments !== null && (
        <Chip muted={appointments === 0}>
          <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {appointments > 0 ? '1 consulta disponível' : 'Consulta do mês usada'}
        </Chip>
      )}
      {extraParts.length > 0 && <Chip testId="home-allowance-extras">+ {extraParts.join(' e ')}</Chip>}
    </div>
  );
};

export default HomeAllowanceLine;
