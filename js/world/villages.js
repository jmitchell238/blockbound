/**
 * Villages to find, for newly made worlds only: cottages, a well, a field and
 * an animal pen on gently leveled ground, with folk who live there.
 * It draws from its own random stream, so the same seed gives the same world.
 */
import { BLOCK, BLOCK_META, isLeaves, isFlora, BAMBOO_BIOME, isLog } from '../content/blocks.js';
import { WALL } from '../content/walls.js';
import { CROPS } from '../content/crops.js';
import { VILLAGERS } from '../content/villagers.js';
import { tileKey } from '../content/items.js';
import { makeRng } from '../core/rng.js';
import { SURFACE_Y, SKY_LIMIT } from '../core/constants.js';
import { BEACH, inOcean } from './ocean.js';
import { onMountain } from './mountains.js';
import {
  EAST_END, EAST_GAP, eastPlots, eastHouse, eastGate, eastWell, eastStall, eastGarden, eastBetween, eastRoofs, eastGroves, faceLeft, wideBed,
} from './eastVillage.js';
import { EAST_NAMES, EAST_LOOKS, eastVillageNames } from '../content/eastFolk.js';

/** No village ground this close (in columns) to where the player starts. */
export const SPAWN_CLEAR = 60;
/** How uneven a site may be before we look for a smaller village or give up on it. */
const FLAT = 4;
const ROUGH = 10;
/** Columns round the grounds that trees are cleared from, leaves and all. */
const EDGE = 3;

export const villageTarget = (w) => Math.max(1, Math.round(w / 1400));

/** Tests turn this off to see the world without villages. */
export const villageSwitch = { on: true };

const FIRST = ['Maple', 'Bramble', 'Willow', 'Clover', 'Amber', 'Apple', 'Honey', 'Juniper', 'Poppy', 'Cedar',
  'Daisy', 'Hazel', 'Pine', 'Barley', 'Heather', 'Berry'];
const LAST = ['Hollow', 'Ford', 'Green', 'Brook', 'Rest', 'Field', 'Nook', 'Crossing'];
const FOLK_NAMES = {
  farmer: ['Ivy', 'Ben', 'Nell', 'Otto'], miner: ['Gus', 'Tess', 'Finn', 'Ada'],
  baker: ['Pip', 'Rosa', 'Hugo', 'June'], builder: ['Lou', 'Bea', 'Ned', 'Kit'],
};

const roof = (i) => ({ up: BLOCK.SLOPE_WOOD + i, down: BLOCK.SLOPE_WOOD_L + i, half: BLOCK.HALF_WOOD + i });
const STYLES = {
  brickRed:    { wall: BLOCK.BRICK, back: WALL.WOOD, roof: roof(0), ridge: BLOCK.PLANKS },
  plankRed:    { wall: BLOCK.PLANKS, back: WALL.WOOD, roof: roof(2), ridge: BLOCK.BRICK },
  plankStone:  { wall: BLOCK.PLANKS, back: WALL.WOOD, roof: roof(1), ridge: BLOCK.STONE },
  sandRed:     { wall: BLOCK.SANDSTONE, back: WALL.SAND, roof: roof(2), ridge: BLOCK.BRICK },
  sandWood:    { wall: BLOCK.SANDSTONE, back: WALL.SAND, roof: roof(0), ridge: BLOCK.PLANKS },
  brickStone:  { wall: BLOCK.BRICK, back: WALL.BRICK, roof: roof(1), ridge: BLOCK.STONE },
};
// By biome: forest, desert, snow, plains, meadow, autumn, bamboo.
const PALETTES = [
  ['plankRed', 'brickRed', 'plankStone'],
  ['sandRed', 'sandWood', 'sandRed'],
  ['brickStone', 'plankRed', 'brickRed'],
  ['sandRed', 'plankStone', 'brickRed'],
  ['plankStone', 'plankRed', 'sandWood'],
  ['brickRed', 'brickStone', 'plankStone'],
  ['plankRed', 'brickRed', 'plankStone'],
];

