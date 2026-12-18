import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Progress } from '@/components/ui/progress';
import { AlertTriangle, ClipboardPaste, ExternalLink, Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import type { PsychologistData } from '@/hooks/usePsychologistManagement';
import { CFP_ORIGIN, CFP_WINDOW_NAME, isCfpReadyMessage, type CfpCapture, type CfpRow } from '@/lib/crpVerification';
import {
  batchItemCapture,
  batchItemIsFor,
  buildCfpBatchUrl,
  CRP_BATCH_REVIEW_LABEL,
  decideCrpBatchItem,
  parseCfpBatchMessage,
  planCrpBatch,
  type CfpBatchItem,
  type CrpBatchReview,
} from '@/lib/crpBatch';
import { CfpBookmarkletInstall } from './CfpBookmarkletInstall';

type Result = { id: string; result: { success: true; data: PsychologistData } | { success: false; error: string } };

interface CrpBatchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Fila fixada quando o lote foi aberto (crpBatchQueue). */
  queue: PsychologistData[];
  /** Lista atual do painel: mostra o que o admin já resolveu na análise. */
  current: PsychologistData[];
  verifyCrp: (psychologistId: string, row: CfpRow | null, notes?: string) => Promise<Result['result']>;
  approve: (psychologistId: string) => Promise<{ success: boolean }>;
  /** Abrir a análise de um item (janela de verificação de um CRP, com o resultado do lote). */
  onReview: (psychologist: PsychologistData, capture: CfpCapture | null) => void;
  /** Lote terminou de gravar (o painel recarrega a lista). */
  onFinished: () => void;
}

type Status =
  | { state: 'aguardando' }
  | { state: 'gravando' }
  | { state: 'verificado' }
  | { state: 'aprovado' }
  | { state: 'falhou'; message: string }
  | { state: 'revisar'; reason: CrpBatchReview; item: CfpBatchItem | null };

