// Vergleichsbilder und Messwerte für einen Grafikstand (docs/GRAFIKPLAN.md).
//
//   npm run dev                       (in einem zweiten Fenster)
//   npm run vergleich -- 01-ausgang   [--q=ultra] [--url=http://localhost:5173] [--sichtbar] [--ohne-messen]
//
// Nimmt die fünf Vergleichskameras bei Tag und Abend auf (Einzelbilder nach
// previews/vergleich/<name>/, Übersichtsbild nach docs/vergleich/<name>.jpg),
// fährt danach die Messfahrt ?messen und schreibt docs/messwerte/<name>.json.
// Braucht Microsoft Edge (auf Windows vorhanden); gerechnet wird auf der Grafikkarte.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (name, fallback) => args.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=') ?? fallback;
const name = args.find((a) => !a.startsWith('--'));
if (!name || !/^[\w.-]+$/.test(name)) {
  console.error('Aufruf: npm run vergleich -- <name> [--q=ultra] [--url=…] [--sichtbar] [--ohne-messen]');
  process.exit(1);
}
const base = option('url', 'http://localhost:5173').replace(/\/$/, '');
const quality = option('q', 'ultra');
const days = option('tage', '14'); // so viel Zuzug, dass im Neubauviertel Häuser stehen

const VIEWS = ['markt', 'tischlerei', 'fluss', 'neuegasse', 'stadt'];
const TIMES = [['tag', 13], ['abend', 19.5]];
const SIZE = { width: 2560, height: 1440 };

const shots = path.join(ROOT, 'previews', 'vergleich', name);
await mkdir(shots, { recursive: true });
await mkdir(path.join(ROOT, 'docs', 'vergleich'), { recursive: true });
await mkdir(path.join(ROOT, 'docs', 'messwerte'), { recursive: true });

const launch = (extra = []) => chromium.launch({
  channel: 'msedge',
  headless: !args.includes('--sichtbar'),
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', ...extra],
});

let browser = await launch();
try {
  const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => console.error('Seitenfehler:', error.message));

  for (const view of VIEWS) {
    for (const [label, hour] of TIMES) {
      await page.goto(`${base}/?blick=${view}&zeit=${hour}&tage=${days}&tempo=0&q=${quality}`);
      await page.waitForSelector('body[data-shown="true"]', { timeout: 120_000 });
      await page.addStyleTag({ content: '#ui { visibility: hidden !important; }' });
      await page.waitForTimeout(2500); // Ladebildschirm weg, Schatten und Spiegelung eingeschwungen
      const file = path.join(shots, `${view}-${label}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 92 });
      console.log('Bild:', path.relative(ROOT, file));
    }
  }

  // Übersichtsbild: oben Tag, unten Abend, je Spalte eine Kamera
  const tiles = TIMES.flatMap(([label]) => VIEWS.map((view) => (
    `<figure><img src="${pathToFileURL(path.join(shots, `${view}-${label}.jpg`))}"><figcaption>${view} · ${label}</figcaption></figure>`
  ))).join('');
  const sheet = path.join(shots, 'uebersicht.html');
  await writeFile(sheet, `<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; background: #14100c; display: grid; grid-template-columns: repeat(${VIEWS.length}, 1fr); gap: 4px; padding: 4px; }
    figure { margin: 0; position: relative; } img { display: block; width: 100%; }
    figcaption { position: absolute; left: 6px; bottom: 5px; padding: 1px 6px; background: rgba(20,16,12,.75); color: #f3e7cf; font: 13px system-ui, sans-serif; }
  </style>${tiles}`);
  await page.setViewportSize({ width: 2560, height: 200 });
  await page.goto(pathToFileURL(sheet).href);
  await page.waitForLoadState('load');
  const overview = path.join(ROOT, 'docs', 'vergleich', `${name}.jpg`);
  await page.screenshot({ path: overview, type: 'jpeg', quality: 85, fullPage: true });
  console.log('Übersicht:', path.relative(ROOT, overview));

  if (!args.includes('--ohne-messen')) {
    // Eigener Browser für die Messfahrt: Bildrate nicht an den Bildschirm binden,
    // sonst misst sie nur dessen Takt (für Bildschirmfotos stört das, deshalb getrennt)
    await browser.close();
    browser = await launch(['--disable-gpu-vsync', '--disable-frame-rate-limit', '--enable-precise-memory-info']);
    const page = await browser.newPage({ viewport: SIZE, deviceScaleFactor: 1 });
    page.on('pageerror', (error) => console.error('Seitenfehler:', error.message));
    let result = null;
    page.on('console', (message) => {
      if (message.text().startsWith('MESSEN ')) result = JSON.parse(message.text().slice(7));
    });
    await page.goto(`${base}/?messen&tage=${days}&q=${quality}`);
    await page.waitForSelector('body[data-messen="fertig"]', { timeout: 300_000 });
    await page.waitForTimeout(200);
    if (!result) throw new Error('Die Messfahrt hat kein Ergebnis geliefert');
    const target = path.join(ROOT, 'docs', 'messwerte', `${name}.json`);
    await writeFile(target, `${JSON.stringify(result, null, 2)}\n`);
    const g = result.gesamt;
    console.log('Messwerte:', path.relative(ROOT, target));
    console.log(`  ${result.karte}`);
    console.log(`  ${result.grafik}, ${result.bild.breite}×${result.bild.hoehe}: Bild ${g.bildMs} ms (p95 ${g.p95Ms}), CPU ${g.cpuMs} ms, GPU ${g.gpuMs ?? '–'} ms, ${g.aufrufe} Aufrufe, ${g.dreiecke} Dreiecke`);
  }
} finally {
  await browser.close();
}
