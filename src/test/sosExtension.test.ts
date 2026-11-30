import { describe, expect, it } from 'vitest';
import { canOfferSosExtension } from '@/lib/sosExtension';

describe('canOfferSosExtension', () => {
  const base = { isSos: true, isPsychologist: true, extended: false, timeLeft: 240 };

  it('aparece para o psicólogo nos últimos 5 minutos do SOS', () => {
    expect(canOfferSosExtension(base)).toBe(true);
    expect(canOfferSosExtension({ ...base, timeLeft: 300 })).toBe(true);
    expect(canOfferSosExtension({ ...base, timeLeft: 1 })).toBe(true);
  });

  it('não aparece antes dos 5 minutos finais nem depois do tempo acabar', () => {
    expect(canOfferSosExtension({ ...base, timeLeft: 301 })).toBe(false);
    expect(canOfferSosExtension({ ...base, timeLeft: 0 })).toBe(false);
    expect(canOfferSosExtension({ ...base, timeLeft: null })).toBe(false);
  });

  it('nunca aparece para o paciente, fora do SOS ou depois de prolongar', () => {
    expect(canOfferSosExtension({ ...base, isPsychologist: false })).toBe(false);
    expect(canOfferSosExtension({ ...base, isSos: false })).toBe(false);
    expect(canOfferSosExtension({ ...base, extended: true })).toBe(false);
  });
});