/** Plots in order along the street; C is a cottage. */
const PLANS = {
  2: ['C', 'field', 'well', 'C', 'pen'],
  3: ['C', 'field', 'C', 'well', 'C', 'pen'],
  4: ['C', 'field', 'C', 'well', 'C', 'C', 'pen'],
  5: ['C', 'C', 'field', 'C', 'well', 'C', 'C', 'pen'],
};
const FIXED = { field: 8, well: 5, pen: 7 };
const END = 4;
const GAP = 2;

const pickOf = (rng, list) => list[Math.floor(rng() * list.length)];

function makeLayout(rng, cottages, east) {
  if (east) {
    const plots = eastPlots(rng, cottages);
    const built = EAST_END * 2 + plots.reduce((n, p) => n + p.w, 0) + EAST_GAP * (plots.length - 1);
    return { plots, built, cottages, east };
  }
  const plan = PLANS[cottages].slice();
  if (rng() < 0.5) plan.reverse();
  const plots = plan.map((type) => {
    if (type !== 'C') return { type, w: FIXED[type] };
    const inner = 5 + Math.floor(rng() * 4);
    return { type, w: inner + 4, inner, high: rng() < 0.45 ? 4 : 3 };
  });
  const built = END * 2 + plots.reduce((n, p) => n + p.w, 0) + GAP * (plots.length - 1);
  return { plots, built, cottages };
}

/** Where the ground is in every column, and which columns cannot be built on. */
function survey(world) {
  const { w, tiles, surface } = world;
  const top = new Int16Array(w);
  const bad = new Uint8Array(w);
  const low = SURFACE_Y + 8;
  for (let x = 0; x < w; x++) {
    const g = surface[x] + 1;
    top[x] = g;
    if (surface[x] > low - 1 || tiles[x + surface[x] * w] === BLOCK.WATER) bad[x] = 1; // water stands here
    if (inOcean(world, x, BEACH) || onMountain(world, x, 2)) bad[x] = 1;
    // A cave mouth or a hollow just under the ground.
    for (let y = g; y <= g + 5; y++) {
      const t = tiles[x + y * w];
      if (t === BLOCK.AIR || t === BLOCK.WATER || t === BLOCK.LAVA) bad[x] = 1;
    }
  }
  return { top, bad };
}

/** How good a site starting at x0 is: the ground row and its unevenness, or null. */
function judge(sv, w, x0, built, limit) {
  const wrap = (x) => ((x % w) + w) % w;
  const hs = new Int16Array(built);
  for (let i = 0; i < built; i++) {
    const x = wrap(x0 + i);
    if (sv.bad[x]) return null;
    hs[i] = sv.top[x];
  }
  const sorted = hs.slice().sort(); // a typed array sorts by number
  const g = sorted[sorted.length >> 1];
  const dev = Math.max(g - sorted[0], sorted[sorted.length - 1] - g);
  if (dev > limit || g > SURFACE_Y + 7) return null;
  const margin = Math.max(6, dev + 2);
  for (let i = 1; i <= margin + EDGE; i++) {
    for (const x of [wrap(x0 - i), wrap(x0 + built - 1 + i)]) {
      // The ramp down to the natural ground has to end within a step of it.
      if (sv.bad[x] || (i === margin && Math.abs(sv.top[x] - g) > margin)) return null;
    }
  }
  let cost = dev * 10;
  for (const h of hs) cost += Math.abs(h - g);
  return { x0: wrap(x0), g, margin, cost: cost / built };
}

/**
 * The best site whose middle is `lo` to `hi` columns from `at` (either side),
 * passing `allowed`.
 */
function search(sv, world, rng, at, lo, hi, built, limit, allowed) {
  const found = [];
  for (let d = lo; d <= hi; d += 2) {
    for (const side of d === 0 ? [1] : [-1, 1]) {
      const c = at + side * d;
      const site = judge(sv, world.w, Math.round(c - built / 2), built, limit);
      if (site && allowed(c, built)) found.push({ ...site, c });
    }
  }
  if (!found.length) return null;
  found.sort((a, b) => a.cost - b.cost);
  // One of the flattest few, so villages do not all sit the same way.
  return found[Math.floor(rng() * Math.min(found.length, 6))];
}

