import { useState, useEffect, useMemo } from 'react';
import { SkeletonSectionCard } from '@/components/skeletons/Skeletons';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { VOIDED_FILTER, matchesStatusFilter } from '@/lib/careStatusFilter';
import VoidedBadge, { VOIDED_PSYCHOLOGIST_NOTE } from '@/components/care/VoidedBadge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import { History, Search, Download, Eye, FileText, User, CalendarDays, AlertTriangle } from 'lucide-react';
import { canReportConsultationProblem, canReportSosProblem } from '@/lib/consultationProblem';
import ReportConsultationProblemDialog from '@/components/appointments/ReportConsultationProblemDialog';
import CallTranscriptSection from '@/components/calls/CallTranscriptSection';
import { usePsychologistSchedule } from '@/hooks/usePsychologistSchedule';
import { supabase } from '@/integrations/supabase/client';
import { getSessionUser } from '@/lib/currentUser';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import SosIcon from '@/components/icons/SosIcon';
import { loadPrivateNote, savePrivateNote, PRIVATE_NOTE_MAX } from '@/lib/privateNotes';
import PostCrisisPlanSummary from '@/components/psychologist/PostCrisisPlanSummary';
import { useToast } from '@/hooks/use-toast';
import type { CareKind } from '@/lib/careHistory';

type ConsultationKind = 'scheduled' | 'emergency';

interface ConsultationRow {
  id: string;
  kind: ConsultationKind;
  /** ISO date used for ordering and display. */
  occurred_at: string;
  status: string;
  /** Anulado (auditoria ou SOS interrompido): não entra no repasse. */
  voided_at?: string | null;
  /** Ainda dá para marcar como interrompido (até 48h, não anulado). */
  can_interrupt?: boolean;
  patient_name: string;
  notes?: string | null;
  session_summary?: string | null;
  /** SOS only — clinical record registered in the feedback modal. */
  symptoms?: string[];
  clinical_notes?: string | null;
  rating?: number | null;
}

const ITEMS_PER_PAGE = 10;

