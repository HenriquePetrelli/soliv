// Stripe Connect dos psicólogos: o que vai pré-preenchido no cadastro do
// Stripe e como ler a situação da conta. Sem dependências, para os testes
// (vitest) importarem direto.

export interface PsychologistForConnect {
  full_name: string | null;
  email: string | null;
  cpf: string | null;
  phone: string | null;
  city: string | null;
  state: string | null;
  address: string | null;
}

export interface IndividualPrefill {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  id_number?: string;
  address?: { line1?: string; city?: string; state?: string; country: "BR" };
}

const digits = (value: string | null | undefined) => (value ?? "").replace(/\D/g, "");
const clean = (value: string | null | undefined) => (value ?? "").trim().replace(/\s+/g, " ");

/** "Maria da Silva" → { first: "Maria", last: "da Silva" }. Nome de uma palavra só fica sem sobrenome. */
export const splitName = (fullName: string | null | undefined): { first?: string; last?: string } => {
  const parts = clean(fullName).split(" ").filter(Boolean);
  if (parts.length === 0) return {};
  if (parts.length === 1) return { first: parts[0] };
  return { first: parts[0], last: parts.slice(1).join(" ") };
};

/** CPF com os dígitos verificadores certos (o Stripe recusa a conta inteira se vier errado). */
export const isValidCpf = (value: string | null | undefined): boolean => {
  const cpf = digits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const check = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return check(9) === Number(cpf[9]) && check(10) === Number(cpf[10]);
};

/**
 * Dados do psicólogo no formato `individual` do Stripe. Só entra o que é
 * válido: um campo errado faria o Stripe recusar a criação da conta, e o que
 * faltar o próprio formulário do Stripe pede.
 */
export const buildIndividualPrefill = (p: PsychologistForConnect): IndividualPrefill => {
  const prefill: IndividualPrefill = {};
  const { first, last } = splitName(p.full_name);
  if (first) prefill.first_name = first;
  if (last) prefill.last_name = last;

  const email = clean(p.email);
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) prefill.email = email;

  const phone = digits(p.phone);
  if (/^[1-9]{2}[0-9]{8,9}$/.test(phone)) prefill.phone = `+55${phone}`;

  if (isValidCpf(p.cpf)) prefill.id_number = digits(p.cpf);

  const address: IndividualPrefill["address"] = { country: "BR" };
  const line1 = clean(p.address);
  const city = clean(p.city);
  const state = clean(p.state).toUpperCase();
  if (line1) address.line1 = line1;
  if (city) address.city = city;
  if (/^[A-Z]{2}$/.test(state)) address.state = state;
  if (address.line1 || address.city || address.state) prefill.address = address;

  return prefill;
};

/** Campos da conta do Stripe que interessam ao Soliv. */
export interface ConnectAccountLike {
  id: string;
  details_submitted?: boolean | null;
  charges_enabled?: boolean | null;
  payouts_enabled?: boolean | null;
  requirements?: {
    currently_due?: string[] | null;
    past_due?: string[] | null;
    disabled_reason?: string | null;
  } | null;
}

export type ConnectStatus = "not_started" | "incomplete" | "pending_verification" | "active" | "restricted";

export interface ConnectAccountRow {
  stripe_account_id: string;
  details_submitted: boolean;
  charges_enabled: boolean;
  payouts_enabled: boolean;
  requirements_due: string[];
  disabled_reason: string | null;
}

export const accountRow = (account: ConnectAccountLike): ConnectAccountRow => ({
  stripe_account_id: account.id,
  details_submitted: !!account.details_submitted,
  charges_enabled: !!account.charges_enabled,
  payouts_enabled: !!account.payouts_enabled,
  requirements_due: [
    ...new Set([...(account.requirements?.past_due ?? []), ...(account.requirements?.currently_due ?? [])]),
  ],
  disabled_reason: account.requirements?.disabled_reason ?? null,
});

/**
 * Situação para a tela:
 * - not_started: ainda não abriu o cadastro;
 * - incomplete: abriu, mas não terminou (ou o Stripe pediu mais dados);
 * - pending_verification: terminou, o Stripe ainda está verificando;
 * - active: pode receber repasses;
 * - restricted: o Stripe bloqueou a conta (ver disabled_reason).
 */
export const connectStatus = (row: ConnectAccountRow | null | undefined): ConnectStatus => {
  if (!row) return "not_started";
  if (row.payouts_enabled && row.requirements_due.length === 0) return "active";
  if (row.disabled_reason && !row.disabled_reason.startsWith("requirements.")) return "restricted";
  if (!row.details_submitted || row.requirements_due.length > 0) return "incomplete";
  return row.payouts_enabled ? "active" : "pending_verification";
};