// ------------------------------------------------------------------ building

/** Small tools for writing into the world with wrapping. */
function painter(world) {
  const { w, tiles, walls, meta } = world;
  const wrap = (x) => ((x % w) + w) % w;
  return {
    wrap,
    at: (x, y) => tiles[wrap(x) + y * w],
    set: (x, y, id) => { tiles[wrap(x) + y * w] = id; },
    wall: (x, y, kind) => { walls[wrap(x) + y * w] = kind; },
    key: (x, y) => tileKey(wrap(x), y),
    meta,
  };
}

const ground = (bio) => (bio === 1 ? BLOCK.SAND : bio === 2 ? BLOCK.SNOW
  : bio === BAMBOO_BIOME ? BLOCK.MOSS : BLOCK.GRASS);
const under = (bio) => (bio === 1 ? BLOCK.SAND : BLOCK.DIRT);

/** Take down the trees and cacti that would be cut in half or hang over a roof. */
function clearTrees(world, p, sv, gx0, gw) {
  const { wrap, at, set } = p;
  const lo = 2;
  const hi = gw - 3;
  const trunk = (i) => {
    const x = wrap(gx0 + i);
    for (let y = SKY_LIMIT; y < sv.top[x]; y++) if (isLog(at(x, y))) return true;
    return false;
  };
  const kept = [];
  for (let i = -3; i < gw + 3; i++) if ((i < lo || i > hi) && trunk(i)) kept.push(i);
  for (let i = 0; i < gw; i++) {
    const x = wrap(gx0 + i);
    const inside = i >= lo && i <= hi;
    const held = kept.some(k => Math.abs(k - i) <= 2);
    for (let y = SKY_LIMIT; y < sv.top[x]; y++) {
      const t = at(x, y);
      if ((isLog(t) && inside) || (isLeaves(t) && !held) || isFlora(t) || t === BLOCK.BAMBOO || t === BLOCK.CACTUS) set(x, y, BLOCK.AIR);
    }
  }
}

/** Set one column's ground to row `t`: cleared above, filled below. */
function level(p, sv, bio, x, t) {
  const { at, set, wrap } = p;
  const was = sv.top[wrap(x)];
  for (let y = was; y < t; y++) set(x, y, BLOCK.AIR);
  for (let y = t + 1; y <= Math.max(was, t + 2); y++) {
    const id = at(x, y);
    if (y <= was || id === BLOCK.STONE) set(x, y, under(bio));
  }
  set(x, t, ground(bio));
}

/** Leaves cut off from their trunk by the leveling would hang in the air. */
function dropLooseLeaves(p, gx0, gw, top, bottom) {
  const { at, set, wrap } = p;
  const held = new Set();
  const queue = [];
  const x0 = gx0 - 4;
  const x1 = gx0 + gw + 3;
  for (let x = x0; x <= x1; x++) {
    for (let y = top; y <= bottom; y++) {
      if (!isLeaves(at(x, y))) continue;
      const below = at(x, y + 1);
      const rooted = [at(x - 1, y), at(x + 1, y), at(x, y - 1), below].some(isLog)
        || (!isLeaves(below) && BLOCK_META[below].solid);
      if (rooted) { held.add(wrap(x) + ',' + y); queue.push([x, y]); }
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const k = wrap(x + dx) + ',' + (y + dy);
      if (!held.has(k) && isLeaves(at(x + dx, y + dy))) { held.add(k); queue.push([x + dx, y + dy]); }
    }
  }
  for (let x = gx0; x < gx0 + gw; x++) {
    for (let y = top; y <= bottom; y++) {
      if (isLeaves(at(x, y)) && !held.has(wrap(x) + ',' + y)) set(x, y, BLOCK.AIR);
    }
  }
}

