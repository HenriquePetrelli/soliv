import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const getTodayEntry = vi.fn();
const entry = { id: 'e1', user_id: 'u1', texto: 'Texto de hoje', humor: 3, criado_em: new Date().toISOString(), atualizado_em: '' };

vi.mock('@/hooks/usePrivateJournal', () => ({
  JOURNAL_LIMIT_MESSAGE: 'É permitida apenas uma anotação por dia. Você pode editar a que já foi cadastrada hoje.',
  usePrivateJournal: () => ({
    entries: [],
    loading: false,
    fetchEntries: vi.fn(),
    getTodayEntry,
    createEntry: vi.fn(),
    updateEntry: vi.fn(),
    deleteEntry: vi.fn(),
  }),
}));
vi.mock('@/hooks/usePlanLimits', () => ({ usePlanLimits: () => ({ isFree: false }) }));
vi.mock('@/components/PatientBottomNav', () => ({ default: () => null }));
vi.mock('@/components/SubscriptionUpgradeModal', () => ({ default: () => null }));
vi.mock('@/components/PageHeader', () => ({ default: ({ rightAction }: { rightAction: React.ReactNode }) => <>{rightAction}</> }));
vi.mock('@/components/journal/JournalEntryModal', () => ({
  default: ({ isOpen, editingEntry }: { isOpen: boolean; editingEntry: { texto: string } | null }) =>
    isOpen ? <div>{editingEntry ? `Editando: ${editingEntry.texto}` : 'Nova anotação'}</div> : null,
}));

import PrivateJournal from '@/pages/PrivateJournal';

describe('Meu Diário: uma anotação por dia', () => {
  beforeEach(() => getTodayEntry.mockReset());

  it('com a de hoje feita, avisa e leva para a edição', async () => {
    getTodayEntry.mockResolvedValue(entry);
    render(<PrivateJournal />);
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar anotação' }));
    expect(await screen.findByText(/apenas uma anotação por dia/)).toBeInTheDocument();
    expect(screen.queryByText('Nova anotação')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Editar a de hoje' }));
    expect(await screen.findByText('Editando: Texto de hoje')).toBeInTheDocument();
  });

  it('sem anotação hoje, abre a janela de escrever', async () => {
    getTodayEntry.mockResolvedValue(null);
    render(<PrivateJournal />);
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar anotação' }));
    expect(await screen.findByText('Nova anotação')).toBeInTheDocument();
  });
});
