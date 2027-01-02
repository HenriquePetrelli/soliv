import { endOfDay, format, startOfDay } from 'date-fns';
import type { DateRange } from 'react-day-picker';
import type { Appointment } from '@/hooks/useAppointments';
import { canRateAppointment, RATING_WINDOW_DAYS } from '@/lib/appointmentRating';
import { canReportConsultationProblem, canReportSosProblem } from '@/lib/consultationProblem';
import { END_REASONS, describeEndReason } from '@/lib/emergencyEndReasons';
import { formatDuration, waitSeconds, type SosHistoryRow } from '@/lib/sosHistory';

// Histórico do paciente: consultas agendadas e SOS no mesmo formato, para a
// tela, os detalhes e os arquivos baixados serem iguais nos dois.

export type CareKind = 'appointment' | 'sos';

export interface CareHistoryItem {
  id: string;
  kind: CareKind;
  date: string;
  status: string;
  voided: boolean;
  /** Nome mostrado; quando ninguém atendeu o SOS, diz isso. */
  psychologist: string;
  /** Nome para o filtro; vazio quando não houve psicólogo. */
  psychologistName: string | null;
  specialty: string | null;
  format: string;
  duration: string;
  /** Textos só dos detalhes (observações, resumo, como o SOS terminou). */
  details: { label: string; text: string }[];
  sessionId: string | null;
  canRate: boolean;
  canReportProblem: boolean;
}

export interface SosCareRow extends SosHistoryRow {
  accepted_by: string | null;
  channel: string | null;
  started_at: string | null;
  video_room_id: string | null;
}

export const SOS_CARE_SELECT =
  'id, created_at, accepted_at, accepted_by, started_at, ended_at, status, duration, end_reason, ended_by_type, crisis_resolved, voided_at, channel, video_room_id';

/** Só o que já terminou é histórico. */
const FINISHED: Record<CareKind, string[]> = {
  appointment: ['completed', 'cancelled', 'declined', 'no_show'],
  sos: ['completed', 'cancelled'],
};

const STATUS_LABEL: Record<string, string> = {
  completed: 'Concluída',
  cancelled: 'Cancelada',
  declined: 'Recusada',
  no_show: 'Não realizada',
};

const STATUS_LABEL_SOS: Record<string, string> = { completed: 'Concluído', cancelled: 'Cancelado' };

export const careStatusLabel = (item: Pick<CareHistoryItem, 'kind' | 'status'>): string =>
  (item.kind === 'sos' ? STATUS_LABEL_SOS : STATUS_LABEL)[item.status] ?? item.status;

export const careStatusClass = (status: string): string => {
  if (status === 'completed') return 'bg-success/10 text-success border-success/20';
  if (status === 'cancelled' || status === 'declined') return 'bg-destructive/10 text-destructive border-destructive/20';
  return 'bg-muted text-muted-foreground border-border';
};

const UNKNOWN_PSYCHOLOGIST = 'Psicólogo não identificado';

export const appointmentToCare = (a: Appointment, now = Date.now()): CareHistoryItem => ({
  id: a.id,
  kind: 'appointment',
  date: a.scheduled_at,
  status: a.status,
  voided: !!a.voided_at,
  psychologist: a.psychologist?.full_name || UNKNOWN_PSYCHOLOGIST,
  psychologistName: a.psychologist?.full_name || null,
  specialty: a.psychologist?.specialty || a.psychologist?.specialization || null,
  format: 'Vídeo',
  // O banco guarda só a duração marcada, não a da chamada.
  duration: a.duration ? `${a.duration} min (prevista)` : '—',
  details: [
    { label: 'Observações iniciais', text: a.notes ?? '' },
    { label: 'Resumo da sessão', text: a.session_summary ?? '' },
  ].filter((d) => d.text),
  sessionId: a.video_room_id ?? null,
  canRate: canRateAppointment(a, now),
  canReportProblem: !a.voided_at && canReportConsultationProblem(a, now),
});

const NOT_RATEABLE: string[] = [END_REASONS.PSYCHOLOGIST_DROPPED, 'psychologist_unavailable'];

export const sosToCare = (
  row: SosCareRow,
  psychologists: Map<string, { full_name: string; specialization: string | null }>,
  now = Date.now(),
): CareHistoryItem => {
  const psychologist = row.accepted_by ? psychologists.get(row.accepted_by) : undefined;
  const wait = waitSeconds(row);
  return {
    id: row.id,
    kind: 'sos',
    date: row.created_at,
    status: row.status,
    voided: !!row.voided_at,
    psychologist: psychologist?.full_name ?? (row.accepted_by ? UNKNOWN_PSYCHOLOGIST : 'Sem atendimento'),
    psychologistName: psychologist?.full_name ?? null,
    specialty: psychologist?.specialization ?? null,
    format: row.channel === 'text' ? 'Mensagem' : 'Vídeo',
    duration: formatDuration(row.duration),
    details: [
      { label: 'Tempo de espera', text: wait === null ? '' : formatDuration(wait) },
      { label: 'Como terminou', text: row.end_reason ? describeEndReason(row.end_reason) : '' },
    ].filter((d) => d.text && d.text !== '—'),
    sessionId: row.video_room_id,
    canRate:
      row.status === 'completed' &&
      !!row.video_room_id &&
      !!row.started_at &&
      !!psychologist &&
      !NOT_RATEABLE.includes(row.end_reason ?? '') &&
      now - new Date(row.created_at).getTime() <= RATING_WINDOW_DAYS * 24 * 60 * 60 * 1000,
    canReportProblem: canReportSosProblem(row, now),
  };
};

export const isFinished = (item: CareHistoryItem): boolean => FINISHED[item.kind].includes(item.status);

/** Período com os dois dias incluídos; só a data inicial vale para aquele dia. */
export const filterCare = (
  items: CareHistoryItem[],
  { psychologist, range }: { psychologist: string; range?: DateRange },
): CareHistoryItem[] => {
  const from = range?.from ? startOfDay(range.from).getTime() : null;
  const to = range?.from ? endOfDay(range.to ?? range.from).getTime() : null;
  return items.filter((item) => {
    if (psychologist !== 'all' && item.psychologistName !== psychologist) return false;
    const time = new Date(item.date).getTime();
    return (from === null || time >= from) && (to === null || time <= to);
  });
};

export const rangeLabel = (range?: DateRange): string | null => {
  if (!range?.from) return null;
  const from = format(range.from, 'dd/MM/yyyy');
  const to = format(range.to ?? range.from, 'dd/MM/yyyy');
  return from === to ? from : `${from} a ${to}`;
};

export const careStatusText = (item: CareHistoryItem): string => (item.voided ? 'Anulado' : careStatusLabel(item));

export const careToCsv = (items: CareHistoryItem[]): string =>
  [
    ['Data', 'Hora', 'Psicólogo', 'Especialidade', 'Formato', 'Duração', 'Status'],
    ...items.map((i) => [
      format(new Date(i.date), 'dd/MM/yyyy'),
      format(new Date(i.date), 'HH:mm'),
      i.psychologist,
      i.specialty ?? '',
      i.format,
      i.duration,
      careStatusText(i),
    ]),
  ]
    .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(','))
    .join('\n');
