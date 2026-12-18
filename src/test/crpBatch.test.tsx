import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PsychologistData } from '@/hooks/usePsychologistManagement';
import {
  batchCrp,
  buildCfpBatchUrl,
  crpBatchQueue,
  decideCrpBatchItem,
  parseCfpBatchMessage,
  planCrpBatch,
} from '@/lib/crpBatch';
import { buildCfpBookmarkletSource, CFP_BATCH_MAX, type CfpRow } from '@/lib/crpVerification';
import { CrpBatchDialog } from '@/components/psychologist/CrpBatchDialog';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));

const NOW = new Date('2026-12-18T12:00:00Z');
const base = { email: 'x@x.com', submitted_at: '2026-01-01T00:00:00Z' };
const psych = (over: Partial<PsychologistData>): PsychologistData =>
  ({ ...base, id: 'x', full_name: 'Fulana de Tal', crp_number: '08/09958', approval_status: 'approved', ...over }) as PsychologistData;
const row = (over: Partial<CfpRow> = {}): CfpRow => ({
  situacao: 'ATIVO',
  nome: 'ADRIANA CLAUDIA BAVELLONI',
  regiao: '08ª Região - PR',
  registro: '09958',
  inscricao: '30/01/2004',
  ...over,
});

describe('Lote do CRP: fila e decisão', () => {
  it('fila: aprovados que precisam de conferência e cadastros novos sem consulta recente', () => {
    const list = [
      psych({ id: 'ok', crp_status: 'ativo', crp_verified_at: '2026-12-01T00:00:00Z' }),
      psych({ id: 'velho', crp_status: 'ativo', crp_verified_at: '2026-01-01T00:00:00Z' }),
      psych({ id: 'troca', crp_status: 'ativo', crp_verified_at: '2026-12-01T00:00:00Z', crp_pending_reason: 'troca' }),
      psych({ id: 'novo', approval_status: 'pending' }),
      psych({ id: 'novo-ok', approval_status: 'pending', crp_status: 'ativo', crp_verified_at: '2026-12-10T00:00:00Z' }),
      psych({ id: 'recusado', approval_status: 'rejected' }),
    ];
    expect(crpBatchQueue(list, NOW).map((p) => p.id)).toEqual(['troca', 'novo', 'velho']);
  });

  it('lista do lote: CRP normalizado, sem repetidos, sem ilegíveis e com limite', () => {
    expect(batchCrp('CRP 08/9958')).toBe('8/09958');
    expect(batchCrp('sem número')).toBeNull();
    const many = Array.from({ length: CFP_BATCH_MAX + 2 }, (_, i) => psych({ id: `p${i}`, crp_number: `06/${1000 + i}` }));
    const plan = planCrpBatch([psych({ id: 'a' }), psych({ id: 'b', crp_number: '8/9958' }), psych({ id: 'c', crp_number: '-' }), ...many]);
    expect(plan.crps[0]).toBe('8/09958');
    expect(plan.crps).toHaveLength(CFP_BATCH_MAX);
    expect(plan.included.map((p) => p.id).slice(0, 2)).toEqual(['a', 'b']);
    expect(plan.invalid.map((p) => p.id)).toEqual(['c']);
    expect(plan.left).toHaveLength(3);
    expect(buildCfpBatchUrl(['8/09958', '6/01234'])).toBe('https://cadastro.cfp.org.br/#veliv-lote=8%2F09958%2C6%2F01234');
  });

  it('grava sozinho só ATIVO com mesmo número e nome; o resto vai para análise', () => {
    const p = psych({ full_name: 'Adriana Cláudia Bavelloni' });
    const item = (rows: CfpRow[], error?: string) => ({ crp: '8/09958', rows, ...(error ? { error } : {}) });
    expect(decideCrpBatchItem(p, item([row(), row({ registro: '11111', nome: 'OUTRA' })]))).toEqual({ kind: 'auto', row: row() });
    expect(decideCrpBatchItem(p, item([row({ situacao: 'CANCELADO' })]))).toMatchObject({ kind: 'review', reason: 'irregular' });
    expect(decideCrpBatchItem(p, item([row({ nome: 'OUTRA PESSOA QUALQUER' })]))).toMatchObject({ kind: 'review', reason: 'nome' });
    expect(decideCrpBatchItem(p, item([]))).toMatchObject({ kind: 'review', reason: 'nao_encontrado' });
    expect(decideCrpBatchItem(p, item([row()], 'o CFP não respondeu a tempo'))).toMatchObject({ kind: 'review', reason: 'erro' });
  });

  it('lê as mensagens do atalho e ignora o resto', () => {
    expect(parseCfpBatchMessage({ source: 'veliv-cfp', type: 'batch-item', crp: '8/09958', rows: [row(), { nome: '' }], query: 'nº 09958' })).toEqual({
      type: 'item',
      item: { crp: '8/09958', rows: [row()], query: 'nº 09958' },
    });
    const done = JSON.stringify({ source: 'veliv-cfp', type: 'batch-done', stopped: true, items: [{ crp: '8/1', rows: [], error: 'x' }] });
    expect(parseCfpBatchMessage(done)).toEqual({ type: 'done', stopped: true, items: [{ crp: '8/1', rows: [], query: undefined, error: 'x' }] });
    expect(parseCfpBatchMessage({ source: 'outro', type: 'batch-item', crp: '1' })).toBeNull();
    expect(parseCfpBatchMessage('não é json')).toBeNull();
  });
});

