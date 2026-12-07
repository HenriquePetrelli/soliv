import { EXTRA_NAMES, EXTRA_PRICES_CENTS, PAID_EXTRAS, PLAN_LIST, formatCents, planTierRank as tierRank } from "@/lib/plans";
import { canSellSubscriptionsHere } from '@/lib/storePolicy';
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertTriangle, BadgeCheck, Building2, Check, CreditCard, Loader2, Lock, RefreshCw } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useSubscription } from "@/contexts/SubscriptionContext";

const formatBRL = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
import { cancelledPlanLabel, formatBrazilDate } from "@/lib/subscriptionStatus";
const formatDay = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR") : "");

/**
 * Checkout e portal do Stripe não abrem dentro de iframe (pré-visualização da
 * Lovable): ali abre em outra aba. No app, na mesma aba — o Safari do iPhone
 * bloqueia window.open depois de uma chamada assíncrona.
 */
const goToStripe = (url: string) => {
  if (window.self !== window.top) window.open(url, "_blank");
  else window.location.assign(url);
};

interface ChangePreview {
  direction: "upgrade" | "downgrade";
  amount_due?: number;
  proration_date?: number;
  renews_on?: string;
  effective_on?: string;
}

const SubscriptionPlans = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const {
    subscribed,
    subscriptionTier,
    subscriptionEnd,
    checkSubscription,
    entitlementSource,
    organizationName,
    personalSubscriptionTier,
    cancelAtPeriodEnd,
    pendingTier,
    pendingFrom,
    paymentIssue,
    extraSubscriptions,
  } = useSubscription();
  // B2B: o plano vem da empresa; não há o que pagar, cancelar ou trocar para baixo.
  const fromCompany = entitlementSource === 'organization';
  const [loading, setLoading] = useState<string | null>(null);
  const [showCancelModal, setShowCancelModal] = useState(false);
  // Troca de plano de quem já assina (manage-subscription), com prévia do valor.
  const [changeTarget, setChangeTarget] = useState<string | null>(null);
  const [changePreview, setChangePreview] = useState<ChangePreview | null>(null);
  // Prévia do cancelamento: no prazo de arrependimento (7 dias) acaba na hora
  // e devolve o valor; fora dele, o plano segue até o fim do período pago.
  const [cancelPreview, setCancelPreview] = useState<{ mode: "immediate" | "period_end"; accessUntil: string | null; futureAppointments: number } | null>(null);
  const [refundPreview, setRefundPreview] = useState<{ amount: number; deadline: string | null } | null>(null);

  useEffect(() => {
    if (!showCancelModal) return;
    let cancelled = false;
    setRefundPreview(null);
    setCancelPreview(null);
    supabase.functions
      .invoke('cancel-subscription', { body: { preview: true } })
      .then(({ data }) => {
        if (cancelled || !data) return;
        if (data.refund_eligible) setRefundPreview({ amount: data.refund_amount, deadline: data.refund_deadline });
        if (data.mode) {
          setCancelPreview({
            mode: data.mode,
            accessUntil: data.access_until ?? null,
            futureAppointments: Number(data.future_appointments ?? 0),
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showCancelModal]);

  const plans = PLAN_LIST;

  const handleSubscribe = async (plan: typeof plans[0]) => {
    try {
      setLoading(plan.id);
      
      const { data: session } = await supabase.auth.getSession();
      if (!session?.session) {
        toast({
          title: "Erro",
          description: "Você precisa estar logado para assinar um plano",
          variant: "destructive",
        });
        navigate("/");
        return;
      }

      const { data, error } = await supabase.functions.invoke('create-checkout', {
        body: {
          plan: plan.name,
        },
      });

      if (error) {
        console.error('Error creating checkout:', error);
        toast({
          title: "Erro",
          description: "Erro ao criar sessão de pagamento",
          variant: "destructive",
        });
        return;
      }

      if (data?.error_code === 'covered_by_organization') {
        toast({ title: "Seu plano já vem da empresa", description: "Esse plano já está incluído no benefício da sua empresa. Não há o que pagar." });
        await checkSubscription({ force: true });
        return;
      }

      if (data?.error_code === 'already_subscribed') {
        toast({ title: "Você já tem uma assinatura", description: "Atualizamos a tela. Para mudar de plano, use o botão do plano." });
        await checkSubscription({ force: true });
        return;
      }

      if (data?.url) goToStripe(data.url);
    } catch (error) {
      console.error('Error subscribing:', error);
      toast({
        title: "Erro",
        description: "Erro inesperado ao processar assinatura",
        variant: "destructive",
      });
    } finally {
      setLoading(null);
    }
  };

  const handleCancelSubscription = async () => {
    try {
      setLoading("cancel");
      
      const { data, error } = await supabase.functions.invoke('cancel-subscription');

      if (error) {
        console.error('Error cancelling subscription:', error);
        toast({
          title: "Erro",
          description: "Erro ao cancelar assinatura",
          variant: "destructive",
        });
        return;
      }

      if (data?.success) {
        if (data.refund_status === "refunded") {
          toast({
            title: "Assinatura cancelada",
            description: `Devolvemos ${formatBRL(data.refunded_amount)} no seu cartão. O valor aparece na fatura em até 10 dias úteis.`,
          });
        } else if (data.refund_status === "failed") {
          toast({
            title: "Assinatura cancelada",
            description: "Não conseguimos concluir o reembolso agora. Nossa equipe vai finalizar a devolução; se preferir, fale com o suporte.",
            variant: "destructive",
          });
        } else if (data.mode === "period_end" && data.access_until) {
          toast({
            title: "Assinatura cancelada",
            description: `Você continua com o plano até ${formatDay(data.access_until)}. Não haverá nova cobrança.`,
          });
        } else {
          toast({ title: "Assinatura cancelada" });
        }
        await checkSubscription({ force: true });
      }
    } catch (error) {
      console.error('Error cancelling subscription:', error);
      toast({
        title: "Erro",
        description: "Erro inesperado ao cancelar assinatura",
        variant: "destructive",
      });
    } finally {
      setLoading(null);
      setShowCancelModal(false);
    }
  };

  const manage = async (body: Record<string, unknown>) => {
    const { data, error } = await supabase.functions.invoke('manage-subscription', { body });
    if (error) throw error;
    return data;
  };

  const openChange = async (planName: string) => {
    setChangeTarget(planName);
    setChangePreview(null);
    try {
      const data = await manage({ action: 'preview_change', plan: planName });
      if (data?.direction) setChangePreview(data);
      else {
        setChangeTarget(null);
        toast({
          title: data?.error_code === 'payment_issue' ? "Atualize o pagamento primeiro" : "Não foi possível mudar de plano agora",
          description: data?.error_code === 'payment_issue' ? "A última cobrança não passou. Atualize o cartão em Gerenciar pagamento." : undefined,
          variant: "destructive",
        });
        await checkSubscription({ force: true });
      }
    } catch {
      setChangeTarget(null);
      toast({ title: "Erro", description: "Não foi possível calcular a troca de plano.", variant: "destructive" });
    }
  };

  const confirmChange = async () => {
    if (!changeTarget || !changePreview) return;
    setLoading("change");
    try {
      const data = await manage({ action: 'change_plan', plan: changeTarget, proration_date: changePreview.proration_date });
      if (data?.ok) {
        toast(
          changePreview.direction === "upgrade"
            ? { title: `Pronto! Você agora é ${changeTarget}.` }
            : { title: "Troca agendada", description: `Você passa para o ${changeTarget} em ${formatDay(data.effective_on ?? changePreview.effective_on ?? null)}.` },
        );
        setChangeTarget(null);
        await checkSubscription({ force: true });
      } else if (data?.error_code === 'payment_failed') {
        toast({
          title: "O cartão recusou a cobrança",
          description: "Nada mudou na sua assinatura. Atualize o cartão em Gerenciar pagamento e tente de novo.",
          variant: "destructive",
        });
      } else {
        toast({ title: "Erro", description: "Não foi possível mudar de plano agora.", variant: "destructive" });
      }
    } catch {
      toast({ title: "Erro", description: "Não foi possível mudar de plano agora.", variant: "destructive" });
    } finally {
      setLoading(null);
    }
  };

  const undo = async (action: 'resume' | 'keep_current', success: string) => {
    setLoading(action);
    try {
      const data = await manage({ action });
      if (!data?.ok) throw new Error(data?.error_code ?? 'failed');
      toast({ title: success });
      await checkSubscription({ force: true });
    } catch {
      toast({ title: "Erro", description: "Não foi possível concluir agora. Tente de novo.", variant: "destructive" });
    } finally {
      setLoading(null);
    }
  };

  const handleManagePayment = async () => {
    try {
      setLoading("portal");

      const { data, error } = await supabase.functions.invoke('customer-portal');

      if (error) {
        console.error('Error opening customer portal:', error);
        toast({
          title: "Erro",
          description: "Erro ao abrir o portal de pagamento",
          variant: "destructive",
        });
        return;
      }

      if (data?.url) goToStripe(data.url);
    } catch (error) {
      console.error('Error opening customer portal:', error);
      toast({
        title: "Erro",
        description: "Erro inesperado ao abrir o portal de pagamento",
        variant: "destructive",
      });
    } finally {
      setLoading(null);
    }
  };

  // App instalado (Android/iOS): sem venda nem troca de plano (ver storePolicy).
  const inStoreApp = !canSellSubscriptionsHere();

  const planEnd = formatDay(subscriptionEnd);

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Planos de Assinatura" backTo="/home" />
      <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
        {/* Título */}
        <header className="mx-auto max-w-2xl text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Escolha seu plano</h1>
          <p className="mt-3 text-base text-muted-foreground text-pretty">
            Atendimento com psicólogos de verdade e as ferramentas do app para o dia a dia.
          </p>
          {!inStoreApp && (
            <ul className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-primary" aria-hidden="true" /> Sem fidelidade
              </li>
              <li className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-primary" aria-hidden="true" /> Cancele quando quiser
              </li>
              <li className="flex items-center gap-1.5">
                <Check className="h-4 w-4 text-primary" aria-hidden="true" /> 7 dias para desistir com reembolso
              </li>
            </ul>
          )}
          {inStoreApp && (
            <p role="note" className="mx-auto mt-4 max-w-md rounded-xl border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
              A contratação e a troca de planos não estão disponíveis neste app. Se você já tem um plano, ele vale aqui normalmente.
            </p>
          )}
        </header>

        {/* Plano vindo da empresa */}
        {fromCompany && (
          <section
            aria-label="Seu plano"
            className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">Seu plano</p>
                  <p className="text-lg font-semibold text-foreground">
                    Plano {subscriptionTier} pela {organizationName}
                  </p>
                  {subscriptionEnd && (
                    <p className="text-sm font-medium text-foreground">
                      Válido até{' '}
                      {new Date(new Date(subscriptionEnd).getTime() - 1).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
                    </p>
                  )}
                  {!personalSubscriptionTier && (
                    <p className="text-sm text-muted-foreground">Sua empresa paga o plano. Não há cobrança para você.</p>
                  )}
                </div>
              </div>
              <Button variant="outline" className="shrink-0" onClick={() => navigate('/beneficio-empresa')}>
                Ver benefício da empresa
              </Button>
            </div>
            {personalSubscriptionTier && (
              <div role="note" className="mt-4 flex flex-col gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm text-foreground sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Você ainda paga uma assinatura própria ({personalSubscriptionTier}). Como a empresa já cobre o seu plano,
                  você pode cancelá-la e parar de ser cobrado.
                </span>
                <Button variant="outline" size="sm" className="shrink-0 bg-background" onClick={() => setShowCancelModal(true)}>
                  Cancelar minha assinatura própria
                </Button>
              </div>
            )}
          </section>
        )}

        {/* Assinatura própria */}
        {subscribed && !fromCompany && (
          <section
            aria-label="Seu plano"
            className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                  <BadgeCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">Seu plano</p>
                  <p className="text-lg font-semibold text-foreground">
                    {cancelledPlanLabel(subscriptionTier, cancelAtPeriodEnd, subscriptionEnd) ?? `Plano ${subscriptionTier}`}
                  </p>
                  {!paymentIssue && !cancelAtPeriodEnd && !pendingTier && planEnd && (
                    <p className="text-sm text-muted-foreground">Renova em {planEnd}.</p>
                  )}
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                {!inStoreApp && (
                  <Button
                    onClick={handleManagePayment}
                    disabled={loading === "portal"}
                    variant={paymentIssue ? "default" : "outline"}
                    className="gap-2"
                  >
                    <CreditCard className="h-4 w-4" aria-hidden="true" />
                    {loading === "portal" ? "Abrindo..." : paymentIssue ? "Atualizar pagamento" : "Gerenciar pagamento"}
                  </Button>
                )}
                {!cancelAtPeriodEnd && (
                  <Button
                    onClick={() => setShowCancelModal(true)}
                    variant="ghost"
                    className="text-muted-foreground hover:text-foreground"
                  >
                    Cancelar assinatura
                  </Button>
                )}
              </div>
            </div>

            {paymentIssue ? (
              <div role="alert" className="mt-4 flex gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-foreground">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                <span>
                  {inStoreApp
                    ? 'Não conseguimos cobrar a renovação do seu plano. Vamos tentar de novo nos próximos dias; se precisar de ajuda, fale com o suporte.'
                    : 'Não conseguimos cobrar a renovação. Atualize o cartão para não perder o plano — vamos tentar cobrar de novo nos próximos dias.'}
                </span>
              </div>
            ) : cancelAtPeriodEnd ? (
              <div role="note" className="mt-4 flex flex-col gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm text-foreground sm:flex-row sm:items-center sm:justify-between">
                <span>
                  Você não será cobrado de novo. Até {formatBrazilDate(subscriptionEnd ?? "")}, tudo do {subscriptionTier} continua liberado; depois, sua conta passa para o plano grátis.
                </span>
                {!inStoreApp && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0 bg-background"
                    disabled={loading === "resume"}
                    onClick={() => undo("resume", "Pronto! Sua assinatura continua.")}
                  >
                    {loading === "resume" ? "Reativando..." : "Manter minha assinatura"}
                  </Button>
                )}
              </div>
            ) : pendingTier ? (
              <div role="note" className="mt-4 flex flex-col gap-3 rounded-xl border border-primary/25 bg-primary/5 p-4 text-sm text-foreground sm:flex-row sm:items-center sm:justify-between">
                <span>A partir de {formatDay(pendingFrom)}, seu plano passa a ser {pendingTier}.</span>
                {!inStoreApp && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="shrink-0 bg-background"
                    disabled={loading === "keep_current"}
                    onClick={() => undo("keep_current", `Pronto! Você continua no ${subscriptionTier}.`)}
                  >
                    {loading === "keep_current" ? "Salvando..." : `Continuar no ${subscriptionTier}`}
                  </Button>
                )}
              </div>
            ) : null}

            {extraSubscriptions > 0 && !inStoreApp && (
              <div role="alert" className="mt-4 flex gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-foreground">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                <span>
                  Você tem mais de uma assinatura ativa e está sendo cobrado em dobro. Cancele a que sobrou em "Gerenciar
                  pagamento" ou fale com o suporte para receber a diferença de volta.
                </span>
              </div>
            )}

            {!inStoreApp && (
              <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
                Cartão, faturas e recibos ficam em "Gerenciar pagamento".
              </p>
            )}
          </section>
        )}

        {/* Planos */}
        <ul className="mt-10 grid gap-4 md:grid-cols-3 md:gap-5">
          {plans.map((plan) => {
            const includedByCompany = fromCompany && tierRank(plan.name) <= tierRank(subscriptionTier);
            const isCurrent = subscribed && !fromCompany && subscriptionTier === plan.name;
            const isScheduled = !fromCompany && pendingTier === plan.name;
            // Quem já paga troca de plano na mesma assinatura (nunca um
            // segundo checkout, que cobraria as duas).
            const switchesPlan = subscribed && !fromCompany && !isCurrent;
            const highlight = isCurrent || includedByCompany;
            // Só o que muda de um plano para outro fica em destaque; o resto vem depois, mais leve.
            const own = plan.features.filter((f) => !PAID_EXTRAS.includes(f));
            const common = plan.features.filter((f) => PAID_EXTRAS.includes(f));

            let action: React.ReactNode = null;
            if (inStoreApp) {
              // Sem venda no app: só mostra qual é o plano da pessoa.
              if (isCurrent || includedByCompany || isScheduled) {
                action = (
                  <div className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-muted text-sm font-medium text-foreground">
                    <Check className="h-4 w-4" aria-hidden="true" />
                    {includedByCompany ? 'Incluído no plano da empresa' : isScheduled ? `Começa em ${formatDay(pendingFrom)}` : 'Plano Atual'}
                  </div>
                );
              }
            } else {
              const label = loading === plan.id
                ? null
                : includedByCompany
                  ? "Incluído no plano da empresa"
                  : isCurrent
                    ? "Plano Atual"
                    : isScheduled
                      ? `Começa em ${formatDay(pendingFrom)}`
                      : switchesPlan
                        ? `Mudar para ${plan.name}`
                        : "Assinar Agora";
              action = (
                <Button
                  onClick={() => (switchesPlan ? openChange(plan.name) : handleSubscribe(plan))}
                  disabled={loading === plan.id || includedByCompany || isCurrent || isScheduled || (switchesPlan && paymentIssue)}
                  className="h-11 w-full text-base font-semibold"
                  variant={isCurrent || includedByCompany || isScheduled ? "secondary" : plan.popular ? "default" : "outline"}
                >
                  {label === null ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Processando...
                    </span>
                  ) : isCurrent ? (
                    <span className="flex items-center gap-2">
                      <Check className="h-4 w-4" aria-hidden="true" />
                      {label}
                    </span>
                  ) : (
                    label
                  )}
                </Button>
              );
            }

            return (
              <li
                key={plan.id}
                className={`relative flex flex-col rounded-2xl border bg-card p-6 shadow-sm ${
                  highlight
                    ? 'border-primary ring-1 ring-primary'
                    : plan.popular
                      ? 'border-primary/50'
                      : 'border-border'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold text-foreground">{plan.name}</h2>
                  {highlight ? (
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                      {includedByCompany ? 'Da empresa' : 'Seu plano'}
                    </span>
                  ) : plan.popular ? (
                    <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                      Mais escolhido
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">Atendimento: {plan.consultation}</p>

                {!inStoreApp && (
                  <p className="mt-5 flex items-baseline gap-1">
                    <span className="text-4xl font-semibold tracking-tight tabular-nums text-foreground">{plan.price}</span>
                    <span className="text-sm text-muted-foreground">{plan.period}</span>
                  </p>
                )}

                {action && <div className="mt-5">{action}</div>}

                <div className="mt-6 border-t border-border pt-5">
                  <ul className="space-y-3">
                    {own.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5 text-sm font-medium text-foreground">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        <span>{feature}</span>
                      </li>
                    ))}
                    {common.map((feature) => (
                      <li key={feature} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/70" aria-hidden="true" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
        </ul>

        {/* Avulsos */}
        <section aria-labelledby="avulsos" className="mt-10 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
          <div className="sm:flex sm:items-start sm:justify-between sm:gap-8">
            <div className="max-w-md">
              <h2 id="avulsos" className="text-base font-semibold text-foreground">Atendimentos avulsos</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Precisa de mais um atendimento no mês, ou não quer assinar? Compre só o que usar, cobrado na hora no cartão.
              </p>
              <p className="mt-3 text-xs text-muted-foreground">
                Para comprar, toque em SOS ou em Agendar consulta quando o seu plano não tiver mais o atendimento do mês.
              </p>
            </div>
            <table className="mt-5 w-full text-sm sm:mt-0 sm:max-w-sm">
              <thead>
                <tr className="text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  <th className="pb-2 font-medium"><span className="sr-only">Atendimento</span></th>
                  <th className="pb-2 text-right font-medium">Sem plano</th>
                  <th className="pb-2 text-right font-medium">Com plano</th>
                </tr>
              </thead>
              <tbody>
                {(['sos', 'appointment'] as const).map((kind) => (
                  <tr key={kind} className="border-t border-border">
                    <td className="py-3 text-foreground">{EXTRA_NAMES[kind]}</td>
                    <td className="py-3 text-right tabular-nums text-muted-foreground">{formatCents(EXTRA_PRICES_CENTS.free[kind])}</td>
                    <td className="py-3 text-right font-semibold tabular-nums text-primary">{formatCents(EXTRA_PRICES_CENTS.plan[kind])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Rodapé */}
        <footer className="mt-10 flex flex-col items-center gap-3 text-center text-sm text-muted-foreground">
          {!inStoreApp && (
            <p className="flex items-center gap-1.5">
              <Lock className="h-4 w-4" aria-hidden="true" />
              Pagamento seguro pelo Stripe. O Veliv não guarda os dados do seu cartão.
            </p>
          )}
          {!fromCompany && (
            <p>
              Sua empresa oferece o Veliv?{' '}
              <button type="button" className="font-medium text-primary underline-offset-2 hover:underline" onClick={() => navigate('/beneficio-empresa')}>
                Usar o código da empresa
              </button>
            </p>
          )}
          <Button onClick={() => checkSubscription({ force: true })} variant="ghost" size="sm" className="gap-1.5 text-muted-foreground">
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Atualizar Status da Assinatura
          </Button>
        </footer>
      </div>

      {/* Cancel Confirmation Modal */}
      <Dialog open={showCancelModal} onOpenChange={setShowCancelModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-destructive" />
              Cancelar Assinatura
            </DialogTitle>
            <DialogDescription>
              {refundPreview || cancelPreview?.mode === "immediate"
                ? "O plano acaba agora e você perde o acesso aos benefícios dele."
                : cancelPreview?.accessUntil
                  ? `Seu plano continua até ${formatDay(cancelPreview.accessUntil)} e não será renovado. Até lá, você pode voltar atrás.`
                  : "Seu plano continua até o fim do período já pago e não será renovado."}
            </DialogDescription>
          </DialogHeader>
          {cancelPreview && cancelPreview.futureAppointments > 0 && (
            <div role="alert" data-testid="cancel-appointments-warning" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
              {cancelPreview.mode === "immediate"
                ? cancelPreview.futureAppointments === 1
                  ? "Sua consulta agendada também será cancelada, e o psicólogo será avisado."
                  : `Suas ${cancelPreview.futureAppointments} consultas agendadas também serão canceladas, e o psicólogo será avisado.`
                : cancelPreview.futureAppointments === 1
                  ? "Sua consulta marcada para depois do fim do plano será cancelada quando ele terminar, e o psicólogo será avisado."
                  : `Suas ${cancelPreview.futureAppointments} consultas marcadas para depois do fim do plano serão canceladas quando ele terminar, e o psicólogo será avisado.`}
            </div>
          )}
          {refundPreview && (
            <div role="note" className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
              Você está no prazo de 7 dias da primeira assinatura (direito de arrependimento). Ao cancelar,
              devolvemos {formatBRL(refundPreview.amount)} no seu cartão.
            </div>
          )}
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setShowCancelModal(false)}
              className="flex-1"
              disabled={loading === "cancel"}
            >
              Manter Assinatura
            </Button>
            <Button
              variant="destructive"
              onClick={handleCancelSubscription}
              className="flex-1"
              disabled={loading === "cancel"}
            >
              {loading === "cancel" ? "Cancelando..." : "Confirmar Cancelamento"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Troca de plano */}
      <Dialog open={changeTarget !== null} onOpenChange={(open) => !open && loading !== "change" && setChangeTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mudar para o {changeTarget}</DialogTitle>
            <DialogDescription>
              {!changePreview
                ? "Calculando..."
                : changePreview.direction === "upgrade"
                  ? `O ${changeTarget} vale a partir de agora. Hoje cobramos ${formatBRL(changePreview.amount_due ?? 0)}, só a diferença proporcional até a sua renovação em ${formatDay(changePreview.renews_on ?? null)}. Depois, ${plans.find((p) => p.name === changeTarget)?.price}/mês.`
                  : `Você continua no ${subscriptionTier} até ${formatDay(changePreview.effective_on ?? null)}, o período que já pagou. Depois, passa para o ${changeTarget} por ${plans.find((p) => p.name === changeTarget)?.price}/mês. Nada é cobrado agora.`}
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Button variant="outline" className="flex-1" onClick={() => setChangeTarget(null)} disabled={loading === "change"}>
              Voltar
            </Button>
            <Button className="flex-1" onClick={confirmChange} disabled={!changePreview || loading === "change"}>
              {loading === "change" ? "Mudando..." : "Confirmar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SubscriptionPlans;