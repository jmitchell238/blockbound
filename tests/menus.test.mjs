/** Menus: unlocking, crafting (also from chests), sorting, quick moves, layout and drawing. */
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
globalThis.Path2D ||= class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || (() => {}) }); } };
globalThis.performance = globalThis.performance || { now: () => Date.now() };

const { BLOCK } = await load('js/content/blocks.js');
const { RECIPES } = await load('js/content/recipes.js');
const I = await load('js/inventory/inventory.js');
const U = await load('js/interact/unlocks.js');
const Cr = await load('js/interact/crafting.js');
const Ops = await load('js/interact/bagOps.js');
const M = await load('js/interact/meta.js');
const St = await load('js/interact/stations.js');
const Wld = await load('js/world/index.js');
const recipe = (id) => RECIPES.find(r => r.id === id);
const chest = (...items) => Object.assign(Array(16).fill(null), items);
const slot = (id, count = 1, extra) => ({ id, count, ...extra });
const inv = (hot = [], bag = []) => {
  const v = I.makeInventory();
  hot.forEach((s, i) => { v.hotbar[i] = s; });
  bag.forEach((s, i) => { v.bag[i] = s; });
  return v;
};
/** id → total across every slot array given. */
function tally(...arrays) {
  const t = {};
  for (const a of arrays) for (const s of a) if (s) t[s.id] = (t[s.id] || 0) + s.count;
  return JSON.stringify(Object.keys(t).sort().map(k => [k, t[k]]));
}
const all = (v, ...boxes) => tally(v.hotbar, v.bag, ...boxes);

await section('Unlocking', () => {
  const meta = M.makeWorldMeta();
  const v = inv();
  U.seedKnown(meta, v);
  ok(U.unlockedRecipes(meta.known).length === 0, 'empty pockets unlock nothing');
  v.hotbar[0] = slot(BLOCK.WOOD, 3);
  let found = U.learnFromInventory(meta, v);
  ok(found.map(r => r.id).join() === 'planks', 'holding wood unlocks planks');
  ok(U.unlockMessage(found) === 'New recipe: Oak Planks' && meta.fresh.planks === 1, 'one recipe is named and marked new');
  ok(U.learnFromInventory(meta, v).length === 0, 'and only announced once');
  v.bag[0] = slot(BLOCK.PLANKS, 4);
  found = U.learnFromInventory(meta, v);
  ok(found.length >= 3 && U.unlockMessage(found) === found.length + ' new recipes!', 'several are counted');
  ok(U.unlockedRecipes(meta.known, true).length === RECIPES.filter(r => !r.hidden).length, 'creative shows everything');
  ok(U.recipeUnlocked(recipe('torch'), { [BLOCK.TORCH]: 1 }), 'holding the output unlocks too');
  ok(!U.recipeUnlocked(recipe('torch'), { [BLOCK.COAL]: 1 }), 'only the first ingredient counts');

  const old = M.deserializeMeta({ chests: { '1,2': chest(slot(BLOCK.IRON, 2)) } });
  ok(old.known === null, 'an old save has no known list');
  U.seedKnown(old, inv([slot('stone_pick', 1)], [slot(BLOCK.SAND, 1)]));
  ok([BLOCK.IRON, BLOCK.SAND, 'stone_pick', BLOCK.STONE, 'stick', BLOCK.PLANKS, BLOCK.WOOD]
    .every(id => old.known[id]), 'seeding takes pockets, chests and what crafted things were made from');
  ok(Object.keys(old.fresh).length === 0, 'seeding is silent');
  const back = M.deserializeMeta(JSON.parse(JSON.stringify(M.serializeMeta(old))));
  ok(back.known[BLOCK.IRON] === 1, 'known survives a save');
});

await section('Next hint', () => {
  const known = {};
  const at = () => U.nextStep(known);
  ok(/chop a tree/.test(at().text), 'starts at wood');
  known[BLOCK.WOOD] = 1;
  ok(at().recipe === 'planks', 'then planks');
  known[BLOCK.PLANKS] = 1;
  ok(at().recipe === 'workbench', 'then a workbench');
  Object.assign(known, { [BLOCK.WORKBENCH]: 1, stick: 1, wood_pick: 1 });
  ok(/Stone/.test(at().text), 'then stone');
  Object.assign(known, { [BLOCK.STONE]: 1, stone_pick: 1, [BLOCK.COAL]: 1 });
  ok(at().recipe === 'torch', 'then torches');
  Object.assign(known, { [BLOCK.TORCH]: 1, gold_pick: 1 });
  ok(at() === null, 'nothing left to say');
});

