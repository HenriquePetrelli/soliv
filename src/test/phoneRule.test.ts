import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as appPhone from '@/lib/phone';
import * as serverPhone from '../../supabase/functions/_shared/phone';

const { formatPhone, isValidPhone, phoneDigits } = appPhone;

// Exemplos usados também para comparar com a regra do banco.
const VALID = ['11987654321', '(11) 98765-4321', '1133334444', '(21) 3333-4444', '99 99999 9999', '27999990000'];
const INVALID = ['', '11', '1198765', '113333444', '11887654321', '0133334444', '1033334444', '119876543210', '(11) 9999', 'abc'];

describe('regra do telefone: uma só no projeto', () => {
  it('o app usa a mesma regra das funções do servidor', () => {
    expect(appPhone.isValidPhone).toBe(serverPhone.isValidPhone);
    expect(appPhone.phoneDigits).toBe(serverPhone.phoneDigits);
    expect(appPhone.formatPhone).toBe(serverPhone.formatPhone);
  });

  it('a função admin-update-patient usa a regra compartilhada', () => {
    const source = readFileSync(resolve(__dirname, '../../supabase/functions/admin-update-patient/index.ts'), 'utf8');
    expect(source).toContain('from "../_shared/phone.ts"');
    expect(source).toMatch(/isValidPhone\(/);
  });

  it('o banco confere com a mesma regra (is_valid_br_phone)', () => {
    const sql = readFileSync(resolve(__dirname, '../../supabase/migrations/20261130230000_telefone_mesma_regra.sql'), 'utf8');
    const pattern = sql.match(/p_phone ~ '([^']+)'/)?.[1];
    expect(pattern).toBeTruthy();
    const dbRule = new RegExp(pattern!);
    for (const value of [...VALID, ...INVALID]) {
      // O banco recebe só dígitos (o gatilho tira a máscara antes de conferir).
      const digits = value.replace(/\D/g, '');
      expect(digits !== '' && dbRule.test(digits), value).toBe(isValidPhone(value));
    }
  });
});

describe('regra do telefone', () => {
  it.each(VALID)('aceita %s', (value) => expect(isValidPhone(value)).toBe(true));
  it.each(INVALID)('recusa "%s"', (value) => expect(isValidPhone(value)).toBe(false));

  it('vazio ou ausente não vale', () => {
    expect(isValidPhone(null)).toBe(false);
    expect(isValidPhone(undefined)).toBe(false);
  });

  it('máscara de fixo e de celular enquanto a pessoa digita', () => {
    expect(formatPhone('1')).toBe('(1');
    expect(formatPhone('11')).toBe('(11');
    expect(formatPhone('113')).toBe('(11) 3');
    expect(formatPhone('113333')).toBe('(11) 3333');
    expect(formatPhone('1133334')).toBe('(11) 3333-4');
    expect(formatPhone('1133334444')).toBe('(11) 3333-4444');
    expect(formatPhone('11987654321')).toBe('(11) 98765-4321');
    expect(formatPhone('119876543219999')).toBe('(11) 98765-4321');
    expect(formatPhone(null)).toBe('');
  });

  it('guarda só os dígitos', () => {
    expect(phoneDigits('(11) 98765-4321')).toBe('11987654321');
    expect(phoneDigits(' 11 3333 4444 ')).toBe('1133334444');
    expect(phoneDigits(null)).toBe('');
  });
});

describe('recusa do banco', () => {
  it('a frase do gatilho chega como está para a pessoa', async () => {
    const { getFriendlyErrorMessage } = await import('@/utils/errorMessage');
    const fromDb = { code: 'P0001', message: 'Digite um telefone válido com DDD.', hint: 'invalid_phone' };
    expect(getFriendlyErrorMessage(fromDb, 'genérica')).toBe('Digite um telefone válido com DDD.');
  });
});
