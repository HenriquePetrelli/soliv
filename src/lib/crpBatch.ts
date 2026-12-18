// Verificação do CRP em lote: o painel monta a fila, o atalho busca cada CRP
// no CFP (modo lote) e devolve as tabelas; aqui fica o que o painel faz com
// cada resultado. Quem o CFP mostra ATIVO, com o mesmo número e o mesmo nome,
// é gravado sozinho; o resto vai para a análise do admin (nada é recusado
// nem suspenso sem ele olhar).
import type { PsychologistData } from '@/hooks/usePsychologistManagement';
import {
  CFP_BATCH_MAX,
  CFP_SEARCH_URL,
  canApproveWithCrp,
  crpKey,
  isCfpActive,
  matchCfpRows,
  needsCrpAttention,
  parseCfpCapture,
  parseCrp,
  type CfpCapture,
  type CfpRow,
} from './crpVerification';

/** CRP como vai na lista do lote: "8/09958" (região/nº com 5 dígitos). */
export const batchCrp = (crp: string | null | undefined): string | null => {
  const parsed = parseCrp(crp);
  if (!parsed) return null;
  const number = parsed.registration.padStart(5, '0');
  return parsed.region ? `${parsed.region}/${number}` : number;
};

/** Endereço do CFP com a fila do lote no fragmento (não vai ao servidor do CFP). */
export const buildCfpBatchUrl = (crps: string[]): string =>
  `${CFP_SEARCH_URL}#veliv-lote=${encodeURIComponent(crps.join(','))}`;

/**
 * Quem entra no lote: aprovados que precisam de conferência (vencida, nunca
 * feita, com problema ou pedido de troca/reenvio) e cadastros pendentes sem
 * consulta recente com ATIVO. Pedidos de troca/reenvio primeiro, depois
 * pendentes, problemas, nunca conferidos e os mais antigos.
 */
export const crpBatchQueue = (list: PsychologistData[], now = new Date()): PsychologistData[] => {
  const rank = (p: PsychologistData) =>
    p.crp_pending_reason === 'troca' || p.crp_pending_reason === 'reenvio' || p.crp_pending_reason === 'admin'
      ? 0
      : p.approval_status === 'pending'
        ? 1
        : p.crp_status === 'irregular' || p.crp_status === 'nao_encontrado'
          ? 2
          : p.crp_verified_at
            ? 4
            : 3;
  return list
    .filter((p) =>
      p.approval_status === 'approved'
        ? needsCrpAttention(p, now)
        : p.approval_status === 'pending' && !canApproveWithCrp(p, now),
    )
    .sort((a, b) => rank(a) - rank(b) || (a.crp_verified_at ?? '').localeCompare(b.crp_verified_at ?? ''));
};

/** Divide a fila: o que vai ao CFP (sem CRPs repetidos, até o limite) e o que não tem CRP legível. */
export const planCrpBatch = (queue: PsychologistData[]) => {
  const crps: string[] = [];
  const seen = new Set<string>();
  const included: PsychologistData[] = [];
  const invalid: PsychologistData[] = [];
  const left: PsychologistData[] = [];
  for (const p of queue) {
    const crp = batchCrp(p.crp_number);
    if (!crp) {
      invalid.push(p);
      continue;
    }
    if (!seen.has(crp)) {
      if (crps.length >= CFP_BATCH_MAX) {
        left.push(p);
        continue;
      }
      seen.add(crp);
      crps.push(crp);
    }
    included.push(p);
  }
  return { crps, included, invalid, left };
};

/** Resultado de um CRP buscado pelo atalho no modo lote. */
export interface CfpBatchItem {
  crp: string;
  rows: CfpRow[];
  query?: string;
  error?: string;
}

export type CfpBatchMessage =
  | { type: 'start'; total: number }
  | { type: 'item'; item: CfpBatchItem }
  | { type: 'done'; items: CfpBatchItem[]; stopped: boolean };

const text = (value: unknown, max = 200) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

const parseItem = (raw: unknown): CfpBatchItem | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const crp = text(r.crp, 40);
  if (!crp) return null;
  const capture = parseCfpCapture({ source: 'veliv-cfp', rows: Array.isArray(r.rows) ? r.rows : [], query: r.query });
  const error = text(r.error);
  return { crp, rows: capture?.rows ?? [], query: capture?.query, ...(error ? { error } : {}) };
};

/** Mensagem do atalho no modo lote (objeto do postMessage ou texto colado). Null se não for. */
export const parseCfpBatchMessage = (raw: unknown): CfpBatchMessage | null => {
  let value = raw;
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value.trim());
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (v.source !== 'veliv-cfp') return null;
  if (v.type === 'batch-start') return { type: 'start', total: typeof v.total === 'number' ? v.total : 0 };
  if (v.type === 'batch-item') {
    const item = parseItem(v);
    return item ? { type: 'item', item } : null;
  }
  if (v.type === 'batch-done' && Array.isArray(v.items)) {
    const items = v.items
      .slice(0, CFP_BATCH_MAX)
      .map(parseItem)
      .filter((i): i is CfpBatchItem => i !== null);
    return { type: 'done', items, stopped: v.stopped === true };
  }
  return null;
};

/** O item do lote é deste psicólogo (mesmo CRP)? */
export const batchItemIsFor = (item: CfpBatchItem, p: Pick<PsychologistData, 'crp_number'>): boolean => {
  const key = crpKey(item.crp);
  return key !== null && key === crpKey(p.crp_number);
};

export type CrpBatchReview = 'erro' | 'nao_encontrado' | 'irregular' | 'nome' | 'ambiguo' | 'crp_invalido';

export type CrpBatchDecision = { kind: 'auto'; row: CfpRow } | { kind: 'review'; reason: CrpBatchReview; row?: CfpRow };

/**
 * O que fazer com o resultado: gravar sozinho só quando há uma linha do mesmo
 * CRP, com o mesmo nome e situação ATIVO. Qualquer dúvida vai para o admin.
 */
export const decideCrpBatchItem = (p: Pick<PsychologistData, 'full_name' | 'crp_number'>, item: CfpBatchItem): CrpBatchDecision => {
  if (item.error) return { kind: 'review', reason: 'erro' };
  const match = matchCfpRows(p, item.rows);
  if (match.kind === 'invalid_crp') return { kind: 'review', reason: 'crp_invalido' };
  if (match.kind === 'not_found') return { kind: 'review', reason: 'nao_encontrado' };
  if (match.kind === 'ambiguous') return { kind: 'review', reason: 'ambiguo' };
  if (!match.nameMatches) return { kind: 'review', reason: 'nome', row: match.row };
  if (!isCfpActive(match.row.situacao)) return { kind: 'review', reason: 'irregular', row: match.row };
  return { kind: 'auto', row: match.row };
};

export const CRP_BATCH_REVIEW_LABEL: Record<CrpBatchReview, string> = {
  erro: 'A busca no CFP deu erro',
  nao_encontrado: 'CRP não apareceu no CFP',
  irregular: 'CFP não mostra ATIVO',
  nome: 'Número bate, nome diferente',
  ambiguo: 'Mais de um registro com esse número',
  crp_invalido: 'CRP do cadastro sem número legível',
};

/** Resultado do lote no formato que a janela de verificação de um CRP já entende. */
export const batchItemCapture = (item: CfpBatchItem): CfpCapture => ({
  source: 'veliv-cfp',
  version: 1,
  rows: item.rows,
  query: item.query,
});
