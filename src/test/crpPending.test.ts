import { describe, it, expect } from 'vitest';
import {
  canResubmitRejected,
  crpAccessFor,
  crpKey,
  needsCrpAttention,
  sameCrp,
} from '@/lib/crpVerification';
import { crpInputError, crpNoticeFor, canSendCrp, type MyCrpState } from '@/lib/crpResubmit';

const now = new Date('2026-12-12T12:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 86400000).toISOString();
const inDays = (n: number) => new Date(now.getTime() + n * 86400000).toISOString();

describe('CRP pendente: acesso', () => {
  it('ATIVO conferido nos últimos 195 dias: liberado', () => {
    expect(crpAccessFor({ crp_status: 'ativo', crp_verified_at: daysAgo(194) }, now)).toBe('liberado');
    expect(crpAccessFor({ crp_status: 'ativo', crp_verified_at: daysAgo(196) }, now)).toBe('suspenso');
  });

  it('irregular ou nunca conferido: suspenso, a não ser no aviso de 7 dias', () => {
    expect(crpAccessFor({ crp_status: 'irregular', crp_verified_at: daysAgo(1) }, now)).toBe('suspenso');
    expect(crpAccessFor({ crp_status: null, crp_grace_until: inDays(3) }, now)).toBe('liberado');
    expect(crpAccessFor({ crp_status: null, crp_grace_until: daysAgo(1) }, now)).toBe('suspenso');
  });

  it('troca de CRP: só as consultas já marcadas, até o prazo', () => {
    expect(crpAccessFor({ crp_status: null, crp_scheduled_grace_until: inDays(2) }, now)).toBe('so_agendadas');
    expect(crpAccessFor({ crp_status: null, crp_scheduled_grace_until: daysAgo(0.1) }, now)).toBe('suspenso');
  });

  it('fila do painel inclui pedidos de troca/reenvio mesmo com o CRP conferido', () => {
    expect(needsCrpAttention({ crp_status: 'ativo', crp_verified_at: daysAgo(10) }, now)).toBe(false);
    expect(needsCrpAttention({ crp_status: 'ativo', crp_verified_at: daysAgo(10), crp_pending_reason: 'reenvio' }, now)).toBe(true);
  });
});

describe('CRP: chave e comparação (igual ao banco)', () => {
  it('região e número sem zeros à esquerda', () => {
    expect(crpKey('CRP 08/09958')).toBe('8/9958');
    expect(crpKey('9958')).toBe('/9958');
    expect(crpKey('06/123456')).toBe('6/123456');
    expect(crpKey('sem número')).toBeNull();
  });

  it('mesmo registro escrito de jeitos diferentes', () => {
    expect(sameCrp('08/09958', 'CRP 8-9958')).toBe(true);
    expect(sameCrp('08/09958', '06/09958')).toBe(false);
  });
});

describe('Recusa: reenvio do CRP', () => {
  it('corrigível: até 90 dias e 3 reenvios', () => {
    expect(canResubmitRejected({ rejection_kind: 'corrigivel', rejected_at: daysAgo(89), crp_resubmissions: 0 }, now)).toEqual({ ok: true });
    expect(canResubmitRejected({ rejection_kind: 'corrigivel', rejected_at: daysAgo(91), crp_resubmissions: 0 }, now).ok).toBe(false);
    expect(canResubmitRejected({ rejection_kind: 'corrigivel', rejected_at: daysAgo(1), crp_resubmissions: 3 }, now).ok).toBe(false);
  });

  it('fraude nunca reenvia', () => {
    expect(canResubmitRejected({ rejection_kind: 'fraude', rejected_at: daysAgo(1), crp_resubmissions: 0 }, now).ok).toBe(false);
  });
});

const base: MyCrpState = {
  crp_number: '08/09958',
  approval_status: 'approved',
  crp_access: 'liberado',
  crp_status: 'ativo',
  crp_situacao: 'ATIVO',
  crp_verified_at: daysAgo(10),
  crp_grace_until: null,
  crp_scheduled_grace_until: null,
  crp_pending_reason: null,
  crp_previous_number: null,
  crp_change_requested_at: null,
  crp_resubmissions: 0,
  rejection_kind: null,
  rejection_reason: null,
  rejected_at: null,
  open_request: false,
};

describe('Aviso do CRP para o psicólogo', () => {
  it('CRP conferido e nada em análise: sem aviso', () => {
    expect(crpNoticeFor(base, now)).toBeNull();
  });

  it('suspenso pela rotina: diz o que o CFP mostrou e pede reenvio', () => {
    const n = crpNoticeFor({ ...base, crp_access: 'suspenso', crp_status: 'irregular', crp_situacao: 'CANCELADO', crp_pending_reason: 'rotina' }, now);
    expect(n?.tone).toBe('danger');
    expect(n?.body).toContain('cancelado');
    expect(n?.body).toContain('reenvie');
  });

  it('troca em análise: só as consultas já marcadas', () => {
    const n = crpNoticeFor({ ...base, crp_access: 'so_agendadas', crp_status: null, crp_scheduled_grace_until: inDays(3), crp_pending_reason: 'troca' }, now);
    expect(n?.title).toBe('Troca de CRP em análise');
  });

  it('aviso de 7 dias para quem nunca foi conferido', () => {
    const n = crpNoticeFor({ ...base, crp_status: null, crp_verified_at: null, crp_grace_until: inDays(5), crp_pending_reason: 'vencido' }, now);
    expect(n?.tone).toBe('warning');
  });

  it('recusado: corrigível pode reenviar; fraude não', () => {
    const rejected = { ...base, approval_status: 'rejected' as const, rejected_at: daysAgo(5) };
    expect(canSendCrp({ ...rejected, rejection_kind: 'corrigivel' }, now)).toBe(true);
    expect(canSendCrp({ ...rejected, rejection_kind: 'fraude' }, now)).toBe(false);
    expect(crpNoticeFor({ ...rejected, rejection_kind: 'fraude' }, now)?.body).toContain('não pode ser reenviado');
  });

  it('número digitado precisa da região', () => {
    expect(crpInputError('09958')).toContain('região');
    expect(crpInputError('08/09958')).toBeNull();
  });
});
