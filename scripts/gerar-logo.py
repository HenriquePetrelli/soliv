"""Desenha a logo do Veliv (dente-de-leão "Esfera ao vento") em SVG. Só usa a
biblioteca padrão do Python.

Uso (na raiz do projeto):
    python3 scripts/gerar-logo.py
    node scripts/gerar-imagens-logo.mjs
    python3 scripts/gerar-icones-android.py assets/logo android/app/src/main/res

Gera:
  public/veliv-logo.svg, -dark   logo do app (tema claro e escuro)
  public/favicon.svg             aba do navegador
  assets/logo/*.svg              fontes dos ícones, da abertura e das imagens
  src/components/logoLoaderArt.ts e o trecho marcado do index.html
                                 a flor e a semente da animação de carregamento

O desenho é sorteado com semente fixa: rodar de novo dá sempre o mesmo resultado.
"""
import math
import random
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

COLORS = {
    'light': dict(back='#B4CBFF', mid='#7E9FFF', front='#4749F9', deep='#2225C3'),
    'dark': dict(back='#50659F', mid='#7F9CF0', front='#B9CCFF', deep='#8FA9FF'),
    # Sobre o azul da marca (ícones do app).
    'white': dict(back='#A3B4FF', mid='#C3D2FF', front='#FFFFFF', deep='#FFFFFF'),
    'mask': dict(back='#FFFFFF', mid='#FFFFFF', front='#FFFFFF', deep='#FFFFFF'),
    # Na animação as cores vêm do CSS (tema claro/escuro).
    'css': dict(back='back', mid='mid', front='front', deep='deep'),
}
BRAND = '#4749F9'

# O desenho é um só em todos os tamanhos (pedido de Henrique). Onde a logo fica
# minúscula (aba do navegador, barra de avisos) só o traço engrossa.
HEAD = (36, 40, 32)   # centro e raio da flor
HEAD_W, SEED_W, STEM_W = 1.19, 1.48, 2.88
BOLD = 1.5


def norm(v):
    k = math.sqrt(sum(a * a for a in v)) or 1
    return [a / k for a in v]


def cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def num(v, digits=1):
    s = f'{v:.{digits}f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def pt(x, y):
    return f'{num(x)} {num(y)}'


def polar(x, y, r, degrees):
    a = math.radians(degrees)
    return x + r * math.cos(a), y + r * math.sin(a)


def tuft(u, x, y, m, length, phi, rnd):
    """Estrela de fios em volta da direção u (em 3D), a partir de (x, y)."""
    t = norm(cross(u, [0, 1, .13] if abs(u[1]) < .9 else [1, 0, .1]))
    b = cross(u, t)
    o = rnd.random() * 6.28
    d = ''
    for j in range(m):
        a = o + 6.2832 * j / m
        f = phi * (.86 + .24 * rnd.random())
        l = length * (.9 + .2 * rnd.random())
        q = [math.cos(a) * t[k] + math.sin(a) * b[k] for k in range(3)]
        v = [u[k] * math.cos(f) + q[k] * math.sin(f) for k in range(3)]
        h = [u[k] * math.cos(f * .55) + q[k] * math.sin(f * .55) for k in range(3)]
        d += f'M{pt(x, y)}Q{pt(x + h[0] * l * .55, y + h[1] * l * .55)} {pt(x + v[0] * l, y + v[1] * l)}'
    return d


