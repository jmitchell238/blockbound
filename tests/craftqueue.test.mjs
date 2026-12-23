/** Making things takes time: he walks to the bench and works, with a queue that can be stopped. */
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
const store = {};
globalThis.localStorage ||= {
  getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
};

const { BLOCK } = await load('js/content/blocks.js');
const { RECIPES } = await load('js/content/recipes.js');
const I = await load('js/inventory/inventory.js');
const Wld = await load('js/world/index.js');
const Q = await load('js/interact/craftQueue.js');
const Save = await load('js/save/save.js');
const GC = await load('js/session/GameController.js');
const { makeInput } = await load('js/input/input.js');
const L = await load('js/render/menuLayout.js');
const H = await load('js/render/hudLayout.js');
const G = await load('js/render/guideLayout.js');
const D = await load('js/render/queueDraw.js');

const recipe = (id) => RECIPES.find(r => r.id === id);
const WOOD = BLOCK.WOOD;
const PLANKS = BLOCK.PLANKS;
const STEP = 1 / 30;

/** A new world with a flat, empty, lit floor around him and nothing in his pockets. */
async function arena(difficultyId = 'normal') {
  const input = makeInput();
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId, seed: 7, input });
  const { world, player } = s;
  const cx = Math.floor(player.x);
  const floor = 20;
  for (let x = cx - 14; x <= cx + 14; x++) {
    for (let y = floor - 8; y <= floor + 3; y++) Wld.setTile(world, x, y, y >= floor ? BLOCK.STONE : BLOCK.AIR);
  }
  Object.assign(player, { x: cx + 0.5, y: floor, vx: 0, vy: 0, onGround: true });
  world.meta.chests = Object.create(null);
  delete world.meta.guide;
  s.inv.hotbar.fill(null);
  s.inv.bag.fill(null);
  s.ents.drops.length = 0;
  const a = {
    s, input, cx, floor,
    put: (dx, id, dy = -1) => Wld.setTile(world, cx + dx, floor + dy, id),
    give(id, count, i = 0, extra) { s.inv.hotbar[i] = { id, count, ...extra }; },
    count: (id) => I.countItem(s.inv, id),
    run(secs, each) {
      for (let t = 0; t < secs - 1e-9; t += STEP) {
        s.ents.hostiles.length = 0;
        s.timeOfDay = 0.3;
        each?.();
        GC.gameUpdate(STEP);
      }
    },
    jobs: () => (s.craftQ ? s.craftQ.jobs.length : 0),
    /** Press CRAFT in the Craft window, `n` times over if the count says so. */
    order(id, n = 1, keepOpen = false) {
      const r = recipe(id);
      Object.assign(s.ui, {
        craftOpen: true, panelRect: null, craftCountFor: id, craftCount: n,
        craftHit: [{ x: 0, y: 0, w: 10, h: 10, kind: 'craft', recipe: r, stationOk: true }],
      });
      GC.gameClickCraft(5, 5);
      s.ui.craftOpen = keepOpen;
    },
    /** Tap a picture in the play-screen strip. */
    cancel(i) {
      s.ui.queueHit = [{ x: 0, y: 0, w: 10, h: 10, i }];
      GC.guideTap(5, 5);
    },
  };
  a.run(0.2);
  return a;
}

await section('One item a second, made by hand', async () => {
  const a = await arena();
  a.give(WOOD, 5);
  a.order('planks', 5);
  ok(a.jobs() === 1 && a.count(WOOD) === 5 && a.count(PLANKS) === 0, 'pressing CRAFT takes and gives nothing yet');
  a.run(0.5);
  ok(a.count(WOOD) === 4 && a.count(PLANKS) === 0 && a.s.ui.work.frac > 0.3 && a.s.player.working != null,
    'work starts: one wood taken, a progress ring and a hammering arm');
  ok(!a.s.world.meta.achievements?.first_craft, 'no achievement before anything is made');
  a.run(0.6);
  ok(a.count(PLANKS) === 4 && a.count(WOOD) === 3, 'after a second, one batch of four');
  a.run(4.2);
  ok(a.count(PLANKS) === 20 && a.count(WOOD) === 0 && !a.jobs(), 'five batches in about five seconds');
  ok(a.s.ui.work === null && a.s.player.working === null, 'then the hammering stops');
  ok(/Made Oak Planks|recipe/.test(a.s.ui.toast), `and says so (${a.s.ui.toast})`);
});

