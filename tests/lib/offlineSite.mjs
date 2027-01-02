/**
 * The game served as it is on the web (under /blockbound/, beside other apps of
 * the same origin) by a server a test can switch off, stall, break or update,
 * in a real Chrome with service workers on.
 */
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { bumpVersion } from '../../scripts/bump-version.mjs';
import { writePreloads } from '../../scripts/preload-modules.mjs';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {
  console.error('This test needs playwright-core. Run: npm ci');
  process.exit(1);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };
const SHIPPED = ['index.html', 'update.html', 'sw-bb.js', 'sw.js', 'manifest.webmanifest', 'apple-touch-icon.png', 'css', 'js', 'art', 'icons', 'assets'];

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-offline-'));

/** The names of a release's list of files in a worker's source. */
const LIST = /const ASSETS = \[[\s\S]*?\];/;

/**
 * A copy of the game released as `version`. `oldWorker` puts an old release's
 * worker in it: true for 1.9.162, or '1.9.178', the last to save as blockbound-.
 */
export function build(version, { oldWorker = false, spoil } = {}) {
  const dir = path.join(temp, version);
  const music = path.join(root, 'assets', 'music');
  for (const name of SHIPPED) {
    fs.cpSync(path.join(root, name), path.join(dir, name), { recursive: true, filter: (f) => path.dirname(f) !== music });
  }
  // The songs are large and no release saves them: a few bytes stand for each.
  for (const song of fs.readdirSync(music)) fs.writeFileSync(path.join(dir, 'assets', 'music', song), 'a song');
  if (oldWorker) {
    const file = path.join(dir, 'sw-bb.js');
    const now = fs.readFileSync(file, 'utf8').match(LIST)[0];
    let old = fs.readFileSync(path.join(root, `tests/lib/sw-bb-${oldWorker === true ? '1.9.162' : oldWorker}.fixture.js`), 'utf8');
    // 1.9.178 saves all or nothing, so it must list the files this copy has.
    if (oldWorker !== true) old = old.replace(LIST, () => now);
    fs.writeFileSync(file, old);
  }
  bumpVersion(dir, version);
  writePreloads(dir);
  // Something in an ordinary file that says which release it came from.
  fs.appendFileSync(path.join(dir, 'css/style.css'), `\n/* release ${version} */\n`);
  // `spoil` breaks the release after it is made.
  if (spoil) spoil(dir);
  return dir;
}

/** The files a release says it saves. */
export const assetsOf = (dir) => {
  const src = fs.readFileSync(path.join(dir, 'sw-bb.js'), 'utf8');
  const list = src.slice(src.indexOf('const ASSETS = ['), src.indexOf('];', src.indexOf('const ASSETS = [')));
  return [...list.matchAll(/'(\.\/[^']*)'/g)].map(m => m[1]);
};

export async function site(dir) {
  // down: no connection. hang: connected, never answered. fail: these paths answer 500.
  const state = { dir, down: false, hang: false, fail: new Set(), hold: new Set(), held: [], log: [] };
  const server = http.createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://x');
    state.log.push(pathname);
    if (state.down) { req.socket.destroy(); return; }
    if (state.hang) return;
    if (pathname.startsWith('/arcade-hub/')) {
      const js = pathname.endsWith('.js');
      res.writeHead(200, { 'Content-Type': js ? 'text/javascript' : 'text/html' });
      res.end(js ? '/* the hub */' : '<!doctype html><title>Hub</title>');
      return;
    }
    let rel = decodeURIComponent(pathname.replace(/^\/blockbound\//, ''));
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    if (state.fail.has(rel)) { res.writeHead(500).end(); return; }
    const send = () => fs.readFile(path.join(state.dir, rel), (err, data) => {
      if (err) { res.writeHead(404).end(); return; }
      // What GitHub Pages sends: ten minutes in the browser's own cache.
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(rel)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
      res.end(data);
    });
    // Held files are answered only when the test says so.
    if (state.hold.has(rel) || state.holdIf?.(rel, req)) state.held.push(send);
    else send();
  });
  state.release = () => { state.hold.clear(); state.holdIf = null; for (const send of state.held.splice(0)) send(); };
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  state.origin = `http://127.0.0.1:${server.address().port}`;
  state.url = state.origin + '/blockbound/';
  state.close = () => { server.closeAllConnections(); server.close(); };
  sites.push(state);
  return state;
}

const sites = [];
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const watchdog = setTimeout(() => { console.error('  ✗ ran past 300 s'); process.exit(1); }, 300000);

/**
 * Draw the menus a few frames a second. Chrome does its updating with whatever the drawing
 * leaves over, which on a busy computer is nothing at all, for minutes.
 */
function drawCalmly() {
  const real = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (fn) => real((t) => {
    if (document.body.classList.contains('is-playing')) fn(t);
    else setTimeout(() => fn(performance.now()), 150);
  });
}

/**
 * One device: its storage, saved files and workers last until it is closed.
 * `clock` gives it a clock of its own, so a test can let time go by.
 */
