import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { AlertTriangle, BadgeCheck, Hand, Bookmark, ClipboardPaste, ExternalLink, Loader2, SearchX, SkipForward, Square } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { Checkbox } from '@/components/ui/checkbox';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import type { PsychologistData } from '@/hooks/usePsychologistManagement';
import {
  buildCfpBookmarkletHref,
  buildCfpFillRequest,
  buildCfpSearchUrl,
  CFP_ORIGIN,
  CFP_WINDOW_NAME,
  CRP_MANUAL_MIN_NOTES,
  isCfpActive,
  isCfpReadyMessage,
  matchCfpRows,
  parseCfpCapture,
  parseCrp,
  type CfpCapture,
  type CfpRow,
} from '@/lib/crpVerification';
import { CrpStatusBadge } from './CrpStatusBadge';

interface CrpVerificationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  psychologist: PsychologistData;
  verifyCrp: (
    psychologistId: string,
    row: CfpRow | null,
    notes?: string,
  ) => Promise<{ success: true; data: PsychologistData } | { success: false; error: string }>;
  confirmCrpManually: (
    psychologistId: string,
    notes: string,
  ) => Promise<{ success: true; data: PsychologistData } | { success: false; error: string }>;
  onVerified: (updated: PsychologistData) => void;
  /** Verificação de rotina: posição na fila e como pular ou encerrar. */
  routine?: { position: number; total: number; onSkip: () => void; onStop: () => void };
}

const rowKey = (row: CfpRow) => `${row.regiao}|${row.registro}|${row.nome}`;

const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

/** Linha do CFP em destaque, com a situação. */
const CfpRowCard = ({ row, selected, onSelect }: { row: CfpRow; selected?: boolean; onSelect?: () => void }) => (
  <button
    type="button"
    onClick={onSelect}
    disabled={!onSelect}
    className={`w-full text-left rounded-md border p-3 text-sm transition-colors ${
      selected ? 'border-primary bg-primary/5' : 'bg-muted/20'
    } ${onSelect ? 'hover:bg-muted/40 cursor-pointer' : 'cursor-default'}`}
  >
    <div className="flex items-start justify-between gap-2">
      <span className="font-medium">{row.nome}</span>
      <Badge
        className={isCfpActive(row.situacao) ? 'bg-success text-success-foreground hover:bg-success' : ''}
        variant={isCfpActive(row.situacao) ? 'default' : 'destructive'}
      >
        {row.situacao || 'Sem situação'}
      </Badge>
    </div>
    <p className="text-muted-foreground mt-1">
      {row.regiao} · Nº {row.registro}
      {row.inscricao ? ` · inscrição ${row.inscricao}` : ''}
    </p>
  </button>
);

