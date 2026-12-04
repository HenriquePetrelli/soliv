import { describe, expect, it } from 'vitest';
import { VOIDED_FILTER, matchesStatusFilter } from '@/lib/careStatusFilter';

const ok = { status: 'completed', voided_at: null };
const voided = { status: 'completed', voided_at: '2026-12-01T12:00:00Z' };

describe('filtro de status do histórico', () => {
  it('Todos mostra tudo', () => {
    expect(matchesStatusFilter(ok, 'all')).toBe(true);
    expect(matchesStatusFilter(voided, 'all')).toBe(true);
  });
  it('Anulado mostra só os anulados', () => {
    expect(matchesStatusFilter(voided, VOIDED_FILTER)).toBe(true);
    expect(matchesStatusFilter(ok, VOIDED_FILTER)).toBe(false);
  });
  it('Concluída não inclui os anulados', () => {
    expect(matchesStatusFilter(ok, 'completed')).toBe(true);
    expect(matchesStatusFilter(voided, 'completed')).toBe(false);
    expect(matchesStatusFilter({ status: 'cancelled' }, 'completed')).toBe(false);
  });
});