await section('He walks to the station', async () => {
  for (const open of [false, true]) {
    const a = await arena();
    const where = open ? 'with the window open' : 'with the window closed';
    a.put(3, BLOCK.WORKBENCH);
    a.give(PLANKS, 3);
    a.give('stick', 2, 1);
    a.order('wood_pick', 1, open);
    const from = a.s.player.x;
    a.run(2.5);
    const gap = a.cx + 3.5 - a.s.player.x;
    ok(a.s.player.x > from + 1 && gap <= 1.4 && gap > 0.5, `${where}: he steps up to the bench (${gap.toFixed(2)} away)`);
    ok(a.count('wood_pick') === 1 && a.count(PLANKS) === 0 && a.count('stick') === 0, `${where}: and makes it`);
    ok(a.s.inv.hotbar.concat(a.s.inv.bag).find(x => x?.id === 'wood_pick').durability > 0, `${where}: a new tool is whole`);
  }
  const b = await arena();
  b.put(3, BLOCK.WORKBENCH);
  b.put(1, BLOCK.STONE);
  b.put(1, BLOCK.STONE, -2);
  b.give(PLANKS, 5);
  b.order('boat');
  const from = b.s.player.x;
  b.run(1.6);
  ok(Math.abs(b.s.player.x - from) < 0.05 && b.count('boat') === 1, 'a blocked walk: he works from where he is');

  const c = await arena();
  c.put(3, BLOCK.WORKBENCH);
  c.put(1, BLOCK.AIR, 0);
  c.put(1, BLOCK.AIR, 1);
  c.give(PLANKS, 5);
  c.order('boat');
  c.run(1.6);
  ok(Math.abs(c.s.player.x - (c.cx + 0.5)) < 0.05 && c.count('boat') === 1, 'never across a hole');

  const d = await arena();
  d.put(2, BLOCK.FURNACE);
  d.put(-3, BLOCK.CAMPFIRE);
  d.give('iron_ore', 1);
  d.give(BLOCK.COAL, 1, 1);
  const smelt = RECIPES.find(r => r.station === 'furnace' && r.in.length);
  d.s.inv.hotbar.fill(null);
  smelt.in.forEach(([id, n], i) => d.give(id, n, i));
  d.order(smelt.id);
  d.run(2);
  ok(d.count(smelt.out[0]) === smelt.out[1], `a furnace job (${smelt.id}) goes to the furnace`);
  ok(Q.findStation(d.s.world, d.s.player, 'cook').x === d.cx + 2, 'cooking picks the nearer of fire and furnace');
  ok(Q.findStation(d.s.world, d.s.player, 'bench2') === null, 'a plain bench or none is no Level 2 bench');
});

await section('Moving, jumping, being hit and tapping to walk pause it', async () => {
  const cases = {
    keys: (a) => { a.input.keys.KeyD = true; a.input.keys.d = true; },
    stick: (a) => { a.input.stickX = -0.8; },
    jump: (a) => { a.input.jumpPressed = true; a.input.jump = true; },
    hit: (a) => { a.s.player.invuln = 0.7; },
  };
  for (const [name, act] of Object.entries(cases)) {
    const a = await arena();
    a.give(WOOD, 3);
    a.order('planks', 3);
    a.run(0.6);
    act(a);
    GC.gameUpdate(STEP);
    ok(a.count(WOOD) === 3 && a.count(PLANKS) === 0 && a.jobs() === 1 && !a.s.ui.work, `${name}: the wood comes back, the job stays`);
    Object.assign(a.input, { right: false, stickX: 0, jump: false, keys: {} });
    a.run(5.5);
    ok(a.count(PLANKS) === 12 && a.count(WOOD) === 0, `${name}: it goes on by itself once he is still`);
  }
  const k = await arena();
  Save.setControlMode('kids');
  k.give(WOOD, 2);
  k.order('planks', 2);
  k.run(0.5);
  k.s.ui.controlMode = 'kids';
  k.s.input.kidsQueue = [];
  const { setMoveTarget } = await load('js/systems/nav.js');
  setMoveTarget(k.input, k.cx + 3, k.floor - 1);
  GC.gameUpdate(STEP);
  ok(k.count(WOOD) === 2 && k.count(PLANKS) === 0 && k.jobs() === 1, 'tap to walk: paused, nothing used');
  k.run(5);
  ok(k.count(PLANKS) === 8, 'and finished after the walk');
  Save.setControlMode('classic');
});