const ConsultationHistory = () => {
  const { fetchAppointmentHistory, updateAppointment } = usePsychologistSchedule();
  const [rows, setRows] = useState<ConsultationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<'all' | ConsultationKind>('all');
  const [selected, setSelected] = useState<ConsultationRow | null>(null);
  const [sessionSummary, setSessionSummary] = useState('');
  const [privateNote, setPrivateNote] = useState('');
  const [privateNoteLoaded, setPrivateNoteLoaded] = useState(false);
  const [savingSummary, setSavingSummary] = useState(false);
  const [interruptTarget, setInterruptTarget] = useState<{ id: string; kind: CareKind } | null>(null);
  const { toast } = useToast();

  // Anotação privada da consulta aberta (só o psicólogo lê).
  useEffect(() => {
    setPrivateNote('');
    setPrivateNoteLoaded(false);
    if (!selected || selected.kind !== 'scheduled') return;
    let cancelled = false;
    loadPrivateNote(selected.id)
      .then((note) => {
        if (!cancelled) setPrivateNote(note);
      })
      .catch((error) => console.error('Error loading private note:', error))
      .finally(() => {
        if (!cancelled) setPrivateNoteLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [selected]);

  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Loads scheduled appointments and SOS sessions into a single timeline. */
  const loadHistory = async () => {
    setLoading(true);
    try {
      const [historyResult, emergencyRows] = await Promise.all([
        fetchAppointmentHistory(1, 500),
        loadEmergencyHistory(),
      ]);

      const scheduled: ConsultationRow[] = (historyResult?.appointments ?? []).map((apt) => ({
        id: apt.id,
        kind: 'scheduled',
        occurred_at: apt.scheduled_at,
        status: apt.status,
        voided_at: apt.voided_at ?? null,
        can_interrupt: !apt.voided_at && canReportConsultationProblem(apt),
        patient_name: apt.patient?.full_name || 'Paciente',
        notes: apt.notes,
        session_summary: apt.session_summary,
      }));

      const merged = [...scheduled, ...emergencyRows].sort(
        (a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime()
      );

      setRows(merged);
      setCurrentPage(1);
    } catch (error) {
      console.error('Error loading consultation history:', error);
    } finally {
      setLoading(false);
    }
  };

  /** SOS calls attended by the logged psychologist, with the clinical record. */
  const loadEmergencyHistory = async (): Promise<ConsultationRow[]> => {
    const { data: { user } } = await getSessionUser();
    if (!user) return [];

    const { data: requests, error } = await supabase
      .from('emergency_requests')
      .select('id, created_at, started_at, ended_at, status, patient_details, voided_at')
      .eq('accepted_by', user.id)
      .order('created_at', { ascending: false })
      .limit(200);

    if (error || !requests?.length) return [];

    const { data: feedbacks } = await supabase
      .from('session_feedback')
      .select('emergency_request_id, symptoms, clinical_notes, rating')
      .eq('user_id', user.id)
      .in('emergency_request_id', requests.map((r) => r.id));

    const byRequest = new Map((feedbacks ?? []).map((f) => [f.emergency_request_id, f]));

    return requests.map((r) => {
      const details = (r.patient_details ?? {}) as { full_name?: string; name?: string };
      const feedback = byRequest.get(r.id);
      return {
        id: r.id,
        kind: 'emergency' as const,
        occurred_at: r.started_at || r.created_at,
        status: r.status,
        voided_at: r.voided_at ?? null,
        can_interrupt: canReportSosProblem({ ...r, accepted_by: user.id }),
        patient_name: details.full_name || details.name || 'Paciente',
        symptoms: feedback?.symptoms ?? [],
        clinical_notes: feedback?.clinical_notes ?? null,
        rating: feedback?.rating ?? null,
      };
    });
  };

  const getStatusBadge = (status: string) => {
    const statusMap: Record<string, { label: string; className: string }> = {
      pending: {
        label: 'Pendente',
        className: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
      },
      accepted: {
        label: 'Aceita',
        className: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
      },
      scheduled: {
        label: 'Agendada',
        className: 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30',
      },
      confirmed: {
        label: 'Confirmada',
        className: 'bg-sky-100 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
      },
      in_progress: {
        label: 'Em andamento',
        className: 'bg-primary/10 text-primary border-primary/25 dark:bg-primary/15 dark:border-primary/30',
      },
      completed: {
        label: 'Concluída',
        className: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
      },
      cancelled: {
        label: 'Cancelada',
        className: 'bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
      },
      declined: {
        label: 'Recusada',
        className: 'bg-red-100 text-red-800 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30',
      },
      no_show: {
        label: 'Não realizada',
        className: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
      },
      reschedule_proposed: {
        label: 'Reagendamento proposto',
        className: 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
      },
      expired: {
        label: 'Expirada',
        className: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
      },
    };

    const statusInfo = statusMap[status] || {
      label: status,
      className: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-500/30',
    };
    return (
      <Badge
        variant="outline"
        className={`${statusInfo.className} font-medium rounded-full px-2.5 py-0.5 text-xs whitespace-nowrap`}
      >
        {statusInfo.label}
      </Badge>
    );
  };

  const getTypeBadge = (kind: ConsultationKind) =>
    kind === 'emergency' ? (
      <Badge variant="outline" className="gap-1 rounded-full border-destructive/30 bg-destructive/10 text-destructive">
        <SosIcon className="h-3 w-3" />
        Emergencial
      </Badge>
    ) : (
      <Badge variant="outline" className="gap-1 rounded-full border-primary/30 bg-primary/10 text-primary">
        <CalendarDays className="h-3 w-3" />
        Agendada
      </Badge>
    );

  const filteredRows = useMemo(
    () =>
      rows.filter((row) => {
        const matchesSearch =
          searchTerm === '' || row.patient_name.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = matchesStatusFilter(row, statusFilter);
        const matchesType = typeFilter === 'all' || row.kind === typeFilter;
        return matchesSearch && matchesStatus && matchesType;
      }),
    [rows, searchTerm, statusFilter, typeFilter]
  );

  const totalCount = filteredRows.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / ITEMS_PER_PAGE));
  const pageRows = filteredRows.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, typeFilter]);

  const handleSaveSummary = async () => {
    if (!selected || selected.kind !== 'scheduled') return;

    setSavingSummary(true);
    try {
      // Só o resumo: concluir a consulta é outra ação (e exige que a chamada
      // tenha acontecido). Antes salvar o resumo também tentava concluir.
      await updateAppointment(selected.id, { sessionSummary });
      // Só grava a anotação se ela chegou a carregar (senão apagaria a que existe).
      if (privateNoteLoaded) {
        try {
          await savePrivateNote(selected.id, privateNote);
        } catch (error) {
          console.error('Error saving private note:', error);
          toast({ title: 'Erro', description: 'O resumo foi salvo, mas a anotação privada não. Tente de novo.', variant: 'destructive' });
          return;
        }
      }

      setRows((prev) =>
        prev.map((row) => (row.id === selected.id ? { ...row, session_summary: sessionSummary } : row))
      );

      setSelected(null);
      setSessionSummary('');
    } catch (error) {
      console.error('Error saving summary:', error);
    } finally {
      setSavingSummary(false);
    }
  };

  /** "Interrompida": devolve ao paciente a consulta ou o SOS que não aconteceu de verdade. */
  const interruptBlock = selected?.can_interrupt && (
    <div className="rounded-lg border p-3 space-y-2">
      <p className="text-sm text-muted-foreground">
        {selected.kind === 'emergency'
          ? 'O SOS não pôde acontecer ou foi interrompido por falha de conexão? Marque como interrompido: o SOS volta para o paciente, que é avisado.'
          : 'A consulta não pôde acontecer ou foi interrompida por falha de conexão? Marque como interrompida: a consulta do mês volta para o paciente, que é avisado para remarcar.'}
      </p>
      <Button
        variant="outline"
        size="sm"
        className="gap-1.5"
        onClick={() => {
          setInterruptTarget({ id: selected.id, kind: selected.kind === 'emergency' ? 'sos' : 'appointment' });
          setSelected(null);
        }}
      >
        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        {selected.kind === 'emergency' ? 'SOS interrompido' : 'Consulta interrompida'}
      </Button>
    </div>
  );

  const handleExportCSV = () => {
    const csvContent = [
      ['Data', 'Paciente', 'Tipo', 'Status', 'Sintomas', 'Anotações', 'Resumo da Sessão'].join(','),
      ...filteredRows.map((row) =>
        [
          format(new Date(row.occurred_at), 'dd/MM/yyyy HH:mm', { locale: ptBR }),
          row.patient_name,
          row.kind === 'emergency' ? 'Emergencial' : 'Agendada',
          row.voided_at ? 'anulado' : row.status,
          (row.symptoms ?? []).join(' | '),
          row.clinical_notes || '',
          row.session_summary || '',
        ]
          .map((field) => `"${String(field).replace(/"/g, '""')}"`)
          .join(',')
      ),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `consultas_historico_${format(new Date(), 'yyyy-MM-dd')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (loading) {
    return <SkeletonSectionCard rows={6} accent="muted" filters />;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="w-5 h-5" />
            Histórico de Consultas
            <Badge variant="outline" className="ml-auto">
              {totalCount} total
            </Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* Filters */}
          <div className="mb-6 flex flex-wrap gap-4">
            <div className="min-w-[200px] flex-1">
              <Label htmlFor="search">Buscar paciente</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="search"
                  placeholder="Nome do paciente..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
            <div className="w-44">
              <Label htmlFor="type">Tipo</Label>
              <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as 'all' | ConsultationKind)}>
                <SelectTrigger id="type">
                  <SelectValue placeholder="Filtrar por tipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="scheduled">Agendada</SelectItem>
                  <SelectItem value="emergency">Emergencial</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-48">
              <Label htmlFor="status">Status</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger id="status">
                  <SelectValue placeholder="Filtrar por status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="pending">Pendente</SelectItem>
                  <SelectItem value="accepted">Aceita</SelectItem>
                  <SelectItem value="scheduled">Agendada</SelectItem>
                  <SelectItem value="confirmed">Confirmada</SelectItem>
                  <SelectItem value="in_progress">Em andamento</SelectItem>
                  <SelectItem value="completed">Concluída</SelectItem>
                  <SelectItem value="cancelled">Cancelada</SelectItem>
                  <SelectItem value="declined">Recusada</SelectItem>
                  <SelectItem value="no_show">Não realizada</SelectItem>
                  <SelectItem value="reschedule_proposed">Reagendamento proposto</SelectItem>
                  <SelectItem value="expired">Expirada</SelectItem>
                  <SelectItem value={VOIDED_FILTER}>Anulado</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button onClick={handleExportCSV} variant="outline">
                <Download className="mr-2 h-4 w-4" />
                Exportar CSV
              </Button>
            </div>
          </div>

          {/* Table */}
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data/Hora</TableHead>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-sm text-muted-foreground">
                      Nenhuma consulta encontrada.
                    </TableCell>
                  </TableRow>
                )}
                {pageRows.map((row) => (
                  <TableRow key={`${row.kind}-${row.id}`}>
                    <TableCell className="font-medium">
                      {format(new Date(row.occurred_at), 'dd/MM/yyyy', { locale: ptBR })}
                      <br />
                      <span className="text-sm text-muted-foreground">
                        {format(new Date(row.occurred_at), 'HH:mm', { locale: ptBR })}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-muted-foreground" />
                        {row.patient_name}
                      </div>
                    </TableCell>
                    <TableCell>{getTypeBadge(row.kind)}</TableCell>
                    <TableCell>{row.voided_at ? <VoidedBadge /> : getStatusBadge(row.status)}</TableCell>
                    <TableCell>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setSelected(row);
                          setSessionSummary(row.session_summary || '');
                        }}
                      >
                        <Eye className="mr-1 h-4 w-4" />
                        Ver
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          <div className="mt-6 flex flex-col items-center gap-3">
            <p className="text-sm text-muted-foreground">
              {totalCount === 0
                ? 'Nenhum registro'
                : `Mostrando ${(currentPage - 1) * ITEMS_PER_PAGE + 1} a ${Math.min(
                    currentPage * ITEMS_PER_PAGE,
                    totalCount
                  )} de ${totalCount} consultas`}
            </p>

            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                    className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                  />
                </PaginationItem>

                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((page) => Math.abs(page - currentPage) <= 2 || page === 1 || page === totalPages)
                  .map((page) => (
                    <PaginationItem key={page}>
                      <PaginationLink
                        isActive={page === currentPage}
                        onClick={() => setCurrentPage(page)}
                        className="cursor-pointer"
                      >
                        {page}
                      </PaginationLink>
                    </PaginationItem>
                  ))}

                <PaginationItem>
                  <PaginationNext
                    onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                    className={currentPage === totalPages ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        </CardContent>
      </Card>

      {/* Details */}
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) {
            setSelected(null);
            setSessionSummary('');
          }
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detalhes da Consulta</DialogTitle>
          </DialogHeader>

          {selected && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="font-medium">Paciente</Label>
                  <p className="text-sm">{selected.patient_name}</p>
                </div>
                <div>
                  <Label className="font-medium">Data/Hora</Label>
                  <p className="text-sm">
                    {format(new Date(selected.occurred_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                  </p>
                </div>
                <div>
                  <Label className="font-medium">Tipo</Label>
                  <div className="mt-1 text-sm">{getTypeBadge(selected.kind)}</div>
                </div>
                <div>
                  <Label className="font-medium">Status</Label>
                  <div className="mt-1 text-sm">{selected.voided_at ? <VoidedBadge /> : getStatusBadge(selected.status)}</div>
                  {selected.voided_at && (
                    <p className="mt-2 text-sm text-muted-foreground" data-testid="voided-note">{VOIDED_PSYCHOLOGIST_NOTE}</p>
                  )}
                </div>
              </div>

              {selected.notes && (
                <div>
                  <Label className="font-medium">Notas da Consulta</Label>
                  <p className="mt-1 rounded-md bg-muted p-3 text-sm">{selected.notes}</p>
                </div>
              )}

              <PostCrisisPlanSummary
                key={selected.id}
                sourceType={selected.kind === 'emergency' ? 'sos' : 'appointment'}
                sourceId={selected.id}
                occurredAt={selected.occurred_at}
              />

              <CallTranscriptSection
                key={`transcript-${selected.id}`}
                kind={selected.kind === 'emergency' ? 'sos' : 'appointment'}
                sourceId={selected.id}
                viewer="psychologist"
              />

              {selected.kind === 'emergency' ? (
                <>
                  <div>
                    <Label className="font-medium">Sintomas apresentados</Label>
                    {selected.symptoms && selected.symptoms.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {selected.symptoms.map((symptom) => (
                          <Badge key={symptom} variant="secondary" className="font-normal">
                            {symptom}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-1 text-sm text-muted-foreground">Nenhum sintoma registrado.</p>
                    )}
                  </div>

                  <div>
                    <Label className="font-medium">Anotações do atendimento</Label>
                    <p className="mt-1 whitespace-pre-wrap rounded-md bg-muted p-3 text-sm">
                      {selected.clinical_notes || 'Nenhuma anotação registrada.'}
                    </p>
                  </div>

                  {interruptBlock}
                </>
              ) : (
                <>
                  <div>
                    <Label htmlFor="summary" className="font-medium">
                      Resumo da Sessão
                    </Label>
                    <Textarea
                      id="summary"
                      value={sessionSummary}
                      onChange={(e) => setSessionSummary(e.target.value)}
                      placeholder="Adicione um resumo da sessão..."
                      rows={6}
                      maxLength={10000}
                      className="mt-1"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      O paciente vê este resumo no histórico de consultas dele.
                    </p>
                  </div>

                  <div>
                    <Label htmlFor="private-note" className="font-medium">
                      Anotação privada
                    </Label>
                    <Textarea
                      id="private-note"
                      value={privateNote}
                      onChange={(e) => setPrivateNote(e.target.value)}
                      placeholder={privateNoteLoaded ? 'Anotações que ficam só com você...' : 'Carregando...'}
                      disabled={!privateNoteLoaded}
                      rows={4}
                      maxLength={PRIVATE_NOTE_MAX}
                      className="mt-1"
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      Só você vê. O paciente não tem acesso a esta anotação.
                    </p>
                  </div>

                  {interruptBlock}

                  <div className="flex justify-end gap-2">
                    <Button onClick={handleSaveSummary} disabled={savingSummary}>
                      {savingSummary ? (
                        <div className="mr-2 h-4 w-4 animate-spin rounded-full border-b-2 border-current" />
                      ) : (
                        <FileText className="mr-2 h-4 w-4" />
                      )}
                      Salvar
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ReportConsultationProblemDialog
        careId={interruptTarget?.id ?? null}
        kind={interruptTarget?.kind ?? 'appointment'}
        role="psychologist"
        onOpenChange={(open) => !open && setInterruptTarget(null)}
        onReported={(refunded) => {
          if (!refunded || !interruptTarget) return;
          // A consulta fica cancelada; o SOS mantém o status e ganha o selo "Anulado".
          const change =
            interruptTarget.kind === 'sos' ? { voided_at: new Date().toISOString() } : { status: 'cancelled' };
          setRows((prev) =>
            prev.map((row) => (row.id === interruptTarget.id ? { ...row, ...change, can_interrupt: false } : row)),
          );
        }}
      />
    </div>
  );
};

export default ConsultationHistory;
