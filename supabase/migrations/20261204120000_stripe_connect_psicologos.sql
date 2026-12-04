-- Conta de recebimento do psicólogo no Stripe (Stripe Connect, conta Express).
--
-- O psicólogo abre "Pagamentos" → "Configurar recebimentos" e completa o
-- cadastro numa página do Stripe (dados bancários, termos, verificação). O
-- nome, CPF, e-mail, telefone e cidade que o Soliv já tem vão pré-preenchidos.
--
-- Tabela separada de psychologists: só a função psychologist-stripe-connect e
-- o stripe-webhook (service role) escrevem aqui. Pelo app, o psicólogo só lê a
-- própria linha e o admin lê todas.

CREATE TABLE IF NOT EXISTS public.psychologist_stripe_accounts (
  psychologist_id uuid PRIMARY KEY REFERENCES public.psychologists(id) ON DELETE CASCADE,
  stripe_account_id text NOT NULL UNIQUE,
  details_submitted boolean NOT NULL DEFAULT false,
  charges_enabled boolean NOT NULL DEFAULT false,
  payouts_enabled boolean NOT NULL DEFAULT false,
  -- Pendências que o Stripe ainda pede (requirements.currently_due / past_due).
  requirements_due text[] NOT NULL DEFAULT '{}',
  disabled_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.psychologist_stripe_accounts ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.psychologist_stripe_accounts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.psychologist_stripe_accounts TO authenticated;
GRANT ALL ON public.psychologist_stripe_accounts TO service_role;

DROP POLICY IF EXISTS "psychologist_stripe_accounts: leitura" ON public.psychologist_stripe_accounts;
CREATE POLICY "psychologist_stripe_accounts: leitura" ON public.psychologist_stripe_accounts
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (
    psychologist_id IN (SELECT p.id FROM public.psychologists p WHERE p.user_id = (SELECT auth.uid()))
    OR (SELECT public.is_super_admin())
  );
