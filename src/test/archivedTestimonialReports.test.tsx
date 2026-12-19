import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { fakeDb, fakeSupabase } from './fakeSupabase';

vi.mock('@/integrations/supabase/client', () => ({ supabase: fakeSupabase }));

import { GroupTestimonialModerationPanel } from '@/components/admin/GroupTestimonialModerationPanel';

const archived = (id: string, nome: string) => ({
  report_id: id,
  testimonial_id: 't1',
  group_nome: 'Ansiedade',
  texto: 'Depoimento mantido',
  anonimo: true,
  autor_nome: 'Ana Souza',
  autor_email: 'ana@exemplo.com',
  denunciante_nome: nome,
  denunciante_email: `${nome.toLowerCase()}@exemplo.com`,
  reason: 'spam',
  details: 'parece propaganda',
  created_at: '2026-12-10T10:00:00Z',
  reviewed_at: '2026-12-11T10:00:00Z',
  reviewed_by_nome: 'Admin',
});

let rows: ReturnType<typeof archived>[];
const deleteSpy = vi.fn();

beforeEach(() => {
  rows = [archived('r1', 'Bruno'), archived('r2', 'Carla')];
  deleteSpy.mockReset();
  fakeDb.tables = {};
  fakeDb.writes = [];
  fakeDb.rpcHandlers = {
    get_admin_group_testimonials: () => ({ data: [], error: null }),
    get_admin_archived_testimonial_reports: () => ({ data: rows, error: null }),
    admin_delete_archived_testimonial_reports: (_db: unknown, params: { p_report_ids?: string[] }) => {
      deleteSpy(params);
      const before = rows.length;
      rows = params.p_report_ids ? rows.filter((r) => !params.p_report_ids!.includes(r.report_id)) : [];
      return { data: before - rows.length, error: null };
    },
  };
});

const openArchived = async () => {
  render(<GroupTestimonialModerationPanel />);
  fireEvent.mouseDown(screen.getByRole('tab', { name: 'Denúncias arquivadas' }), { button: 0 });
  await screen.findAllByTestId('archived-report');
};

describe('moderação: denúncias arquivadas', () => {
  it('o filtro mostra quem denunciou, o motivo e os detalhes', async () => {
    await openArchived();
    expect(screen.getAllByTestId('archived-report')).toHaveLength(2);
    expect(screen.getByText('Bruno')).toBeInTheDocument();
    expect(screen.getAllByText('Spam')).toHaveLength(2);
    expect(screen.getAllByText('parece propaganda')).toHaveLength(2);
  });

  it('exclui uma denúncia arquivada', async () => {
    await openArchived();
    const first = screen.getAllByTestId('archived-report')[0];
    fireEvent.click(within(first).getByRole('button', { name: 'Excluir denúncia arquivada' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith({ p_report_ids: ['r1'] }));
    await waitFor(() => expect(screen.getAllByTestId('archived-report')).toHaveLength(1));
  });

  it('exclui todas as arquivadas', async () => {
    await openArchived();
    fireEvent.click(screen.getByRole('button', { name: 'Excluir todas (2)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith({ p_report_ids: undefined }));
    expect(await screen.findByText('Nenhuma denúncia arquivada')).toBeInTheDocument();
  });
});
