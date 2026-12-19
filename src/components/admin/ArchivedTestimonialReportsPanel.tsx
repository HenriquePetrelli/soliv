import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
import { Archive, Trash2 } from 'lucide-react';
import { EmptyState } from '@/components/EmptyState';
import { SkeletonTable } from '@/components/skeletons/Skeletons';
import { ContentTransition } from '@/components/skeletons/ContentTransition';
import {
  useArchivedTestimonialReports,
  type ArchivedTestimonialReport,
} from '@/hooks/useArchivedTestimonialReports';
import { REPORT_REASON_LABELS } from '@/components/admin/testimonialReportReasons';

const formatDateTime = (value: string | null) =>
  value ? new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—';

/** Exclusão pedida: uma denúncia, ou todas as arquivadas. */
type DeleteTarget = { kind: 'one'; report: ArchivedTestimonialReport } | { kind: 'all' };

/** Moderação → Grupos de apoio → filtro "Denúncias arquivadas". */
export const ArchivedTestimonialReportsPanel = () => {
  const { reports, loading, deleting, load, deleteArchived } = useArchivedTestimonialReports();
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const ok = await deleteArchived(deleteTarget.kind === 'one' ? [deleteTarget.report.report_id] : undefined);
    if (ok) setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Denúncias que você arquivou mantendo o depoimento. Ao excluir, quem denunciou pode denunciar aquele
          depoimento de novo.
        </p>
        {reports.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => setDeleteTarget({ kind: 'all' })}
            disabled={deleting}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            Excluir todas ({reports.length})
          </Button>
        )}
      </div>

      <ContentTransition loading={loading} skeleton={<SkeletonTable rows={4} cols={5} />}>
        {reports.length === 0 ? (
          <EmptyState
            icon={Archive}
            title="Nenhuma denúncia arquivada"
            description="As denúncias que você arquivar aparecerão aqui."
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/60 hover:bg-muted/60">
                    <TableHead>Depoimento</TableHead>
                    <TableHead>Denunciado por</TableHead>
                    <TableHead>Motivo</TableHead>
                    <TableHead className="hidden lg:table-cell">Denúncia</TableHead>
                    <TableHead className="hidden md:table-cell">Arquivada</TableHead>
                    <TableHead className="w-16 text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reports.map((r) => (
                    <TableRow key={r.report_id} data-testid="archived-report">
                      <TableCell className="max-w-xs">
                        <p className="font-medium text-foreground">{r.group_nome}</p>
                        <p className="text-sm text-muted-foreground truncate" title={r.texto}>
                          {r.texto}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          Autor: {r.autor_nome || r.autor_email || 'Paciente'}
                          {r.anonimo ? ' (anônimo para os outros)' : ''}
                        </p>
                      </TableCell>
                      <TableCell className="max-w-[12rem]">
                        <p className="text-sm text-foreground truncate">{r.denunciante_nome || '—'}</p>
                        {r.denunciante_email && (
                          <p className="text-xs text-muted-foreground truncate">{r.denunciante_email}</p>
                        )}
                      </TableCell>
                      <TableCell className="max-w-[14rem]">
                        <Badge variant="outline" className="text-xs font-normal">
                          {REPORT_REASON_LABELS[r.reason] ?? r.reason}
                        </Badge>
                        {r.details && <p className="mt-1 text-xs text-muted-foreground break-words">{r.details}</p>}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">
                        {formatDateTime(r.created_at)}
                      </TableCell>
                      <TableCell className="hidden md:table-cell text-sm text-muted-foreground">
                        <p>{formatDateTime(r.reviewed_at)}</p>
                        {r.reviewed_by_nome && <p className="text-xs">por {r.reviewed_by_nome}</p>}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() => setDeleteTarget({ kind: 'one', report: r })}
                          disabled={deleting}
                          aria-label="Excluir denúncia arquivada"
                          title="Excluir denúncia arquivada"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>
        )}
      </ContentTransition>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-destructive" />
              {deleteTarget?.kind === 'all'
                ? `Excluir as ${reports.length} denúncias arquivadas?`
                : 'Excluir esta denúncia arquivada?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.kind === 'all'
                ? 'Todas as denúncias arquivadas serão excluídas permanentemente. Os depoimentos continuam publicados.'
                : 'A denúncia será excluída permanentemente. O depoimento continua publicado.'}{' '}
              Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? 'Excluindo...' : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ArchivedTestimonialReportsPanel;
