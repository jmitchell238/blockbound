/** Creative search and group tabs, rarity marks, and the typing box in a browser. */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { leaveWorld } from './lib/leave.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
async function section(name, fn) {
  console.log('\n' + name);
  try { await fn(); } catch (e) { ok(false, `${name}: ${e.stack || e.message}`); }
}

globalThis.window = globalThis;

const C = await load('js/content/catalog.js');
const { RARITY, rarityOf } = await load('js/content/rarity.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { BLOCK } = await load('js/content/blocks.js');
const { isArmour } = await load('js/content/tools.js');
const { SEED_ITEMS } = await load('js/content/crops.js');
const { WALL_ITEMS } = await load('js/content/walls.js');
const { creativeLayout } = await load('js/render/menuLayout.js');

const all = creativeCatalog();
const find = (tab, q) => C.filterCatalog(all, tab, q);

await section('Groups', () => {
  const tabs = C.CREATIVE_TABS.filter(t => t.id !== 'all');
  const counted = tabs.reduce((n, t) => n + find(t.id).length, 0);
  ok(find('all').length === all.length && counted === all.length, 'every item is in exactly one group');
  ok(tabs.every(t => find(t.id).length > 0), 'no empty group');
  ok(find('wear').length === 14 && find('wear').every(isArmour), 'armor has its own tab');
  ok(SEED_ITEMS.every(id => find('farm').includes(id)), 'seeds are under Farm');
  ok(WALL_ITEMS.every(id => find('walls').includes(id)), 'walls are under Walls');
  ok(find('home').includes(BLOCK.PORTAL), 'the portal is under Home');
});

await section('Search', () => {
  ok(find('all', 'armor').length === 14, '"armor" finds every piece');
  ok(find('food', 'SEEDS').length >= 4 && find('food', 'SEEDS').every(id => SEED_ITEMS.includes(id)), 'typing looks through every tab, any case');
  ok(WALL_ITEMS.every(id => find('all', 'wall').includes(id)), '"wall"');
  ok(find('all', 'portal').join() === String(BLOCK.PORTAL), '"portal"');
  ok(find('all', 'iron pick').join() === 'iron_pick', 'every word must match');
  ok(find('all', 'zzz').length === 0, 'nothing for nonsense');
});

await section('Rarity', () => {
  ok(rarityOf(BLOCK.DIRT).mark === null && rarityOf(undefined).mark === null, 'common things have no mark');
  const marks = RARITY.slice(1).map(r => r.mark);
  ok(marks.every(Boolean) && new Set(marks).size === marks.length
    && new Set(RARITY.map(r => r.color)).size === RARITY.length, 'each level has its own shape and color');
  ok(rarityOf('iron_pick').id === 'uncommon' && rarityOf('gold_boots').id === 'rare'
    && rarityOf(BLOCK.PORTAL).id === 'epic', 'sample levels');
});

await section('Creative window layout', () => {
  const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
  for (const [W, H] of [[640, 400], [1100, 400], [390, 600], [390, 920]]) {
    const L = creativeLayout(W, H);
    const rects = [L.search, L.up, L.down, ...L.chips, L.area, ...L.hotbarSlots, ...L.bagSlots];
    ok(rects.every(r => r.x >= L.win.x && r.y >= L.win.y && r.x + r.w <= L.win.x + L.win.w
      && r.y + r.h <= L.win.y + L.win.h), `${W}x${H} inside the window`);
    ok(rects.every((r, i) => rects.slice(i + 1).every(o => apart(r, o))), `${W}x${H} nothing overlaps`);
    ok(L.rows >= 2 && L.chips.every(r => r.w >= 55 && r.h >= 34) && L.search.w >= 200,
      `${W}x${H} ${L.rows} rows, big targets`);
  }
});

await section('In a browser: typing, Esc, and button sizes', async () => {
  let chromium;
  try { ({ chromium } = await import('playwright-core')); } catch { console.log('  (skipped: no playwright-core)'); return; }
  const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json' };
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(root, name === '/' ? 'index.html' : name);
    fs.readFile(file, (err, data) => {
      res.writeHead(err ? 404 : 200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
      res.end(err ? '' : data);
    });
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const small = () => page.evaluate(() => [...document.querySelectorAll('.menu-screen:not(.hidden) .menu-card button')]
      .filter(e => e.offsetParent && e.getBoundingClientRect().height < 43.5).map(e => e.id || e.className));
    await page.click('#btnOptions');
    ok((await small()).length === 0, 'Options buttons are 44px');
    await page.click('#btnKeys');
    ok((await small()).length === 0, 'Controls buttons are 44px');
    await page.click('#btnKeysBack');
    await page.click('#btnOptionsBack');
    await page.click('#btnSingleplayer');
    await page.click('.create-label');
    await page.click('[data-difficulty="creative"], [data-diff="creative"], .mode-chip:has-text("Creative")');
    await page.click('#btnCreatePlay');
    await page.waitForSelector('#btnCreative:not(.hidden)');
    await page.click('#btnCreative');
    await page.click('#blockSearch');
    await page.keyboard.type('wall e');
    const state = () => page.evaluate(async () => {
      const s = (await import('/js/session/GameController.js')).getSession();
      return { creative: s.ui.creativeOpen, bag: s.ui.bagOpen, query: s.ui.creativeQuery,
        focus: document.activeElement.id };
    });
    let now = await state();
    ok(now.query === 'wall e' && now.creative && !now.bag, 'typing fills the box and opens nothing else');
    await page.keyboard.press('Escape');
    now = await state();
    ok(now.creative && now.focus !== 'blockSearch', 'first Esc leaves the box');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#blockSearch', { state: 'hidden' });
    ok(!(await state()).creative, 'second Esc closes the window');
    await leaveWorld(s => page.click(s));
    ok((await small()).length === 0, 'world list buttons are 44px');
    ok(errors.length === 0, 'no page errors ' + errors.join('; '));
  } finally {
    if (browser) await browser.close();
    server.close();
  }
});

console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