class Art:
    def __init__(self, colors, bold=1):
        self.c, self.css, self.bold = colors, colors['back'] == 'back', bold

    def line(self, color, w, d):
        k = self.c[color]
        paint = f'style="stroke:var(--logo-{k})"' if self.css else f'stroke="{k}"'
        return f'<path {paint} stroke-width="{num(w * self.bold, 2)}" stroke-linecap="round" fill="none" d="{d}"/>'

    def fill(self, color):
        k = self.c[color]
        return f'style="fill:var(--logo-{k})"' if self.css else f'fill="{k}"'

    def head(self, keep):
        """38 sementes numa esfera, em três tons: do fundo para a frente."""
        cx, cy, r = HEAD
        rnd, n = random.Random(3), 38
        rods, tufts = {}, {}
        for i in range(n):
            y = 1 - 2 * (i + .5) / n
            k, a = math.sqrt(1 - y * y), i * 2.39996 + .5
            u = (k * math.cos(a), y, k * math.sin(a))
            if u[2] < -.55 or not keep(u, rnd):
                continue
            tone = 'back' if u[2] < -.2 else 'mid' if u[2] < .35 else 'front'
            x1, y1 = cx + u[0] * r * .68, cy + u[1] * r * .68
            rods[tone] = rods.get(tone, '') + f'M{pt(cx + u[0] * r * .1, cy + u[1] * r * .1)}L{pt(x1, y1)}'
            tufts[tone] = tufts.get(tone, '') + tuft(u, x1, y1, 7, r * .35, 1.05, random.Random(int(u[0] * 999)))
        out = ''.join(self.line(t, HEAD_W * 1.1, rods[t]) + self.line(t, HEAD_W, tufts[t])
                      for t in ('back', 'mid', 'front') if t in rods)
        return out + f'<circle cx="{cx}" cy="{cy}" r="{num(r * .13)}" {self.fill("deep")}/>'

    def seed(self, scale, w=SEED_W):
        """Semente solta: pluma em cima, fio e grão embaixo. Mesma espessura em qualquer escala."""
        w, d = w / scale, ''
        for j in range(5):
            b = -1 + j / 2
            d += (f'M0 -7Q{pt(*polar(0, -7, 15 * .55, -90 + b * 62 * .45))} '
                  f'{pt(*polar(0, -7, 15 * (1 - .12 * abs(b)), -90 + b * 62))}')
        return (self.line('mid', w * .85, d) + self.line('front', w, 'M0 -7V9')
                + f'<path {self.fill("deep")} d="M0 6C2.3 8.5 2.5 13 0 18C-2.5 13 -2.3 8.5 0 6Z"/>')

    def stem(self):
        return self.line('deep', STEM_W, 'M36 40C38 65.7 35 84.5 30 97')


def windy(u, _):
    """No alto, à direita, as sementes já voaram."""
    return not (u[0] > .15 and u[1] < .3)


# x, y, rotação e escala de cada semente solta
FLYING = [(64, 26, 52, .72), (83, 8, 46, .6), (87, 34, 70, .58), (74, 52, 86, .48)]
VIEWBOX = '5 -4.5 95.2 103.5'  # justo em volta do desenho
SQUARE = '.6 -4.65 104 104'


def logo(theme, bold=1):
    art = Art(COLORS[theme], bold)
    return art.stem() + art.head(windy) + ''.join(
        f'<g transform="translate({x} {y}) rotate({a}) scale({s})">{art.seed(s)}</g>' for x, y, a, s in FLYING)


def svg(inner, box=VIEWBOX):
    w, h = box.split()[2:]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}" width="{w}" height="{h}">{inner}</svg>\n'


def write(path, text):
    p = ROOT / path
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text)
    print(f'ok {path} ({len(text) / 1024:.1f} KB)')


write('public/veliv-logo.svg', svg(logo('light')))
write('public/veliv-logo-dark.svg', svg(logo('dark')))
write('public/favicon.svg',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512">'
      f'<rect width="100" height="100" rx="22" fill="{BRAND}"/>'
      f'<g transform="translate(7.9 12.1) scale(.8)">{logo("mask", BOLD)}</g></svg>\n')
write('assets/logo/detalhada.svg', svg(logo('light'), SQUARE))
write('assets/logo/branca.svg', svg(logo('white'), SQUARE))
write('assets/logo/silhueta.svg', svg(logo('mask'), SQUARE))
write('assets/logo/silhueta-negrito.svg', svg(logo('mask', BOLD), SQUARE))

# ---- Animação de carregamento -------------------------------------------------
# Cada semente que se solta ocupa o lugar de uma das sementes da flor. As
# posições são em px, com a flor em 160 px de largura (100 unidades do desenho).
LOOSE = 20
PX = 1.6