await section('Crafting keeps count', () => {
  const v = inv([slot(BLOCK.WOOD, 3)]);
  ok(Cr.maxBatches(v, [], recipe('planks')) === 3, 'max follows the materials');
  ok(Cr.craftBatches(v, [], recipe('planks'), 3) && all(v) === tally([slot(BLOCK.PLANKS, 12)]), 'three batches at once');
  const before = all(v);
  ok(!Cr.craftBatches(v, [], recipe('planks'), 1) && all(v) === before, 'no materials, no change');

  const full = inv(Array(8).fill(0).map(() => slot(BLOCK.DIRT, 99)), Array(24).fill(0).map(() => slot(BLOCK.DIRT, 99)));
  full.hotbar[0] = slot(BLOCK.WOOD, 50);
  const was = all(full);
  ok(Cr.maxBatches(full, [], recipe('planks')) === 0, 'no room means no batches');
  ok(!Cr.craftBatches(full, [], recipe('planks'), 5) && all(full) === was, 'a full bag eats nothing');
  full.bag[0] = null;
  const room = all(full);
  ok(Cr.maxBatches(full, [], recipe('planks')) === 24, 'max stops where the space ends');
  ok(!Cr.craftBatches(full, [], recipe('planks'), 25) && all(full) === room, 'one batch too many refuses the lot');

  const t = inv([slot(BLOCK.PLANKS, 9), slot('stick', 6)]);
  ok(Cr.craftBatches(t, [], recipe('wood_pick'), 2), 'two tools');
  ok(t.hotbar.concat(t.bag).filter(s => s && s.id === 'wood_pick' && s.durability === 80 && s.count === 1).length === 2,
    'each in its own slot with full durability');
});

await section('Crafting from chests', () => {
  const world = { tiles: new Uint8Array(4096 * 128), meta: M.makeWorldMeta() };
  const put = (x, y, box) => { world.tiles[Wld.idx(x, y)] = BLOCK.CHEST; world.meta.chests[x + ',' + y] = box; };
  put(2, 40, chest(slot(BLOCK.PLANKS, 5)));
  put(4090, 40, chest(slot('stick', 4)));
  put(30, 40, chest(slot(BLOCK.PLANKS, 50)));
  world.meta.chests['3,40'] = chest(slot(BLOCK.PLANKS, 50)); // no chest block there
  const boxes = Cr.nearbyChests(world, 0.5, 41);
  ok(boxes.length === 2, `only real chests within reach, across the seam (got ${boxes.length})`);
  const v = inv([slot(BLOCK.PLANKS, 2)]);
  ok(Cr.materialBatches(v, boxes, recipe('wood_pick')) === 2, 'chest items count');
  const total = () => Cr.chestCount(boxes, BLOCK.PLANKS) + I.countItem(v, BLOCK.PLANKS);
  ok(total() === 7, 'seven planks to hand');
  ok(Cr.craftBatches(v, boxes, recipe('wood_pick'), 1), 'crafts');
  ok(I.countItem(v, BLOCK.PLANKS) === 0 && Cr.chestCount(boxes, BLOCK.PLANKS) === 4, 'own items go first, chest gives the rest');
  ok(Cr.chestCount(boxes, 'stick') === 2 && I.countItem(v, 'wood_pick') === 1, 'exactly one pickaxe for exactly its parts');
  const full = inv(Array(8).fill(0).map(() => slot(BLOCK.DIRT, 99)), Array(24).fill(0).map(() => slot(BLOCK.DIRT, 99)));
  const was = all(full, ...boxes);
  ok(!Cr.craftBatches(full, boxes, recipe('wood_pick'), 1) && all(full, ...boxes) === was, 'full bag leaves chests untouched');
});