describe('Lote do CRP: atalho na página do CFP', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
    window.location.hash = '';
    Object.defineProperty(window, 'opener', { value: null, configurable: true });
  });

  it('busca cada CRP da lista, lê a tabela e manda ao painel', async () => {
    vi.useFakeTimers();
    document.body.innerHTML = `
      <select id="uf"><option value="">Estado...</option><option value="6">São Paulo - CRP 6ª Região</option><option value="8">Paraná - CRP 8ª Região</option></select>
      <label for="reg">Número de registro</label><input id="reg" type="text" placeholder="00000">
      <button id="buscar">Buscar</button><button>Busca avançada</button>
      <div id="res"></div>`;
    const searched: string[] = [];
    // CFP falso: a busca mostra o spinner e, meio segundo depois, a tabela nova.
    document.getElementById('buscar')!.addEventListener('click', () => {
      const uf = (document.getElementById('uf') as HTMLSelectElement).value;
      const reg = (document.getElementById('reg') as HTMLInputElement).value;
      searched.push(`${uf}/${reg}`);
      const res = document.getElementById('res')!;
      res.innerHTML = '<h2>Buscando... <i class="fa-spin"></i></h2>';
      setTimeout(() => {
        const found = reg === '09958' ? '<tr><td>ATIVO</td><td>ADRIANA</td><td>08ª Região - PR</td><td>09958</td><td>30/01/2004</td></tr>' : '';
        res.innerHTML = `<h2>${found ? 1 : 0} profissionais encontradas(os)</h2><table><thead><tr><th>Situação</th><th>Nome</th><th>Região</th><th>Nº de registro</th><th>Data de Inscrição</th></tr></thead><tbody>${found}</tbody></table>`;
      }, 500);
    });
    const panel = { closed: false, postMessage: vi.fn() };
    Object.defineProperty(window, 'opener', { value: panel, configurable: true });
    window.location.hash = '#veliv-lote=8%2F09958%2C6%2F01234';

    new Function(buildCfpBookmarkletSource('https://app.veliv.test'))();
    await vi.advanceTimersByTimeAsync(30000);

    expect(searched).toEqual(['8/09958', '6/01234']);
    const messages = panel.postMessage.mock.calls.map((c) => parseCfpBatchMessage(c[0]));
    expect(panel.postMessage.mock.calls.every((c) => c[1] === 'https://app.veliv.test')).toBe(true);
    expect(messages[0]).toEqual({ type: 'start', total: 2 });
    expect(messages[1]).toMatchObject({ type: 'item', item: { crp: '8/09958', rows: [{ situacao: 'ATIVO', registro: '09958' }] } });
    expect(messages[2]).toMatchObject({ type: 'item', item: { crp: '6/01234', rows: [] } });
    expect(messages[3]).toMatchObject({ type: 'done', stopped: false, items: [{ crp: '8/09958' }, { crp: '6/01234' }] });
    expect(document.body.textContent).toContain('lote concluído: 2 de 2');
  });

  it('CFP sem resposta: marca o erro e segue para o próximo', async () => {
    vi.useFakeTimers();
    document.body.innerHTML = `
      <select id="uf"><option value="8">Paraná - CRP 8ª Região</option></select>
      <label for="reg">Número de registro</label><input id="reg" type="text">
      <button>Buscar</button>`;
    const panel = { closed: false, postMessage: vi.fn() };
    Object.defineProperty(window, 'opener', { value: panel, configurable: true });
    window.location.hash = '#veliv-lote=8%2F1';
    new Function(buildCfpBookmarkletSource('https://app.veliv.test'))();
    await vi.advanceTimersByTimeAsync(40000);
    const done = panel.postMessage.mock.calls.map((c) => parseCfpBatchMessage(c[0])).find((m) => m?.type === 'done');
    expect(done).toMatchObject({ items: [{ crp: '8/1', error: 'o CFP não respondeu a tempo' }] });
  });
});

