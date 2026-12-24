/**
 * The monkey: the real game in a real Chrome, played at random by fingers, a
 * mouse and keys from a seed. Time only moves when the monkey moves it, in
 * steps of a fixed length, and chance comes from the same seed, so a seed plays
 * the same game again. After every action the rules in `rules()` must hold.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { watchButtons } from './buttons.mjs';
import { playInPage } from './monkeyPage.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {
  console.error('This test needs playwright-core. Run: npm ci');
  process.exit(1);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

/** The screens a seed may be played on; the two of a pair turn into each other. */
const SHAPES = [[844, 390], [390, 844], [1024, 768], [768, 1024], [1280, 720], [640, 400], [390, 600]];
const LEVELS = ['normal', 'creative', 'normal', 'hard', 'creative', 'easy'];

/** What a seed decides before the first action. */
export function settingsOf(seed) {
  const bit = (n) => (Math.imul(seed ^ 0x5bd1e995, 2654435761) >>> n) % 97;
  const [width, height] = SHAPES[bit(3) % SHAPES.length];
  return {
    seed, width, height,
    touch: bit(7) % 3 !== 0,
    kids: bit(11) % 2 === 0,
    level: LEVELS[bit(13) % LEVELS.length],
    village: bit(17) % 3 === 0,
    cheats: bit(19) % 4 === 0,
  };
}

export async function monkeyHouse() {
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
  const browser = await chromium.launch({ channel: 'chrome', headless: true});

  /**
   * Play `actions` actions from `seed`. Returns { failure, done, log, counts }:
   * `failure` is what broke, or ''.
   */
  async function play(seed, actions, { trace } = {}) {
    const set = settingsOf(seed);
    const context = await browser.newContext({
      serviceWorkers: 'block', viewport: { width: set.width, height: set.height }, hasTouch: set.touch, isMobile: set.touch,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('page error: ' + (e.stack || e.message)));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    page.on('dialog', d => d.dismiss().catch(() => {}));
    let done = 0;
    let failure = '';
    let log = [];
    let counts = {};
    /** A game that stops answering is a failure too. */
    const soon = (p, what) => {
      let timer;
      return Promise.race([
        p,
        new Promise((_, no) => { timer = setTimeout(() => no(new Error('no answer in 40 s ' + what)), 40000); }),
      ]).finally(() => clearTimeout(timer));
    };
    try {
      await page.addInitScript(watchButtons);
      await page.addInitScript(playInPage, set);
      await page.goto(url);
      await soon(page.evaluate(() => window.__monkey.begin()), 'making the world');
      while (done < actions && !failure) {
        const got = await soon(page.evaluate(([n, trace]) => window.__monkey.run(n, trace), [Math.min(20, actions - done), !!trace]), `after action ${done}`);
        done += got.done;
        failure = got.failure;
        log = got.log;
        counts = got.counts;
        if (got.trace) for (const line of got.trace) console.log(line);
        if (!failure && got.resize) await page.setViewportSize(got.resize);
        if (!failure && errors.length) failure = errors.shift();
      }
      // A way back to the title, and into the world again, is always there.
      if (!failure) {
        failure = await soon(page.evaluate(() => window.__monkey.goHome()), 'going home');
        if (!failure && errors.length) failure = errors.shift();
        log = await page.evaluate(() => window.__monkey.log);
      }
    } catch (e) {
      failure = e.message.split('\n').slice(0, 4).join(' ');
      try { log = await soon(page.evaluate(() => window.__monkey.log), 'for the log'); } catch { /* it is stuck */ }
    }
    await context.close().catch(() => {});
    return { seed, set, failure, done, log, counts };
  }

  async function close() {
    await browser.close();
    server.close();
  }
  return { play, close };
}

export const report = (r) => [
  `seed ${r.seed} (${r.set.width}x${r.set.height} ${r.set.touch ? 'touch' : 'mouse'} ${r.set.kids ? 'kids' : 'classic'} ${r.set.level}${r.set.village ? ' village' : ''}) after ${r.done} actions:`,
  '  ' + r.failure.slice(0, 900),
  '  last actions:',
  ...r.log.map(l => '    ' + l),
].join('\n');