export const CrpBatchDialog = ({ open, onOpenChange, queue, current, verifyCrp, approve, onReview, onFinished }: CrpBatchDialogProps) => {
  const plan = useMemo(() => planCrpBatch(queue), [queue]);
  const [autoApprove, setAutoApprove] = useState(true);
  const [started, setStarted] = useState<Date | null>(null);
  const [finished, setFinished] = useState(false);
  const [oldBookmarklet, setOldBookmarklet] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState('');
  const [status, setStatus] = useState<Record<string, Status>>(() =>
    Object.fromEntries(plan.invalid.map((p) => [p.id, { state: 'revisar', reason: 'crp_invalido', item: null } as Status])),
  );

  // Os resultados chegam um a um (e todos de novo no fim): fila em série e cada CRP uma vez só.
  const chain = useRef<Promise<void>>(Promise.resolve());
  const handled = useRef(new Set<string>());
  const autoApproveRef = useRef(autoApprove);
  autoApproveRef.current = autoApprove;

  const handleItem = async (item: CfpBatchItem) => {
    const targets = plan.included.filter((p) => batchItemIsFor(item, p) && !handled.current.has(p.id));
    for (const p of targets) {
      handled.current.add(p.id);
      const decision = decideCrpBatchItem(p, item);
      if (decision.kind === 'review') {
        setStatus((s) => ({ ...s, [p.id]: { state: 'revisar', reason: decision.reason, item } }));
        continue;
      }
      setStatus((s) => ({ ...s, [p.id]: { state: 'gravando' } }));
      const saved = await verifyCrp(p.id, decision.row, `Verificação em lote no CFP${item.query ? `: "${item.query}"` : ''}`);
      if ('error' in saved) {
        setStatus((s) => ({ ...s, [p.id]: { state: 'falhou', message: saved.error } }));
        continue;
      }
      if (p.approval_status === 'pending' && autoApproveRef.current) {
        const approved = await approve(p.id);
        setStatus((s) => ({ ...s, [p.id]: { state: approved.success ? 'aprovado' : 'verificado' } }));
      } else {
        setStatus((s) => ({ ...s, [p.id]: { state: 'verificado' } }));
      }
    }
  };

  const enqueue = (items: CfpBatchItem[], done: boolean, stopped = false) => {
    chain.current = chain.current
      .then(async () => {
        for (const item of items) await handleItem(item);
      })
      .then(() => {
        if (!done) return;
        setFinished(true);
        onFinished();
        const missing = plan.included.filter((p) => !handled.current.has(p.id)).length;
        if (stopped || missing) toast.info(`Lote parado. ${missing} CRP(s) ficaram sem busca; rode o lote de novo para eles.`);
        else toast.success('Lote concluído');
      });
  };

  // Escuta enquanto o componente existe (o painel o esconde durante a análise de um item, sem desmontar).
  useEffect(() => {
    if (!started) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== CFP_ORIGIN) return;
      if (isCfpReadyMessage(event.data)) {
        setOldBookmarklet(true);
        return;
      }
      const message = parseCfpBatchMessage(event.data);
      if (!message) return;
      if (message.type === 'item') enqueue([message.item], false);
      if (message.type === 'done') enqueue(message.items, true, message.stopped);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- enqueue lê refs; só religa quando o lote começa
  }, [started]);

  const start = () => {
    if (plan.crps.length === 0) return;
    const win = window.open(buildCfpBatchUrl(plan.crps), CFP_WINDOW_NAME);
    if (!win) {
      toast.error('O navegador bloqueou a aba do CFP. Permita pop-ups para o painel e tente de novo.');
      return;
    }
    setStarted((s) => s ?? new Date());
    toast.info('Na aba do CFP, clique no atalho "Veliv: ler CFP" para começar o lote');
  };

  const handlePaste = () => {
    const message = parseCfpBatchMessage(pasted);
    if (!message || message.type !== 'done') {
      toast.error('Não reconheci o texto colado. Use o botão Copiar que o atalho mostra no fim do lote.');
      return;
    }
    setStarted((s) => s ?? new Date());
    enqueue(message.items, true, message.stopped);
    setPasteOpen(false);
    setPasted('');
  };

  // O admin já resolveu o item na análise? (consulta gravada depois do início do lote)
  const resolvedNow = (id: string) => {
    const p = current.find((c) => c.id === id);
    return !!(started && p?.crp_verified_at && new Date(p.crp_verified_at).getTime() >= started.getTime());
  };

  const rows = [...plan.included, ...plan.invalid];
  const counts = rows.reduce(
    (acc, p) => {
      const s = status[p.id]?.state ?? 'aguardando';
      if (s === 'revisar' && resolvedNow(p.id)) acc.resolvido += 1;
      else acc[s] += 1;
      return acc;
    },
    { aguardando: 0, gravando: 0, verificado: 0, aprovado: 0, falhou: 0, revisar: 0, resolvido: 0 } as Record<Status['state'] | 'resolvido', number>,
  );
  const processed = plan.included.filter((p) => handled.current.has(p.id)).length;
  const pendingCount = plan.included.filter((p) => p.approval_status === 'pending').length;

  const badgeFor = (p: PsychologistData) => {
    const s = status[p.id] ?? { state: 'aguardando' };
    if (s.state === 'revisar' && resolvedNow(p.id)) return <Badge variant="outline">Analisado</Badge>;
    switch (s.state) {
      case 'aguardando':
        return <Badge variant="outline">Aguardando</Badge>;
      case 'gravando':
        return (
          <Badge variant="secondary">
            <Loader2 className="h-3 w-3 mr-1 animate-spin" />
            Gravando
          </Badge>
        );
      case 'verificado':
        return <Badge className="bg-success text-success-foreground hover:bg-success">ATIVO · conferido</Badge>;
      case 'aprovado':
        return <Badge className="bg-success text-success-foreground hover:bg-success">ATIVO · aprovado</Badge>;
      case 'falhou':
        return <Badge variant="destructive">Não gravou</Badge>;
      case 'revisar':
        return <Badge className="bg-warning text-warning-foreground hover:bg-warning">Analisar</Badge>;
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Verificar todos no CFP</DialogTitle>
          <DialogDescription>
            {plan.crps.length} CRP(s) para buscar
            {pendingCount ? ` · ${pendingCount} cadastro(s) novo(s)` : ''}
            {plan.invalid.length ? ` · ${plan.invalid.length} sem CRP legível` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          {plan.left.length > 0 && (
            <div className="flex gap-2 rounded-md border border-warning/30 bg-warning/10 p-3">
              <AlertTriangle className="h-4 w-4 shrink-0 text-warning mt-0.5" />
              <p>
                O lote vai até {plan.crps.length} CRPs. {plan.left.length} ficam para o próximo lote.
              </p>
            </div>
          )}

          {!started && (
            <>
              <ol className="list-decimal pl-5 space-y-1 text-muted-foreground">
                <li>Clique em Abrir CFP e começar: o CFP abre numa aba nova.</li>
                <li>
                  Na aba do CFP, clique uma vez no atalho <strong>Veliv: ler CFP</strong>. Ele busca cada CRP sozinho, com uma
                  pausa de alguns segundos entre as buscas. Deixe a aba aberta até ele terminar (dá para usar outra aba).
                </li>
                <li>Os resultados voltam para cá enquanto ele busca.</li>
              </ol>
              <div className="rounded-md border p-3 space-y-1">
                <p className="font-medium">O que acontece sozinho</p>
                <p className="text-muted-foreground">
                  CRP <strong>ATIVO</strong> no CFP, com o mesmo número e o mesmo nome do cadastro: a conferência é gravada (isso
                  libera ou renova o acesso). O resto vai para <strong>Analisar</strong>: nada é recusado nem suspenso sem você
                  olhar.
                </p>
                {pendingCount > 0 && (
                  <label className="flex items-start gap-2 pt-2 cursor-pointer">
                    <Checkbox checked={autoApprove} onCheckedChange={(v) => setAutoApprove(v === true)} className="mt-0.5" />
                    <span>Aprovar também os cadastros novos com CRP ATIVO e nome igual.</span>
                  </label>
                )}
              </div>
            </>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <Button onClick={start} className="flex-1" disabled={plan.crps.length === 0 || finished}>
              <ExternalLink className="h-4 w-4 mr-2" />
              {started ? 'Abrir o CFP de novo' : 'Abrir CFP e começar'}
            </Button>
            <Button variant="outline" onClick={() => setPasteOpen((v) => !v)} className="flex-1" disabled={finished}>
              <ClipboardPaste className="h-4 w-4 mr-2" />
              Colar resultado
            </Button>
          </div>

          {pasteOpen && (
            <div className="space-y-2">
              <Textarea
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder="Cole aqui o que o atalho copiou no fim do lote"
                rows={3}
              />
              <Button size="sm" onClick={handlePaste} disabled={!pasted.trim()}>
                Ler resultado colado
              </Button>
            </div>
          )}

          {oldBookmarklet && (
            <div className="flex gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3">
              <AlertTriangle className="h-4 w-4 shrink-0 text-destructive mt-0.5" />
              <p>O atalho instalado é a versão antiga, que não faz o lote. Apague-o, arraste o novo (abaixo) e rode de novo.</p>
            </div>
          )}

          {started && (
            <div className="space-y-2">
              <Progress value={plan.included.length ? (processed / plan.included.length) * 100 : 100} className="h-2" />
              <p className="text-muted-foreground">
                {processed} de {plan.included.length} com resultado · {counts.verificado + counts.aprovado} ATIVO gravado(s)
                {counts.aprovado ? ` (${counts.aprovado} aprovado(s))` : ''} · {counts.revisar} para analisar
                {counts.falhou ? ` · ${counts.falhou} não gravado(s)` : ''}
                {!finished && processed < plan.included.length ? ' · aguardando o CFP…' : ''}
              </p>
            </div>
          )}

          <ul className="divide-y rounded-md border">
            {rows.map((p) => {
              const s = status[p.id];
              const review = s?.state === 'revisar' && !resolvedNow(p.id) ? s : null;
              return (
                <li key={p.id} className="flex items-center gap-3 p-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium truncate">{p.full_name}</p>
                    <p className="text-xs text-muted-foreground">
                      CRP {p.crp_number}
                      {p.approval_status === 'pending' ? ' · cadastro novo' : ''}
                      {review ? ` · ${CRP_BATCH_REVIEW_LABEL[review.reason]}` : ''}
                      {review?.item?.error ? ` (${review.item.error})` : ''}
                      {s?.state === 'falhou' ? ` · ${s.message}` : ''}
                    </p>
                  </div>
                  {badgeFor(p)}
                  {(review || s?.state === 'falhou') && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onReview(p, review?.item && !review.item.error ? batchItemCapture(review.item) : null)}
                    >
                      <Search className="h-4 w-4 mr-1" />
                      Analisar
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>

          <CfpBookmarkletInstall />
        </div>
      </DialogContent>
    </Dialog>
  );
};
