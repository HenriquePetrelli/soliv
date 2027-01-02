import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Landing from '@/pages/Landing';
import { LOGIN_PATH } from '@/lib/authPaths';
import { getPageSeo } from '@/lib/seo';
import { ROUTE_PERMISSIONS } from '@/lib/routePermissions';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));

describe('Página de apresentação', () => {
  it('mostra a promessa e leva para criar conta e para o login', () => {
    render(
      <MemoryRouter>
        <Landing />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Ajuda emocional na hora em que você precisa');
    const header = screen.getByRole('banner');
    expect(within(header).getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', LOGIN_PATH);
    expect(screen.getByRole('link', { name: 'Começar grátis' })).toHaveAttribute('href', '/patient-signup');
  });

  it('dá destaque ao SOS, com seção própria e atalho no topo', () => {
    const { container } = render(
      <MemoryRouter>
        <Landing />
      </MemoryRouter>,
    );
    expect(container.querySelector('section#sos')).not.toBeNull();
    expect(screen.getByRole('link', { name: /Como funciona o SOS/ })).toHaveAttribute('href', '#sos');
  });

  it('a escolha no começo troca a página inteira', () => {
    const { container } = render(
      <MemoryRouter>
        <Landing />
      </MemoryRouter>,
    );
    const toggle = within(screen.getByRole('group', { name: 'Escolha o seu perfil' }));
    expect(toggle.getByRole('button', { name: 'Sou paciente' })).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelector('section#pacientes')).not.toBeNull();
    expect(container.querySelector('section#psicologos')).toBeNull();

    fireEvent.click(toggle.getByRole('button', { name: 'Sou psicólogo' }));
    expect(toggle.getByRole('button', { name: 'Sou psicólogo' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Atenda online');
    expect(container.querySelector('section#psicologos')).not.toBeNull();
    ['pacientes', 'sos', 'respire', 'planos'].forEach((id) => expect(container.querySelector(`section#${id}`)).toBeNull());
    expect(container.querySelector('a[href="/patient-signup"]')).toBeNull();
    expect(screen.getByText('Como e quando eu recebo?')).toBeInTheDocument();
    expect(screen.queryByText('Posso usar de graça?')).toBeNull();
  });

  it.each(['/?para=psicologo', '/#psicologos'])('abre direto na página do psicólogo em %s', (url) => {
    const { container } = render(
      <MemoryRouter initialEntries={[url]}>
        <Landing />
      </MemoryRouter>,
    );
    expect(container.querySelector('section#psicologos')).not.toBeNull();
  });

  it('deixa experimentar a respiração sem conta', () => {
    const { container } = render(
      <MemoryRouter>
        <Landing />
      </MemoryRouter>,
    );
    expect(container.querySelector('section#respire')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Começar a respirar/ }));
    fireEvent.click(screen.getByRole('button', { name: /Pausar/ }));
    expect(screen.getByRole('button', { name: /Continuar/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Recomeçar/ })).toBeInTheDocument();
  });

  it('mantém o CVV 188 e o SAMU 192 à vista', () => {
    render(
      <MemoryRouter>
        <Landing />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'CVV 188' })).toHaveAttribute('href', 'tel:188');
    expect(screen.getByRole('link', { name: 'SAMU 192' })).toHaveAttribute('href', 'tel:192');
  });

  it('o login em /entrar é público e tem SEO próprio', () => {
    expect(ROUTE_PERMISSIONS.public).toContain(LOGIN_PATH);
    expect(getPageSeo(LOGIN_PATH).isPublic).toBe(true);
  });
});
