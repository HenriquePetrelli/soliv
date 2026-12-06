import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { getFunctionErrorMessage } from '@/utils/errorMessage';
import { accountRow, connectStatus, type ConnectStatus } from '../../../supabase/functions/_shared/connect';
import { Landmark, Loader2, ExternalLink } from 'lucide-react';

/**
 * Conta de recebimento no Stripe (Stripe Connect). O psicólogo completa o
 * cadastro numa página do Stripe; nome, CPF, e-mail, telefone e cidade vão
 * pré-preenchidos com o que o Veliv já tem.
 */

const COPY: Record<ConnectStatus, { badge: string; variant: 'default' | 'secondary' | 'outline' | 'destructive'; text: string; button: string | null }> = {
  not_started: {
    badge: 'Não configurado',
    variant: 'outline',
    text: 'Cadastre a conta bancária onde você vai receber os repasses. Seus dados do Veliv já vão preenchidos; falta só o banco e a confirmação.',
    button: 'Configurar recebimentos',
  },
  incomplete: {
    badge: 'Cadastro incompleto',
    variant: 'secondary',
    text: 'Faltam algumas informações no seu cadastro de recebimento. Sem elas, os repasses ficam parados.',
    button: 'Continuar cadastro',
  },
  pending_verification: {
    badge: 'Em verificação',
    variant: 'secondary',
    text: 'Cadastro enviado. O Stripe está verificando seus dados, o que costuma levar poucos minutos e às vezes até 2 dias úteis.',
    button: null,
  },
  active: {
    badge: 'Ativo',
    variant: 'default',
    text: 'Tudo certo para receber os repasses na conta bancária cadastrada.',
    button: null,
  },
  restricted: {
    badge: 'Conta restrita',
    variant: 'destructive',
    text: 'O Stripe restringiu sua conta de recebimento. Abra o painel para ver o motivo ou fale com o suporte do Veliv.',
    button: null,
  },
};

/** Stripe fora do app: em iframe (prévia) abre outra aba; no app, troca de página. */
const goToStripe = (url: string) => {
  if (window.self !== window.top) window.open(url, '_blank');
  else window.location.assign(url);
};

const StripePayoutSetupCard = ({ psychologistId }: { psychologistId: string }) => {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = useState<ConnectStatus | null>(null);
  const [busy, setBusy] = useState<'onboard' | 'dashboard' | null>(null);
  const handledReturn = useRef(false);

  const call = useCallback(async (action: 'status' | 'onboard' | 'dashboard') => {
    const { data, error } = await supabase.functions.invoke('psychologist-stripe-connect', { body: { action } });
    if (error) throw error;
    return data as { status?: ConnectStatus; url?: string };
  }, []);

  const open = useCallback(async (action: 'onboard' | 'dashboard') => {
    setBusy(action);
    try {
      const data = await call(action);
      if (data.url) goToStripe(data.url);
    } catch (error) {
      toast({
        title: 'Não foi possível abrir o Stripe',
        description: await getFunctionErrorMessage(error, 'Tente de novo em instantes.'),
        variant: 'destructive',
      });
    } finally {
      setBusy(null);
    }
  }, [call, toast]);

  useEffect(() => {
    let cancelled = false;
    const back = searchParams.get('stripe');
    (async () => {
      // Primeiro o que está no banco (rápido); depois, se precisar, a situação
      // atual no Stripe (na volta do cadastro ou enquanto não está ativa).
      const { data: row } = await supabase
        .from('psychologist_stripe_accounts')
        .select('stripe_account_id, details_submitted, charges_enabled, payouts_enabled, requirements_due, disabled_reason')
        .eq('psychologist_id', psychologistId)
        .maybeSingle();
      const local = row ? connectStatus(accountRow({
        id: row.stripe_account_id,
        details_submitted: row.details_submitted,
        charges_enabled: row.charges_enabled,
        payouts_enabled: row.payouts_enabled,
        requirements: { currently_due: row.requirements_due, disabled_reason: row.disabled_reason },
      })) : 'not_started';
      if (cancelled) return;
      setStatus(local);

      if (back && !handledReturn.current) {
        handledReturn.current = true;
        setSearchParams((params) => {
          params.delete('stripe');
          return params;
        }, { replace: true });
        // Link do cadastro expirou ou foi reaberto: gera outro e volta ao Stripe.
        if (back === 'refresh') {
          void open('onboard');
          return;
        }
      }
      if (local === 'active' && back !== 'return') return;
      if (local === 'not_started') return;
      try {
        const fresh = await call('status');
        if (!cancelled && fresh.status) setStatus(fresh.status);
      } catch {
        // Fica a situação do banco.
      }
    })();
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- carrega uma vez por psicólogo
  }, [psychologistId]);

  const copy = status ? COPY[status] : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            <Landmark className="w-4 h-4" /> Conta para recebimento
          </span>
          {copy && <Badge variant={copy.variant}>{copy.badge}</Badge>}
        </CardTitle>
        <CardDescription>Cadastro feito com segurança no Stripe, nosso parceiro de pagamentos.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!copy ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" /> Carregando…
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{copy.text}</p>
            <div className="flex flex-col sm:flex-row gap-2">
              {copy.button && (
                <Button onClick={() => open('onboard')} disabled={busy !== null}>
                  {busy === 'onboard' && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  {copy.button}
                </Button>
              )}
              {(status === 'pending_verification' || status === 'active' || status === 'restricted') && (
                <Button variant="outline" onClick={() => open('dashboard')} disabled={busy !== null}>
                  {busy === 'dashboard' ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <ExternalLink className="w-4 h-4 mr-2" />
                  )}
                  Ver painel de recebimentos
                </Button>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default StripePayoutSetupCard;
