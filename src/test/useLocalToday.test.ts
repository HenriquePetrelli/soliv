import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useLocalToday } from '@/hooks/useLocalToday';

const originalTZ = process.env.TZ;

beforeEach(() => {
  process.env.TZ = 'America/Sao_Paulo';
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  if (originalTZ === undefined) delete process.env.TZ;
  else process.env.TZ = originalTZ;
});

describe('useLocalToday', () => {
  it('às 21h30 em São Paulo ainda é o mesmo dia (em UTC já seria amanhã)', () => {
    vi.setSystemTime(new Date('2027-01-02T00:30:00Z'));
    expect(renderHook(() => useLocalToday()).result.current).toBe('2027-01-01');
  });

  it('vira sozinho à meia-noite com o app aberto', () => {
    vi.setSystemTime(new Date('2027-01-02T02:59:30Z'));
    const { result } = renderHook(() => useLocalToday());
    expect(result.current).toBe('2027-01-01');
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(result.current).toBe('2027-01-02');
  });

  it('confere o dia ao voltar para o app', () => {
    vi.setSystemTime(new Date('2027-01-02T01:00:00Z'));
    const { result } = renderHook(() => useLocalToday());
    vi.setSystemTime(new Date('2027-01-02T11:00:00Z'));
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(result.current).toBe('2027-01-02');
  });
});