export async function device(before, { clock = false, arg, ...options } = {}) {
  const context = await browser.newContext({ viewport: { width: 1000, height: 640 }, ...options });
  // Only so that a broken test ends: a busy computer may take long over a whole release.
  context.setDefaultTimeout(60000);
  context.errors = [];
  context.requests = [];
  context.on('request', r => context.requests.push(r.url()));
  context.on('page', p => p.on('pageerror', e => context.errors.push(e.message)));
  if (clock) await context.clock.install();
  await context.addInitScript(drawCalmly);
  if (before) await context.addInitScript(before, arg);
  return context;
}

/** Open the game (again) and wait for its title screen. */
export async function visit(context, server, address = '') {
  const page = await context.newPage();
  await page.goto(server.url + address, { timeout: 60000 });
  await page.waitForSelector('#screenTitle:not(.hidden) #btnSingleplayer');
  return page;
}

/**
 * Until `fn` answers true in the page. (waitForFunction takes the promise of an
 * async function as a yes.) A reload in the middle is waited out.
 */
export async function poll(page, fn, arg, ms = 60000) {
  const end = Date.now() + ms;
  for (;;) {
    try { if (await page.evaluate(fn, arg)) return; } catch (e) { if (Date.now() > end) throw e; }
    if (Date.now() > end) throw new Error('waited too long for ' + String(fn).slice(0, 120));
    await new Promise(r => setTimeout(r, 50));
  }
}

/** The cache the release in `dir` saves itself in. */
export const cacheOf = (dir) => fs.readFileSync(path.join(dir, 'sw-bb.js'), 'utf8').match(/const CACHE = '([^']+)'/)[1];

/** Until every file of release `version`, the one being served, is saved on the device. */
export function saved(page, server, version) {
  const count = assetsOf(server.dir).length;
  const name = cacheOf(server.dir);
  if (!name.endsWith('-' + version)) throw new Error(`serving ${name}, not ${version}`);
  return poll(page, async ([name, count]) => {
    if (!(await caches.has(name))) return false;
    return (await (await caches.open(name)).keys()).length >= count && !!navigator.serviceWorker.controller;
  }, [name, count]);
}

/** The release the page is running, once it is `version`. */
export const running = (page, version) => poll(page, async (v) =>
  window.__BB_BUILD === v && window.__bbUp === true && !!document.querySelector('#screenTitle:not(.hidden) #btnSingleplayer')
    && (await import('./js/core/constants.js')).GAME_VERSION === v, version);

export const hook = (page) => page.evaluate(async () => {
  const [session, C, World, blocks] = await Promise.all(['session/index', 'core/constants', 'world/index', 'content/blocks']
    .map(m => import(`./js/${m}.js`)));
  window.__t = { get s() { return session.getSession(); }, C, World, BLOCK: blocks.BLOCK };
});

export const until = (page, fn, arg) => page.waitForFunction(fn, arg, { polling: 'raf' });

export async function newWorld(page) {
  await hook(page);
  await page.click('#btnSingleplayer');
  await page.click('.create-card-tile');
  await page.fill('#inputWorldName', 'Test World');
  await page.fill('#inputSeed', '12345');
  await page.click('#sizeRow [data-size="tour"]');
  await page.click('#btnCreatePlay');
  await until(page, () => window.__t.s && window.__t.s.player.onGround);
}

export async function playSavedWorld(page) {
  await hook(page);
  await page.click('#btnSingleplayer');
  await page.click('.world-card:not(.create-card-tile)');
  await page.click('#btnPlayWorld');
  await until(page, () => !!window.__t.s);
}

export const worldKeys = (page) => page.evaluate(() =>
  Object.keys(localStorage).filter(k => /world/i.test(k)).sort().map(k => `${k}:${localStorage.getItem(k).length}`));

/** For a failure: what a page was showing, and what its device had saved. */
const whereabouts = (page) => Promise.race([
  page.evaluate(async () => {
    const reg = window.isSecureContext && await navigator.serviceWorker.getRegistration();
    return JSON.stringify({
      url: location.href, ready: document.readyState, up: window.__bbUp,
      words: document.body.innerText.trim().slice(0, 120), files: await caches.keys(),
      workers: reg && ['installing', 'waiting', 'active'].map(k => reg[k] && `${k} ${reg[k].scriptURL.split('/').pop()}`),
    });
  }).catch(e => page.url() + ' ' + e.message.split('\n')[0]),
  new Promise(done => setTimeout(() => done(page.url() + ' (no answer)'), 5000)),
]);

let failed = 0;
export const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
export async function section(name, fn) {
  console.log('\n' + name);
  try { await fn(); } catch (e) {
    ok(false, `${name}: ${e.message.split('\n')[0]}`);
    for (const p of browser.contexts().flatMap(c => c.pages())) console.error('    left at', await whereabouts(p));
  }
  for (const s of sites) { s.down = false; s.hang = false; s.fail.clear(); s.release(); }
  for (const c of browser.contexts()) await c.close();
}

export async function finish(name) {
  clearTimeout(watchdog);
  await browser.close();
  for (const s of sites) s.close();
  fs.rmSync(temp, { recursive: true, force: true });
  console.log(failed ? `\n${failed} ${name} checks failed` : `\nAll ${name} tests passed`);
  process.exit(failed ? 1 : 0);
}