describe('Lote do CRP: painel', () => {
  beforeEach(() => {
    vi.spyOn(window, 'focus').mockImplementation(() => {});
  });

  const send = (data: unknown, origin = 'https://cadastro.cfp.org.br') =>
    act(() => {
      window.dispatchEvent(new MessageEvent('message', { data, origin }));
    });

  it('grava ATIVO sozinho, aprova o cadastro novo e manda o resto para análise', async () => {
    const queue = [
      psych({ id: 'novo', full_name: 'Adriana Cláudia Bavelloni', approval_status: 'pending' }),
      psych({ id: 'velha', full_name: 'Bruna Souza Lima', crp_number: '06/01234' }),
    ];
    const open = vi.spyOn(window, 'open').mockReturnValue({} as Window);
    const verifyCrp = vi.fn(async (id: string) => ({ success: true as const, data: queue.find((p) => p.id === id)! }));
    const approve = vi.fn().mockResolvedValue({ success: true });
    const onReview = vi.fn();
    const onFinished = vi.fn();
    render(
      <CrpBatchDialog open onOpenChange={vi.fn()} queue={queue} current={queue} verifyCrp={verifyCrp} approve={approve} onReview={onReview} onFinished={onFinished} />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Abrir CFP e começar/ }));
    expect(open).toHaveBeenCalledWith('https://cadastro.cfp.org.br/#veliv-lote=8%2F09958%2C6%2F01234', 'veliv-cfp');

    // Outro site não conta.
    send({ source: 'veliv-cfp', type: 'batch-item', crp: '8/09958', rows: [row()] }, 'https://malicioso.example');
    expect(verifyCrp).not.toHaveBeenCalled();

    send({ source: 'veliv-cfp', type: 'batch-item', crp: '8/09958', rows: [row()], query: 'nº 09958' });
    send({ source: 'veliv-cfp', type: 'batch-item', crp: '6/01234', rows: [row({ nome: 'BRUNA SOUZA LIMA', regiao: '06ª Região - SP', registro: '01234', situacao: 'CANCELADO' })] });
    // O fim repete os itens: não grava de novo.
    send({ source: 'veliv-cfp', type: 'batch-done', items: [{ crp: '8/09958', rows: [row()] }] });

    await waitFor(() => expect(onFinished).toHaveBeenCalled());
    expect(verifyCrp).toHaveBeenCalledTimes(1);
    expect(verifyCrp).toHaveBeenCalledWith('novo', expect.objectContaining({ registro: '09958' }), 'Verificação em lote no CFP: "nº 09958"');
    expect(approve).toHaveBeenCalledWith('novo');
    expect(screen.getByText('ATIVO · aprovado')).toBeInTheDocument();
    expect(screen.getByText(/CFP não mostra ATIVO/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Analisar/ }));
    expect(onReview).toHaveBeenCalledWith(queue[1], expect.objectContaining({ rows: [expect.objectContaining({ situacao: 'CANCELADO' })] }));
  });

  it('sem aprovação automática: só grava a conferência', async () => {
    const queue = [psych({ id: 'novo', full_name: 'Adriana Cláudia Bavelloni', approval_status: 'pending' })];
    vi.spyOn(window, 'open').mockReturnValue({} as Window);
    const verifyCrp = vi.fn(async () => ({ success: true as const, data: queue[0] }));
    const approve = vi.fn();
    render(<CrpBatchDialog open onOpenChange={vi.fn()} queue={queue} current={queue} verifyCrp={verifyCrp} approve={approve} onReview={vi.fn()} onFinished={vi.fn()} />);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Abrir CFP e começar/ }));
    send({ source: 'veliv-cfp', type: 'batch-done', items: [{ crp: '8/09958', rows: [row()] }] });
    expect(await screen.findByText('ATIVO · conferido')).toBeInTheDocument();
    expect(approve).not.toHaveBeenCalled();
  });

  it('avisa quando o atalho instalado é o antigo', async () => {
    vi.spyOn(window, 'open').mockReturnValue({} as Window);
    render(<CrpBatchDialog open onOpenChange={vi.fn()} queue={[psych({})]} current={[]} verifyCrp={vi.fn()} approve={vi.fn()} onReview={vi.fn()} onFinished={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Abrir CFP e começar/ }));
    send({ source: 'veliv-cfp', type: 'ready' });
    expect(await screen.findByText(/versão antiga/)).toBeInTheDocument();
  });
});
