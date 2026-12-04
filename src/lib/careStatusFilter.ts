/** Valor do filtro de status para atendimentos anulados pela auditoria. */
export const VOIDED_FILTER = 'voided';

/**
 * Filtro de status do histórico: anulado só aparece em "Anulado" (e em
 * "Todos"); nos demais status entram só os não anulados.
 */
export const matchesStatusFilter = (
  row: { status: string; voided_at?: string | null },
  filter: string,
): boolean => {
  if (filter === 'all') return true;
  if (filter === VOIDED_FILTER) return !!row.voided_at;
  return !row.voided_at && row.status === filter;
};
