/**
 * The quick ways of working out light, shelter, rain and what has changed must
 * answer exactly as the plain ones did, at both heights. The plain ones are
 * kept here as they were.
 */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

globalThis.window = globalThis;

const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const C = await load('js/core/constants.js');
const Sh = await load('js/world/shelter.js');
const { makeRegionWatch } = await load('js/render/perf.js');
const { rainStops } = await load('js/render/sky.js');
const { BLOCK, BLOCK_META, isLeaves } = await load('js/content/blocks.js');

// ------------------------------------------------------ the plain ways

function plainFill(world, x) {
  const L = world.light;
  let sky = 15;
  for (let y = 0; y < C.WORLD_H; y++) {
    const t = world.tiles[W.idx(x, y)];
    const emit = W.emitLight(t);
    if (W.isLightTransparent(t)) {
      if (isLeaves(t)) sky = Math.max(0, sky - 2);
      else if (t === BLOCK.WATER) sky = Math.max(sky - 1, Math.min(sky, C.WATER_GLOW));
      L[W.idx(x, y)] = Math.max(sky, emit);
    } else {
      sky = 0;
      L[W.idx(x, y)] = emit;
    }
  }
}

function plainFlood(world, list, passes) {
  const L = world.light;
  passes = passes || C.LIGHT_RADIUS;
  for (let pass = 0; pass < passes; pass++) {
    let changed = false;
    for (let i = 0; i < list.length; i++) {
      const x = list[i];
      for (let y = 1; y < C.WORLD_H - 1; y++) {
        const i0 = W.idx(x, y);
        const t = world.tiles[i0];
        let n = 0;
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
          const tn = world.tiles[W.idx(nx, ny)];
          if (!W.lightBlocksPropagation(tn) || W.emitLight(tn) > 0) n = Math.max(n, L[W.idx(nx, ny)]);
        }
        const cur = L[i0];
        const next = Math.max(cur, n - 1, W.emitLight(t));
        if (next > cur) { L[i0] = next; changed = true; }
      }
    }
    if (!changed) break;
  }
}

function plainFlush(world) {
  const set = new Set();
  for (const x of world.lightDirtyCols) {
    for (let d = -C.LIGHT_RADIUS; d <= C.LIGHT_RADIUS; d++) set.add(W.wrapX(x + d));
  }
  for (const x of set) plainFill(world, x);
  plainFlood(world, Array.from(set), C.LIGHT_RADIUS);
}

// ------------------------------------------------------ helpers

let seed = 99;
const rand = (n) => {
  seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
  return Math.floor((seed / 4294967296) * n);
};
const pick = (a) => a[rand(a.length)];
const differ = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return i; return -1; };

const KINDS = [
  BLOCK.AIR, BLOCK.AIR, BLOCK.AIR, BLOCK.AIR, BLOCK.STONE, BLOCK.STONE, BLOCK.PLANKS, BLOCK.TORCH, BLOCK.TORCH,
  BLOCK.LANTERN, BLOCK.HEART_CRYSTAL, BLOCK.FURNACE, BLOCK.RED_GLASS, BLOCK.GLASS, BLOCK.LEAVES, BLOCK.WATER,
  BLOCK.LAVA, BLOCK.MAGMA, BLOCK.DOOR, BLOCK.DOOR_TOP, BLOCK.PLATFORM, BLOCK.LADDER, BLOCK.FENCE, BLOCK.CAMPFIRE,
].filter(id => id !== undefined);

/** Flush both ways from the same state; the first cell that differs, or -1. */
function bothWays(world) {
  const before = world.light.slice();
  const cols = new Set(world.lightDirtyCols);
  W.flushLight(world);
  const got = world.light.slice();
  world.light.set(before);
  world.lightDirtyCols = cols;
  plainFlush(world);
  const at = differ(got, world.light);
  world.lightDirtyCols = null;
  world.dirtyLight = false;
  return at;
}

