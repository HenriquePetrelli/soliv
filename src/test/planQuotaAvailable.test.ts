import { describe, expect, it } from 'vitest';
import { planQuotaAvailable, type QuotaRow } from '../../supabase/functions/_shared/billing';

// 30/11/2026 12:00 em Brasília.
const now = new Date('2026-11-30T15:00:00Z');
const row = (over: Partial<QuotaRow> = {}): QuotaRow => ({
  subscribed: true,
  subscription_tier: 'Completo',
  subscription_end: '2026-12-12T13:15:33Z',
  sos_used_this_month: false,
  sos_last_used: null,
  appointments_used_this_month: false,
  appointments_last_used: null,
  ...over,
});

describe('cota do plano antes de vender avulso', () => {
  it('Completo sem uso no mês: tem as duas, não vende avulso', () => {
    expect(planQuotaAvailable(row(), 'sos', now)).toBe(true);
    expect(planQuotaAvailable(row(), 'appointment', now)).toBe(true);
  });

  it('usado neste mês: libera a compra', () => {
    const used = row({ sos_used_this_month: true, sos_last_used: '2026-11-06', appointments_used_this_month: true, appointments_last_used: '2026-11-11T17:27:54Z' });
    expect(planQuotaAvailable(used, 'sos', now)).toBe(false);
    expect(planQuotaAvailable(used, 'appointment', now)).toBe(false);
  });

  it('usado no mês passado: a cota voltou', () => {
    const old = row({ sos_used_this_month: true, sos_last_used: '2026-10-28', appointments_used_this_month: true, appointments_last_used: '2026-10-31T23:00:00Z' });
    expect(planQuotaAvailable(old, 'sos', now)).toBe(true);
    // 31/10 23:00 UTC = 31/10 20:00 em Brasília: mês passado.
    expect(planQuotaAvailable(old, 'appointment', now)).toBe(true);
  });

  it('Flex: um uso gasta o outro', () => {
    const flex = row({ subscription_tier: 'Flex', sos_used_this_month: true, sos_last_used: '2026-11-02' });
    expect(planQuotaAvailable(flex, 'appointment', now)).toBe(false);
    expect(planQuotaAvailable(row({ subscription_tier: 'Flex' }), 'appointment', now)).toBe(true);
  });

  it('Essencial não tem consulta; sem plano ou vencido não tem nada', () => {
    expect(planQuotaAvailable(row({ subscription_tier: 'Essencial' }), 'appointment', now)).toBe(false);
    expect(planQuotaAvailable(row({ subscription_tier: 'Essencial' }), 'sos', now)).toBe(true);
    expect(planQuotaAvailable(row({ subscribed: false, subscription_tier: null }), 'sos', now)).toBe(false);
    expect(planQuotaAvailable(row({ subscription_end: '2026-11-29T00:00:00Z' }), 'sos', now)).toBe(false);
    expect(planQuotaAvailable(null, 'sos', now)).toBe(false);
  });
});
