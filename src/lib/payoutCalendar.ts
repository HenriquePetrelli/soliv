/**
 * Calendário do repasse aos psicólogos.
 *
 * Regra: os atendimentos de 1º ao último dia do mês (horário de Brasília) são
 * pagos no 5º dia útil do mês seguinte. O que acontece a partir do dia 1º,
 * mesmo antes do 5º dia útil, já é do mês novo e vai para o repasse do mês
 * depois.
 *
 * Dia útil: segunda a sexta, fora os feriados nacionais e os dias sem
 * expediente bancário (Carnaval, Sexta-feira Santa, Corpus Christi). Feriados
 * estaduais e municipais não contam.
 *
 * A mesma conta existe no banco (public.fifth_business_day, migração
 * 20261204130000_repasse_mensal_quinto_dia_util.sql), que é quem decide o dia
 * do pagamento. Esta cópia serve para mostrar as datas na tela.
 */

export const PAYOUT_BUSINESS_DAY = 5;

/** Data "pura" (sem hora) no formato AAAA-MM-DD. */
export type IsoDate = string;

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number): IsoDate => `${y}-${pad(m)}-${pad(d)}`;
const fromUtc = (date: Date): IsoDate => iso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const addDays = (y: number, m: number, d: number, days: number) => fromUtc(new Date(Date.UTC(y, m - 1, d + days)));

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export const easterSunday = (year: number): IsoDate => {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return iso(year, month, day);
};

/** Feriados nacionais e dias sem expediente bancário do ano. */
export const bankHolidays = (year: number): Set<IsoDate> => {
  const [, em, ed] = easterSunday(year).split('-').map(Number);
  return new Set([
    iso(year, 1, 1), // Confraternização Universal
    addDays(year, em, ed, -48), // Carnaval (segunda)
    addDays(year, em, ed, -47), // Carnaval (terça)
    addDays(year, em, ed, -2), // Sexta-feira Santa
    iso(year, 4, 21), // Tiradentes
    iso(year, 5, 1), // Dia do Trabalho
    addDays(year, em, ed, 60), // Corpus Christi
    iso(year, 9, 7), // Independência
    iso(year, 10, 12), // Nossa Senhora Aparecida
    iso(year, 11, 2), // Finados
    iso(year, 11, 15), // Proclamação da República
    iso(year, 11, 20), // Consciência Negra (nacional desde 2024)
    iso(year, 12, 25), // Natal
  ]);
};

export const isBusinessDay = (date: IsoDate): boolean => {
  const [y, m, d] = date.split('-').map(Number);
  const weekday = utc(y, m, d).getUTCDay();
  if (weekday === 0 || weekday === 6) return false;
  return !bankHolidays(y).has(date);
};

/** N-ésimo dia útil do mês (mês de 1 a 12). */
export const nthBusinessDay = (year: number, month: number, n = PAYOUT_BUSINESS_DAY): IsoDate => {
  let count = 0;
  for (let day = 1; day <= 31; day++) {
    const date = utc(year, month, day);
    if (date.getUTCMonth() !== month - 1) break;
    const value = fromUtc(date);
    if (isBusinessDay(value) && ++count === n) return value;
  }
  throw new Error(`O mês ${month}/${year} não tem ${n} dias úteis`);
};

/** Hoje em Brasília, como AAAA-MM-DD. */
export const todayInBrasilia = (now: Date = new Date()): IsoDate =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);

export interface PayoutSchedule {
  /** Dia do próximo repasse. */
  payoutDate: IsoDate;
  /** Atendimentos de periodStart a periodEnd (inclusive) entram nesse repasse. */
  periodStart: IsoDate;
  periodEnd: IsoDate;
}

const lastDayOfMonth = (year: number, month: number) => fromUtc(utc(year, month + 1, 0));
const previousMonth = (year: number, month: number) => (month === 1 ? [year - 1, 12] : [year, month - 1]);
const nextMonth = (year: number, month: number) => (month === 12 ? [year + 1, 1] : [year, month + 1]);

/**
 * Próximo repasse a partir de hoje. Até o 5º dia útil (inclusive), é o do mês
 * atual, que paga o mês anterior; depois dele, o do mês seguinte, que paga o
 * mês atual.
 */
export const nextPayout = (today: IsoDate = todayInBrasilia()): PayoutSchedule => {
  const [y, m] = today.split('-').map(Number);
  const thisMonthPayout = nthBusinessDay(y, m);
  if (today <= thisMonthPayout) {
    const [py, pm] = previousMonth(y, m);
    return { payoutDate: thisMonthPayout, periodStart: iso(py, pm, 1), periodEnd: lastDayOfMonth(py, pm) };
  }
  const [ny, nm] = nextMonth(y, m);
  return { payoutDate: nthBusinessDay(ny, nm), periodStart: iso(y, m, 1), periodEnd: lastDayOfMonth(y, m) };
};

/** Repasse em que entra um atendimento feito na data informada (Brasília). */
export const payoutForServiceDate = (serviceDate: IsoDate): PayoutSchedule => {
  const [y, m] = serviceDate.split('-').map(Number);
  const [ny, nm] = nextMonth(y, m);
  return { payoutDate: nthBusinessDay(ny, nm), periodStart: iso(y, m, 1), periodEnd: lastDayOfMonth(y, m) };
};

/** "08/01/2027". */
export const formatIsoDate = (date: IsoDate): string => {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
};
