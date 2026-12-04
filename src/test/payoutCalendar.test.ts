import { describe, expect, it } from 'vitest';
import {
  bankHolidays,
  easterSunday,
  formatIsoDate,
  isBusinessDay,
  nextPayout,
  nthBusinessDay,
  payoutForServiceDate,
  todayInBrasilia,
} from '@/lib/payoutCalendar';

// As mesmas datas foram conferidas contra public.fifth_business_day (SQL) de
// 2026 a 2036: as duas contas dão o mesmo resultado em todos os meses.

describe('calendário do repasse', () => {
  it('calcula a Páscoa e os feriados móveis', () => {
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    const h2027 = bankHolidays(2027);
    expect(h2027.has('2027-02-08')).toBe(true); // Carnaval segunda
    expect(h2027.has('2027-02-09')).toBe(true); // Carnaval terça
    expect(h2027.has('2027-03-26')).toBe(true); // Sexta-feira Santa
    expect(h2027.has('2027-05-27')).toBe(true); // Corpus Christi
    expect(h2027.has('2027-11-20')).toBe(true); // Consciência Negra
  });

  it('dia útil: fim de semana e feriado não contam', () => {
    expect(isBusinessDay('2026-12-04')).toBe(true); // sexta
    expect(isBusinessDay('2026-12-05')).toBe(false); // sábado
    expect(isBusinessDay('2026-11-02')).toBe(false); // Finados, segunda
  });

  it('5º dia útil de cada mês', () => {
    expect(nthBusinessDay(2026, 4)).toBe('2026-04-08'); // Sexta-feira Santa no dia 3
    expect(nthBusinessDay(2026, 9)).toBe('2026-09-08'); // 7 de setembro numa segunda
    expect(nthBusinessDay(2026, 11)).toBe('2026-11-09'); // Finados numa segunda
    expect(nthBusinessDay(2026, 12)).toBe('2026-12-07');
    expect(nthBusinessDay(2027, 1)).toBe('2027-01-08'); // 1º de janeiro numa sexta
    expect(nthBusinessDay(2027, 3)).toBe('2027-03-05');
  });

  it('atendimento de 1º ao último dia do mês vai para o 5º dia útil do mês seguinte', () => {
    expect(payoutForServiceDate('2026-11-01')).toEqual({
      payoutDate: '2026-12-07', periodStart: '2026-11-01', periodEnd: '2026-11-30',
    });
    expect(payoutForServiceDate('2026-11-30').payoutDate).toBe('2026-12-07');
    expect(payoutForServiceDate('2026-12-31')).toEqual({
      payoutDate: '2027-01-08', periodStart: '2026-12-01', periodEnd: '2026-12-31',
    });
    // Do dia 1º até o 5º dia útil já é do mês novo: vai para o repasse seguinte.
    expect(payoutForServiceDate('2026-12-03').payoutDate).toBe('2027-01-08');
    expect(payoutForServiceDate('2027-02-28').periodEnd).toBe('2027-02-28');
  });

  it('próximo repasse: até o 5º dia útil paga o mês anterior; depois, o mês atual', () => {
    expect(nextPayout('2026-12-01')).toEqual({ payoutDate: '2026-12-07', periodStart: '2026-11-01', periodEnd: '2026-11-30' });
    expect(nextPayout('2026-12-07').payoutDate).toBe('2026-12-07');
    expect(nextPayout('2026-12-08')).toEqual({ payoutDate: '2027-01-08', periodStart: '2026-12-01', periodEnd: '2026-12-31' });
    expect(nextPayout('2026-12-31').payoutDate).toBe('2027-01-08');
  });

  it('hoje em Brasília, não em UTC', () => {
    // 1º/12 às 01h UTC ainda é 30/11 em Brasília.
    expect(todayInBrasilia(new Date('2026-12-01T01:00:00Z'))).toBe('2026-11-30');
    expect(todayInBrasilia(new Date('2026-12-01T03:30:00Z'))).toBe('2026-12-01');
  });

  it('formata a data', () => {
    expect(formatIsoDate('2027-01-08')).toBe('08/01/2027');
  });
});