export const CrpVerificationDialog = ({ open, onOpenChange, psychologist, verifyCrp, confirmCrpManually, onVerified, routine }: CrpVerificationDialogProps) => {
  const [capture, setCapture] = useState<CfpCapture | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasted, setPasted] = useState('');
  const [chosen, setChosen] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualNotes, setManualNotes] = useState('');
  const [manualChecked, setManualChecked] = useState(false);
  const [manualConfirmOpen, setManualConfirmOpen] = useState(false);
  const bookmarkletRef = useRef<HTMLAnchorElement>(null);

  const crp = parseCrp(psychologist.crp_number);
  const bookmarkletHref = useMemo(() => buildCfpBookmarkletHref(window.location.origin), []);

  // O React avisa sobre href "javascript:"; o atalho precisa ser um, então vai direto no DOM.
  useEffect(() => {
    bookmarkletRef.current?.setAttribute('href', bookmarkletHref);
  });

  // Limpa ao fechar e ao passar para o próximo psicólogo da rotina.
  useEffect(() => {
    setCapture(null);
    setPasted('');
    setPasteOpen(false);
    setChosen(null);
    setManualOpen(false);
    setManualNotes('');
    setManualChecked(false);
    setManualConfirmOpen(false);
  }, [open, psychologist.id]);

  // Resultado enviado pelo atalho, da janela do CFP aberta pelo botão abaixo.
  useEffect(() => {
    if (!open) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== CFP_ORIGIN) return;
      // O atalho rodou na busca do CFP: manda região e número para ele preencher.
      if (isCfpReadyMessage(event.data)) {
        const request = buildCfpFillRequest(psychologist.crp_number);
        const target = event.source as Window | null;
        if (request && target) target.postMessage(request, CFP_ORIGIN);
        return;
      }
      const parsed = parseCfpCapture(event.data);
      if (!parsed) return;
      setCapture(parsed);
      setChosen(null);
      window.focus();
      toast.success(`${parsed.rows.length} resultado(s) recebido(s) do CFP`);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [open, psychologist.crp_number]);

  const match = useMemo(() => (capture ? matchCfpRows(psychologist, capture.rows) : null), [capture, psychologist]);

  const selectedRow: CfpRow | null = useMemo(() => {
    if (!match) return null;
    if (match.kind === 'found') return match.row;
    if (match.kind === 'ambiguous') return match.rows.find((r) => rowKey(r) === chosen) ?? null;
    return null;
  }, [match, chosen]);

  const openCfp = async () => {
    const copied = await copyText(psychologist.crp_number);
    // Aba normal, não pop-up: a janela pop-up não mostra a barra de favoritos, onde fica o atalho.
    const win = window.open(buildCfpSearchUrl(psychologist.crp_number), CFP_WINDOW_NAME);
    if (!win) {
      toast.error('O navegador bloqueou a aba do CFP. Permita pop-ups para o painel e tente de novo.');
      return;
    }
    toast.info('No CFP, clique no atalho "Veliv: ler CFP" para preencher região e número' + (copied ? ' (CRP copiado)' : ''));
  };

  const handlePaste = () => {
    const parsed = parseCfpCapture(pasted);
    if (!parsed) {
      toast.error('Não reconheci o texto colado. Use o atalho "Veliv: ler CFP" na página de resultados do CFP.');
      return;
    }
    setCapture(parsed);
    setChosen(null);
    setPasteOpen(false);
    setPasted('');
  };

  const save = async (row: CfpRow | null) => {
    setSaving(true);
    const result = await verifyCrp(psychologist.id, row, capture?.query ? `Busca no CFP: "${capture.query}"` : undefined);
    setSaving(false);
    if (!result.success) return;
    const status = result.data.crp_status;
    if (status === 'ativo') toast.success('CRP ativo no CFP: verificação salva');
    else toast.warning('Verificação salva: CRP sem situação ativa no CFP');
    onVerified(result.data);
    // Na rotina, quem chamou passa para o próximo; fora dela, fecha.
    if (!routine) onOpenChange(false);
  };

  const manualNotesOk = manualNotes.trim().length >= CRP_MANUAL_MIN_NOTES;

  const saveManual = async () => {
    setSaving(true);
    const result = await confirmCrpManually(psychologist.id, manualNotes.trim());
    setSaving(false);
    setManualConfirmOpen(false);
    if (!result.success) return;
    toast.success('CRP confirmado como ativo (manual)');
    onVerified(result.data);
    if (!routine) onOpenChange(false);
  };

  const hitLimit = (capture?.rows.length ?? 0) >= 100;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{routine ? `Verificação de rotina · ${routine.position} de ${routine.total}` : 'Verificar CRP no CFP'}</DialogTitle>
          <DialogDescription>
            {psychologist.full_name} · CRP {psychologist.crp_number}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm">
          {routine && (
            <div className="space-y-2">
              <Progress value={((routine.position - 1) / routine.total) * 100} className="h-2" />
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="flex-1" onClick={routine.onSkip} disabled={saving}>
                  <SkipForward className="h-4 w-4 mr-2" />
                  Pular este
                </Button>
                <Button variant="ghost" size="sm" className="flex-1" onClick={routine.onStop} disabled={saving}>
                  <Square className="h-4 w-4 mr-2" />
                  Encerrar rotina
                </Button>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 text-muted-foreground">
            <span>Última verificação:</span>
            <CrpStatusBadge psychologist={psychologist} />
          </div>

          {!crp && (
            <div className="flex gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3">
              <AlertTriangle className="h-4 w-4 shrink-0 text-destructive mt-0.5" />
              <p>
                O CRP cadastrado não tem número legível. Corrija o cadastro (formato <strong>08/09958</strong>) antes de verificar.
              </p>
            </div>
          )}

          <ol className="list-decimal pl-5 space-y-1 text-muted-foreground">
            <li>Abra o CFP pelo botão abaixo (abre numa aba nova, com a barra de favoritos).</li>
            <li>
              Na busca do CFP, clique no atalho <strong>Veliv: ler CFP</strong>: ele escolhe a{' '}
              {crp?.region ? <strong>{crp.region}ª Região</strong> : 'região'} e põe o nº de registro{' '}
              {crp ? <strong>{crp.registration.padStart(5, '0')}</strong> : ''} (busca exata, sem nome).
            </li>
            <li>Resolva o reCAPTCHA e clique em Buscar. O resultado volta sozinho para cá.</li>
          </ol>

          <div className="flex flex-col sm:flex-row gap-2">
            <Button onClick={openCfp} className="flex-1" disabled={!crp}>
              <ExternalLink className="h-4 w-4 mr-2" />
              Abrir CFP
            </Button>
            <Button variant="outline" onClick={() => setPasteOpen((v) => !v)} className="flex-1">
              <ClipboardPaste className="h-4 w-4 mr-2" />
              Colar resultado
            </Button>
          </div>

          {pasteOpen && (
            <div className="space-y-2">
              <Textarea
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder="Cole aqui o que o atalho copiou na página do CFP"
                rows={3}
              />
              <Button size="sm" onClick={handlePaste} disabled={!pasted.trim()}>
                Ler resultado colado
              </Button>
            </div>
          )}

          {!capture && crp && (
            <div className="flex items-center gap-2 rounded-md border border-dashed p-3 text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Aguardando o resultado do CFP…
            </div>
          )}

          {capture && match && (
            <div className="space-y-3 rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">
                {capture.rows.length} resultado(s) lido(s) do CFP{capture.query ? ` para "${capture.query}"` : ''}.
              </p>

              {match.kind === 'found' && (
                <>
                  <CfpRowCard row={match.row} />
                  {!match.nameMatches && (
                    <div className="flex gap-2 rounded-md border border-warning/30 bg-warning/10 p-3">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-warning mt-0.5" />
                      <p>
                        O número bate, mas o nome no CFP é diferente do cadastro ({psychologist.full_name}). Confira se é a
                        mesma pessoa antes de confirmar.
                      </p>
                    </div>
                  )}
                </>
              )}

              {match.kind === 'ambiguous' && (
                <div className="space-y-2">
                  <p>Mais de um registro com esse número. Escolha o da pessoa cadastrada:</p>
                  {match.rows.map((row) => (
                    <CfpRowCard key={rowKey(row)} row={row} selected={chosen === rowKey(row)} onSelect={() => setChosen(rowKey(row))} />
                  ))}
                </div>
              )}

              {match.kind === 'not_found' && (
                <div className="flex gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3">
                  <SearchX className="h-4 w-4 shrink-0 text-destructive mt-0.5" />
                  <div className="space-y-1">
                    <p>O CRP {psychologist.crp_number} não está entre os resultados.</p>
                    {hitLimit && (
                      <p className="text-muted-foreground">
                        A busca bateu no limite de 100 do CFP: use o nome completo ou a busca avançada e leia de novo.
                      </p>
                    )}
                    <p className="text-muted-foreground">Confira a região e o nome antes de marcar como não encontrado.</p>
                  </div>
                </div>
              )}

              {(match.kind === 'found' || match.kind === 'ambiguous') && (
                <Button className="w-full" onClick={() => save(selectedRow)} disabled={!selectedRow || saving}>
                  <BadgeCheck className="h-4 w-4 mr-2" />
                  {saving
                    ? 'Salvando…'
                    : selectedRow
                      ? `Confirmar: ${selectedRow.situacao || 'sem situação'} no CFP`
                      : 'Escolha um registro'}
                </Button>
              )}

              {match.kind === 'not_found' && (
                <Button variant="destructive" className="w-full" onClick={() => save(null)} disabled={saving}>
                  {saving ? 'Salvando…' : 'Marcar como não encontrado no CFP'}
                </Button>
              )}
            </div>
          )}

          <div className="rounded-md border p-3 space-y-3">
            <button
              type="button"
              className="w-full flex items-center gap-2 font-medium text-left"
              onClick={() => setManualOpen((v) => !v)}
              disabled={!crp}
            >
              <Hand className="h-4 w-4" />
              Aprovar CRP manualmente
              <span className="ml-auto text-xs font-normal text-muted-foreground">{manualOpen ? 'fechar' : 'sem o atalho'}</span>
            </button>

            {manualOpen && crp && (
              <div className="space-y-3">
                <p className="text-muted-foreground">
                  Use quando você conferiu o CFP por conta própria e o atalho não leu o resultado. Fica registrado na
                  auditoria como confirmação manual, com o seu nome e a justificativa.
                </p>
                <Textarea
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="Como conferiu? Ex.: busca por nome no cadastro.cfp.org.br em 08/12, 08ª Região, situação ATIVO, inscrição 2015."
                  rows={3}
                  maxLength={1000}
                />
                <label className="flex items-start gap-2 cursor-pointer">
                  <Checkbox checked={manualChecked} onCheckedChange={(v) => setManualChecked(v === true)} className="mt-0.5" />
                  <span>
                    Conferi no CFP que o CRP <strong>{psychologist.crp_number}</strong> está <strong>ATIVO</strong> em nome de{' '}
                    <strong>{psychologist.full_name}</strong>.
                  </span>
                </label>
                <Button
                  className="w-full"
                  onClick={() => setManualConfirmOpen(true)}
                  disabled={!manualChecked || !manualNotesOk || saving}
                >
                  <BadgeCheck className="h-4 w-4 mr-2" />
                  Confirmar CRP ativo
                </Button>
                {!manualNotesOk && manualNotes.length > 0 && (
                  <p className="text-xs text-muted-foreground">Escreva pelo menos {CRP_MANUAL_MIN_NOTES} caracteres.</p>
                )}
              </div>
            )}
          </div>

          <AlertDialog open={manualConfirmOpen} onOpenChange={setManualConfirmOpen}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Confirmar CRP ativo manualmente?</AlertDialogTitle>
                <AlertDialogDescription>
                  {psychologist.full_name} · CRP {psychologist.crp_number} passa a constar como ATIVO no CFP a partir de hoje.
                  {psychologist.approval_status === 'pending' ? ' Depois disso o botão Aprovar do cadastro fica liberado.' : ''}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={saving}>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault();
                    void saveManual();
                  }}
                  disabled={saving}
                >
                  {saving ? 'Salvando…' : 'Confirmar'}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <details className="rounded-md border p-3">
            <summary className="cursor-pointer font-medium flex items-center gap-2">
              <Bookmark className="h-4 w-4" />
              Instalar o atalho (uma vez só)
            </summary>
            <div className="mt-3 space-y-2 text-muted-foreground">
              <p>
                Mostre a barra de favoritos (Ctrl+Shift+B ou ⌘+Shift+B) e <strong>arraste</strong> o botão abaixo até ela.
              </p>
              <a
                ref={bookmarkletRef}
                onClick={(e) => {
                  e.preventDefault();
                  toast.info('Arraste este botão para a barra de favoritos; ele só funciona na página do CFP.');
                }}
                className="inline-flex items-center gap-2 rounded-md border bg-primary px-3 py-1.5 font-medium text-primary-foreground"
                draggable
              >
                <Bookmark className="h-4 w-4" />
                Veliv: ler CFP
              </a>
              <p>
                O atalho preenche a região e o nº de registro na busca do CFP e, depois que você busca, lê a tabela de
                resultados e manda para este painel. O reCAPTCHA e o clique em Buscar continuam com você.
              </p>
              <p>Já tinha o atalho? Apague o antigo e arraste este de novo: o antigo só lê a tabela.</p>
            </div>
          </details>
        </div>
      </DialogContent>
    </Dialog>
  );
};
