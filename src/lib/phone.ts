/** Telefone brasileiro: guardado só com dígitos (DDD + número), mostrado com máscara. */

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
  const digits = phoneDigits(value);
  if (!/^[1-9]{2}/.test(digits)) return false;
  return digits.length === 10 || (digits.length === 11 && digits[2] === '9');
};
