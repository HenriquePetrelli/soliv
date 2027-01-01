import { LinesSkeleton } from '@/components/skeletons/Skeletons';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, BadgeCheck, FileText, Info } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import Logo from '@/components/Logo';
import PageTitle from '@/components/PageTitle';
import { supabase } from '@/integrations/supabase/client';
import { PsychologistService } from '@/services/psychologist.service';
import { canSendCrp, crpInputError, crpNoticeFor, fetchMyCrpState, type MyCrpState } from '@/lib/crpResubmit';
import { clearLoginState } from '@/lib/loginState';
import { sameCrp } from '@/lib/crpVerification';

/**
 * Reenvio e troca do CRP pelo psicólogo.
 *
 * - standalone (/psicologo/reenviar-crp): cadastro recusado como corrigível,
 *   fora do painel. Depois de reenviar, sai da conta até a nova análise.
 * - no painel (/psicologo/crp): CRP pendente (suspenso, aviso de 7 dias) ou
 *   mudança de região. Com número novo, fica sem SOS e pedidos novos até o
 *   admin conferir; as consultas já marcadas seguem por 3 dias úteis.
 */
const PsychologistCrp = ({ standalone = false }: { standalone?: boolean }) => {
  const navigate = useNavigate();
  const [state, setState] = useState<MyCrpState | null>(null);
  const [loading, setLoading] = useState(true);
  const [crp, setCrp] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const s = await fetchMyCrpState();
    setState(s);
    setCrp((current) => current || s?.crp_number || '');
    setLoading(false);
  }, []);

  useEffect(() => {
    document.title = 'CRP | Veliv';
    void supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        navigate('/', { replace: true });
        return;
      }
      void load();
    });
  }, [navigate, load]);

  const notice = crpNoticeFor(state);
  const allowed = canSendCrp(state);
  const isSwap = !!state && state.approval_status === 'approved' && !!crp.trim() && !sameCrp(crp, state.crp_number);

  const handleSubmit = async () => {
    const crpError = crpInputError(crp);
    if (crpError) return setError(crpError);
    if (!file) return setError('Escolha o documento do CRP (PDF, JPG ou PNG de até 5 MB).');
    setError(null);
    setSending(true);
    const result = await PsychologistService.resubmitCrp(crp, file);
    setSending(false);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    clearLoginState();
    if (result.kind === 'reenvio_cadastro') {
      setDone('Seu cadastro voltou para análise. Você recebe um e-mail quando conferirmos o CRP no CFP.');
      if (standalone) await supabase.auth.signOut({ scope: 'local' });
    } else if (result.kind === 'troca') {
      setDone('Recebemos o novo CRP. Enquanto conferimos, você não recebe SOS nem pedidos novos; as consultas já marcadas seguem por 3 dias úteis.');
    } else {
      setDone('Recebemos o CRP. Vamos conferir no CFP e avisamos no app.');
    }
    toast.success('CRP enviado');
    setFile(null);
    if (!standalone) void load();
  };

  const toneClass =
    notice?.tone === 'danger'
      ? 'border-destructive/30 bg-destructive/10'
      : notice?.tone === 'warning'
        ? 'border-warning/30 bg-warning/10'
        : 'border-primary/20 bg-primary/5';

  const body = (
    <Card>
      <CardHeader>
        <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <FileText className="h-5 w-5" aria-hidden="true" />
        </div>
        <CardTitle>{standalone ? 'Reenviar CRP' : 'Meu CRP'}</CardTitle>
        <CardDescription>
          {state?.approval_status === 'approved'
            ? 'Mudou de região ou regularizou o CRP? Envie o número e o documento: conferimos no CFP.'
            : 'Envie o número do CRP e o documento para uma nova análise.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {loading && <LinesSkeleton lines={4} />}

        {!loading && !state && (
          <p className="text-muted-foreground">Não encontramos um cadastro de psicólogo nesta conta.</p>
        )}

        {!loading && state && (
          <>
            {notice && (
              <div className={`flex gap-2 rounded-md border p-3 ${toneClass}`} role="status">
                {notice.tone === 'info' ? (
                  <Info className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                )}
                <div className="space-y-1">
                  <p className="font-medium">{notice.title}</p>
                  <p>{notice.body}</p>
                  {state.approval_status === 'rejected' && state.rejection_reason && (
                    <p className="text-muted-foreground">Motivo: {state.rejection_reason}</p>
                  )}
                </div>
              </div>
            )}

            {!notice && state.approval_status === 'approved' && (
              <div className="flex gap-2 rounded-md border border-success/30 bg-success/10 p-3">
                <BadgeCheck className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <p>
                  CRP <strong>{state.crp_number}</strong> conferido no CFP
                  {state.crp_verified_at ? ` em ${new Date(state.crp_verified_at).toLocaleDateString('pt-BR')}` : ''}.
                </p>
              </div>
            )}

            {done ? (
              <div className="space-y-3">
                <p>{done}</p>
                <Button className="w-full" onClick={() => navigate(standalone ? '/' : '/psychologist-dashboard', { replace: true })}>
                  {standalone ? 'Voltar ao início' : 'Voltar ao painel'}
                </Button>
              </div>
            ) : allowed ? (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="crp-number">Número do CRP (com a região)</Label>
                  <Input
                    id="crp-number"
                    value={crp}
                    onChange={(e) => setCrp(e.target.value)}
                    placeholder="08/09958"
                    inputMode="numeric"
                    maxLength={30}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="crp-document">Documento do CRP</Label>
                  <Input
                    id="crp-document"
                    type="file"
                    accept="application/pdf,image/jpeg,image/png"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </div>
                {isSwap && (
                  <p className="rounded-md border border-warning/30 bg-warning/10 p-3">
                    Número novo: enquanto conferimos, você <strong>não recebe SOS nem pedidos novos</strong>. As consultas já
                    marcadas seguem por 3 dias úteis; se o CRP não for conferido até lá, elas são canceladas e os pacientes,
                    avisados.
                  </p>
                )}
                {error && <p className="text-destructive" role="alert">{error}</p>}
                <Button className="w-full" onClick={handleSubmit} disabled={sending}>
                  {sending ? 'Enviando…' : isSwap ? 'Enviar novo CRP' : 'Enviar CRP'}
                </Button>
              </div>
            ) : (
              standalone && (
                <Button className="w-full" variant="outline" onClick={() => void supabase.auth.signOut().then(() => navigate('/', { replace: true }))}>
                  Sair
                </Button>
              )
            )}
          </>
        )}
      </CardContent>
    </Card>
  );

  if (standalone) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
        <div className="w-full max-w-md space-y-8">
          <Logo className="mb-12" />
          {body}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-xl space-y-4 md:max-w-none">
      <PageTitle title="Meu CRP" description="Situação no CFP, reenvio e mudança de região." />
      {body}
    </div>
  );
};

export default PsychologistCrp;
