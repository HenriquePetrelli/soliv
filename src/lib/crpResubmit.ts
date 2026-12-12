import { supabase } from '@/integrations/supabase/client';
import {
  CRP_RESUBMIT_WINDOW_DAYS,
  canResubmitRejected,
  parseCrp,
  type CrpAccess,
  type CrpPendingReason,
  type RejectionKind,
} from '@/lib/crpVerification';

/** Situação do CRP do próprio psicólogo (get_my_crp_state). */
export interface MyCrpState {
  crp_number: string;
  approval_status: 'pending' | 'approved' | 'rejected';
  crp_access: CrpAccess;
  crp_status: 'ativo' | 'irregular' | 'nao_encontrado' | null;
  crp_situacao: string | null;
  crp_verified_at: string | null;
  crp_grace_until: string | null;
  crp_scheduled_grace_until: string | null;
  crp_pending_reason: CrpPendingReason | null;
  crp_previous_number: string | null;
  crp_change_requested_at: string | null;
  crp_resubmissions: number;
  rejection_kind: RejectionKind | null;
  rejection_reason: string | null;
  rejected_at: string | null;
  /** Há um reenvio/troca esperando o admin conferir. */
  open_request: boolean;
}

export const fetchMyCrpState = async (): Promise<MyCrpState | null> => {
  const { data, error } = await supabase.rpc('get_my_crp_state');
  if (error || !data) return null;
  return data as unknown as MyCrpState;
};

const formatDateTime = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
    : '';

export type CrpNotice = { tone: 'info' | 'warning' | 'danger'; title: string; body: string } | null;

/**
 * O que mostrar ao psicólogo sobre o CRP. Null quando está tudo certo (CRP
 * conferido e nenhum pedido em análise).
 */
export const crpNoticeFor = (s: MyCrpState | null, now = new Date()): CrpNotice => {
  if (!s) return null;

  if (s.approval_status === 'rejected') {
    if (s.rejection_kind === 'fraude') {
      return { tone: 'danger', title: 'Cadastro não aprovado', body: 'Este cadastro não pode ser reenviado. Fale com o suporte.' };
    }
    const check = canResubmitRejected({ ...s, rejected_at: s.rejected_at }, now);
    return {
      tone: 'danger',
      title: 'Cadastro não aprovado',
      body: !('reason' in check)
        ? `Se você regularizou o CRP ou enviou o documento errado, reenvie abaixo em até ${CRP_RESUBMIT_WINDOW_DAYS} dias da recusa. O cadastro volta para análise.`
        : check.reason,
    };
  }

  if (s.approval_status === 'pending') {
    return { tone: 'info', title: 'Cadastro em análise', body: 'Assim que conferirmos o CRP no CFP, você recebe um e-mail.' };
  }

  if (s.crp_access === 'so_agendadas') {
    return {
      tone: 'warning',
      title: 'Troca de CRP em análise',
      body: `Enquanto conferimos o CRP ${s.crp_number}, você não recebe SOS nem pedidos novos. As consultas já marcadas seguem até ${formatDateTime(s.crp_scheduled_grace_until)}.`,
    };
  }

  if (s.crp_access === 'suspenso') {
    const why =
      s.crp_pending_reason === 'rotina'
        ? `Na última consulta ao CFP, o CRP ${s.crp_number} ${s.crp_status === 'nao_encontrado' ? 'não foi encontrado' : `estava ${s.crp_situacao?.toLowerCase() || 'irregular'}`}.`
        : s.open_request
          ? `Recebemos o CRP ${s.crp_number} e vamos conferir no CFP.`
          : `O CRP ${s.crp_number} precisa ser conferido no CFP.`;
    return {
      tone: 'danger',
      title: 'Atendimentos suspensos',
      body: `${why} Até lá você não recebe SOS nem consultas.${s.open_request ? '' : ' Se regularizou ou mudou de região, reenvie o CRP.'}`,
    };
  }

  // Liberado, mas dentro do aviso de 7 dias.
  if (s.crp_grace_until && new Date(s.crp_grace_until).getTime() > now.getTime() && s.crp_status !== 'ativo') {
    return {
      tone: 'warning',
      title: 'Confira seu CRP',
      body: `Precisamos conferir seu CRP no CFP até ${formatDateTime(s.crp_grace_until)}. Se ele não estiver ativo, SOS e consultas ficam suspensos. Se regularizou ou mudou de região, reenvie o CRP.`,
    };
  }

  if (s.open_request) {
    return { tone: 'info', title: 'CRP em análise', body: 'Recebemos o seu CRP e vamos conferir no CFP.' };
  }
  return null;
};

/** O psicólogo pode enviar um CRP agora (reenvio ou troca)? */
export const canSendCrp = (s: MyCrpState | null, now = new Date()): boolean => {
  if (!s) return false;
  if (s.approval_status === 'rejected') return canResubmitRejected(s, now).ok;
  return true;
};

/** Validação do número digitado: precisa da região ("08/09958"). */
export const crpInputError = (value: string): string | null => {
  const parsed = parseCrp(value);
  if (!value.trim()) return 'Informe o CRP.';
  if (!parsed || !parsed.region) return 'Informe o CRP com a região, no formato 08/09958.';
  if (value.trim().length > 30) return 'CRP muito longo.';
  return null;
};
