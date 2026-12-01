import { useOptionalSubscription } from '@/contexts/SubscriptionContext';
import { formatHomeAllowance, formatHomeExtras, homeAllowance } from '@/lib/homeAllowance';

/**
 * "SOS: 1 Agendado: 1" (cota do mês) no topo da home, e embaixo os avulsos
 * comprados, se houver (só com plano pago ativo).
 */
const HomeAllowanceLine = () => {
  const subscription = useOptionalSubscription();
  if (!subscription || subscription.loading) return null;

  const allowance = homeAllowance({
    subscribed: subscription.subscribed,
    subscriptionTier: subscription.subscriptionTier,
    planHasAppointments: subscription.planLimits.appointments > 0,
    planCanUseSos: subscription.planCanUseSos,
    planCanScheduleAppointment: subscription.planCanScheduleAppointment,
    extraCredits: subscription.extraCredits,
  });
  if (!allowance) return null;

  const extras = formatHomeExtras(allowance);
  return (
    <div className="text-sm font-medium text-muted-foreground">
      <p data-testid="home-allowance">{formatHomeAllowance(allowance)}</p>
      {extras && (
        <p data-testid="home-allowance-extras" className="text-xs">
          {extras}
        </p>
      )}
    </div>
  );
};

export default HomeAllowanceLine;
