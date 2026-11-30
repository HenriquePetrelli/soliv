import { describe, it, expect, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';

// Cliente de verdade (sem rede): o gancho precisa valer para cada
// `supabase.functions`, que é um objeto novo a cada acesso.
const { client, status } = vi.hoisted(() => {
  const status = { current: 200 };
  // O cliente guarda o fetch na criação: o falso entra antes.
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ error: 'x' }), { status: status.current, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
  return { client: { current: null as unknown }, status };
});
vi.mock('@/integrations/supabase/client', async () => {
  const { createClient: create } = await import('@supabase/supabase-js');
  client.current = create('https://example.supabase.co', 'anon', { auth: { persistSession: false } });
  return { supabase: client.current };
});

import { installFunctionErrorHook, onSessionCheckRequest } from '@/lib/sessionRevoked';

const supa = () => client.current as SupabaseClient;

describe('edge function recusada pede conferência da sessão', () => {
  it('vale para qualquer chamada, e só para erros de sessão/servidor', async () => {
    const respond = (code: number) => {
      status.current = code;
    };
    installFunctionErrorHook();
    const handler = vi.fn();
    const off = onSessionCheckRequest(handler);

    respond(500);
    await supa().functions.invoke('check-subscription');
    expect(handler).toHaveBeenCalledTimes(1);

    respond(401);
    await supa().functions.invoke('outra');
    expect(handler).toHaveBeenCalledTimes(2);

    respond(400);
    await supa().functions.invoke('outra');
    expect(handler).toHaveBeenCalledTimes(2);

    off();
  });
});
