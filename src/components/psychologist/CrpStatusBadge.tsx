import { Badge } from '@/components/ui/badge';
import { CRP_PENDING_REASON_LABEL, crpCheckState, type CrpAccess, type CrpPendingReason, type CrpVerificationFields } from '@/lib/crpVerification';

const formatDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');

/** Situação do CRP no CFP, como o painel mostra. */
export const CrpStatusBadge = ({ psychologist }: { psychologist: CrpVerificationFields & { crp_situacao?: string | null } }) => {
  const state = crpCheckState(psychologist);
  const when = formatDate(psychologist.crp_verified_at);
  switch (state) {
    case 'ok':
      return (
        <Badge className="bg-success text-success-foreground hover:bg-success" title={`Conferido em ${when}`}>
          CFP ativo · {when}
        </Badge>
      );
    case 'vencida':
      return (
        <Badge variant="outline" className="border-warning text-warning" title={`Última consulta em ${when}`}>
          Reverificar · {when}
        </Badge>
      );
    case 'irregular':
      return (
        <Badge variant="destructive" title={`Consulta em ${when}`}>
          CFP: {psychologist.crp_situacao || 'irregular'}
        </Badge>
      );
    case 'nao_encontrado':
      return (
        <Badge variant="destructive" title={`Consulta em ${when}`}>
          Não achado no CFP
        </Badge>
      );
    default:
      return <Badge variant="secondary">Não verificado</Badge>;
  }
};

/** O que o psicólogo aprovado pode fazer agora (SOS, consultas), como o painel mostra. */
export const CrpAccessBadge = ({
  psychologist,
}: {
  psychologist: { crp_access?: CrpAccess | null; crp_pending_reason?: CrpPendingReason | null; crp_grace_until?: string | null; crp_scheduled_grace_until?: string | null };
}) => {
  const reason = psychologist.crp_pending_reason ? CRP_PENDING_REASON_LABEL[psychologist.crp_pending_reason] : null;
  if (psychologist.crp_access === 'suspenso') {
    return <Badge variant="destructive" title={reason ?? undefined}>Suspenso{reason ? ` · ${reason}` : ''}</Badge>;
  }
  if (psychologist.crp_access === 'so_agendadas') {
    return (
      <Badge variant="outline" className="border-warning text-warning" title={`Consultas marcadas até ${formatDate(psychologist.crp_scheduled_grace_until)}`}>
        Só agendadas até {formatDate(psychologist.crp_scheduled_grace_until)}{reason ? ` · ${reason}` : ''}
      </Badge>
    );
  }
  if (psychologist.crp_grace_until && new Date(psychologist.crp_grace_until).getTime() > Date.now() && reason) {
    return (
      <Badge variant="outline" className="border-warning text-warning">
        Aviso até {formatDate(psychologist.crp_grace_until)} · {reason}
      </Badge>
    );
  }
  if (reason) return <Badge variant="outline" className="border-warning text-warning">{reason}</Badge>;
  return null;
};