function lampPost(p, x, g) {
  p.set(x, g - 1, BLOCK.LAMP_POST);
  p.set(x, g - 2, BLOCK.LAMP_TOP);
}

function pot(p, x, g, item) {
  p.set(x, g - 1, BLOCK.PLANT_POT);
  (p.meta.pots || (p.meta.pots = Object.create(null)))[p.key(x, g - 1)] = item;
}

function sign(p, x, g, text) {
  p.set(x, g - 1, BLOCK.SIGN);
  p.meta.signText[p.key(x, g - 1)] = text;
}

/** Returns where its folk may live. `x` is the left eave column. */
function cottage(p, rng, x, g, plot, style) {
  const { set, wall } = p;
  const { inner, high } = plot;
  const xa = x + 1;
  const xb = xa + inner + 1;
  const ceil = g - high - 1;
  for (let i = xa; i <= xb; i++) {
    set(i, g, BLOCK.PLANKS);
    set(i, ceil, style.wall);
  }
  // A door in both side walls, standing open, so the street goes on through.
  for (const side of [xa, xb]) {
    for (let y = ceil + 1; y < g - 2; y++) set(side, y, style.wall);
    if (high >= 4) set(side, g - 3, BLOCK.GLASS);
    set(side, g - 1, BLOCK.DOOR);
    set(side, g - 2, BLOCK.DOOR_TOP);
    p.meta.openDoors[p.key(side, g - 1)] = true;
  }
  for (let i = xa + 1; i < xb; i++) for (let y = ceil + 1; y < g; y++) wall(i, y, style.back);
  const mid = xa + Math.ceil(inner / 2);
  const windows = inner >= 7 ? [xa + 2, xb - 2] : [mid];
  for (const wx of windows) { wall(wx, g - 2, WALL.GLASS); wall(wx, g - 3, WALL.GLASS); }

  // Roof: the eaves hang one column past each wall and it steps in from there.
  let l = xa - 1;
  let r = xb + 1;
  for (let row = 0; row < 4 && r - l >= 0; row++, l++, r--) {
    const y = ceil - row;
    if (r === l) { set(l, y, style.roof.half); break; }
    set(l, y, style.roof.up);
    set(r, y, style.roof.down);
    for (let i = l + 1; i < r; i++) set(i, y, row === 0 ? style.wall : row === 3 ? style.ridge : style.wall);
    if (row === 1 && r - l >= 4) {
      const c = Math.floor((l + r) / 2);
      set(c, y, BLOCK.GLASS);
      if ((l + r) % 2) set(c + 1, y, BLOCK.GLASS);
    }
  }

  // Furniture, from a bed at one end; mirrored half the time.
  const flip = rng() < 0.5;
  const col = (i) => (flip ? xb - 1 - i : xa + 1 + i);
  const bed = pickOf(rng, [BLOCK.BED, BLOCK.BED, BLOCK.SOFT_BED]);
  wideBed(p, col, g - 1, bed, flip);
  set(col(2), g - 1, BLOCK.TABLE);
  set(col(3), g - 1, BLOCK.CHAIR);
  if (!flip) faceLeft(p, col(3), g - 1);
  if (inner >= 7) set(col(5), g - 1, BLOCK.RUG);
  if (inner >= 6) pot(p, col(inner - 1), g, pickOf(rng, [BLOCK.LEAVES, 'seed_berry', 'berries', 'carrot']));
  set(col(2), g - high, BLOCK.WALL_LAMP);
  set(col(0), g - 2, BLOCK.SHELF);
  if (inner >= 6) set(col(4), g - 2, BLOCK.PICTURE);
  const chestAt = col(4);
  return { home: { x: mid, y: g - high }, chest: { x: chestAt, y: g - 1 } };
}

