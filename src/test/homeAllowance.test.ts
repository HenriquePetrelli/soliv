import { describe, expect, it } from 'vitest';
import { formatHomeAllowance, formatHomeExtras, homeAllowance, type HomeAllowanceInput } from '@/lib/homeAllowance';

const base: HomeAllowanceInput = {
  subscribed: true,
  subscriptionTier: 'Completo',
  planHasAppointments: true,
  planCanUseSos: true,
  planCanScheduleAppointment: true,
  extraCredits: { sos: 0, appointment: 0 },
};

const text = (input: Partial<HomeAllowanceInput>) => {
  const a = homeAllowance({ ...base, ...input });
  return a ? formatHomeAllowance(a) : null;
};
const extras = (input: Partial<HomeAllowanceInput>) => {
  const a = homeAllowance({ ...base, ...input });
  return a ? formatHomeExtras(a) : null;
};

describe('contagem da home', () => {
  it('Completo com tudo disponível', () => {
    expect(text({})).toBe('SOS: 1 Agendado: 1');
    expect(extras({})).toBeNull();
  });

  it('a cota do mês não soma os avulsos: eles aparecem à parte', () => {
    const used = { planCanUseSos: false, planCanScheduleAppointment: false, extraCredits: { sos: 0, appointment: 3 } };
    expect(text(used)).toBe('SOS: 0 Agendado: 0');
    expect(extras(used)).toBe('Avulsos: Agendado 3');
    expect(extras({ extraCredits: { sos: 2, appointment: 1 } })).toBe('Avulsos: SOS 2 · Agendado 1');
    expect(text({ extraCredits: { sos: 2, appointment: 1 } })).toBe('SOS: 1 Agendado: 1');
  });

  it('Flex usado em um SOS: os dois zeram', () => {
    expect(text({ subscriptionTier: 'Flex', planCanUseSos: false, planCanScheduleAppointment: false })).toBe('SOS: 0 Agendado: 0');
  });

  it('Essencial: só o SOS do plano; consulta avulsa vai na linha dos avulsos', () => {
    expect(text({ subscriptionTier: 'Essencial', planHasAppointments: false, planCanScheduleAppointment: false })).toBe('SOS: 1');
    const withExtra = { subscriptionTier: 'Essencial' as const, planHasAppointments: false, planCanScheduleAppointment: false, extraCredits: { sos: 0, appointment: 1 } };
    expect(text(withExtra)).toBe('SOS: 1');
    expect(extras(withExtra)).toBe('Avulsos: Agendado 1');
  });

  it('sem plano pago não mostra nada', () => {
    expect(text({ subscribed: false, subscriptionTier: null })).toBeNull();
    expect(text({ subscribed: false, subscriptionTier: null, extraCredits: { sos: 1, appointment: 1 } })).toBeNull();
  });
});