/** A row worth editing: by the ground, deep down, at the very top, or high in the sky. */
function someRow(world, x) {
  const s = world.surface[x];
  switch (rand(6)) {
    case 0: return rand(8);
    case 1: return world.h - 1 - rand(20);
    case 2: return Math.max(1, s - 10 - rand(Math.max(1, s - 14)));
    case 3: return s + rand(world.h - s);
    default: return s - 6 + rand(12);
  }
}

for (const height of S.WORLD_HEIGHTS) {
  console.log(`\nLight after edits, ${height} rows`);
  S.applyWorldSize(1024, { height });
  const world = W.generateWorld(7);
  ok(world.h === height, 'the height asked for');
  let bad = '';
  for (let round = 0; round < 260 && !bad; round++) {
    // Now and then two far places before one flush.
    const places = rand(8) === 0 ? 2 : 1;
    for (let p = 0; p < places; p++) {
      const cx = rand(5) === 0 ? pick([0, 1, world.w - 1, world.w - 2]) : rand(world.w);
      const cy = someRow(world, cx);
      const shape = rand(10);
      if (shape === 0) {
        // A roof opened or closed, wide.
        const id = rand(2) ? BLOCK.AIR : BLOCK.STONE;
        for (let dx = -12; dx <= 12; dx++) W.setTile(world, W.wrapX(cx + dx), cy, id);
      } else if (shape === 1) {
        // A room with a lamp in it.
        for (let dx = -6; dx <= 6; dx++) for (let dy = -4; dy <= 4; dy++) W.setTile(world, W.wrapX(cx + dx), cy + dy, BLOCK.AIR);
        W.setTile(world, cx, cy, pick([BLOCK.TORCH, BLOCK.LANTERN]));
      } else {
        const n = 1 + rand(8);
        for (let k = 0; k < n; k++) W.setTile(world, W.wrapX(cx + rand(7) - 3), cy + rand(7) - 3, pick(KINDS));
      }
    }
    if (!world.lightDirtyCols) continue;
    const at = bothWays(world);
    if (at >= 0) bad = `round ${round}: x ${at % world.w} y ${Math.floor(at / world.w)}`;
  }
  ok(!bad, 'the same as the plain way, cell for cell ' + bad);

  // A long snake of tunnels, where light runs out of passes before it is done.
  const deep = world.h - 50;
  for (const x0 of [300, world.w - 20]) {
    for (let dx = 0; dx < 40; dx++) {
      for (let y = deep; y < deep + 40; y++) {
        const open = dx % 2 === 0 || (dx % 4 === 1 ? y === deep + 39 : y === deep);
        W.setTile(world, W.wrapX(x0 + dx), y, open ? BLOCK.AIR : BLOCK.STONE);
      }
    }
    for (const dx of [38, 20, 0]) W.setTile(world, W.wrapX(x0 + dx), deep + 2, BLOCK.LANTERN);
    ok(bothWays(world) < 0, `winding tunnels with lamps at x ${x0}`);
    W.setTile(world, W.wrapX(x0 + 20), deep + 2, BLOCK.AIR);
    ok(bothWays(world) < 0, 'and with one taken away');
  }

  // Fewer passes and an odd list order, as the title scene uses the flood.
  for (const passes of [1, 2, 3, 5, 14]) {
    const list = Array.from({ length: 50 }, (_, i) => W.wrapX(290 + (i * 13) % 50));
    const start = world.light.slice();
    for (const x of list) { W.fillSkyColumn(world, x); }
    const filled = world.light.slice();
    world.light.set(start);
    for (const x of list) plainFill(world, x);
    ok(differ(filled, world.light) < 0, 'sky columns the same');
    W.floodLightColumns(world, list, passes);
    const got = world.light.slice();
    world.light.set(filled);
    plainFlood(world, list, passes);
    ok(differ(got, world.light) < 0, `${passes} passes the same`);
  }

  console.log(`Shelter and rain, ${height} rows`);
  const plainRoof = (wx, fromY) => {
    for (let y = fromY - 1; y >= C.SKY_LIMIT; y--) if (Sh.isRoofSolidId(W.getTile(world, wx, y))) return true;
    return false;
  };
  let wrong = 0;
  for (let i = 0; i < 20000; i++) {
    const x = rand(world.w * 3) - world.w;
    const y = rand(height + 20) - 5;
    if (Sh.hasRoofAbove(world, x, y) !== plainRoof(x, y)) wrong++;
  }
  ok(!wrong, 'a roof above is found just as before ' + (wrong || ''));

  const plainRain = (x) => {
    let y = 0;
    const bottom = height;
    while (y < bottom) {
      const id = W.getTile(world, x, y);
      const m = BLOCK_META[id];
      if (id === BLOCK.WATER || (m && m.solid && !m.thin)) break;
      if (id !== BLOCK.AIR && (W.getTile(world, x - 1, y) === BLOCK.WATER || W.getTile(world, x + 1, y) === BLOCK.WATER)) break;
      y++;
    }
    return y;
  };
  let dry = 0;
  for (let x0 = -40; x0 < world.w; x0 += 40) {
    const stops = rainStops(world, { x: x0, y: height }, 28, x0, 40);
    for (let i = 0; i < 40; i++) if (stops[i] !== plainRain(x0 + i)) dry++;
  }
  ok(!dry, 'rain stops where it did ' + (dry || ''));
}