/** A stone ring with a plank lid over the water, two posts and a little roof. */
function well(p, x, g, style) {
  const { set } = p;
  set(x + 2, g, BLOCK.WATER);
  set(x + 1, g, BLOCK.STONE);
  set(x + 3, g, BLOCK.STONE);
  set(x + 2, g + 1, BLOCK.STONE);
  set(x + 1, g - 1, BLOCK.HALF_STONE);
  set(x + 2, g - 1, BLOCK.PLATFORM);
  set(x + 3, g - 1, BLOCK.HALF_STONE);
  // Thin poles, so the roof looks held up and nobody is in the way.
  for (const i of [1, 3]) { set(x + i, g - 2, BLOCK.LAMP_POST); set(x + i, g - 3, BLOCK.LAMP_POST); }
  set(x + 2, g - 3, BLOCK.LANTERN);
  set(x, g - 4, style.roof.up);
  for (let i = 1; i < 4; i++) set(x + i, g - 4, style.ridge);
  set(x + 4, g - 4, style.roof.down);
  set(x + 1, g - 5, style.roof.up);
  set(x + 2, g - 5, style.ridge);
  set(x + 3, g - 5, style.roof.down);
}

function field(p, rng, x, g, w) {
  const { set, meta } = p;
  set(x, g - 1, BLOCK.FENCE);
  set(x + w - 1, g - 1, BLOCK.FENCE);
  const kinds = [BLOCK.WHEAT_CROP, BLOCK.CARROT_CROP, pickOf(rng, [BLOCK.BERRY_CROP, BLOCK.PUMPKIN_CROP])];
  const half = Math.floor((w - 2) / 2);
  const first = pickOf(rng, kinds);
  const second = pickOf(rng, kinds.filter(k => k !== first));
  if (!meta.crops) meta.crops = Object.create(null);
  for (let i = 0; i < w - 2; i++) {
    const id = i < half ? first : second;
    set(x + 1 + i, g, BLOCK.DIRT);
    set(x + 1 + i, g - 1, id);
    // Some ripe already, some still coming.
    meta.crops[p.key(x + 1 + i, g - 1)] = [Math.round(CROPS[id].secs * (rng() < 0.55 ? 1 : 0.4 + rng() * 0.3)), 0, 0];
  }
}

function pen(p, x, g, w, bio) {
  p.set(x, g - 1, BLOCK.FENCE);
  p.set(x + w - 1, g - 1, BLOCK.FENCE);
  for (let i = 0; i < w; i++) p.set(x + i, g, ground(bio));
}

function chestLoot(rng) {
  const slots = Array.from({ length: 16 }, () => null);
  const n = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
  [['bread', n(2, 4)], ['seed_wheat', n(3, 6)], ['seed_carrot', n(2, 5)], [BLOCK.TORCH, n(4, 8)], ['wool', n(2, 4)]]
    .forEach(([id, count], i) => { slots[i] = { id, count }; });
  return slots;
}

