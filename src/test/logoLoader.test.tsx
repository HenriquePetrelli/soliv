import { readFileSync } from 'node:fs';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import LogoLoader from '@/components/LogoLoader';
import { LOADER_FLOWER, LOADER_SEED } from '@/components/logoLoaderArt';

// A tela de abertura do index.html e o LogoLoader mostram a mesma animação em
// sequência: se um mudar e o outro não, a logo "pula" quando o React monta.
const html = readFileSync('index.html', 'utf8');

describe('animação de carregamento da logo', () => {
  it('usa o mesmo desenho no index.html e no componente', () => {
    expect(html).toContain(`<!--logo:flor-->${LOADER_FLOWER}<!--/logo:flor-->`);
    expect(html).toContain(`<!--logo:semente-->${LOADER_SEED}<!--/logo:semente-->`);
  });

  it('usa o mesmo trajeto das sementes nos dois lugares', () => {
    const { container } = render(<LogoLoader label="Carregando o Veliv" />);
    expect(screen.getByRole('img', { name: 'Carregando o Veliv' })).toBeInTheDocument();
    const normalize = (style: string) => style.replace(/\s/g, '').replace(/;$/, '');
    const fromComponent = [...container.querySelectorAll('.seed')].map((el) => normalize(el.getAttribute('style') ?? ''));
    const fromHtml = [...html.matchAll(/<use class="seed"[^>]*style="([^"]+)"/g)].map((m) => normalize(m[1]));
    expect(fromComponent.length).toBeGreaterThan(0);
    expect(fromComponent).toEqual(fromHtml);
  });

  it('usa o mesmo movimento no index.html e no index.css', () => {
    const frames = (source: string, name: string) =>
      source.match(new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\s*\\}\\n`))?.[1].replace(/\s+/g, ' ').trim();
    const css = readFileSync('src/index.css', 'utf8');
    expect(frames(html, 'app-shell-fly')).toBeTruthy();
    expect(frames(html, 'app-shell-fly')).toBe(frames(css, 'logo-loader-fly'));
  });
});