console.log('\nSpotting changes');
{
  /** The watch as it was, a column at a time. */
  const plainWatch = (isSoft) => {
    let last = null;
    let src = null;
    let key = '';
    return function changed(data, worldW, x0, y0, w, h) {
      changed.soft = false;
      changed.box = null;
      const top = Math.max(0, y0);
      const rows = Math.max(0, Math.min(Math.floor(data.length / worldW), y0 + h) - top);
      const k = x0 + ',' + top + ',' + w + ',' + rows + ',' + worldW;
      let same = k === key && data === src;
      if (!last || last.length < w * rows) { last = new Uint16Array(w * rows); same = false; }
      let col = ((x0 % worldW) + worldW) % worldW;
      let soft = same && !!isSoft;
      let i0 = w, j0 = Infinity, i1 = -1, j1 = -1;
      // Its store is laid out by rows here, so that it can stand beside the new one.
      for (let i = 0; i < w; i++) {
        for (let j = 0; j < rows; j++) {
          const v = data[(top + j) * worldW + col];
          const q = j * w + i;
          if (last[q] !== v) {
            if (soft && !isSoft(last[q], v)) soft = false;
            i0 = Math.min(i0, i); i1 = Math.max(i1, i);
            j0 = Math.min(j0, j + top); j1 = Math.max(j1, j + top);
            last[q] = v;
            same = false;
          }
        }
        if (++col === worldW) col = 0;
      }
      src = data;
      key = k;
      if (soft && i1 >= 0) { changed.soft = true; changed.box = [i0, j0, i1, j1]; }
      return !same;
    };
  };
  const flow = (was, is) => was < 2 && is < 2;
  const a = makeRegionWatch(flow);
  const b = plainWatch(flow);
  const worldW = 64;
  let data = new Uint16Array(worldW * 40);
  let box = [0, 0, 20, 20];
  let wrong = 0;
  let softs = 0;
  for (let n = 0; n < 4000; n++) {
    if (rand(12) === 0) box = [rand(200) - 100, rand(20) - 5, 1 + rand(90), 1 + rand(45)];
    if (rand(60) === 0) data = data.slice();
    for (let k = rand(4); k > 0; k--) data[rand(data.length)] = rand(rand(3) ? 2 : 5);
    const one = a(data, worldW, ...box);
    const two = b(data, worldW, ...box);
    if (a.soft) softs++;
    if (one !== two || a.soft !== b.soft || String(a.box) !== String(b.box)) wrong++;
  }
  ok(!wrong && softs > 50, `changed, soft and box as before (${softs} soft) ${wrong || ''}`);
}

console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