await section('Windows and the pause screen', async () => {
  const a = await arena();
  a.give(WOOD, 3);
  a.order('planks', 3);
  a.s.ui.bagOpen = true;
  a.run(1.1);
  ok(a.count(PLANKS) === 4 && a.jobs() === 1, 'another window does not cancel it');
  a.s.ui.bagOpen = false;
  a.run(0.5);
  a.s.paused = true;
  const frac = a.s.craftQ.prog;
  a.run(3);
  ok(a.s.craftQ.prog === frac && a.count(PLANKS) === 4, 'paused: nothing moves on');
  a.s.paused = false;
  a.run(2);
  ok(a.count(PLANKS) === 12 && a.count(WOOD) === 0, 'and it finishes after');
});

await section('Cancel, running out, a full bag and eight jobs', async () => {
  const a = await arena();
  a.give(WOOD, 3);
  a.give(PLANKS, 6, 1);
  a.order('planks', 3);
  a.order('chest');
  a.run(0.5);
  a.cancel(0);
  ok(a.count(WOOD) === 3 && a.count(PLANKS) === 6 && a.jobs() === 1, 'tapping a picture stops it, materials whole');
  a.run(1.2);
  ok(a.count(BLOCK.CHEST) === 1 && a.count(PLANKS) === 0 && a.count(WOOD) === 3, 'the next one goes on');

  const b = await arena();
  b.give(WOOD, 3);
  b.give(PLANKS, 1, 1);
  b.order('planks', 3);
  b.order('stick');
  b.run(1.2);
  b.s.inv.hotbar[0] = null;
  const heard = [];
  b.run(1.5, () => heard.push(b.s.ui.toast));
  const said = heard.find(t => /Out of .* stopped Oak Planks/.test(t));
  ok(said, `out of materials is said plainly (${said})`);
  b.run(2.5);
  ok(b.count('stick') === 4 && b.count(PLANKS) === 8 && !b.jobs(), `and the next job is done (${b.count(PLANKS)} planks)`);

  const c = await arena();
  c.s.inv.hotbar.forEach((_, i) => c.give(BLOCK.DIRT, 99, i));
  c.s.inv.bag.forEach((_, i) => { c.s.inv.bag[i] = { id: BLOCK.DIRT, count: 99 }; });
  c.give(WOOD, 2);
  c.give(PLANKS, 90, 1);
  c.order('planks', 1);
  ok(!c.jobs() && c.s.ui.toast === 'Your bag is full!' || c.jobs() === 1, 'a full bag is checked when ordered');
  c.s.inv.hotbar[2] = null;
  c.order('planks', 2);
  c.give(BLOCK.DIRT, 99, 2);
  c.run(3);
  ok(c.count(PLANKS) === 98 && c.count(WOOD) === 0, `what still stacks is made (${c.count(PLANKS)})`);
  c.give(WOOD, 2);
  c.give(PLANKS, 99, 1);
  c.s.inv.hotbar[2] = null;
  c.order('planks');
  c.give(BLOCK.DIRT, 99, 2);
  c.run(1.5);
  ok(c.count(WOOD) === 2 && c.count(PLANKS) === 99 && !c.jobs() && /bag is full/.test(c.s.ui.toast),
    `no room: the job stops and nothing is used (${c.s.ui.toast})`);

  const d = await arena();
  d.give(WOOD, 20);
  d.give(PLANKS, 99, 1);
  const eight = ['planks', 'stick', 'platform', 'door', 'chest', 'workbench', 'stick', 'planks', 'platform'];
  for (const id of eight) d.order(id);
  ok(d.jobs() === Q.MAX_JOBS && /enough/.test(d.s.ui.toast), 'eight jobs at most');
  d.order('planks', 2);
  ok(d.jobs() === 8 && d.s.craftQ.jobs[7].left === 3, 'more of the last thing just adds to it');
});

