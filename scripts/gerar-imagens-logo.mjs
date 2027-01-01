// Gera as imagens da marca (favicon.ico, ícones do PWA, iOS, e-mail, imagem de
// compartilhamento e os PNG usados pelo script do Android) a partir dos SVG
// que scripts/gerar-logo.py desenha.
//
// Uso (na raiz do projeto), sempre que a logo mudar:
//     python3 scripts/gerar-logo.py
//     node scripts/gerar-imagens-logo.mjs
//     python3 scripts/gerar-icones-android.py assets/logo android/app/src/main/res
//
// Precisa do Pillow (pip install pillow): os ícones do iOS não podem ter
// canal alfa, então são regravados em RGB no final.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const dataUrl = (file) => `data:image/svg+xml;base64,${readFileSync(file).toString('base64')}`;
const LOGO = dataUrl('assets/logo/detalhada.svg'); // colorida, com todos os fios
const LOGO_MD = dataUrl('public/veliv-logo.svg'); // colorida, para tamanhos médios
const WHITE = dataUrl('assets/logo/branca.svg'); // sobre o azul da marca
const MASK = dataUrl('assets/logo/silhueta.svg'); // só branco
const MASK_BOLD = dataUrl('assets/logo/silhueta-negrito.svg'); // só branco, traço grosso
// Mesmo "veliv" do componente Wordmark (texto em curvas).
const wordmarkSrc = readFileSync('src/components/Wordmark.tsx', 'utf8');
const wordmarkPath = wordmarkSrc.match(/<path d="([^"]+)"/)[1];
const wordmarkViewBox = wordmarkSrc.match(/viewBox="([^"]+)"/)[1];
const wordmark = (color) =>
  `<svg viewBox="${wordmarkViewBox}" style="height:var(--wh);display:block" fill="${color}"><path d="${wordmarkPath}"/></svg>`;

const BRAND = '#4749F9'; // cor do "veliv" (--primary)

// [arquivo, largura, altura, fundo, conteúdo]
const square = (bg, img, logoWidth, radius = 0) => (size) =>
  `<div style="width:${size}px;height:${size}px;background:${bg};border-radius:${size * radius}px;display:grid;place-items:center">
     <img src="${img}" style="width:${Math.round(size * logoWidth)}px">
   </div>`;

// Tela de abertura: a flor e o nome embaixo, nas proporções da SplashScreen.
const splash = (size) =>
  `<div style="width:${size}px;height:${size}px;background:#FFFFFF;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${Math.round(size * 0.04)}px;--wh:${Math.round(size * 0.073)}px">
     <img src="${LOGO}" style="width:${Math.round(size * 0.26)}px">${wordmark(BRAND)}</div>`;
// A mesma, sem fundo, para gerar-icones-android.py (Android 11 ou anterior).
const lockup = () =>
  `<div style="width:1200px;height:1500px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:150px;--wh:290px">
     <img src="${LOGO}" style="width:1040px">${wordmark(BRAND)}</div>`;

const jobs = [
  ['assets/logo/abertura.png', 1200, 1500, lockup],
  ['assets/logo/colorida.png', 1200, 1200, square('transparent', LOGO, 1)],
  ['assets/logo/branca.png', 1200, 1200, square('transparent', WHITE, 1)],
  ['assets/logo/silhueta.png', 1200, 1200, square('transparent', MASK, 1)],
  ['assets/logo/silhueta-negrito.png', 1200, 1200, square('transparent', MASK_BOLD, 1)],
  ['public/apple-touch-icon.png', 180, 180, square(BRAND, WHITE, 0.8)],
  ['public/icons/icon-192.png', 192, 192, square(BRAND, WHITE, 0.8, 0.22)],
  ['public/icons/icon-512.png', 512, 512, square(BRAND, WHITE, 0.8, 0.22)],
  // Maskable: o sistema recorta em círculo/forma; a logo fica na zona segura (80%).
  ['public/icons/icon-maskable-192.png', 192, 192, square(BRAND, WHITE, 0.62)],
  ['public/icons/icon-maskable-512.png', 512, 512, square(BRAND, WHITE, 0.62)],
  ['ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', 1024, 1024, square(BRAND, WHITE, 0.8)],
  ...['', '-1', '-2'].map((s) => [
    `ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732${s}.png`, 2732, 2732, splash,
  ]),
  ['favicon-48.png', 48, 48, square('transparent', dataUrl('public/favicon.svg'), 1)],
  [
    'public/email/veliv-logo.png', 561, 168,
    () => `<div style="width:561px;height:168px;display:flex;align-items:center;justify-content:center;gap:22px;--wh:88px">
             <img src="${LOGO_MD}" style="height:160px">${wordmark(BRAND)}</div>`,
  ],
  [
    'public/og-image.png', 1200, 630,
    () => `<div style="width:1200px;height:630px;background:#F2F2FC;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:28px;--wh:100px">
             <img src="${LOGO}" style="height:350px">${wordmark(BRAND)}</div>`,
  ],
];

// No container da nuvem: CHROMIUM_PATH=/opt/pw-browsers/chromium
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage();
for (const [file, w, h, html] of jobs) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<body style="margin:0;background:transparent">${html(w)}</body>`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
  if (file === 'favicon-48.png') {
    // .ico com uma única imagem PNG 48x48 dentro.
    const head = Buffer.alloc(22);
    head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4);
    head.writeUInt8(48, 6); head.writeUInt8(48, 7); head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12);
    head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
    writeFileSync('public/favicon.ico', Buffer.concat([head, png]));
  } else {
    writeFileSync(file, png);
  }
  console.log('ok', file);
}
await browser.close();

const ios = jobs.map(([file]) => file).filter((file) => file.startsWith('ios/'));
execFileSync('python3', ['-c', `import sys
from PIL import Image
for p in sys.argv[1:]: Image.open(p).convert('RGB').save(p, optimize=True)`, ...ios]);
