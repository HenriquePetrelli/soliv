import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { isTrustedCaller, unauthorized } from '../_shared/guards.ts';
import { errorMessage } from '../_shared/errors.ts';
import { monitored } from "../_shared/monitoring.ts";
import { CRP_RESUBMIT_WINDOW_DAYS, DECISION_RETENTION_YEARS, FRAUD_PURGE_AFTER_DAYS } from "../_shared/crp.ts";

// Limpeza diária (pg_cron) dos cadastros de psicólogo recusados.
//
// - Recusa corrigível: a pessoa pode reenviar o CRP por 90 dias; sem reenvio,
//   a conta é apagada.
// - Recusa por fraude: a conta é apagada depois de 30 dias (CPF/CRP seguem
//   impedidos de novo cadastro por 12 meses em psychologist_signup_blocks).
// - Apagar = documento, cadastro, perfil e login. Fica o registro mínimo da
//   decisão (psychologist_decision_records: nome, CRP, motivo, quem decidiu)
//   e o histórico das consultas ao CFP (crp_verifications), por 5 anos.
//
// Antes: apagava 3 dias depois da recusa (sem dar tempo de regularizar),
// apagava também o histórico das consultas ao CFP, e tentava remover o
// documento no bucket errado (o cadastro envia para documents/<usuário>/),
// então os documentos de quem foi recusado nunca eram apagados.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

const DAY_MS = 24 * 60 * 60 * 1000;

const removeBucketFolder = async (bucket: string, folder: string) => {
  const { data: files } = await supabase.storage.from(bucket).list(folder);
  if (files && files.length > 0) {
    await supabase.storage.from(bucket).remove(files.map((f: { name: string }) => `${folder}/${f.name}`));
  }
};

interface RejectedRow {
  id: string;
  user_id: string;
  full_name: string | null;
  crp_number: string | null;
  rejection_kind: string | null;
  rejection_reason: string | null;
  rejected_at: string | null;
  reviewed_at: string | null;
  updated_at: string | null;
  reviewed_by: string | null;
}

const purge = async (p: RejectedRow): Promise<boolean> => {
  // 1. Prova mínima da decisão (antes de apagar qualquer coisa).
  const { error: recordError } = await supabase.from('psychologist_decision_records').insert({
    user_id: p.user_id,
    psychologist_id: p.id,
    full_name: p.full_name,
    crp_number: p.crp_number,
    decision: p.rejection_kind === 'fraude' ? 'exclusao_fraude' : 'exclusao_sem_reenvio',
    reason: p.rejection_reason ? p.rejection_reason.slice(0, 2000) : null,
    decided_by: p.reviewed_by,
  });
  if (recordError) {
    console.error(`Registro da decisão falhou (${p.id}); nada apagado:`, recordError);
    return false;
  }

  // 2. Documentos (as duas pastas usadas ao longo do tempo).
  await removeBucketFolder('documents', p.user_id);
  await removeBucketFolder('psychologist-documents', p.user_id);

  // 3. Cadastro. crp_verifications e crp_change_requests ficam (psychologist_id vira NULL).
  await supabase.from('psychologist_registrations').delete().eq('user_id', p.user_id);
  const { error: psychError } = await supabase.from('psychologists').delete().eq('id', p.id);
  if (psychError) {
    console.error(`Erro ao apagar o cadastro ${p.id}:`, psychError);
    return false;
  }
  await supabase.from('profiles').delete().eq('user_id', p.user_id).eq('user_type', 'psychologist');

  // 4. Login.
  const { error: authError } = await supabase.auth.admin.deleteUser(p.user_id);
  if (authError) console.error(`Erro ao apagar o login ${p.user_id}:`, authError);
  return true;
};

const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Só o pg_cron (x-cron-secret) ou outra função (service role).
    if (!(await isTrustedCaller(req))) return unauthorized(corsHeaders);

    const now = Date.now();
    const { data: rejected, error: queryError } = await supabase
      .from('psychologists')
      .select('id, user_id, full_name, crp_number, rejection_kind, rejection_reason, rejected_at, reviewed_at, updated_at, reviewed_by')
      .eq('approval_status', 'rejected');
    if (queryError) throw queryError;

    let purged = 0;
    for (const p of (rejected ?? []) as RejectedRow[]) {
      // Recusas antigas sem data: conta a partir da revisão (ou da última alteração).
      const since = p.rejected_at ?? p.reviewed_at ?? p.updated_at;
      const days = since ? (now - new Date(since).getTime()) / DAY_MS : Infinity;
      const limit = p.rejection_kind === 'fraude' ? FRAUD_PURGE_AFTER_DAYS : CRP_RESUBMIT_WINDOW_DAYS;
      if (days <= limit) continue;
      try {
        if (await purge(p)) purged++;
      } catch (error) {
        console.error(`Erro ao limpar o cadastro ${p.id}:`, error);
      }
    }

    // Prova guardada por 5 anos: depois, sai.
    const retention = new Date(now);
    retention.setFullYear(retention.getFullYear() - DECISION_RETENTION_YEARS);
    const cutoff = retention.toISOString();
    await supabase.from('psychologist_decision_records').delete().lt('retain_until', new Date(now).toISOString());
    await supabase.from('crp_verifications').delete().is('psychologist_id', null).lt('verified_at', cutoff);
    await supabase.from('crp_change_requests').delete().is('psychologist_id', null).lt('created_at', cutoff);
    await supabase.from('psychologist_signup_blocks').delete().lt('blocked_until', new Date(now).toISOString());

    console.log(`Limpeza concluída: ${purged} cadastro(s) recusado(s) apagado(s).`);
    return new Response(JSON.stringify({ success: true, cleanedCount: purged }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (error: unknown) {
    console.error('Erro na limpeza:', error);
    return new Response(JSON.stringify({ error: errorMessage(error) || 'Erro interno do servidor' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
};

serve(monitored("psychologist-cleanup", handler));
