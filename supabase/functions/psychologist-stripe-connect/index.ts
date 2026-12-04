import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import type Stripe from "https://esm.sh/stripe@14.21.0";
import { newStripe } from "../_shared/stripe.ts";
import { monitored } from "../_shared/monitoring.ts";
import { appOrigin } from "../_shared/origin.ts";
import { accountRow, buildIndividualPrefill, connectStatus } from "../_shared/connect.ts";

// Conta de recebimento do psicólogo no Stripe Connect (conta Express).
//
// POST { action }:
//   "status"    situação da conta (lida do Stripe na hora e gravada no banco);
//   "onboard"   cria a conta, se ainda não existir, já com os dados que o Veliv
//               tem (nome, CPF, e-mail, telefone, cidade), e devolve o link do
//               cadastro no Stripe, onde o psicólogo completa o resto (conta
//               bancária, termos, data de nascimento, documento se pedido);
//   "dashboard" link para o painel Express (saldo, repasses, trocar o banco).
//
// Depósito diário no banco do psicólogo: o dinheiro só chega à conta dele no
// Stripe no 5º dia útil de cada mês (stripe-monthly-payout), então o depósito
// sai logo depois dessa transferência.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const log = (step: string, details?: unknown) =>
  console.log(`[PSYCHOLOGIST-STRIPE-CONNECT] ${step}${details ? ` - ${JSON.stringify(details)}` : ""}`);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

serve(monitored("psychologist-stripe-connect", async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);

  try {
    if (!Deno.env.get("STRIPE_SECRET_KEY")) throw new Error("STRIPE_SECRET_KEY is not set");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } },
    );

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new HttpError(401, "Faça login novamente.");
    const { data: userData, error: userError } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
    if (userError || !userData.user) throw new HttpError(401, "Faça login novamente.");
    const user = userData.user;

    const { action } = await req.json().catch(() => ({ action: "status" }));
    if (!["status", "onboard", "dashboard"].includes(action)) throw new HttpError(400, "Ação inválida.");

    const { data: psych, error: psychError } = await supabase
      .from("psychologists")
      .select("id, full_name, email, cpf, phone, city, state, address, approved, is_blocked")
      .eq("user_id", user.id)
      .maybeSingle();
    if (psychError) throw psychError;
    if (!psych) throw new HttpError(403, "Disponível só para psicólogos.");

    const { data: existing, error: existingError } = await supabase
      .from("psychologist_stripe_accounts")
      .select("stripe_account_id")
      .eq("psychologist_id", psych.id)
      .maybeSingle();
    if (existingError) throw existingError;

    const stripe = newStripe();

    const save = async (account: Stripe.Account) => {
      const row = accountRow(account);
      const { error } = await supabase
        .from("psychologist_stripe_accounts")
        .upsert({ psychologist_id: psych.id, ...row, updated_at: new Date().toISOString() });
      if (error) throw error;
      return row;
    };

    if (action === "status") {
      if (!existing) return json({ status: "not_started" });
      const row = await save(await stripe.accounts.retrieve(existing.stripe_account_id));
      return json({ status: connectStatus(row), requirements_due: row.requirements_due });
    }

    if (action === "dashboard") {
      if (!existing) throw new HttpError(409, "Configure os recebimentos primeiro.");
      const login = await stripe.accounts.createLoginLink(existing.stripe_account_id);
      return json({ url: login.url });
    }

    // onboard
    if (!psych.approved) throw new HttpError(403, "Seu cadastro ainda está em análise.");
    if (psych.is_blocked) throw new HttpError(403, "Sua conta está bloqueada.");

    let accountId = existing?.stripe_account_id as string | undefined;
    if (!accountId) {
      const base: Stripe.AccountCreateParams = {
        type: "express",
        country: "BR",
        email: psych.email ?? user.email ?? undefined,
        business_type: "individual",
        business_profile: {
          mcc: "8099", // serviços de saúde
          product_description: "Atendimento psicológico on-line pela plataforma Veliv",
          url: Deno.env.get("APP_ORIGIN") ?? "https://solivsaude.com.br",
        },
        capabilities: { transfers: { requested: true } },
        settings: { payouts: { schedule: { interval: "daily" } } },
        metadata: { psychologist_id: psych.id, user_id: user.id, origin: "veliv" },
      };
      const individual = buildIndividualPrefill(psych);
      let account: Stripe.Account;
      try {
        account = await stripe.accounts.create(
          { ...base, individual },
          { idempotencyKey: `veliv-connect-${psych.id}` },
        );
      } catch (err) {
        // Algum dado pré-preenchido recusado pelo Stripe: cria sem ele e o
        // psicólogo digita tudo no formulário.
        log("Prefill refused, creating without it", { message: err instanceof Error ? err.message : String(err) });
        account = await stripe.accounts.create(base, { idempotencyKey: `veliv-connect-${psych.id}-plain` });
      }
      accountId = account.id;
      await save(account);
      log("Account created", { psychologist: psych.id, account: accountId });
    }

    const origin = appOrigin(req);
    const link = await stripe.accountLinks.create({
      account: accountId,
      type: "account_onboarding",
      refresh_url: `${origin}/psychologist-payments?stripe=refresh`,
      return_url: `${origin}/psychologist-payments?stripe=return`,
      collect: "eventually_due",
    });
    return json({ url: link.url });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    log("ERROR", { message });
    if (error instanceof HttpError) return json({ error: message }, error.status);
    return json({ error: "Não foi possível falar com o Stripe agora. Tente de novo em instantes." }, 500);
  }
}));
