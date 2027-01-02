import { useEffect, useMemo, useState } from 'react';
import type { DateRange } from 'react-day-picker';
import { AlertTriangle, Calendar, Download, Eye, FileText, Filter, Star } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { SkeletonSectionCard } from '@/components/skeletons/Skeletons';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import VoidedBadge, { VOIDED_APPOINTMENT_NOTE, VOIDED_SOS_NOTE } from '@/components/care/VoidedBadge';
import DateRangeFilter from '@/components/care/DateRangeFilter';
import SosIcon from '@/components/icons/SosIcon';
import { FeedbackModal } from '@/components/sos/FeedbackModal';
import ReportConsultationProblemDialog from '@/components/appointments/ReportConsultationProblemDialog';
import { useCareHistory } from '@/hooks/useCareHistory';
import {
  careStatusClass,
  careStatusLabel,
  careStatusText,
  careToCsv,
  filterCare,
  rangeLabel,
  type CareHistoryItem,
  type CareKind,
} from '@/lib/careHistory';

const ITEMS_PER_PAGE = 10;

const TEXTS = {
  appointment: {
    title: 'Consultas agendadas',
    subtitle: 'Consultas realizadas e canceladas',
    empty: 'Nenhuma consulta encontrada',
    pdfTitle: 'Histórico de Consultas Agendadas',
    file: 'historico-consultas',
    detailsTitle: 'Detalhes da consulta',
    detailsSubtitle: 'Informações completas sobre a consulta',
    voidedNote: VOIDED_APPOINTMENT_NOTE,
    problemHint:
      'A chamada caiu ou a consulta não aconteceu direito? Conte para o psicólogo: se a consulta não aconteceu, a consulta do mês volta para você.',
  },
  sos: {
    title: 'Atendimentos SOS',
    subtitle: 'Atendimentos realizados e cancelados',
    empty: 'Nenhum SOS encontrado',
    pdfTitle: 'Histórico de Atendimentos SOS',
    file: 'historico-sos',
    detailsTitle: 'Detalhes do SOS',
    detailsSubtitle: 'Informações completas sobre o atendimento',
    voidedNote: VOIDED_SOS_NOTE,
    problemHint:
      'A chamada caiu ou o atendimento não aconteceu direito? Conte para o psicólogo: se o atendimento não aconteceu, o SOS volta para você.',
  },
} satisfies Record<CareKind, Record<string, string>>;

const StatusBadge = ({ item, className = '' }: { item: CareHistoryItem; className?: string }) =>
  item.voided ? (
    <VoidedBadge className={className} />
  ) : (
    <Badge className={`${careStatusClass(item.status)} ${className}`}>{careStatusLabel(item)}</Badge>
  );

const DetailField = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <p className="text-sm font-medium text-muted-foreground">{label}</p>
    <div className="text-sm">{children}</div>
  </div>
);

/**
 * Histórico de atendimentos do paciente. Consultas agendadas e SOS usam a
 * mesma lista, os mesmos filtros, os mesmos detalhes e os mesmos arquivos.
 */
