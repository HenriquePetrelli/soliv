import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  accountRow,
  buildIndividualPrefill,
  connectStatus,
  isValidCpf,
  splitName,
} from '../../supabase/functions/_shared/connect';

const invoke = vi.fn();
let dbRow: Record<string, unknown> | null = null;

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: dbRow, error: null }) }) }),
    }),
  },
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import StripePayoutSetupCard from '@/components/payments/StripePayoutSetupCard';

describe('pré-preenchimento do Stripe Connect', () => {
  it('separa nome e sobrenome', () => {
    expect(splitName('  Maria   da Silva ')).toEqual({ first: 'Maria', last: 'da Silva' });
    expect(splitName('Ana')).toEqual({ first: 'Ana' });
    expect(splitName(null)).toEqual({});
  });

  it('confere os dígitos do CPF', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('52998224724')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
  });

  it('manda só os dados válidos', () => {
    expect(buildIndividualPrefill({
      full_name: 'Maria da Silva',
      email: 'maria@exemplo.com',
      cpf: '529.982.247-25',
      phone: '11987654321',
      city: 'São Paulo',
      state: 'sp',
      address: 'Rua A, 10',
    })).toEqual({
      first_name: 'Maria',
      last_name: 'da Silva',
      email: 'maria@exemplo.com',
      phone: '+5511987654321',
      id_number: '52998224725',
      address: { line1: 'Rua A, 10', city: 'São Paulo', state: 'SP', country: 'BR' },
    });

    expect(buildIndividualPrefill({
      full_name: 'Ana',
      email: 'sem-arroba',
      cpf: '123',
      phone: '999',
      city: null,
      state: 'São Paulo',
      address: null,
    })).toEqual({ first_name: 'Ana' });
  });
});

describe('situação da conta', () => {
  const row = (overrides: Record<string, unknown> = {}) => accountRow({
    id: 'acct_1',
    details_submitted: true,
    charges_enabled: false,
    payouts_enabled: true,
    requirements: { currently_due: [], past_due: [], disabled_reason: null },
    ...overrides,
  });

  it('classifica cada etapa', () => {
    expect(connectStatus(null)).toBe('not_started');
    expect(connectStatus(row())).toBe('active');
    expect(connectStatus(row({ details_submitted: false, payouts_enabled: false }))).toBe('incomplete');
    expect(connectStatus(row({ payouts_enabled: false, requirements: { currently_due: ['external_account'] } }))).toBe('incomplete');
    expect(connectStatus(row({ payouts_enabled: false, requirements: { disabled_reason: 'requirements.pending_verification' } }))).toBe('pending_verification');
    expect(connectStatus(row({ payouts_enabled: false, requirements: { disabled_reason: 'rejected.fraud' } }))).toBe('restricted');
  });

  it('junta pendências vencidas e atuais sem repetir', () => {
    expect(row({ requirements: { past_due: ['a'], currently_due: ['a', 'b'] } }).requirements_due).toEqual(['a', 'b']);
  });
});

describe('cartão "Conta para recebimento"', () => {
  beforeEach(() => {
    invoke.mockReset();
    dbRow = null;
  });

  it('sem conta: oferece configurar e abre o cadastro do Stripe', async () => {
    invoke.mockResolvedValue({ data: { url: 'https://connect.stripe.com/setup/x' }, error: null });
    const assign = vi.fn();
    Object.defineProperty(window, 'location', { value: { ...window.location, assign }, writable: true });

    render(<MemoryRouter><StripePayoutSetupCard psychologistId="psy-1" /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Configurar recebimentos' }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://connect.stripe.com/setup/x'));
    expect(invoke).toHaveBeenCalledWith('psychologist-stripe-connect', { body: { action: 'onboard' } });
    expect(screen.queryByRole('button', { name: /painel/ })).toBeNull();
  });

  it('cadastro pela metade: consulta o Stripe e mostra a situação atual', async () => {
    dbRow = {
      stripe_account_id: 'acct_1',
      details_submitted: false,
      charges_enabled: false,
      payouts_enabled: false,
      requirements_due: ['external_account'],
      disabled_reason: null,
    };
    invoke.mockResolvedValue({ data: { status: 'active' }, error: null });

    render(<MemoryRouter><StripePayoutSetupCard psychologistId="psy-1" /></MemoryRouter>);

    expect(await screen.findByText('Ativo')).toBeInTheDocument();
    expect(invoke).toHaveBeenCalledWith('psychologist-stripe-connect', { body: { action: 'status' } });
    expect(screen.getByRole('button', { name: /Ver painel de recebimentos/ })).toBeInTheDocument();
  });
});
