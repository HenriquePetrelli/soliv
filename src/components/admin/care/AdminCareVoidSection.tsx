import { useEffect, useState } from 'react';
import { Ban, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { formatDateTime } from '@/lib/sosHistory';
import {
  VOID_REASON_MIN_LENGTH,
  describeVoidEffects,
  fetchCareVoidStatus,
  voidCare,
  type CareKind,
  type CareVoidStatus,
} from '@/lib/adminCare';
import { getFriendlyErrorMessage } from '@/utils/errorMessage';

/**
 * Auditoria do atendimento: anular quando o paciente não foi atendido, mas o
 * atendimento contou. Tira do repasse (ou desconta no próximo, se já pago) e
 * devolve o atendimento ao paciente (admin_void_care).
 */
const AdminCareVoidSection = ({ kind, id }: { kind: CareKind; id: string }) => {
  const { toast } = useToast();
  const [status, setStatus] = useState<CareVoidStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setStatus(null);
    setError(null);
    fetchCareVoidStatus(kind, id)
      .then((data) => !cancelled && setStatus(data))
      .catch((err) => !cancelled && setError(getFriendlyErrorMessage(err, 'Não foi possível carregar a situação do atendimento.')));
    return () => {
      cancelled = true;
    };
  }, [kind, id]);

  const confirm = async () => {
    setSubmitting(true);
    try {
      const result = await voidCare(kind, id, reason);
      setStatus(result);
      setOpen(false);
      toast({
        title: 'Atendimento anulado',
        description: 'O paciente e o psicólogo foram avisados. Fica registrado na Auditoria.',
      });
    } catch (err) {
      toast({
        title: 'Não foi possível anular',
        description: getFriendlyErrorMessage(err, 'Tente de novo em instantes.'),
        variant: 'destructive',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!status) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> Carregando...
      </p>
    );
  }

  if (status.voided_at) {
    return (
      <div className="space-y-1 rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm" data-testid="care-voided">
        <p className="font-medium text-destructive">Anulado pela auditoria em {formatDateTime(status.voided_at)}</p>
        {status.voided_by_email && <p className="text-muted-foreground">Por {status.voided_by_email}</p>}
        {status.void_reason && <p className="whitespace-pre-wrap text-foreground">{status.void_reason}</p>}
      </div>
    );
  }

  if (!status.can_void) {
    return (
      <p className="text-sm text-muted-foreground">
        Só atendimentos concluídos podem ser anulados. Este não entrou como realizado.
      </p>
    );
  }

  const effects = describeVoidEffects(status);
  const reasonOk = reason.trim().length >= VOID_REASON_MIN_LENGTH;

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        Se a auditoria mostrou que o paciente não foi atendido, anule: o atendimento deixa de contar para o psicólogo e
        volta para o paciente fazer de novo.
      </p>
      <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
        <Ban className="h-4 w-4" aria-hidden="true" />
        Anular atendimento
      </Button>

      <AlertDialog open={open} onOpenChange={(v) => !submitting && setOpen(v)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Anular {kind === 'appointment' ? 'a consulta' : 'o SOS'}?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <ul className="list-disc space-y-1 pl-5 text-foreground">
                  <li>{effects.payout}</li>
                  <li>{effects.patient}</li>
                  <li>O paciente e o psicólogo recebem um aviso. Não dá para desfazer.</li>
                </ul>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-1">
            <Label htmlFor="void-reason">Motivo (fica na Auditoria)</Label>
            <Textarea
              id="void-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              placeholder="Ex.: transcrição e presença mostram que o psicólogo não falou com o paciente."
            />
            {!reasonOk && (
              <p className="text-xs text-muted-foreground">Pelo menos {VOID_REASON_MIN_LENGTH} caracteres.</p>
            )}
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitting}>Voltar</AlertDialogCancel>
            <Button variant="destructive" onClick={() => void confirm()} disabled={!reasonOk || submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              Anular atendimento
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AdminCareVoidSection;
