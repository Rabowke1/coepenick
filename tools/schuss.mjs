// Einzelne Bildschirmfotos aus dem laufenden Spiel (npm run dev):
//   node tools/schuss.mjs <ordner> <name>=<abfrage> [<name>=<abfrage> …]
//   node tools/schuss.mjs previews/test nah="blick=tischlerei&zeit=13&q=ultra"
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright-core';

const [dir, ...shots] = process.argv.slice(2);
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', (error) => console.error('Seitenfehler:', error.message));
  page.on('console', (message) => { if (message.type() === 'error') console.error('Konsole:', message.text()); });
  page.on('response', (response) => { if (response.status() >= 400) console.error(response.status(), response.url()); });
  for (const shot of shots) {
    const [name, ...query] = shot.split('=');
    await page.goto(`http://localhost:5173/?${query.join('=')}&tempo=0`);
    await page.waitForSelector('body[data-shown="true"]', { timeout: 120_000 });
    await page.addStyleTag({ content: '#ui { visibility: hidden !important; }' });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: path.join(dir, `${name}.jpg`), type: 'jpeg', quality: 90 });
    console.log(name);
  }
} finally {
  await browser.close();
}
