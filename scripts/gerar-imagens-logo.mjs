// Gera as imagens da marca (favicon, ícones do PWA, iOS, e-mail, imagem de
// compartilhamento e o assets/logo.png usado pelo script do Android) a partir
// de src/assets/veliv-logo.svg.
//
// Uso (na raiz do projeto):
//     node scripts/gerar-imagens-logo.mjs
//     python3 scripts/gerar-icones-android.py assets/logo.png android/app/src/main/res
//
// Precisa do Pillow (pip install pillow): os ícones do iOS não podem ter
// canal alfa, então são regravados em RGB no final.
//
// Rodar de novo sempre que a logo mudar. Copie também o SVG para
// public/veliv-logo.svg e atualize public/favicon.svg e o LogoLoader.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const logo = readFileSync('src/assets/veliv-logo.svg', 'utf8');
const logoUrl = `data:image/svg+xml;base64,${Buffer.from(logo).toString('base64')}`;
// Mesmo "veliv" do componente Wordmark (texto em curvas).
const wordmarkSrc = readFileSync('src/components/Wordmark.tsx', 'utf8');
const wordmarkPath = wordmarkSrc.match(/<path d="([^"]+)"/)[1];
const wordmarkViewBox = wordmarkSrc.match(/viewBox="([^"]+)"/)[1];
const wordmark = (color) =>
  `<svg viewBox="${wordmarkViewBox}" style="height:var(--wh);display:block" fill="${color}"><path d="${wordmarkPath}"/></svg>`;

const PURPLE = '#7C3AED'; // cor do "veliv" (--primary)

// [arquivo, largura, altura, fundo, conteúdo]
const square = (bg, logoWidth, radius = 0) => (size) =>
  `<div style="width:${size}px;height:${size}px;background:${bg};border-radius:${radius}px;display:grid;place-items:center">
     <img src="${logoUrl}" style="width:${Math.round(size * logoWidth)}px">
   </div>`;

const jobs = [
  ['assets/logo.png', 1200, 1200, square('transparent', 1)],
  ['public/apple-touch-icon.png', 180, 180, square('#FFFFFF', 0.8)],
  ['public/icons/icon-192.png', 192, 192, square('transparent', 0.9)],
  ['public/icons/icon-512.png', 512, 512, square('transparent', 0.9)],
  // Maskable: o sistema recorta em círculo/forma; a logo fica na zona segura (80%).
  ['public/icons/icon-maskable-192.png', 192, 192, square('#FFFFFF', 0.66)],
  ['public/icons/icon-maskable-512.png', 512, 512, square('#FFFFFF', 0.66)],
  ['ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', 1024, 1024, square('#FFFFFF', 0.78)],
  ...['', '-1', '-2'].map((s) => [
    `ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732${s}.png`, 2732, 2732, square('#FFFFFF', 0.32),
  ]),
  ['favicon-48.png', 48, 48, square('transparent', 0.96)],
  [
    'public/email/veliv-logo.png', 561, 168,
    () => `<div style="width:561px;height:168px;display:flex;align-items:center;justify-content:center;gap:26px;--wh:84px">
             <img src="${logoUrl}" style="height:104px">${wordmark(PURPLE)}</div>`,
  ],
  [
    'public/og-image.png', 1200, 630,
    () => `<div style="width:1200px;height:630px;background:#F5F2FB;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:44px;--wh:96px">
             <img src="${logoUrl}" style="width:420px">${wordmark(PURPLE)}</div>`,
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
