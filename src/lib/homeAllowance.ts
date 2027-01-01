import { hasPaidPlan, type PlanTier } from '@/lib/plans';

export interface HomeAllowanceInput {
  subscribed: boolean;
  subscriptionTier: PlanTier | null;
  /** O plano tem consulta agendada (Flex e Completo). */
  planHasAppointments: boolean;
  planCanUseSos: boolean;
  planCanScheduleAppointment: boolean;
  extraCredits: { sos: number; appointment: number };
}

export interface HomeAllowance {
  /** Cota do mês do plano (0 ou 1). */
  sos: number;
  /** Cota do mês do plano; null: o plano não tem consulta agendada. */
  appointments: number | null;
  /** Flex: um atendimento só no mês, usado como SOS ou como consulta. */
  shared: boolean;
  /** Avulsos já pagos e não usados (não vencem), à parte da cota do mês. */
  extras: { sos: number; appointment: number };
}

/**
 * Atendimentos que o paciente ainda tem, para o topo da home: a cota do mês
 * (zera e volta a cada mês) e, à parte, os avulsos comprados. Sem plano pago
 * (grátis, ou cancelado com o período já vencido, que o app já trata como
 * grátis): não mostra nada.
 */
export const homeAllowance = (input: HomeAllowanceInput): HomeAllowance | null => {
  if (!hasPaidPlan(input.subscribed, input.subscriptionTier)) return null;
  return {
    sos: input.planCanUseSos ? 1 : 0,
    appointments: input.planHasAppointments ? (input.planCanScheduleAppointment ? 1 : 0) : null,
    shared: input.subscriptionTier === 'Flex',
    extras: {
      sos: Math.max(0, input.extraCredits.sos),
      appointment: Math.max(0, input.extraCredits.appointment),
    },
  };
};

/** "SOS: 1 Agendado: 1" (só a cota do mês). */
export const formatHomeAllowance = ({ sos, appointments }: HomeAllowance): string =>
  appointments === null ? `SOS: ${sos}` : `SOS: ${sos} Agendado: ${appointments}`;

/** "Avulsos: SOS 1 · Agendado 3", ou null sem avulso. */
export const formatHomeExtras = ({ extras }: HomeAllowance): string | null => {
  const parts = [
    extras.sos > 0 ? `SOS ${extras.sos}` : null,
    extras.appointment > 0 ? `Agendado ${extras.appointment}` : null,
  ].filter(Boolean);
  return parts.length ? `Avulsos: ${parts.join(' · ')}` : null;
};