await section('Sort, quick move, chest buttons', () => {
  const v = inv([slot(BLOCK.STONE, 7)], [
    slot(BLOCK.DIRT, 60), null, slot('wood_pick', 1, { durability: 12 }), slot(BLOCK.DIRT, 60),
    slot('apple', 2), slot('wood_pick', 1, { durability: 70 }), slot('apple', 3),
  ]);
  const before = all(v);
  Ops.sortSlots(v.bag);
  ok(all(v) === before, 'sorting keeps every item');
  ok(v.bag.map(s => s && s.id + ':' + (s.durability || s.count)).filter(Boolean).join() ===
    `wood_pick:70,wood_pick:12,apple:5,${BLOCK.DIRT}:99,${BLOCK.DIRT}:21`, 'merged, ordered, wear kept');
  ok(v.hotbar[0].id === BLOCK.STONE, 'hotbar untouched');

  const box = chest(slot(BLOCK.STONE, 98), slot(BLOCK.DIRT, 1));
  let sum = all(v, box);
  Ops.quickMove(v, box, 'hotbar', 0);
  ok(all(v, box) === sum && box[0].count === 99 && box[2].count === 6 && !v.hotbar[0], 'shift-click fills the chest stack then a slot');
  Ops.quickMove(v, box, 'chest', 2);
  ok(all(v, box) === sum && v.hotbar[0].count === 6, 'and back again');
  Ops.quickMove(v, null, 'bag', 0);
  ok(all(v, box) === sum && v.hotbar[1].id === 'wood_pick', 'no chest: backpack to hotbar');

  sum = all(v, box);
  Ops.putMatching(v, box);
  ok(all(v, box) === sum && I.countItem(v, BLOCK.DIRT) === 0 && I.countItem(v, BLOCK.STONE) === 0, 'matching stacks go in');
  ok(I.countItem(v, 'apple') === 5, 'other things stay');
  Ops.takeAll(v, box);
  ok(all(v, box) === sum && box.every(s => !s), 'take all empties the chest');

  const full = inv(Array(8).fill(0).map(() => slot(BLOCK.DIRT, 99)), Array(24).fill(0).map(() => slot(BLOCK.DIRT, 99)));
  full.bag[3] = slot(BLOCK.STONE, 90);
  const stuck = chest(slot(BLOCK.STONE, 20), slot('apple', 1));
  sum = all(full, stuck);
  Ops.takeAll(full, stuck);
  ok(all(full, stuck) === sum && stuck[0].count === 11 && stuck[1].id === 'apple', 'what does not fit stays in the chest');
});

await section('Item lines', () => {
  ok(Ops.itemInfo(slot('stone_pick', 1, { durability: 128 })) === 'Gets coal, copper and iron. 80% left', 'tool');
  ok(/^Fills \d+ hunger$/.test(Ops.itemInfo(slot('apple'))), 'food');
  ok(Ops.itemInfo(slot(BLOCK.WORKBENCH)) === 'Lets you make tools', 'station');
  ok(St.recipeTabId(recipe('glass')) === 'blocks' && St.recipeTabId(recipe('smelt_iron')) === 'smelt'
    && St.recipeTabId(recipe('torch')) === 'home' && St.recipeTabId(recipe('boat')) === 'tools'
    && St.recipeTabId(recipe('stew')) === 'food', 'groups');
});

// ——— Layout and the real click path ———
const L = await load('js/render/menuLayout.js');
const { chestPanelLayout } = await load('js/render/chestLayout.js');
const inside = (r, o) => r.x >= o.x - 0.01 && r.y >= o.y - 0.01 && r.x + r.w <= o.x + o.w + 0.01 && r.y + r.h <= o.y + o.h + 0.01;
const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;

await section('Layout fits', () => {
  for (const [W, H] of [[640, 400], [866, 400], [1100, 400], [390, 600], [390, 844], [390, 920]]) {
    const c = L.craftLayout(W, H);
    const b = L.bagLayout(W, H);
    const cr = L.creativeLayout(W, H);
    const ch = chestPanelLayout(W, H, 24, 8);
    const screen = { x: 0, y: 0, w: W, h: H };
    const craft = [c.next, ...c.groups, c.canOnly, c.area, c.up, c.down, c.detail];
    const detail = [c.picture, c.back, c.minus, c.count, c.plus, c.max, c.craft];
    const bag = [...b.hotbarSlots, ...b.bagSlots, b.sort, b.stow, b.info];
    const creative = [cr.up, cr.down, cr.area, ...cr.hotbarSlots, ...cr.bagSlots];
    const chestR = [...ch.chestSlots, ...ch.hotbarSlots, ...ch.bagSlots, ch.buttons.match, ch.buttons.take, ch.close];
    const loose = (rects, win) => rects.filter(r => !inside(r, win)).length;
    const overlaps = (rects) => rects.some((r, i) => rects.slice(i + 1).some(o => !apart(r, o)));
    ok(inside(c.win, screen) && !loose(craft, c.win) && !loose(detail, c.detail) && !loose(bag, b.win)
      && !loose(creative, cr.win) && !loose(chestR, ch.panel), `${W}x${H} everything inside its window`);
    ok(!overlaps(craft) && !overlaps(bag) && !overlaps(creative) && !overlaps(chestR), `${W}x${H} nothing overlaps`);
    ok(c.ingredientsY + 58 <= c.minus.y && c.chestNoteY <= c.minus.y, `${W}x${H} recipe detail stacks cleanly`);
    ok(c.cell >= 44 && b.cell >= 38 && cr.cell >= 38 && ch.cell >= 38 && c.cols === 6 && c.rows >= 2,
      `${W}x${H} big targets (${c.cols}x${c.rows} tiles)`);
    ok(JSON.stringify(b.win) === JSON.stringify(c.win) && JSON.stringify(cr.win) === JSON.stringify(c.win),
      `${W}x${H} tabs share one window`);
  }
});