function build(world, p, sv, rng, site, layout, name, used) {
  const { built } = layout;
  const { x0, g, margin } = site;
  const bio = world.biome[p.wrap(x0 + (built >> 1))];
  const gx0 = x0 - margin - EDGE;
  const gw = built + 2 * (margin + EDGE);

  clearTrees(world, p, sv, gx0, gw);
  // Level the street, then step back to the natural ground on both sides.
  for (let i = -margin; i < built + margin; i++) {
    const x = p.wrap(x0 + i);
    const out = i < 0 ? -i : i >= built ? i - built + 1 : 0;
    const t = out ? g + Math.max(-out, Math.min(out, sv.top[x] - g)) : g;
    level(p, sv, bio, x, t);
    world.surface[x] = t - 1;
  }
  dropLooseLeaves(p, gx0, gw, SKY_LIMIT, g + margin);

  const palette = PALETTES[bio];
  const east = !!layout.east;
  const roofs = east ? eastRoofs(rng) : null;
  const path = bio === 1 ? BLOCK.STONE : BLOCK.SANDSTONE;
  for (let i = 0; i < built; i++) p.set(x0 + i, g, path);

  const homes = [];
  const gap = east ? EAST_GAP : GAP;
  let x = x0 + (east ? EAST_END : END);
  const shift = Math.floor(rng() * palette.length);
  layout.plots.forEach((plot, k) => {
    if (east && plot.type === 'C') homes.push(eastHouse(p, rng, x, g, plot, roofs[homes.length % 2], pot));
    else if (east && plot.type === 'well') eastWell(p, x, g, roofs[0]);
    else if (east && plot.type === 'stall') eastStall(p, rng, x, g, roofs[1], pot);
    else if (east && plot.type === 'garden') eastGarden(p, x, g);
    else if (plot.type === 'C') homes.push(cottage(p, rng, x, g, plot, STYLES[palette[(shift + homes.length) % palette.length]]));
    else if (plot.type === 'well') well(p, x, g, STYLES[palette[shift]]);
    else if (plot.type === 'field') field(p, rng, x, g, plot.w);
    else pen(p, x, g, plot.w, bio);
    plot.x = x;
    x += plot.w;
    if (k < layout.plots.length - 1) {
      if (east) eastBetween(p, x, g, k);
      else if (k % 2 === 1) lampPost(p, x, g);
      x += gap;
    }
  });
  if (east) {
    eastGroves(p, rng, world.surface, x0, built, margin + EDGE);
    for (const at of [x0, x0 + built - 6]) {
      eastGate(p, at, g, roofs[0]);
      sign(p, at + 2, g, name);
    }
  } else {
    sign(p, x0 + 1, g, name);
    lampPost(p, x0 + 3, g);
    lampPost(p, x0 + built - 4, g);
    sign(p, x0 + built - 2, g, name);
  }

  const chestHome = pickOf(rng, homes);
  const { x: cx, y: cy } = chestHome.chest;
  p.set(cx, cy, BLOCK.CHEST);
  const chest = p.key(cx, cy);
  world.meta.chests[chest] = chestLoot(rng);

  const kinds = VILLAGERS.map(v => v.kind);
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  const looks = EAST_LOOKS.map((_, i) => i);
  const folk = homes.slice(0, kinds.length).map((h, i) => {
    const pool = east ? EAST_NAMES : FOLK_NAMES[kinds[i]];
    let n = Math.floor(rng() * pool.length);
    for (let t = 0; t < pool.length && used.has(pool[n]); t++) n = (n + 1) % pool.length;
    used.add(pool[n]);
    const f = { kind: kinds[i], sx: p.wrap(h.home.x), sy: h.home.y, name: pool[n], village: true };
    if (east) f.wear = looks.splice(Math.floor(rng() * looks.length), 1)[0];
    return f;
  });
  const animals = layout.plots.find(q => q.type === 'pen');

  return {
    name, found: 0,
    x: p.wrap(gx0), w: gw, g,
    cx: p.wrap(x0 + (built >> 1)), half: Math.ceil(built / 2),
    pen: [p.wrap(animals.x + 1), animals.w - 2],
    chest, folk,
    ...(east ? { style: 'bamboo' } : {}),
  };
}

/** Columns between two places the short way round. */
const gapOf = (w, a, b) => {
  const d = Math.abs(a - b) % w;
  return Math.min(d, w - d);
};