await section('Chests and starred things', async () => {
  const a = await arena();
  a.put(2, BLOCK.CHEST);
  const box = Array(16).fill(null);
  box[4] = { id: WOOD, count: 2, fav: true };
  a.s.world.meta.chests[(a.cx + 2) + ',' + (a.floor - 1)] = box;
  a.give(WOOD, 1, 3, { fav: true });
  a.order('planks', 3);
  a.run(0.5);
  a.cancel(0);
  ok(a.s.inv.hotbar[3]?.count === 1 && a.s.inv.hotbar[3].fav && box[4].count === 2 && box[4].fav,
    'stopped: same slots, stars and all');
  a.order('planks', 3);
  a.run(1.5);
  a.cancel(0);
  ok(a.count(PLANKS) === 4 && a.count(WOOD) === 0 && box[4].count === 2, 'pockets first, then the chest');
  a.order('planks', 2);
  a.run(0.5);
  ok(box[4].count === 1, 'one taken from the chest while he works');
  delete a.s.world.meta.chests[(a.cx + 2) + ',' + (a.floor - 1)];
  a.cancel(0);
  ok(a.count(WOOD) === 1 && box[4].count === 1, 'chest dug up meanwhile: that wood goes to his bag');
});

await section('Saving, dying, walking away and leaving', async () => {
  const a = await arena();
  a.put(2, BLOCK.CHEST);
  const box = Array(16).fill(null);
  box[0] = { id: WOOD, count: 2 };
  a.s.world.meta.chests[(a.cx + 2) + ',' + (a.floor - 1)] = box;
  a.give(WOOD, 1);
  a.order('planks', 3);
  a.run(1.5);
  const { world, player, inv, ents, stats } = a.s;
  const before = JSON.stringify([inv.hotbar, inv.bag, box]);
  Save.persistSession(world, player, inv, 0.3, stats, ents, 'normal');
  ok(JSON.stringify([inv.hotbar, inv.bag, box]) === before && a.s.craftQ.held, 'saving leaves the game as it was');
  Save.loadWorldData(Save.activeWorldId);
  const data = Save.save;
  const json = JSON.stringify(data._payload);
  const savedInv = I.deserializeInv(data.inv);
  const chestWood = Object.values(data.world.meta.chests).flat().reduce((n, x) => n + (x?.id === WOOD ? x.count : 0), 0);
  ok(I.countItem(savedInv, WOOD) + chestWood === 2 && I.countItem(savedInv, PLANKS) === 4,
    'the save counts the wood on the bench as still his');
  ok(!json.includes('craftQ'), 'the queue itself is not saved');

  GC.enterMenu();
  ok(I.countItem(inv, WOOD) + (box[0]?.count || 0) === 2 && I.countItem(inv, PLANKS) === 4, 'leaving the world gives it back');

  const d = await arena();
  d.give(WOOD, 2);
  d.order('planks', 2);
  d.run(0.5);
  d.s.player.hp = 0;
  d.run(2);
  ok(!d.jobs() && d.count(WOOD) === 2 && d.count(PLANKS) === 0, 'dying ends it, materials kept');

  const w = await arena();
  w.put(2, BLOCK.WORKBENCH);
  w.give(PLANKS, 10);
  w.order('boat', 2);
  w.run(0.5);
  w.s.player.x -= 9;
  w.run(1);
  ok(w.jobs() === 1 && w.count(PLANKS) === 10, 'out of reach: it waits');
  w.s.player.x += 9;
  w.run(2.5);
  ok(w.count('boat') === 1, 'back again: it goes on');
  w.s.player.x -= 9;
  w.run(Q.AWAY_SECS + 1);
  ok(!w.jobs() && w.count(PLANKS) === 5 && w.count('boat') === 1, 'away too long: it stops, the rest is kept');
});

await section('Creative is instant', async () => {
  const a = await arena('creative');
  a.give(WOOD, 2);
  a.s.ui.creative = true;
  a.order('planks', 2);
  ok(a.count(PLANKS) === 8 && !a.jobs(), 'made at once, no queue');
});