export const CareHistory = ({ kind }: { kind: CareKind }) => {
  const texts = TEXTS[kind];
  const { items, loading, ratings, reloadRatings } = useCareHistory(kind);
  const [ratingTarget, setRatingTarget] = useState<CareHistoryItem | null>(null);
  const [problemTarget, setProblemTarget] = useState<string | null>(null);
  const [selected, setSelected] = useState<CareHistoryItem | null>(null);
  const [psychologist, setPsychologist] = useState('all');
  // O período continua valendo ao trocar entre agendadas e SOS.
  const [range, setRange] = useState<DateRange | undefined>();
  const [currentPage, setCurrentPage] = useState(1);

  /** Estrelas da avaliação, ou o botão para avaliar (atendimento concluído nos últimos 30 dias). */
  const renderRating = (item: CareHistoryItem, compact = false) => {
    if (item.status !== 'completed' || !item.sessionId) return null;
    const rating = ratings[item.sessionId];
    if (rating) {
      return (
        <span className="inline-flex items-center gap-0.5" aria-label={`Sua avaliação: ${rating} de 5`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              className={`h-3.5 w-3.5 ${n <= rating ? 'fill-warning text-warning' : 'text-muted-foreground/40'}`}
              aria-hidden="true"
            />
          ))}
        </span>
      );
    }
    if (!item.canRate) return null;
    return (
      <Button
        variant="outline"
        size="sm"
        className={compact ? 'h-8 gap-1.5' : 'w-full gap-1.5'}
        onClick={() => {
          setSelected(null);
          setRatingTarget(item);
        }}
      >
        <Star className="h-4 w-4" aria-hidden="true" />
        Avaliar
      </Button>
    );
  };

  // Cada lista tem os próprios psicólogos.
  useEffect(() => setPsychologist('all'), [kind]);

  const psychologistNames = useMemo(
    () =>
      [...new Set(items.map((i) => i.psychologistName).filter((n): n is string => !!n))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [items],
  );
  const filtered = useMemo(() => filterCare(items, { psychologist, range }), [items, psychologist, range]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filtered.slice(start, start + ITEMS_PER_PAGE);
  }, [filtered, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [kind, psychologist, range]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const exportToCSV = () => {
    if (filtered.length === 0) return;
    const blob = new Blob([`\uFEFF${careToCsv(filtered)}`], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${texts.file}-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    link.click();
  };

  const exportToPDF = async () => {
    if (filtered.length === 0) return;
    // Carregada só ao exportar: a biblioteca de PDF pesa ~600 KB.
    const { default: jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(texts.pdfTitle, 20, 20);
    doc.setFontSize(10);
    doc.text(`Gerado em: ${format(new Date(), 'dd/MM/yyyy HH:mm')}`, 20, 28);

    const period = rangeLabel(range);
    if (period) doc.text(`Período: ${period}`, 20, 34);

    let y = period ? 46 : 40;
    filtered.forEach((a, i) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      doc.setFontSize(11);
      doc.text(`${i + 1}. ${a.psychologist}`, 20, y);
      doc.setFontSize(9);
      doc.text(`${format(new Date(a.date), 'dd/MM/yyyy HH:mm')}  -  ${careStatusText(a)}`, 25, y + 5);
      doc.text([a.specialty && `Especialidade: ${a.specialty}`, a.format, a.duration !== '—' && `Duração: ${a.duration}`].filter(Boolean).join('  -  '), 25, y + 10);
      y += 19;
    });
    doc.save(`${texts.file}-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
  };


  if (loading) {
    return <SkeletonSectionCard rows={6} accent="muted" filters />;
  }

  return (
    <>
      <Card className="border-l-4 border-l-muted-foreground/30">
        <CardHeader>
          <div className="flex flex-col gap-4">
            <CardTitle className="flex items-center gap-3">
              <div className="w-10 h-10 bg-muted-foreground/10 rounded-full flex items-center justify-center flex-shrink-0">
                {kind === 'sos' ? (
                  <SosIcon className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Calendar className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-foreground">{texts.title}</h2>
                <p className="text-sm text-muted-foreground font-normal">{texts.subtitle}</p>
              </div>
            </CardTitle>
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Filter className="h-4 w-4" />
                <span className="text-xs font-medium">Filtros:</span>
              </div>
              <Select value={psychologist} onValueChange={setPsychologist}>
                <SelectTrigger className="w-full sm:w-52 h-9 text-sm" aria-label="Psicólogo">
                  <SelectValue placeholder="Filtrar por psicólogo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os psicólogos</SelectItem>
                  {psychologistNames.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <DateRangeFilter value={range} onChange={setRange} />

              <div className="flex gap-2 sm:ml-auto">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportToPDF}
                  disabled={filtered.length === 0}
                  className="gap-1.5"
                >
                  <FileText className="h-4 w-4" />
                  PDF
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={exportToCSV}
                  disabled={filtered.length === 0}
                  className="gap-1.5"
                >
                  <Download className="h-4 w-4" />
                  CSV
                </Button>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-6">
          {filtered.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground">
              <Calendar className="h-10 w-10 mx-auto mb-3 opacity-50" />
              <p className="text-sm">{texts.empty}{range?.from || psychologist !== 'all' ? ' com esses filtros' : ''}</p>
            </div>
          ) : (
            <>
              {/* Mobile: card list */}
              <div className="space-y-3 md:hidden">
                {paginated.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border bg-card p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-foreground break-words">
                          {item.psychologist}
                        </div>
                        {item.specialty && (
                          <div className="text-xs text-muted-foreground break-words">
                            {item.specialty}
                          </div>
                        )}
                      </div>
                      <StatusBadge item={item} className="flex-shrink-0" />
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        {format(new Date(item.date), 'dd/MM/yyyy', { locale: ptBR })}
                      </div>
                      <span>{format(new Date(item.date), 'HH:mm')}</span>
                    </div>
                    {renderRating(item)}
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full gap-1.5"
                      onClick={() => setSelected(item)}
                    >
                      <Eye className="h-4 w-4" />
                      Ver Detalhes
                    </Button>
                  </div>
                ))}
              </div>

              {/* Desktop/tablet: table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-xs uppercase tracking-wide">Data/Hora</TableHead>
                      <TableHead className="text-xs uppercase tracking-wide">Psicólogo</TableHead>
                      <TableHead className="text-xs uppercase tracking-wide">Status</TableHead>
                      <TableHead className="text-xs uppercase tracking-wide text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginated.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          <div className="text-sm font-medium text-foreground">
                            {format(new Date(item.date), 'dd/MM/yyyy', { locale: ptBR })}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {format(new Date(item.date), 'HH:mm')}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-sm font-medium text-foreground">{item.psychologist}</div>
                          {item.specialty && (
                            <div className="text-xs text-muted-foreground">
                              {item.specialty}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1.5">
                            <StatusBadge item={item} />
                            {renderRating(item, true)}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="gap-1.5"
                            onClick={() => setSelected(item)}
                          >
                            <Eye className="h-4 w-4" />
                            Detalhes
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {totalPages > 1 && (
                <div className="flex justify-center items-center gap-2 mt-6">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                  >
                    Anterior
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Página {currentPage} de {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                  >
                    Próxima
                  </Button>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selected} onOpenChange={() => setSelected(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{texts.detailsTitle}</DialogTitle>
            <DialogDescription>{texts.detailsSubtitle}</DialogDescription>
          </DialogHeader>

          {selected && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <DetailField label="Data e hora">{format(new Date(selected.date), 'PPPp', { locale: ptBR })}</DetailField>
                <DetailField label="Status">
                  <StatusBadge item={selected} />
                </DetailField>
                <DetailField label="Psicólogo">
                  <p>{selected.psychologist}</p>
                  {selected.specialty && <p className="text-xs text-muted-foreground">{selected.specialty}</p>}
                </DetailField>
                <DetailField label="Formato">{selected.format}</DetailField>
                <DetailField label="Duração">{selected.duration}</DetailField>
                {renderRating(selected, true) && <DetailField label="Sua avaliação">{renderRating(selected, true)}</DetailField>}
              </div>

              {selected.voided && (
                <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm" data-testid="voided-note">
                  {texts.voidedNote}
                </p>
              )}

              {selected.details.map((detail) => (
                <DetailField key={detail.label} label={detail.label}>
                  <p className="whitespace-pre-line rounded-lg bg-muted p-3">{detail.text}</p>
                </DetailField>
              ))}

              {selected.canReportProblem && (
                <div className="space-y-2 rounded-lg border p-3">
                  <p className="text-sm text-muted-foreground">{texts.problemHint}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => {
                      setProblemTarget(selected.id);
                      setSelected(null);
                    }}
                  >
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    Relatar problema
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ReportConsultationProblemDialog
        careId={problemTarget}
        kind={kind}
        role="patient"
        onOpenChange={(open) => !open && setProblemTarget(null)}
      />

      {ratingTarget?.sessionId && (
        <FeedbackModal
          isOpen
          userType="patient"
          sessionId={ratingTarget.sessionId}
          partnerName={ratingTarget.psychologistName ?? undefined}
          onClose={() => {
            setRatingTarget(null);
            void reloadRatings();
          }}
        />
      )}
    </>
  );
};
