"""Gera os ícones e a tela de abertura do app Android a partir do logo.

Uso (na raiz do projeto, precisa do Pillow: pip install pillow):
    python3 scripts/gerar-icones-android.py assets/logo android/app/src/main/res

Rodar de novo sempre que a logo mudar, depois de gerar-logo.py e
gerar-imagens-logo.mjs (que criam os PNG de assets/logo). Gera: ícone do app (quadrado, redondo,
adaptativo e monocromático do Android 13+), ícone da barra de avisos do push
(ic_stat_veliv, só a silhueta) e a imagem da tela de abertura (Android 11 ou
anterior). O iOS usa ios/App/App/Assets.xcassets.
"""
import sys, os
from PIL import Image, ImageDraw
src, res = sys.argv[1], sys.argv[2]
WHITE = (255, 255, 255, 255)
BRAND = (0x47, 0x49, 0xF9, 255)  # igual a values/ic_launcher_background.xml

def load(name):
    img = Image.open(f'{src}/{name}.png').convert('RGBA')
    return img.crop(img.getbbox())

opening, white, sil, sil_bold = (load(n) for n in ('abertura', 'branca', 'silhueta', 'silhueta-negrito'))

def fit(img, box):
    im = img.copy(); im.thumbnail((box, box), Image.LANCZOS); return im

def centered(canvas, img):
    canvas.alpha_composite(img, ((canvas.width - img.width) // 2, (canvas.height - img.height) // 2))
    return canvas

dens = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
for d, k in dens.items():
    out = f'{res}/mipmap-{d}'
    # Ícone antigo (quadrado arredondado) e redondo: 48dp, logo branca sobre o azul.
    n = round(48 * k)
    sq = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    ImageDraw.Draw(sq).rounded_rectangle([0, 0, n - 1, n - 1], radius=round(n * 0.18), fill=BRAND)
    centered(sq, fit(white, round(n * 0.76))).save(f'{out}/ic_launcher.png')
    rd = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    ImageDraw.Draw(rd).ellipse([0, 0, n - 1, n - 1], fill=BRAND)
    centered(rd, fit(white, round(n * 0.64))).save(f'{out}/ic_launcher_round.png')
    # Ícone adaptativo (Android 8+): 108dp, logo dentro da zona segura de 66dp.
    f = round(108 * k)
    centered(Image.new('RGBA', (f, f), (0, 0, 0, 0)), fit(white, round(f * 0.5))).save(f'{out}/ic_launcher_foreground.png')
    # Ícone monocromático (ícones temáticos do Android 13+) e da barra de avisos: só a silhueta.
    centered(Image.new('RGBA', (f, f), (0, 0, 0, 0)), fit(sil, round(f * 0.5))).save(f'{out}/ic_launcher_monochrome.png')
    s = round(24 * k)
    os.makedirs(f'{res}/drawable-{d}', exist_ok=True)
    centered(Image.new('RGBA', (s, s), (0, 0, 0, 0)), fit(sil_bold, round(s * 0.96))).save(f'{res}/drawable-{d}/ic_stat_veliv.png')

# Tela de abertura (Android 11 ou anterior; no 12+ o sistema usa o ícone).
for name in os.listdir(res):
    p = f'{res}/{name}/splash.png'
    if name.startswith('drawable') and os.path.exists(p):
        w, h = Image.open(p).size
        centered(Image.new('RGBA', (w, h), WHITE), fit(opening, round(min(w, h) * 0.46))).convert('RGB').save(p, optimize=True)
