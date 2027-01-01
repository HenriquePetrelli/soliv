import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SplashScreen from '@/components/SplashScreen';
import LogoLoader from '@/components/LogoLoader';
import { LOADER_ART } from '@/components/logoLoaderArt';

// A tela de abertura do index.html e o LogoLoader mostram a mesma animação em
// sequência: se um mudar e o outro não, a logo "pula" quando o React monta.
const html = readFileSync('index.html', 'utf8');

describe('animação de carregamento da logo', () => {
  it('usa o mesmo desenho no index.html e no componente', () => {
    expect(html).toContain(`<!--logo:carregamento-->${LOADER_ART}<!--/logo:carregamento-->`);
    render(<LogoLoader label="Carregando o Veliv" />);
    const logo = screen.getByRole('img', { name: 'Carregando o Veliv' });
    expect(logo).toHaveClass('logo-loader');
    expect(logo.querySelectorAll('i').length).toBeGreaterThan(0);
  });

  it('a abertura do index.html tem o nome embaixo, o mesmo do app', () => {
    const wordmark = readFileSync('src/components/Wordmark.tsx', 'utf8').match(/<path d="([^"]+)"/)![1];
    expect(html.indexOf(wordmark)).toBeGreaterThan(html.indexOf('<!--/logo:carregamento-->'));
    render(<SplashScreen />);
    expect(screen.getByRole('img', { name: 'veliv' })).toBeInTheDocument();
  });

  it('solta sementes de todos os lados da flor', () => {
    const angles = [...LOADER_ART.matchAll(/--r:(-?\d+)deg/g)].map((m) => (Number(m[1]) + 360) % 360);
    for (const start of [0, 90, 180, 270]) {
      expect(angles.filter((a) => a >= start && a < start + 90).length).toBeGreaterThanOrEqual(4);
    }
  });

  it('mantém no index.html o movimento e a versão parada', () => {
    for (const rule of ['@keyframes logo-sway', '@keyframes logo-fly', '@keyframes logo-swing', 'prefers-reduced-motion: reduce']) {
      expect(html).toContain(rule);
    }
  });
});