await section('Menu clicks in a session', async () => {
  const store = {};
  globalThis.localStorage ||= {
    getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
  };
  const GC = await load('js/session/GameController.js');
  const R = await load('js/render/index.js');
  const { makeInput } = await load('js/input/input.js');
  const ctx = new Proxy({ font: '12px a' }, {
    get: (t, k) => k in t ? t[k] : k === 'measureText' ? (x) => ({ width: String(x).length * 6 })
      : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {},
  });
  const input = makeInput();
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input });
  const { ui, world, player } = s;
  const v = s.inv;
  ok(world.meta.known.wood_pick && !world.meta.known.stick && !world.meta.known[BLOCK.PLANKS],
    'a new world knows its starter kit and no more');
  v.hotbar.fill(null); v.bag.fill(null);
  v.hotbar[0] = slot(BLOCK.WOOD, 5);
  v.hotbar[1] = slot(BLOCK.STONE, 2);
  world.meta.known = null;
  world.meta.chests = Object.create(null);
  U.seedKnown(world.meta, v);

  const draw = () => {
    if (ui.craftOpen) R.drawCraftPanel(ctx, v, world, player, ui);
    else if (ui.bagOpen) R.drawBagPanel(ctx, v, ui);
    else if (ui.chestOpen) R.drawChestPanel(ctx, v, ui);
    else if (ui.creativeOpen) R.drawCreativePanel(ctx, v, ui);
  };
  const hits = () => ui.craftOpen ? ui.craftHit : ui.bagOpen ? ui.bagHit : ui.chestOpen ? ui.chestHit : ui.creativeHit;
  const find = (kind, f) => hits().find(h => h.kind === kind && (!f || f(h)));
  const tap = (h, opts) => {
    if (!h) throw new Error('no such target');
    GC.gameUiPointer(h.x + h.w / 2, h.y + h.h / 2, 'down', opts);
    GC.gameUiPointer(h.x + h.w / 2, h.y + h.h / 2, 'up');
    draw();
  };
  const sum = (...boxes) => all(v, ...boxes);

  input.craftToggle = true;
  GC.gameUpdate(1 / 60);
  draw();
  ok(ui.craftOpen && find('select', h => h.id === 'planks') && !find('select', h => h.id === 'stew'),
    'C opens Craft with only discovered recipes');
  ok(find('next') && !find('tab', h => h.tab === 'food'), 'there is a hint and empty groups are hidden');

  tap(find('select', h => h.id === 'planks'));
  tap(find('plus'));
  tap(find('plus'));
  ok(ui.craftCount === 3, 'plus counts batches');
  tap(find('max'));
  ok(ui.craftCount === 5, 'max uses all the wood');
  // He makes them one at a time now: let the game run until he is done.
  const heard = [];
  const work = () => {
    for (let i = 0; i < 600 && s.craftQ && s.craftQ.jobs.length; i++) {
      GC.gameUpdate(1 / 30);
      heard.push(ui.toast);
    }
    draw();
  };
  tap(find('craft'));
  work();
  ok(I.countItem(v, BLOCK.PLANKS) === 20 && I.countItem(v, BLOCK.WOOD) === 0, 'CRAFT makes them all');

  GC.gameUpdate(0.3);
  ok(heard.some(t => /new recipes|New recipe/.test(t)) && GC.hasNewRecipes() === false, 'the new ones are announced');
  draw();
  // The list is longer than the window: scroll until the pick shows.
  for (let i = 0; i < 40 && !find('select', h => h.id === 'wood_pick'); i++) { ui.craftScroll = i; draw(); }
  tap(find('select', h => h.id === 'wood_pick'));
  tap(find('ingredient', h => h.id === 'stick'));
  ok(ui.craftSelected === 'stick' && !world.meta.fresh.stick, 'tapping an ingredient jumps to its recipe');
  tap(find('back'));
  ok(ui.craftSelected === 'wood_pick', 'Back returns');

  tap(find('canOnly'));
  ok(ui.craftCanOnly && !find('select', h => h.id === 'wood_pick'), 'Can make now hides the rest');
  tap(find('canOnly'));

  // A drag scrolls and must not also pick the tile it began on.
  const tile = find('select');
  const chosen = ui.craftSelected;
  GC.gameUiPointer(tile.x + 5, tile.y + 5, 'down');
  GC.gameUiPointer(tile.x + 5, tile.y - 60, 'move');
  GC.gameUiPointer(tile.x + 5, tile.y - 60, 'up');
  ok(ui.craftSelected === chosen, 'dragging the grid does not select');
  draw();

  tap(find('wtab', h => h.tab === 'bag'));
  ok(ui.bagOpen && !ui.craftOpen, 'the Backpack tab switches');
  v.bag[5] = slot(BLOCK.DIRT, 4);
  v.bag[9] = slot(BLOCK.DIRT, 3);
  draw();
  let before = sum();
  tap(find('sort'));
  ok(sum() === before && v.bag[0].count === 7 && !v.bag[9], 'Sort button merges');
  tap(find('slot', h => h.from === 'bag' && h.i === 0), { shift: true });
  ok(sum() === before && !v.bag[0] && I.countItem({ hotbar: v.hotbar, bag: [] }, BLOCK.DIRT) === 7 && !ui.invPick,
    'shift-click sends it to the hotbar');

  const from = find('slot', h => h.from === 'hotbar' && h.i === 0);
  GC.gameUiPointer(from.x + 5, from.y + 5, 'move');
  input.hotbarTap = 6;
  GC.gameUpdate(1 / 60);
  ok(sum() === before && !v.hotbar[0] && v.hotbar[6], 'a number key swaps the hovered slot');
  draw();
  tap(find('slot', h => h.from === 'hotbar' && h.i === 6));
  tap(find('slot', h => h.from === 'bag' && h.i === 20));
  ok(sum() === before && v.bag[20] && !v.hotbar[6], 'tap then tap still moves');

  input.bagToggle = true;
  GC.gameUpdate(1 / 60);
  ok(!ui.bagOpen, 'the same key closes');

  const box = chest(slot(BLOCK.DIRT, 10), slot('apple', 2));
  ui.chestOpen = { x: 0, y: 0, slots: box };
  draw();
  before = sum(box);
  tap(find('match'));
  ok(sum(box) === before && I.countItem(v, BLOCK.DIRT) === 0, 'Put in matching items');
  tap(find('takeall'));
  ok(sum(box) === before && box.every(x => !x), 'Take all');
  tap(find('slot', h => h.from === 'hotbar' && v.hotbar[h.i]), { shift: true });
  ok(sum(box) === before && box.some(Boolean), 'shift-click into the chest');
  input.pauseToggle = true;
  GC.gameUpdate(1 / 60);
  ok(!ui.chestOpen && !s.paused, 'Esc closes');

  ui.craftOpen = true;
  ui.craftSelected = 'wood_pick';
  ui.craftCountFor = null;
  const bx = Math.floor(player.x) + 1;
  const by = Math.floor(player.y) - 1;
  Wld.setTile(world, bx, by, BLOCK.WORKBENCH);
  Wld.setTile(world, bx + 1, by, BLOCK.CHEST);
  const store2 = chest(slot(BLOCK.PLANKS, 10), slot('stick', 10));
  world.meta.chests[(bx + 1) + ',' + by] = store2;
  v.hotbar.fill(null); v.bag.fill(null);
  draw();
  tap(find('craft'));
  work();
  ok(I.countItem(v, 'wood_pick') === 1 && Cr.chestCount([store2], BLOCK.PLANKS) === 7
    && Cr.chestCount([store2], 'stick') === 8, 'CRAFT takes from the chest beside you');

  ui.craftScroll = 0; // the list is long enough now to keep an earlier scroll
  GC.gameMenuWheel(100);
  ok(ui.craftScroll === 1, 'the wheel scrolls an open menu');
});

console.log(failed ? `\n${failed} failed` : '\nAll menu tests passed');
process.exit(failed ? 1 : 0);
