/** Até quantas horas depois do horário dá para relatar problema técnico na consulta ou no SOS. */
export const PROBLEM_REPORT_WINDOW_HOURS = 48;

const WINDOW_MS = PROBLEM_REPORT_WINDOW_HOURS * 60 * 60 * 1000;

const REPORTABLE_STATUSES = ['scheduled', 'confirmed', 'in_progress', 'completed'];

/** Mesma regra do banco (report_consultation_problem). */
export const canReportConsultationProblem = (
  appointment: { status: string; scheduled_at: string },
  now: number = Date.now(),
): boolean => {
  const start = new Date(appointment.scheduled_at).getTime();
  return (
    REPORTABLE_STATUSES.includes(appointment.status) &&
    now >= start &&
    now - start <= WINDOW_MS
  );
};

/** Mesma regra do banco (report_sos_problem): SOS atendido, já terminado e não anulado. */
export const canReportSosProblem = (
  sos: { status: string; started_at?: string | null; accepted_by?: string | null; voided_at?: string | null },
  now: number = Date.now(),
): boolean =>
  ['completed', 'cancelled'].includes(sos.status) &&
  !!sos.started_at &&
  !!sos.accepted_by &&
  !sos.voided_at &&
  now - new Date(sos.started_at).getTime() <= WINDOW_MS;