await section('Nothing is ever made or lost, whatever happens', async () => {
  let seed = 12345;
  const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const a = await arena();
  const { s } = a;
  let bad = 0;
  let made = 0;
  for (let run = 0; run < 60; run++) {
    s.craftQ && a.cancel(0);
    while (a.jobs()) a.cancel(0);
    s.inv.hotbar.fill(null);
    s.inv.bag.fill(null);
    s.ents.drops.length = 0;
    Object.assign(s.player, { x: a.cx + 0.5, y: a.floor, vx: 0, vy: 0, invuln: 0 });
    a.put(2, BLOCK.CHEST);
    const box = Array(16).fill(null);
    box[1] = { id: WOOD, count: 1 + rnd(4) };
    s.world.meta.chests = { [(a.cx + 2) + ',' + (a.floor - 1)]: box };
    a.give(WOOD, 1 + rnd(5), rnd(4));
    a.give(PLANKS, 1 + rnd(3), 5, { fav: !rnd(2) });
    // Counted in eighths of a log: a plank is two, a stick is half a plank.
    const worth = () => {
      const each = { [WOOD]: 8, [PLANKS]: 2, stick: 0.5 };
      let n = 0;
      for (const x of [...s.inv.hotbar, ...s.inv.bag, ...box, ...s.ents.drops]) if (x) n += each[x.id] * x.count;
      for (const h of s.craftQ?.held || []) n += each[h.was.id] * h.n;
      return n;
    };
    const total = worth();
    for (let act = 0; act < 25; act++) {
      const what = rnd(8);
      if (what === 0) a.order('planks', 1 + rnd(3));
      else if (what === 1) a.order('stick', 1 + rnd(2));
      else if (what === 2 && a.jobs()) a.cancel(rnd(a.jobs()));
      else if (what === 3) a.input.stickX = 1;
      else if (what === 4) s.player.invuln = 0.3;
      else if (what === 5) Save.persistSession(s.world, s.player, s.inv, 0.3, s.stats, s.ents, 'normal');
      else if (what === 6) s.ui.bagOpen = !s.ui.bagOpen;
      a.run(rnd(20) / 10 + STEP);
      a.input.stickX = 0;
      if (worth() !== total) bad++;
    }
    s.ui.bagOpen = false;
    while (a.jobs()) a.cancel(0);
    made += a.count('stick');
    if (worth() !== total || s.craftQ?.held) bad++;
  }
  ok(bad === 0, `60 runs of ordering, stopping, hitting, saving: totals always exact (${bad} wrong)`);
  ok(made > 0, 'and things did get made');
});

await section('The pictures fit', () => {
  const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
  const circle = (c) => ({ x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2 });
  for (const [W, Ht] of [[640, 400], [866, 400], [1100, 400], [390, 600], [390, 844], [390, 920]]) {
    const strip = D.queueStripLayout(W, Ht, 8);
    const chrome = H.chromeLayout(W, Ht);
    const card = G.guideLayout(W, Ht).card;
    const hud = H.hudLayout(W, Ht, 8);
    const map = { x: W - G.MINIMAP.w - 8, y: 0, w: G.MINIMAP.w + 8, h: G.MINIMAP.h + 8 };
    const toast = W > Ht ? { x: 116, y: 56, w: W - 232, h: 34 } : { x: 8, y: 104, w: W - 16, h: 34 };
    const parts = [
      chrome.menu, { x: chrome.menu.x, y: chrome.menu.y + chrome.menu.h, w: 100, h: 20 }, map, card, toast, hud.tray,
      hud.bars.hp2, hud.bars.hunger, ...H.padObstacles(W, Ht, { kids: true }).map(o => (o.r ? circle(o) : o)),
    ];
    const clash = strip.filter(r => parts.some(p => !apart(r, p)) || r.x < 0 || r.y < 0 || r.x + r.w > W || r.y + r.h > Ht);
    ok(!clash.length && strip.every((r, i) => r.w >= 34 && strip.every((o, j) => i === j || apart(r, o))),
      `${W}x${Ht} play screen strip is clear of the HUD`);
    const c = L.craftLayout(W, Ht, 8);
    const others = [...c.tabs, c.close, c.next, ...c.groups, c.canOnly, c.area, c.up, c.down, c.detail];
    ok(c.queued.every(r => r.x >= c.win.x && r.x + r.w <= c.win.x + c.win.w && r.y >= c.win.y
      && r.y + r.h <= c.win.y + c.win.h && others.every(o => apart(r, o))) && c.rows >= 2 && c.cell >= 44,
    `${W}x${Ht} window row fits (${c.rows} rows of recipes)`);
  }
});

console.log(failed ? `\n${failed} failed` : '\nAll craft queue tests passed');
process.exit(failed ? 1 : 0);
