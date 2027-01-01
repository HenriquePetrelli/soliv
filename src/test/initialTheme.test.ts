import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

// O tema é aplicado pelo index.html antes da tela de abertura; se ele e o
// ThemeProvider discordarem, o app abre de uma cor e troca quando o React monta.
const html = readFileSync('index.html', 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)![1];
const root = document.documentElement;

const open = (saved: string | null, deviceDark: boolean) => {
  localStorage.clear();
  if (saved) localStorage.setItem('theme', saved);
  vi.stubGlobal('matchMedia', () => ({ matches: deviceDark }));
  root.className = '';
  new Function(script)();
  return root.className;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  root.className = '';
  root.style.colorScheme = '';
});

describe('tema na abertura do app', () => {
  it.each([
    [null, true, 'light'],
    [null, false, 'light'],
    ['light', true, 'light'],
    ['dark', false, 'dark'],
    ['system', true, 'dark'],
    ['system', false, 'light'],
  ])('escolha %s com aparelho escuro=%s abre no %s', (saved, deviceDark, expected) => {
    expect(open(saved, deviceDark)).toBe(expected);
    expect(root.style.colorScheme).toBe(expected);
  });

  it('abre no claro se o armazenamento estiver bloqueado', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    root.className = '';
    new Function(script)();
    expect(root.className).toBe('light');
  });

  it('vem antes dos estilos e da tela de abertura, com o mesmo padrão do app', () => {
    expect(html.indexOf('<script>')).toBeLessThan(html.indexOf('<style>'));
    expect(html).not.toContain('prefers-color-scheme: dark) {');
    expect(readFileSync('src/App.tsx', 'utf8')).toContain('defaultTheme="light"');
  });
});
