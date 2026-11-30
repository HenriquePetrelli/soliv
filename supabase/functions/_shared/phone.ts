/**
 * Telefone brasileiro: guardado só com dígitos (DDD + número), mostrado com máscara.
 * Única regra do projeto: o app usa por src/lib/phone.ts e as funções do servidor
 * importam daqui. O banco confere a mesma coisa em public.is_valid_br_phone.
 */

export const phoneDigits = (value: string | null | undefined): string => (value ?? '').replace(/\D/g, '').slice(0, 11);

/** (11) 99999-9999 ou (11) 9999-9999, conforme a pessoa digita. */
export const formatPhone = (value: string | null | undefined): string => {
  const digits = phoneDigits(value);
  if (digits.length <= 2) return digits.length ? `(${digits}` : '';
  const ddd = digits.slice(0, 2);
  const rest = digits.slice(2);
  if (rest.length <= 4) return `(${ddd}) ${rest}`;
  const split = rest.length === 9 ? 5 : 4;
  return `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
};

/** DDD + 8 dígitos (fixo) ou DDD + 9 começando com 9 (celular). */
export const isValidPhone = (value: string | null | undefined): boolean => {
  // Mais de 11 dígitos não é telefone, mesmo que os 11 primeiros sejam.
  if ((value ?? '').replace(/\D/g, '').length > 11) return false;
  const digits = phoneDigits(value);
  if (!/^[1-9]{2}/.test(digits)) return false;
  return digits.length === 10 || (digits.length === 11 && digits[2] === '9');
};
