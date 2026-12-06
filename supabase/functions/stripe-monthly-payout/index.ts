import { createClient } from "https://esm.sh/@supabase/supabase-js@2.52.1";
import Stripe from "https://esm.sh/stripe@14.21.0";
import { isTrustedCaller } from "../_shared/guards.ts";
import { adminMfaSatisfied } from "../_shared/adminMfa.ts";
import { monitored } from "../_shared/monitoring.ts";
import { newStripe } from "../_shared/stripe.ts";

// Repasse mensal pelo Stripe Connect (ficha 09).
//
// A rotina monthly-stripe-payout chama esta função nos dias úteis do 5º ao 8º
// do mês (o 5º dia útil e mais 3 para o que falhou). O admin também pode
// chamar (com a verificação em duas etapas).
//
// Para cada psicólogo com valor pendente (meses encerrados, ver
// sync_psychologist_payments) e conta de recebimento ativa no Stripe:
//   1. reserve_stripe_payout separa os itens num registro "em envio";
//   2. cria a transferência para a conta dele (transfer_group = id do registro,
//      idempotente), e o Stripe deposita no banco dele no calendário de
//      repasses da conta (diário);
//   3. finalize_stripe_payout marca como pago; se o Stripe recusar,
//      revert_stripe_payout devolve os itens ao pendente.
// Quem não tem a conta ativa fica para o Pix confirmado pelo admin, como
// antes, e recebe um aviso para configurar.
//
// Desligado até o secret STRIPE_AUTO_PAYOUTS = "on" existir: assim dá para
// publicar antes de testar o Stripe Connect.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

const log = (step: string, details?: unknown) =>
  console.log(`[STRIPE-MONTHLY-PAYOUT] ${step}${details ? ` - ${JSON.stringify(details)}` : ""}`);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const brl = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);

/**
 * Recusa definitiva do Stripe (pedido inválido, saldo insuficiente, conta sem
 * permissão): pode devolver os itens ao pendente. Erro de rede ou do Stripe
 * fica "em envio" e é conferido pelo transfer_group na próxima execução,
 * porque a transferência pode ter sido feita.
 */
const isDefinitiveRefusal = (error: unknown) =>
  error instanceof Stripe.errors.StripeInvalidRequestError ||
  error instanceof Stripe.errors.StripePermissionError ||
  error instanceof Stripe.errors.StripeCardError;

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

