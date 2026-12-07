import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { recordPractice, flushPendingPractices, pendingPractices, MAX_ATTEMPTS } from '@/lib/practiceSync';

const USER = 'patient-1';
let online = true;
const networkFailure = { data: null, error: { message: 'TypeError: Failed to fetch' } };
const ok = { data: [], error: null };

const calls = (fn: string) => rpc.mock.calls.filter(([name]) => name === fn);

beforeEach(() => {
  localStorage.clear();
  rpc.mockReset();
  online = true;
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
});
afterEach(() => vi.restoreAllMocks());

describe('prática feita sem internet', () => {
  it('fica guardada e é registrada ao voltar a conexão, com a data em que foi feita', async () => {
    online = false;
    const result = await recordPractice(USER, { activityName: 'Respiração Guiada', timeType: 'breathing', minutes: 5 });
    expect(result).toBe('queued');
    expect(rpc).not.toHaveBeenCalled();
    const [pending] = pendingPractices(USER);
    expect(pending.minutes).toBe(5);

    online = true;
    rpc.mockResolvedValue(ok);
    const { saved, failed } = await flushPendingPractices(USER);
    expect(saved).toHaveLength(1);
    expect(failed).toHaveLength(0);
    expect(calls('update_patient_activity_time')[0][1]).toMatchObject({ p_activity_type: 'breathing', p_duration_minutes: 5 });
    expect(calls('add_patient_activity')[0][1]).toMatchObject({ p_activity_date: pending.date });
    expect(calls('record_goal_progress')[0][1]).toMatchObject({ p_category: 'breathing', p_local_date: pending.localDate });
    expect(pendingPractices(USER)).toHaveLength(0);
  });

  it('falha de rede com navigator.onLine ainda true também guarda', async () => {
    rpc.mockResolvedValue(networkFailure);
    expect(await recordPractice(USER, { activityName: 'Respiração Guiada', timeType: 'breathing', minutes: 3 })).toBe('queued');
    expect(pendingPractices(USER)).toHaveLength(1);
  });

  it('se a rede cai no meio do envio, não soma de novo o que já foi gravado', async () => {
    online = false;
    await recordPractice(USER, { activityName: 'Respiração Guiada', timeType: 'breathing', minutes: 5 });
    online = true;
    rpc.mockImplementation(async (fn: string) => (fn === 'update_patient_activity_time' ? networkFailure : ok));
    expect((await flushPendingPractices(USER)).saved).toHaveLength(0);
    expect(pendingPractices(USER)).toHaveLength(1);

    rpc.mockReset();
    rpc.mockResolvedValue(ok);
    expect((await flushPendingPractices(USER)).saved).toHaveLength(1);
    expect(calls('add_patient_activity')).toHaveLength(0);
    expect(calls('update_patient_activity_time')).toHaveLength(1);
  });

  it('servidor recusando sempre: desiste depois de algumas tentativas e avisa', async () => {
    online = false;
    await recordPractice(USER, { activityName: 'Respiração Guiada', timeType: 'breathing', minutes: 5 });
    online = true;
    rpc.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    for (let i = 1; i < MAX_ATTEMPTS; i++) {
      expect((await flushPendingPractices(USER)).failed).toHaveLength(0);
    }
    expect((await flushPendingPractices(USER)).failed).toHaveLength(1);
    expect(pendingPractices(USER)).toHaveLength(0);
  });

  it('com internet, registra na hora e não guarda nada', async () => {
    rpc.mockResolvedValue(ok);
    expect(await recordPractice(USER, { activityName: 'Respiração Guiada', timeType: 'breathing', minutes: 2 })).toBe('saved');
    expect(pendingPractices(USER)).toHaveLength(0);
  });

  it('não envia práticas guardadas de outra conta', async () => {
    online = false;
    await recordPractice('other', { activityName: 'Respiração Guiada', timeType: 'breathing', minutes: 2 });
    online = true;
    rpc.mockResolvedValue(ok);
    expect((await flushPendingPractices(USER)).saved).toHaveLength(0);
    expect(rpc).not.toHaveBeenCalled();
  });
});