export function placeVillages(world) {
  if (!villageSwitch.on) return;
  const { w } = world;
  const rng = makeRng((world.seed ^ 0x5c3a91e7) >>> 0);
  const sv = survey(world);
  const p = painter(world);
  const spawn = Math.floor(w / 2);
  const target = villageTarget(w);
  const list = [];
  const names = [];
  for (const a of FIRST) for (const b of LAST) names.push(a + ' ' + b);
  const eastNames = eastVillageNames();
  const used = new Set();

  const clearOfStart = (c, built) => gapOf(w, c, spawn) - built / 2 > SPAWN_CLEAR + 16;
  const small = w < 2048;
  const near = small ? [100, 250] : [150, 350];
  const share = w / target;
  const apart = Math.max(150, share / 2);
  const free = (c, built) => clearOfStart(c, built) && list.every(v => gapOf(w, c, v.cx) >= apart);

  const put = (find, east = false) => {
    // Fewer cottages fit where the ground is rougher.
    const most = small ? 3 : 2 + Math.floor(rng() * (east ? 3 : 4));
    for (const limit of [FLAT, ROUGH]) {
      for (let cottages = most; cottages >= 2; cottages--) {
        const layout = makeLayout(rng, cottages, east);
        const site = find(layout.built, limit);
        if (!site) continue;
        const pool = east ? eastNames : names;
        const name = pool.splice(Math.floor(rng() * pool.length), 1)[0];
        const v = build(world, p, sv, rng, site, layout, name, used);
        list.push(v);
        // Later villages see the new ground and keep their distance.
        for (let i = 0; i < v.w; i++) sv.bad[p.wrap(v.x + i)] = 1;
        return v;
      }
    }
    return null;
  };

  // One village of every world stands in a Bamboo Forest, the first if it can.
  const inBamboo = (c, built) => free(c, built)
    && [-built / 2, 0, built / 2].every(d => world.biome[p.wrap(Math.round(c + d))] === BAMBOO_BIOME);
  // Away from the Bamboo Forest, so that its buildings are only ever its own.
  const bambooAt = (c) => world.biome[p.wrap(Math.round(c))] === BAMBOO_BIOME;
  const open = (c, built) => free(c, built) && !bambooAt(c);
  // The first is a fair walk from the start.
  const first = put((built, limit) => search(sv, world, rng, spawn, near[0], near[1], built, limit, inBamboo), true)
    || put((built, limit) => search(sv, world, rng, spawn, near[0], near[1], built, limit, open))
    || put((built, limit) => search(sv, world, rng, spawn, 0, w >> 1, built, limit, free));
  // The rest share out the way round.
  const from = first ? first.cx : spawn;
  for (let n = 1; n < target; n++) {
    const at = from + Math.round(n * share);
    const reach = Math.floor(share / 3);
    const far = (c) => !first || gapOf(w, c, spawn) > near[1];
    const farther = (c, built) => open(c, built) && far(c);
    const bamboo = (c, built) => inBamboo(c, built) && far(c);
    put((built, limit) => search(sv, world, rng, at, 0, reach, built, limit, bamboo), true)
      || put((built, limit) => search(sv, world, rng, at, 0, reach, built, limit, farther));
  }
  if (list.length) world.meta.villages = list;
}

// ------------------------------------------------------------------ asking

/** The village whose grounds hold column x (with `pad` columns to spare), or null. */
export function villageAt(world, x, pad = 0) {
  const list = world.meta && world.meta.villages;
  if (!list) return null;
  const w = world.w;
  return list.find(v => gapOf(w, x, v.cx) <= v.half + pad) || null;
}

/** Is this chest one that came with a village? */
export const isVillageChest = (meta, key) => !!(meta.villages && meta.villages.some(v => v.chest === key));

// --------------------------------------------------------------------- save

/** Undefined when there is none, so older saves are written back unchanged. */
export function packVillages(list) {
  if (!Array.isArray(list)) return undefined;
  const known = new Set(VILLAGERS.map(v => v.kind));
  const out = list.filter(v => v && Number.isFinite(v.cx) && Number.isFinite(v.g)).map(v => ({
    name: String(v.name || 'Village'), found: v.found ? 1 : 0,
    x: v.x, w: v.w, g: v.g, cx: v.cx, half: v.half, pen: v.pen, chest: v.chest,
    folk: (v.folk || []).filter(f => f && known.has(f.kind))
      .map(f => ({ kind: f.kind, sx: f.sx, sy: f.sy, name: f.name, ...(Number.isInteger(f.wear) ? { wear: f.wear } : {}) })),
    ...(v.style === 'bamboo' ? { style: v.style } : {}),
  }));
  return out.length ? out : undefined;
}

export function unpackVillages(data) {
  const list = packVillages(data);
  if (list) for (const v of list) for (const f of v.folk) f.village = true;
  return list;
}