Deno.serve(monitored("stripe-monthly-payout", async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", {
    auth: { persistSession: false },
  });

  // Rotina (x-cron-secret) ou admin com duas etapas.
  if (!(await isTrustedCaller(req))) {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing authorization header" }, 401);
    const { data: { user } } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!user) return json({ error: "Unauthorized" }, 401);
    const { data: isAdmin } = await supabase.rpc("is_super_admin", { user_id_param: user.id });
    if (!isAdmin || !(await adminMfaSatisfied(authHeader))) return json({ error: "Admin access required" }, 403);
  }

  if (Deno.env.get("STRIPE_AUTO_PAYOUTS") !== "on") {
    log("Disabled (STRIPE_AUTO_PAYOUTS is not on)");
    return json({ skipped: "STRIPE_AUTO_PAYOUTS desligado" });
  }
  if (!Deno.env.get("STRIPE_SECRET_KEY")) throw new Error("STRIPE_SECRET_KEY is not set");

  const stripe = newStripe();
  const paid: { psychologist_id: string; amount: number; transfer: string }[] = [];
  const failed: { psychologist_id: string; amount: number; error: string }[] = [];

  const notify = async (userId: string, title: string, message: string) => {
    const { error } = await supabase.from("notifications").insert({
      patient_id: userId, title, message, status: "unread", push: true, link: "/psychologist-payments",
    });
    if (error) log("Could not notify", { message: error.message });
  };

  const userIdOf = async (psychologistId: string) => {
    const { data } = await supabase.from("psychologists").select("user_id").eq("id", psychologistId).maybeSingle();
    return (data?.user_id as string | undefined) ?? null;
  };

  /** Cria (ou acha) a transferência de um registro "em envio" e fecha o registro. */
  const transfer = async (logRow: { id: string; psychologist_id: string; amount_paid: number; details: Record<string, unknown> }) => {
    const accountId = String(logRow.details?.stripe_account_id ?? "");
    const amount = Number(logRow.amount_paid);
    try {
      const existing = await stripe.transfers.list({ transfer_group: logRow.id, limit: 1 });
      const tr = existing.data[0] ?? await stripe.transfers.create(
        {
          amount: Math.round(amount * 100),
          currency: "brl",
          destination: accountId,
          transfer_group: logRow.id,
          description: "Repasse Veliv",
          metadata: { payment_log_id: logRow.id, psychologist_id: logRow.psychologist_id },
        },
        { idempotencyKey: `veliv-payout-${logRow.id}` },
      );
      await supabase.rpc("finalize_stripe_payout", { p_payment_log_id: logRow.id, p_transfer_id: tr.id });
      paid.push({ psychologist_id: logRow.psychologist_id, amount, transfer: tr.id });
      const userId = await userIdOf(logRow.psychologist_id);
      if (userId) {
        await notify(userId, "Repasse enviado", `Enviamos ${brl(amount)} para a sua conta de recebimento. O depósito no seu banco segue o prazo do Stripe (em geral, até 2 dias úteis).`);
      }
    } catch (error) {
      const message = errorMessage(error);
      failed.push({ psychologist_id: logRow.psychologist_id, amount, error: message });
      if (isDefinitiveRefusal(error)) {
        await supabase.rpc("revert_stripe_payout", { p_payment_log_id: logRow.id, p_error: message });
        log("Transfer refused, items back to pending", { log: logRow.id, message });
      } else {
        log("Transfer uncertain, will check again next run", { log: logRow.id, message });
      }
    }
  };

  // 0. Garante que o mês encerrado está no livro (o fechamento do dia 1º já faz).
  const { error: syncError } = await supabase.rpc("sync_psychologist_payments");
  if (syncError) throw syncError;

  // 1. Retoma o que ficou "em envio" numa execução anterior.
  const { data: stuck, error: stuckError } = await supabase
    .from("payment_logs")
    .select("id, psychologist_id, amount_paid, details")
    .eq("action", "stripe_transfer_processing");
  if (stuckError) throw stuckError;
  for (const row of stuck ?? []) await transfer(row as never);

  // 2. Psicólogos com valor pendente.
  const { data: pending, error: pendingError } = await supabase
    .from("psychologist_payments")
    .select("psychologist_id, total_pending_amount")
    .gt("total_pending_amount", 0);
  if (pendingError) throw pendingError;

  const ids = (pending ?? []).map((p) => p.psychologist_id as string);
  const { data: accounts, error: accountsError } = ids.length
    ? await supabase
      .from("psychologist_stripe_accounts")
      .select("psychologist_id, stripe_account_id, payouts_enabled")
      .in("psychologist_id", ids)
    : { data: [], error: null };
  if (accountsError) throw accountsError;
  const accountOf = new Map((accounts ?? []).map((a) => [a.psychologist_id as string, a]));

  let withoutAccount = 0;
  for (const p of pending ?? []) {
    const account = accountOf.get(p.psychologist_id as string);
    if (!account?.payouts_enabled) {
      withoutAccount++;
      const userId = await userIdOf(p.psychologist_id as string);
      if (userId) {
        // Um aviso por ciclo (a rotina roda até 4 dias seguidos).
        const since = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
        const { count } = await supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("patient_id", userId)
          .eq("title", "Configure sua conta de recebimento")
          .gte("created_at", since);
        if ((count ?? 0) === 0) {
          await notify(userId, "Configure sua conta de recebimento", `Você tem ${brl(Number(p.total_pending_amount))} a receber. Configure sua conta em Pagamentos para receber pelo Stripe; até lá, o repasse é feito por Pix.`);
        }
      }
      continue;
    }

    const { data: reserved, error: reserveError } = await supabase.rpc("reserve_stripe_payout", {
      p_psychologist_id: p.psychologist_id,
      p_stripe_account_id: account.stripe_account_id,
    });
    if (reserveError) {
      failed.push({ psychologist_id: p.psychologist_id as string, amount: Number(p.total_pending_amount), error: reserveError.message });
      continue;
    }
    if (!reserved) continue; // pago entre a leitura e a reserva (ex.: Pix confirmado pelo admin)
    await transfer({
      id: reserved.payment_log_id,
      psychologist_id: p.psychologist_id as string,
      amount_paid: Number(reserved.amount),
      details: { stripe_account_id: account.stripe_account_id },
    });
  }

  const summary = { paid: paid.length, paid_total: paid.reduce((s, p) => s + p.amount, 0), failed, without_account: withoutAccount };
  log("Done", summary);
  // 500 quando algo falhou: aparece no monitoramento (Grafana) para o admin olhar.
  return json(summary, failed.length > 0 ? 500 : 200);
}));
