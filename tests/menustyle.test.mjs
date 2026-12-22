/** Creative search and group tabs, rarity marks, and the typing box in a browser. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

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
  ok(find('wear').length === 12 && find('wear').every(isArmour), 'armor has its own tab');
  ok(SEED_ITEMS.every(id => find('farm').includes(id)), 'seeds are under Farm');
  ok(WALL_ITEMS.every(id => find('walls').includes(id)), 'walls are under Walls');
  ok(find('home').includes(BLOCK.PORTAL), 'the portal is under Home');
});

await section('Search', () => {
  ok(find('all', 'armor').length === 12, '"armor" finds every piece');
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
    ok(L.rows >= 2 && L.chips.every(r => r.w >= 60 && r.h >= 34) && L.search.w >= 200,
      `${W}x${H} ${L.rows} rows, big targets`);
  }
});

console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
