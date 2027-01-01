/**
 * The game in a real Chrome, for the tests that press buttons and keys. Each
 * test file that imports this gets its own server and browser.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {
  console.error('This test needs playwright-core. Run: npm ci');
  process.exit(1);
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  fs.readFile(path.join(root, rel), (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(rel)] || 'application/octet-stream' });
    res.end(data);
  });
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
// Collecting coverage makes everything slower (tests/all.mjs waits 420 s then).
const limit = process.env.BB_COVER ? 400 : 220;
const watchdog = setTimeout(() => { console.error(`  ✗ ran past ${limit} s`); process.exit(1); }, limit * 1000);
export const SHOTS = process.env.SHOTS;

export const touchDevice = (width, height) => ({ viewport: { width, height }, hasTouch: true, isMobile: true });

export async function open(options, { creative = false, debug = false, before } = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  // The game runs slower than real time on a slow machine, so leave plenty of room.
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  if (before) await before(page);
  await page.goto(url);
  if (creative) {
    await page.evaluate(async () => (await import('/js/save/save.js')).setCheatsEnabled(true));
  }
  if (debug) await page.evaluate(async () => (await import('/js/save/save.js')).setDebugEnabled(true));
  await hook(page);
  const go = options.hasTouch ? (s) => page.tap(s) : (s) => page.click(s);
  await go('#btnSingleplayer');
  await go('.create-card-tile');
  await page.fill('#inputSeed', 'bluebell');
  await go('#sizeRow [data-size="tour"]');
  if (creative) await go('#diffRow [data-diff="creative"]');
  await go('#btnCreatePlay');
  await until(page, () => window.__s() && window.__s().player.onGround);
  return { context, page, errors, go };
}

/** Added before the page loads: lets a test turn the frames by hand. */
export function handFrames() {
  const native = window.requestAnimationFrame.bind(window);
  let held = null;
  let now = 0;
  window.requestAnimationFrame = (f) => (held ? held.push(f) : native(t => (held ? held.push(f) : f(t))));
  window.__hold = () => { held = []; now = performance.now(); };
  window.__held = () => held.length;
  /** `n` frames of exactly 16 ms each, however busy the computer is. */
  window.__step = (n = 3) => {
    for (let i = 0; i < n; i++) {
      now += 16;
      for (const f of held.splice(0)) f(now);
    }
  };
}

export function hook(page) {
  return page.evaluate(async () => {
    const m = await import('/js/session/index.js');
    window.__s = () => m.getSession();
  });
}

export const until = (page, fn, arg) => page.waitForFunction(fn, arg, { polling: 'raf' });
/** Two frames, so a key press has reached the game. */
export const frames = (page) => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
export const ui = (page) => page.evaluate(() => {
  const s = window.__s();
  const u = s.ui;
  return u.bagOpen ? 'bag' : u.craftOpen ? 'craft' : u.creativeOpen ? 'creative' : u.chestOpen ? 'chest' : s.paused ? 'paused' : 'play';
});

let failed = 0;
export const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
export async function section(name, fn) {
  console.log('\n' + name);
  try { await fn(); } catch (e) { ok(false, `${name}: ${e.stack || e.message}`); }
}

/** Close everything and end the process with the result. */
export async function finish(name) {
  clearTimeout(watchdog);
  await browser.close();
  server.close();
  console.log(failed ? `\n${failed} ${name} checks failed` : `\nAll ${name} tests passed`);
  process.exit(failed ? 1 : 0);
}
