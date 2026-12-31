/** Treasure chests and heart crystals: new worlds only, old saves untouched, items and hearts add up. */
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

const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const C = await load('js/core/constants.js');
const { BLOCK, BLOCK_META } = await load('js/content/blocks.js');
const { TOOLS, FOOD, ITEM_NAMES } = await load('js/content/tools.js');
const T = await load('js/world/treasure.js');
// Every chest here should be treasure: a village's own chest is not (villages.test.mjs).
(await load('js/world/villages.js')).villageSwitch.on = false;
const M = await load('js/interact/meta.js');
const { inOcean } = await load('js/world/ocean.js');
const H = await load('js/interact/hearts.js');
const I = await load('js/inventory/inventory.js');
const Ops = await load('js/interact/bagOps.js');
const Craft = await load('js/interact/crafting.js');
const { rarityOf } = await load('js/content/rarity.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { minimapPixels } = await load('js/render/index.js');
const { hudLayout, hudTextSpots } = await load('js/render/hudLayout.js');
const { pipUnits } = await load('js/render/hudDraw.js');
const { hasItemArt } = await load('js/render/items.js');

// [width, seed]
const WORLDS = [[1024, 1], [1024, 123], [4096, 777], [4096, 424242], [8192, 5], [16384, 99]];

const holds = (slot) => slot.count >= 1 && slot.count <= 99
  && (typeof slot.id === 'number' ? !!BLOCK_META[slot.id] : !!(TOOLS[slot.id] || FOOD[slot.id] || ITEM_NAMES[slot.id]))
  && (!TOOLS[slot.id] || (slot.count === 1 && slot.durability === TOOLS[slot.id].durability));

/** Every cell that can be got to from the sky by walking and digging. */
function diggable(world) {
  const { w, h, tiles } = world;
  const seen = new Uint8Array(w * h);
  const q = new Int32Array(w * h);
  let n = 0;
  const add = (i) => {
    const t = tiles[i];
    if (seen[i] || t === BLOCK.BEDROCK || t === BLOCK.LAVA) return;
    seen[i] = 1;
    q[n++] = i;
  };
  for (let x = 0; x < w; x++) add(x);
  for (let k = 0; k < n; k++) {
    const i = q[k];
    const x = i % w;
    add(i - x + (x + 1) % w);
    add(i - x + (x + w - 1) % w);
    if (i >= w) add(i - w);
    if (i + w < w * h) add(i + w);
  }
  return seen;
}

await section('Worlds: treasure only fills empty cave cells', () => {
  for (const [width, seed] of WORLDS) {
    S.applyWorldSize(width);
    const world = W.generateWorld(seed);
    const { w, tiles, surface, meta } = world;
    const seen = diggable(world);
    const spawn = w / 2;
    let chests = 0;
    let crystals = 0;
    const bad = [];
    const plain = tiles.slice();
    // A sea's own chests (its ship's and the loose ones) lie in water, above the bed.
    const sunk = [];
    const filled = (key) => {
      const slots = meta.chests[key];
      return !!meta.treasure[key] && !!slots && slots.length === 16 && slots.some(Boolean) && slots.filter(Boolean).every(holds);
    };
    for (let i = 0; i < tiles.length; i++) {
      const id = tiles[i];
      if (id !== BLOCK.CHEST && id !== BLOCK.HEART_CRYSTAL) continue;
      const x = i % w;
      const y = Math.floor(i / w);
      if (id === BLOCK.CHEST && y <= surface[x] && inOcean(world, x)) {
        sunk.push(x + ',' + y);
        if (!filled(x + ',' + y)) bad.push(`${x},${y} contents`);
        continue;
      }
      plain[i] = BLOCK.AIR;
      const under = BLOCK_META[tiles[i + w]];
      const why = [];
      if (!under.solid || under.gravity || under.walkThrough) why.push('floating');
      if (tiles[i - w] !== BLOCK.AIR) why.push('no room');
      if (!seen[i]) why.push('unreachable');
      if (y - surface[x] < T.MIN_DEPTH || y >= C.MAGMA_Y) why.push('depth');
      if (Math.abs(x - spawn) <= T.SPAWN_CLEAR) why.push('near spawn');
      if ([i - 1, i + 1, i - w].some(j => tiles[j] === BLOCK.WATER || tiles[j] === BLOCK.LAVA)) why.push('wet');
      if (id === BLOCK.CHEST) {
        chests++;
        if (!filled(x + ',' + y)) why.push('contents');
      } else crystals++;
      if (why.length) bad.push(`${x},${y} ${why}`);
    }
    // Take the treasure out and put it in again: nothing but empty cells may change.
    const again = { ...world, tiles: plain.slice(), meta: M.makeWorldMeta() };
    T.placeTreasure(again);
    ok(again.tiles.every((t, i) => t === plain[i]
      || (plain[i] === BLOCK.AIR && (t === BLOCK.CHEST || t === BLOCK.HEART_CRYSTAL))),
    `${width} seed ${seed}: only empty cells change`);
    ok(again.tiles.every((t, i) => t === tiles[i])
      && JSON.stringify(again.meta.chests)
        === JSON.stringify(Object.fromEntries(Object.entries(meta.chests).filter(([k]) => !sunk.includes(k)))), 'and it lands in the same places');
    ok(!bad.length, `all on a cave floor, dry, reachable, filled ${bad.slice(0, 3).join('; ')}`);
    ok(chests >= T.chestTarget(w) * 0.9 && chests <= T.chestTarget(w) && crystals >= 6
      && crystals <= T.crystalTarget(w) && crystals < chests && Object.keys(meta.treasure).length === chests + sunk.length,
    `${chests} chests (aim ${T.chestTarget(w)}), ${crystals} crystals (aim ${T.crystalTarget(w)})`);
    const own = world.land.oceans.length * (1 + (w < 2048 ? 1 : 3));
    ok(sunk.length === own, `${sunk.length} of ${own} chests under the sea`);
  }
  S.applyWorldSize(1024);
  const a = W.generateWorld(9);
  const b = W.generateWorld(9);
  ok(JSON.stringify(W.serializeWorld(a)) === JSON.stringify(W.serializeWorld(b)), 'the same seed gives the same world, loot and all');
});

await section('Big worlds made in steps get them too', async () => {
  S.applyWorldSize(4096);
  const a = W.generateWorld(31);
  const b = await W.generateWorldAsync(31);
  ok(Object.keys(b.meta.treasure).length > 30 && JSON.stringify(a.meta.chests) === JSON.stringify(b.meta.chests), 'async path');
});

await section('Old saves load and are written back unchanged', () => {
  S.applyWorldSize(1024);
  const old = W.generateWorld(3);
  // As an old world would be: none of the new things.
  for (let i = 0; i < old.tiles.length; i++) {
    if (old.tiles[i] === BLOCK.HEART_CRYSTAL || old.tiles[i] === BLOCK.CHEST) old.tiles[i] = BLOCK.AIR;
  }
  old.meta = M.makeWorldMeta();
  M.getChest(old.meta, 5, 60)[0] = { id: 'apple', count: 2 };
  const saved = JSON.stringify(W.serializeWorld(old));
  const back = W.deserializeWorld(JSON.parse(saved));
  ok(!saved.includes('treasure'), 'no new field');
  ok(back.tiles.every((t, i) => t === old.tiles[i]), 'not one tile changed');
  ok(JSON.stringify(W.serializeWorld(back)) === saved, 'saved again exactly the same');
});

await section('Unopened treasure is left alone and off the map', () => {
  S.applyWorldSize(1024);
  const world = W.generateWorld(4);
  const key = Object.keys(world.meta.treasure)[0];
  const [x, y] = key.split(',').map(Number);
  const inside = JSON.stringify(world.meta.chests[key]);
  ok(!Craft.nearbyChests(world, x + 0.5, y + 1).length, 'craft and Put away do not use it');
  const px = () => minimapPixels(world, x, y, 1, 1, new Uint8ClampedArray(4))[3];
  ok(px() === 0, 'not on the minimap');
  const back = W.deserializeWorld(JSON.parse(JSON.stringify(W.serializeWorld(world))));
  ok(back.meta.treasure[key] === 1 && JSON.stringify(back.meta.chests[key]) === inside, 'mark and loot saved');
  delete world.meta.treasure[key];
  ok(Craft.nearbyChests(world, x + 0.5, y + 1).length === 1 && px() === 255, 'opened, it is an ordinary chest');
  const inv = I.makeInventory();
  const chest = world.meta.chests[key];
  const count = (arr) => arr.reduce((n, s) => n + (s ? s.count : 0), 0);
  const total = count(chest);
  const moved = Ops.takeAll(inv, chest);
  ok(moved === total && !count(chest) && count(inv.hotbar) + count(inv.bag) === total, `take all moves ${total} items, none lost`);
  back.meta.treasure[key] = 1;
  M.removeChest(back.meta, x, y);
  ok(!back.meta.treasure[key] && !back.meta.chests[key], 'digging the chest clears the mark');
});

await section('Heart crystals', () => {
  const m = BLOCK_META[BLOCK.HEART_CRYSTAL];
  ok(BLOCK.HEART_CRYSTAL === 60 && m.drops === 'heart_crystal' && m.light > 0, 'block 60 drops the item and glows');
  ok(rarityOf('heart_crystal').id === 'epic' && hasItemArt('heart_crystal') && creativeCatalog().includes('heart_crystal')
    && !creativeCatalog().includes(60), 'epic, drawn, in Creative once');
  ok(Ops.itemInfo({ id: 'heart_crystal', count: 1 }) === 'Use it for one more heart', 'its line');
  const p = { hp: 40, maxHp: 100 };
  const arr = [{ id: 'heart_crystal', count: 7 }];
  for (let i = 0; i < 5; i++) H.useCrystal(p, arr, 0);
  ok(p.maxHp === 150 && p.hp === 90 && arr[0].count === 2, 'five more hearts');
  const r = H.useCrystal(p, arr, 0);
  ok(!r.ok && /all your hearts/.test(r.reason) && arr[0].count === 2 && p.maxHp === 150, 'at the limit nothing is used up');
  ok(H.cleanMaxHp(undefined) === 100 && H.cleanMaxHp(130) === 130 && H.cleanMaxHp(900) === 150, 'a saved maximum stays in range');
  ok(pipUnits(1, 15) === 30 && pipUnits(1) === 20 && pipUnits(0.5, 12) === 12, 'half hearts counted over the new maximum');
});

await section('Hearts fit on screen', () => {
  for (const [w, h] of [[390, 600], [390, 920], [640, 400], [1100, 400]]) {
    const L = hudLayout(w, h, 8);
    const { hp, hp2, hunger, shields } = L.bars;
    const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
    const spots = hudTextSpots(w, h, 8, { hearts: 15 });
    ok(hp2.x >= 0 && apart(hp, hp2) && apart(hp2, shields) && apart(hp2, hunger) && spots.promptY + 26 <= hp2.y,
      `${w} x ${h}: second row is clear, prompt above it`);
  }
});

await section('Hearts are saved with the player, only when there are extra', async () => {
  const Save = await load('js/save/save.js');
  const { readWorldText } = await load('js/save/worldStore.js');
  S.applyWorldSize(1024);
  const world = W.generateWorld(2);
  const inv = I.makeInventory();
  const player = { x: 1, y: 2, hp: 100, maxHp: 100, energy: 100, hunger: 100, spawnX: null, spawnY: null };
  const written = () => {
    Save.persistSession(world, player, inv, 0.3, {}, null, 'normal');
    return readWorldText(Save.activeWorldId);
  };
  ok(!written().includes('maxHp'), 'nothing new for an ordinary player');
  player.maxHp = player.hp = 130;
  ok(written().includes('"maxHp":130'), 'extra hearts saved');
});

console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
