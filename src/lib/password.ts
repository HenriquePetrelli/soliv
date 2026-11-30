/** Regras de senha para contas novas e trocas de senha (dados de saúde). */
export const MIN_PASSWORD_LENGTH = 8;

export const MAX_PASSWORD_LENGTH = 72;

export const PASSWORD_HINT = `Mínimo de ${MIN_PASSWORD_LENGTH} caracteres, com letras e números`;

/** Todas as regras numa frase só, para a pessoa acertar na próxima tentativa. */
export const PASSWORD_RULES_MESSAGE =
  `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres, com letras e números, ` +
  'e não pode ser uma senha que já apareceu em vazamentos na internet.';

/** Mensagem do problema, ou null se a senha serve. */
export const passwordProblem = (password: string): string | null => {
  if (password.length > MAX_PASSWORD_LENGTH) return `A senha pode ter no máximo ${MAX_PASSWORD_LENGTH} caracteres.`;
  if (password.length < MIN_PASSWORD_LENGTH || !/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) {
    return PASSWORD_RULES_MESSAGE;
  }
  return null;
};