def loose_seeds(rnd):
    """Sementes que se soltam, em volta da flor inteira, na ordem em que saem."""
    out = []
    for i in range(LOOSE):
        a = 6.2832 * (i + .5) / LOOSE + rnd.gauss(0, .07)
        z = rnd.uniform(-.1, .62) if i % 2 else rnd.uniform(-.1, .2)
        k = math.sqrt(1 - z * z)
        out.append((math.cos(a) * k, math.sin(a) * k, z))
    # Passo 7 entre 20 posições: as saídas vão se alternando pelos lados.
    return [out[(i * 7 + 17) % LOOSE] for i in range(LOOSE)]


def loader(art):
    rnd = random.Random(11)
    seeds = loose_seeds(random.Random(5))

    def keep(u, r):
        # Miolo ralo na borda: quem completa a volta são as sementes soltas.
        return u[2] > .5 or r.random() < .35

    cx, cy, r = HEAD
    head = art.stem() + art.head(keep)
    items = []
    for i, (ux, uy, uz) in enumerate(seeds):
        x0, y0 = cx + ux * r * .68, cy + uy * r * .68
        r0 = math.degrees(math.atan2(ux, -uy))
        near = rnd.random()                         # 0 longe, 1 perto de quem olha
        wind = rnd.uniform(44, 72) * (.75 + .5 * near)
        x1 = ux * 30 + wind if ux > -.25 else ux * rnd.uniform(50, 66) + wind * rnd.uniform(0, .45)
        y1 = uy * 26 - rnd.uniform(22, 48)
        kick = rnd.uniform(6, 10)
        lean = rnd.uniform(12, 34) * (1 if x1 > 0 else -1)
        v = {
            'x0': f'{num((ux * kick) * PX)}px', 'y0': f'{num((uy * kick) * PX)}px',
            'xm': f'{num((ux * kick * 2.2 + x1 * .3) * PX)}px', 'ym': f'{num((uy * kick * 2.2 + y1 * .24) * PX)}px',
            'x1': f'{num((x1) * PX)}px', 'y1': f'{num((y1) * PX)}px',
            'b': f'{num((rnd.uniform(1.6, 3.6)) * PX)}px',
            'r': f'{round(r0)}deg', 'l': f'{round(lean)}deg', 'a': f'{round(rnd.uniform(14, 26)) * rnd.choice((-1, 1))}deg',
            't': f'{round(math.degrees(math.asin(uz)))}deg', 'y': f'{round(rnd.uniform(25, 55))}deg',
            's': f'{.36 + .4 * near:.2f}',
            'd': f'{i * 4.6 / LOOSE + rnd.uniform(0, .16):.2f}s',
        }
        style = f'left:{num(x0 * PX)}px;top:{num(y0 * PX)}px;' + ';'.join(f'--{k}:{w}' for k, w in v.items())
        items.append(f'<i style="{style}"><b><svg viewBox="-16 -16 32 46"><use href="#veliv-seed"/></svg></b></i>')
    # O desenho da semente fica com a copa em 0,0: é o ponto em que ela balança.
    seed = art.seed(.76, HEAD_W)
    return (f'<svg class="flower" viewBox="0 0 100 100"><defs><g id="veliv-seed" transform="translate(0 7)">{seed}</g></defs>'
            f'<circle cx="{cx}" cy="{cy}" r="{r - 2}" style="fill:var(--logo-mid)" opacity=".07"/>{head}</svg>'
            + ''.join(items))


loader_art = loader(Art(COLORS['css']))
write('src/components/logoLoaderArt.ts',
      '// Gerado por scripts/gerar-logo.py. Não editar à mão.\n'
      '// O mesmo desenho está no index.html (#app-shell), onde também fica o CSS do movimento.\n'
      f"export const LOADER_ART =\n  '{loader_art}';\n")

html = ROOT / 'index.html'
text, n = re.subn(r'(<!--logo:carregamento-->).*?(<!--/logo:carregamento-->)', lambda m: m[1] + loader_art + m[2],
                  html.read_text(), flags=re.S)
print(f'{"ok" if n == 1 else "FALTA O MARCADOR"} index.html')
html.write_text(text)
