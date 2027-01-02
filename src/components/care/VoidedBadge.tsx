import { Ban } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/**
 * Selo "Anulado": o atendimento foi anulado pela auditoria (admin_void_care) ou,
 * no SOS, o psicólogo confirmou que ele foi interrompido (report_sos_problem).
 * Não conta para o repasse e voltou para o paciente. O motivo só o admin vê.
 */
/** Explicação para o paciente no detalhe de uma consulta anulada. */
export const VOIDED_APPOINTMENT_NOTE =
  'A auditoria da Veliv viu que esta consulta não aconteceu como deveria. Ela não contou e voltou para você agendar de novo, se quiser com outro psicólogo.';

/** Explicação para o paciente no detalhe de um SOS anulado. */
export const VOIDED_SOS_NOTE =
  'Este atendimento não aconteceu como deveria. Ele não contou e o SOS voltou para você.';

/** Explicação para o psicólogo no detalhe de um atendimento anulado. */
export const VOIDED_PSYCHOLOGIST_NOTE =
  'Este atendimento foi anulado e voltou para o paciente: ele não entra no repasse (se já foi pago, o valor é descontado do próximo). Dúvidas, fale com o suporte.';

const VoidedBadge = ({ className }: { className?: string }) => (
  <Badge
    variant="outline"
    className={cn('gap-1 border-destructive/40 bg-destructive/10 text-destructive', className)}
    title="Anulado: não conta e voltou para o paciente"
    data-testid="voided-badge"
  >
    <Ban className="h-3 w-3" aria-hidden="true" /> Anulado
  </Badge>
);

export default VoidedBadge;
