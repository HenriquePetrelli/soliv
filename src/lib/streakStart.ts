import { parse, subDays, format, isValid } from 'date-fns';
import { ptBR } from 'date-fns/locale';

/**
 * Primeiro dia da sequência ("28 de agosto"), contado para trás a partir do
 * último dia de uso. O ano só aparece quando a sequência passa de um ano.
 */
export const streakStartLabel = (streakDays: number, lastActiveDate: string | null | undefined): string | null => {
  if (streakDays < 1 || !lastActiveDate) return null;
  // Data pura (sem fuso): `new Date('2027-01-02')` viraria o dia anterior no Brasil.
  const last = parse(lastActiveDate.slice(0, 10), 'yyyy-MM-dd', new Date());
  if (!isValid(last)) return null;
  return format(subDays(last, streakDays - 1), streakDays > 365 ? "d 'de' MMMM 'de' yyyy" : "d 'de' MMMM", { locale: ptBR });
};
