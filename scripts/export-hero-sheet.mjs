// Renders art/hero/hero-sheet.png and .json from the live hero, so the sheet
// never drifts from what the game draws. Run: node scripts/export-hero-sheet.mjs
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.png': 'image/png' };

// Modules will not load from file://, so serve the repo to ourselves.
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/art/hero/preview.html?export=1`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
  const { data, meta, clipped } = await page.evaluate(() => {
    const c = document.getElementById('sheet');
    const meta = JSON.parse(window.__sheetMeta);
    // Anything touching a cell edge has probably been cut off.
    const ctx = c.getContext('2d');
    const clipped = [];
    for (const { name, row, frames } of meta.clips) {
      for (let i = 0; i < frames; i++) {
        const { data: d } = ctx.getImageData(i * meta.cell, row * meta.cell, meta.cell, meta.cell);
        const n = meta.cell;
        const edge = (x, y) => d[(y * n + x) * 4 + 3] > 40;
        for (let k = 0; k < n; k++) {
          if (edge(k, 0) || edge(k, n - 1) || edge(0, k) || edge(n - 1, k)) {
            clipped.push(`${name}#${i}`);
            break;
          }
        }
      }
    }
    return { data: c.toDataURL('image/png'), meta, clipped };
  });
  if (errors.length) throw new Error(errors.join('\n'));
  const out = path.join(root, 'art', 'hero');
  fs.writeFileSync(path.join(out, 'hero-sheet.png'), Buffer.from(data.split(',')[1], 'base64'));
  fs.writeFileSync(path.join(out, 'hero-sheet.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log(`wrote hero-sheet.png (${meta.clips.length} clips) and hero-sheet.json`);
  if (clipped.length) console.log('touching a cell edge:', clipped.join(' '));
} finally {
  await browser.close();
  server.close();
}
