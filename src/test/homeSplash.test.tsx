import { lazy, Suspense } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { BrowserRouter, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ value: { user: { id: 'u1' } as { id: string } | null, loading: false } }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => auth.value }));

import HomeSplash from '@/components/HomeSplash';
import { finishHomeSplash, resetHomeSplash } from '@/lib/homeSplash';

const splash = () => screen.queryByRole('img', { name: 'Carregando o Veliv' });
const Go = ({ to }: { to: string }) => {
  const navigate = useNavigate();
  return <button onClick={() => navigate(to)}>{to}</button>;
};
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <HomeSplash />
      <Go to="/home" />
    </MemoryRouter>,
  );

describe('abertura como carregamento da primeira tela inicial', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    auth.value = { user: { id: 'u1' }, loading: false };
    resetHomeSplash();
  });
  afterEach(() => void vi.useRealTimers());

  it('depois do login, cobre a Home até ela avisar que está pronta', () => {
    open('/entrar');
    expect(splash()).toBeNull();
    fireEvent.click(screen.getByText('/home'));
    expect(splash()).toBeInTheDocument();
    act(finishHomeSplash);
    act(() => void vi.advanceTimersByTime(1_500));
    expect(splash()).toBeNull();
  });

  it('não fica presa se a Home não responder', () => {
    open('/home');
    expect(splash()).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(10_000));
    act(() => void vi.advanceTimersByTime(1_500));
    expect(splash()).toBeNull();
  });

  it('quem abriu outra tela primeiro vai para a Home com o skeleton', () => {
    open('/sounds');
    fireEvent.click(screen.getByText('/home'));
    expect(splash()).toBeNull();
  });
});

describe('troca de tela', () => {
  it('mostra o skeleton na hora, sem esperar o código da tela nova', () => {
    const Slow = lazy(() => new Promise<never>(() => {}));
    window.history.pushState({}, '', '/a');
    render(
      <BrowserRouter useTransitions={false}>
        <Suspense fallback={<p>skeleton</p>}>
          <Routes>
            <Route path="/a" element={<Go to="/b" />} />
            <Route path="/b" element={<Slow />} />
          </Routes>
        </Suspense>
      </BrowserRouter>,
    );
    fireEvent.click(screen.getByText('/b'));
    expect(screen.getByText('skeleton')).toBeVisible();
    // O App usa a mesma opção: sem ela, a tela antiga fica parada.
    expect(readFileSync('src/App.tsx', 'utf8')).toContain('<BrowserRouter useTransitions={false}>');
  });
});
