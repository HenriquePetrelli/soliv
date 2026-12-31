"""Desenha a logo do Veliv (dente-de-leão "Ao vento") em SVG. Só usa a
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
    'dark': dict(back='#46559E', mid='#7C95EE', front='#B9CCFF', deep='#8FA9FF'),
    # Sobre o azul da marca (ícones do app).
    'white': dict(back='#8C9BFF', mid='#C4D0FF', front='#FFFFFF', deep='#FFFFFF'),
    'mask': dict(back='#FFFFFF', mid='#FFFFFF', front='#FFFFFF', deep='#FFFFFF'),
    # Na animação as cores vêm do CSS (tema claro/escuro).
    'css': dict(back='back', mid='mid', front='front', deep='deep'),
}
BRAND = '#4749F9'

# sementes na flor, fios por semente, espessura, fios e espessura das sementes soltas
DETAIL = {
    'hi': dict(n=120, m=17, w=.30, seed_m=26, seed_w=.42),
    'mid': dict(n=64, m=11, w=.52, seed_m=16, seed_w=.62),
    'load': dict(n=44, m=9, w=.70, seed_m=11, seed_w=.80),
    'anim': dict(n=52, m=12, w=.48, seed_m=17, seed_w=.52),
    'lo': dict(n=26, m=7, w=1.15, seed_m=9, seed_w=1.25),
    'bold': dict(n=20, m=6, w=1.9, seed_m=6, seed_w=2.1),
}


def norm(v):
    k = math.sqrt(sum(a * a for a in v)) or 1
    return [a / k for a in v]


def cross(a, b):
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]


def num(v):
    s = f'{v:.1f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def pt(x, y):
    return f'{num(x)} {num(y)}'


class Art:
    """Junta os traços por profundidade, cor e espessura para o arquivo ficar pequeno."""

    def __init__(self, colors):
        self.c, self.css, self.g = colors, colors['back'] == 'back', {}

    def stroke(self, color):
        return f'style="stroke:var(--logo-{color})"' if self.css else f'stroke="{color}"'

    def fill(self, color):
        return f'style="fill:var(--logo-{color})"' if self.css else f'fill="{color}"'

    def line(self, z, color, w, d):
        self.g.setdefault((round(z), color, round(w, 2)), []).append(d)

    def lines(self):
        items = sorted(self.g.items(), key=lambda k: k[0][0])
        self.g = {}
        return ''.join(
            f'<path {self.stroke(c)} stroke-width="{w}" stroke-linecap="round" fill="none" d="{"".join(d)}"/>'
            for (_, c, w), d in items)

    def tint(self, u):
        return self.c['back'] if u < -.25 else self.c['mid'] if u < .35 else self.c['front']

    def tuft(self, u, x, y, z0, m, length, w, phi, rnd, color=None):
        """Leque de fios em volta da direção u, a partir de (x, y)."""
        t = norm(cross(u, [0, 1, .13] if abs(u[1]) < .9 else [1, 0, .1]))
        b = cross(u, t)
        o = rnd.random() * 6.28
        for j in range(m):
            a = o + 6.2832 * j / m
            f = phi * (.86 + .24 * rnd.random())
            l = length * (.9 + .2 * rnd.random())
            q = [math.cos(a) * t[k] + math.sin(a) * b[k] for k in range(3)]
            v = [u[k] * math.cos(f) + q[k] * math.sin(f) for k in range(3)]
            h = [u[k] * math.cos(f * .55) + q[k] * math.sin(f * .55) for k in range(3)]
            self.line(z0 + v[2] * 2, color or self.tint(u[2] + v[2] * .3), w,
                      f'M{pt(x, y)}Q{pt(x + h[0] * l * .55, y + h[1] * l * .55)} {pt(x + v[0] * l, y + v[1] * l)}')

    def head(self, cx, cy, r, detail, keep, seed=3):
        d, rnd = DETAIL[detail], random.Random(seed)
        n, m, w = d['n'], d['m'], d['w']
        for i in range(n):
            y = 1 - 2 * (i + .5) / n
            k = math.sqrt(1 - y * y)
            a = i * 2.39996 + .4
            u = norm([k * math.cos(a) + rnd.gauss(0, .05), y + rnd.gauss(0, .05), k * math.sin(a) + rnd.gauss(0, .05)])
            if not keep(u, rnd):
                continue
            l = r * .66 * (.96 + .08 * rnd.random())
            x1, y1, r0 = cx + u[0] * l, cy + u[1] * l, r * .13
            self.line(u[2] * 5 - 3, self.tint(u[2]), w * 1.15, f'M{pt(cx + u[0] * r0, cy + u[1] * r0)}L{pt(x1, y1)}')
            self.line(u[2] * 5 - 2, self.c['deep'], w * (1.6 if detail in ('lo', 'bold') else 2.6),
                      f'M{pt(cx + u[0] * r0, cy + u[1] * r0)}L{pt(cx + u[0] * r * .27, cy + u[1] * r * .27)}')
            self.tuft(u, x1, y1, u[2] * 5, m, r * .36, w, 1.02, rnd)
        return self.lines() + f'<circle cx="{cx}" cy="{cy}" r="{num(r * .145)}" {self.fill(self.c["deep"])}/>'

    def seed(self, scale, detail, seed):
        d = DETAIL[detail]
        w = d['seed_w'] / max(scale, .55) ** .75
        self.tuft(norm([0, -1, .35]), 0, -10, 0, d['seed_m'], 13, w, 1.12, random.Random(seed),
                  self.c['front'] if scale > .8 else self.c['mid'])
        return (self.lines()
                + f'<path {self.stroke(self.c["front"])} stroke-width="{num(w * 1.35)}" stroke-linecap="round" fill="none" d="M0 -10C.6 -3 -.4 3 0 9"/>'
                + f'<path {self.fill(self.c["deep"])} d="M0 7C1.5 9.5 1.9 13 .5 17.5Q0 18.6 -.5 17.5C-1.900 13 -1.5 9.5 0 7Z"/>')

    def stem(self, x0, y0, x1, y1, bend, w0=1.9, w1=2.9, shine=True):
        mx, my = (x0 + x1) / 2 + bend, (y0 + y1) / 2
        left, right, mid = [], [], []
        for i in range(13):
            t = i / 12
            x = (1 - t) ** 2 * x0 + 2 * t * (1 - t) * mx + t * t * x1
            y = (1 - t) ** 2 * y0 + 2 * t * (1 - t) * my + t * t * y1
            dx = 2 * (1 - t) * (mx - x0) + 2 * t * (x1 - mx)
            dy = 2 * (1 - t) * (my - y0) + 2 * t * (y1 - my)
            k, w = math.hypot(dx, dy), (w0 + (w1 - w0) * t) / 2
            left.append((x - dy / k * w, y + dx / k * w))
            right.append((x + dy / k * w, y - dx / k * w))
            mid.append((x + dy / k * w * .35, y - dx / k * w * .35))
        path = lambda pts: 'M' + 'L'.join(f'{x:.2f} {y:.2f}' for x, y in pts)
        out = f'<path {self.fill(self.c["deep"])} d="{path(left + right[::-1])}Z"/>'
        if shine:
            out += (f'<path {self.stroke(self.c["mid"])} stroke-width="{num(w0 * .28)}" stroke-linecap="round" fill="none" '
                    f'd="{path(mid[2:-1])}"/>')
        return out

    def bracts(self, x, y, s):
        f = self.fill(self.c['deep'])
        out = f'<path {f} d="M-3.5 -1C-2.5 3 2.5 3 3.5 -1C3 -4 -3 -4 -3.5 -1Z"/>'
        for a, k in ((-1, 1), (1, 1), (-1, .6), (1, .6)):
            out += (f'<path {f} d="M{num(a * 1.5 * k)} 0C{num(a * 5 * k)} -.5 {num(a * 7 * k)} 3 {num(a * 6.5 * k)} 8'
                    f'C{num(a * 5 * k)} 5 {num(a * 3 * k)} 3.5 {num(a * k)} 2.5Z"/>')
        return f'<g transform="translate({x} {y}) scale({s})">{out}</g>'


def windy(u, rnd):
    """Metade esquerda cheia; à direita quase tudo já voou."""
    return u[0] < .12 + rnd.gauss(0, .16) or (u[0] < .55 and rnd.random() < .25)


# x, y, rotação, escala e sorteio de cada semente solta
FLYING = [(66, 36, 62, .62, 1), (74, 16, 48, .55, 2), (86, 40, 75, .5, 3), (72, 58, 86, .42, 4), (95, 18, 55, .38, 5)]
VIEWBOX = '2 3 100 97'  # justo em volta do desenho
SQUARE = '1.5 1.5 101 101'


def flower(art, detail, keep=windy):
    stem = (36, 42, 30, 99, 5) + ((3.6, 4.8, False) if detail == 'bold' else ())
    return art.stem(*stem) + art.bracts(36, 47.5, .6) + art.head(36, 42, 32, detail, keep)


def logo(theme, detail):
    art = Art(COLORS[theme])
    seeds = FLYING if detail in ('hi', 'mid', 'load') else FLYING[:3] if detail == 'lo' else [(74, 20, 50, .8, 2), (84, 45, 76, .72, 3)]
    return flower(art, detail) + ''.join(
        f'<g transform="translate({x} {y}) rotate({a}) scale({s})">{art.seed(s, detail, r)}</g>' for x, y, a, s, r in seeds)


def svg(inner, box=VIEWBOX):
    w, h = box.split()[2:]
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}" width="{w}" height="{h}">{inner}</svg>\n'


def write(path, text):
    p = ROOT / path
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text)
    print(f'ok {path} ({len(text) / 1024:.1f} KB)')


write('public/veliv-logo.svg', svg(logo('light', 'mid')))
write('public/veliv-logo-dark.svg', svg(logo('dark', 'mid')))
write('public/favicon.svg',
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="512" height="512">'
      f'<rect width="100" height="100" rx="22" fill="{BRAND}"/>'
      f'<g transform="translate(9 9) scale(.82)">{logo("mask", "bold")}</g></svg>\n')
write('assets/logo/detalhada.svg', svg(logo('light', 'hi'), SQUARE))
write('assets/logo/branca.svg', svg(logo('white', 'load'), SQUARE))
write('assets/logo/silhueta.svg', svg(logo('mask', 'lo'), SQUARE))
write('assets/logo/silhueta-negrito.svg', svg(logo('mask', 'bold'), SQUARE))

# ---- Animação de carregamento -------------------------------------------------
# Cada semente que se solta ocupa o lugar de uma das sementes da flor. As
# posições são em px, com a flor em 160 px de largura (100 unidades do desenho).
LOOSE = 20
HEAD = (36, 42, 32)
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
        return u[2] < -.3 or u[2] > .55 or r.random() < .3

    cx, cy, r = HEAD
    head = flower(art, 'anim', keep)
    items = []
    for i, (ux, uy, uz) in enumerate(seeds):
        x0, y0 = cx + ux * r * .66, cy + uy * r * .66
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
    seed = art.seed(.76, 'anim', 1)
    return (f'<svg class="flower" viewBox="0 0 100 100"><defs><g id="veliv-seed" transform="translate(0 10)">{seed}</g></defs>'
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
