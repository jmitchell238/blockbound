/**
 * New materials and places, for new worlds and for worlds already played.
 *
 * One row in ADDITIONS each, used both ways. In an old world a row may only
 * change ground nobody has been near; it never loosens that to make a thing
 * fit. Pure: no DOM, no storage. See docs/ARCHITECTURE.md.
 *
 * A row:
 *   { id, kind: 'vein', block, spacing, size: [min, max], depth: [min, max] }
 *       one pocket of `block` in plain stone for every `spacing` columns,
 *       `depth` rows below the ground.
 *   { id, kind: 'site', where: 'surface' | 'cave', count, art, key, sink, biomes, must }
 *       `art` is rows of characters, top first; `key` says which block each one
 *       is (a space leaves the cell alone). The lowest `sink` rows go into the
 *       ground. `biomes` limits the countries. A `must` site that found no room
 *       reads as null from siteSpot(), and its owner uses a fallback. It is
 *       looked for again each time the world is opened, unless turned down.
 *       With `stands` it stands on the ground (sink 0) and takes only air and
 *       small plants; see placeStanding for `prefer`, `away` and `unique`.
 *
 * Ids are permanent: a world remembers them in meta.added as { n, at }.
 */
import { BLOCK, BLOCK_META, isLeaves, isFlora, isLog, isGravityBlock, BLOCK_TABLE_SIZE } from '../content/blocks.js';
import { ORES } from '../content/materials.js';
import { WORLD_H, MAGMA_Y, SURFACE_Y } from '../core/constants.js';
import { makeRng } from '../core/rng.js';
import { CELL, isExplored, unpackExplored } from '../interact/explored.js';
import { getTile } from './index.js';
import { isTreeTrunk } from './trees.js';
import { BEACH, inOcean } from './ocean.js';
import { onMountain } from './mountains.js';

const STONE_ART = ['abc', 'def', 'ghi'];

export const ADDITIONS = [
  {
    id: 'forest-stone', kind: 'site', where: 'surface', must: true, stands: true, unique: true, sink: 0, count: 1,
    art: STONE_ART,
    key: Object.fromEntries([...STONE_ART.join('')].map((c, i) => [c, BLOCK.FOREST_STONE + i])),
    // Forest and Autumn Forest; the other green lands; desert and snow only when there is nothing else.
    prefer: [[0, 5], [3, 4, 6], [1, 2]],
    away: 60,
  },
];

/**
 * [columns, rows] kept clear round each kind of sign that someone was there.
 * `seen`: the explored map. `made`: anything built, placed or left. A world not
 * recorded from its first day gets much wider ones, and also keeps clear of
 * open space below ground, which may be a tunnel of his.
 */
export const MARGINS = {
  full: { seen: [16, 12], made: [24, 16] },
  partly: { seen: [48, 24], made: [64, 32], openVein: [5, 5], openSite: [16, 5] },
};

export const missingAdditions = (meta, rows) => rows.filter((r) => {
  if (!(meta.added && Object.prototype.hasOwnProperty.call(meta.added, r.id))) return true;
  const was = meta.added[r.id];
  // A must row that found no room is tried again.
  return !!r.must && was?.n === 0 && !was.no;
});

/** Top left corner of a placed site, or null when there was no room for it. */
export const siteSpot = (world, id) => world.meta.added?.[id]?.at?.[0] || null;

const set = (list) => {
  const t = new Uint8Array(BLOCK_TABLE_SIZE);
  for (const id of list) t[id] = 1;
  return t;
};
const ids = Object.values(BLOCK);
const SOIL = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.SAND, BLOCK.SNOW, BLOCK.CLAY, BLOCK.MOSS];
const GROUND = set([...SOIL, BLOCK.STONE, BLOCK.SANDSTONE]);
const soil = set(SOIL);
const plant = set(ids.filter(id => isLog(id) || isLeaves(id) || isFlora(id) || id === BLOCK.CACTUS || id === BLOCK.BAMBOO));
const rock = set([BLOCK.STONE, BLOCK.COAL, BLOCK.COPPER, BLOCK.IRON, BLOCK.GOLD, BLOCK.SANDSTONE, ...SOIL]);
/** Everything world making puts down on its own, villages aside. */
const NATURAL = set([BLOCK.AIR, BLOCK.WATER, BLOCK.LAVA, BLOCK.MAGMA, BLOCK.BEDROCK, BLOCK.HEART_CRYSTAL,
  ...ids.filter(id => rock[id] || plant[id])]);
/** A vein neither takes these nor comes next to them. */
const PRECIOUS = [BLOCK.COAL, BLOCK.COPPER, BLOCK.IRON, BLOCK.GOLD, BLOCK.MAGMA, BLOCK.LAVA, BLOCK.BEDROCK, BLOCK.WATER,
  ...ORES.map(m => m.ore.block)];

const mod = (n, m) => ((n % m) + m) % m;

/**
 * Mark every cell within rx columns and ry rows of a marked one into `out`.
 * Both passes go along the rows, which is what keeps the widest world quick.
 */
function spread(src, out, w, [rx, ry]) {
  const across = new Uint8Array(src.length);
  for (let y = 0; y < WORLD_H; y++) {
    const row = y * w;
    let done = -rx; // the first column of this row not yet marked
    for (let x = 0; x < w; x++) {
      if (!src[row + x]) continue;
      for (let k = Math.max(done, x - rx); k <= x + rx; k++) across[row + (k < 0 ? k + w : k >= w ? k - w : k)] = 1;
      done = x + rx + 1;
    }
  }
  const left = new Uint8Array(w); // rows still to mark in each column
  for (const dir of [1, -1]) {
    left.fill(0);
    for (let k = 0, y = dir > 0 ? 0 : WORLD_H - 1; k < WORLD_H; k++, y += dir) {
      for (let x = 0, i = y * w; x < w; x++, i++) {
        if (across[i]) left[x] = ry + 1;
        if (left[x]) { out[i] = 1; left[x]--; }
      }
    }
  }
}

/** spread() for the explored map, which comes in whole blocks of CELL. */
function keepSeen(map, out, w, [rx, ry]) {
  for (let top = 0; top < WORLD_H; top += CELL) {
    const cols = new Uint8Array(w);
    for (let x = 0; x < w; x += CELL) {
      if (!isExplored(map, x, top)) continue;
      for (let k = -rx; k < CELL + rx; k++) cols[mod(x + k, w)] = 1;
    }
    const end = Math.min(WORLD_H, top + CELL + ry);
    for (let x = 0; x < w; x++) {
      if (!cols[x]) continue;
      let past = x + 1;
      while (past < w && cols[past]) past++;
      for (let y = Math.max(0, top - ry); y < end; y++) out.fill(1, y * w + x, y * w + past);
      x = past;
    }
  }
}

/** The explored map, or null when this world has none that reads. */
function exploredMap(world) {
  const e = world.meta.explored;
  const map = typeof e === 'string' ? unpackExplored(e, world.w) : e;
  return map && map.w === world.w ? map : null;
}

/**
 * Where nothing may change. `saved` is the whole save payload, for the people
 * and things in it; a world just made passes `fresh`.
 */
function keepOut(world, saved, fresh) {
  const { w, tiles, walls, surface, meta } = world;
  const map = fresh ? null : exploredMap(world);
  const full = fresh || (!!meta.tracked && !!map);
  const m = full ? MARGINS.full : MARGINS.partly;
  const size = w * WORLD_H;

  const made = new Uint8Array(size);
  const open = new Uint8Array(size);
  const treasure = meta.treasure || {};
  for (let y = 0, i = 0; y < WORLD_H; y++) {
    for (let x = 0; x < w; x++, i++) {
      const t = tiles[i];
      const d = y - surface[x]; // over 0 is below the ground
      // Nearly every cell is plain sky or plain rock: nothing to ask of those.
      if (!walls[i] && ((t === BLOCK.AIR && d <= 0) || (t === BLOCK.STONE && d > 0))) continue;
      if (walls[i]) made[i] = 1;
      else if (t === BLOCK.CHEST) made[i] = treasure[x + ',' + y] ? 0 : 1;
      else if (!NATURAL[t]) made[i] = 1;
      // Natural blocks where the land never puts them were put there.
      else if (d <= 0 ? rock[t] : (soil[t] && d > 9) || (t === BLOCK.SANDSTONE && d > 12) || (plant[t] && d > 6)) made[i] = 1;
      if (d > 0 && (t === BLOCK.AIR || t === BLOCK.WATER || plant[t] || (t === BLOCK.LAVA && y < MAGMA_Y))) open[i] = 1;
    }
  }

  const at = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    made[mod(Math.floor(x), w) + Math.max(0, Math.min(WORLD_H - 1, Math.floor(y))) * w] = 1;
  };
  for (const name of ['chests', 'signText', 'portals', 'crops', 'pots', 'torchFacing', 'turned', 'lanternMode', 'openDoors', 'liquid']) {
    for (const key in meta[name] || {}) {
      if (name === 'chests' && treasure[key]) continue;
      const [x, y] = key.split(',').map(Number);
      at(x, y);
    }
  }
  for (const v of meta.villagers?.list || []) at(v.sx, v.sy);
  for (const v of meta.villages || []) {
    for (let x = v.x; x < v.x + v.w; x++) for (let y = v.g - 10; y <= v.g + 6; y++) at(x, y);
    at(v.cx - v.half, v.g);
    at(v.cx + v.half, v.g);
  }
  at(w >> 1, surface[w >> 1]);
  // Nothing new is set into a mountain just raised.
  if (fresh) for (let x = 0; x < w; x++) if (onMountain(world, x)) for (let y = 0; y <= SURFACE_Y; y++) at(x, y);
  for (const who of [saved?.player, ...Object.values(saved?.others || {}).map(o => o?.player)]) {
    if (!who) continue;
    at(who.x, who.y);
    if (who.spawnX != null) at(who.spawnX, who.spawnY);
  }
  const ents = saved?.ents || {};
  for (const list of [ents.pets, ents.hatched, ents.hfish, ents.drops, ents.critters?.filter(c => c.e)]) {
    for (const a of list || []) at(a.x, a.y);
  }

  /**
   * For a thing that stands on the ground and found nowhere untouched: ground
   * he has seen may be used, but the whole margin is still kept from anything
   * made. With no explored map in play, digging is told by the hole it left
   * near the top (world making's caves start deeper), and built logs count.
   */
  const again = () => {
    const near = made.slice();
    for (let y = 0, i = 0; y < WORLD_H; y++) {
      for (let x = 0; x < w; x++, i++) {
        const d = y - surface[x];
        if (open[i] && d <= DUG) near[i] = 1;
        else if (isLog(tiles[i]) && !grownLog(world, x, y)) near[i] = 1;
      }
    }
    for (const key in meta.placedLogs || {}) {
      const [x, y] = key.split(',').map(Number);
      near[mod(x, w) + Math.max(0, Math.min(WORLD_H - 1, y)) * w] = 1;
    }
    const out = new Uint8Array(size);
    spread(near, out, w, m.made);
    if (!full) spread(open, out, w, m.openSite);
    return out;
  };

  const all = new Uint8Array(size);
  if (map) keepSeen(map, all, w, m.seen);
  spread(made, all, w, m.made);
  let vein = all;
  let site = all;
  if (!full) {
    vein = all.slice();
    spread(open, vein, w, m.openVein);
    site = all.slice();
    spread(open, site, w, m.openSite);
  }
  return { full, vein, site, again };
}

/** How far below the ground an opening still counts as somebody's digging. */
const DUG = 6;

/** A log of a tree that grew: the shape of a trunk, with leaves at its head. */
function grownLog(world, x, y) {
  let top = y;
  while (isLog(getTile(world, x, top - 1))) top--;
  const crowned = [-1, 0, 1].some(dx => isLeaves(getTile(world, x + dx, top - 1)) || isLeaves(getTile(world, x + dx, top)));
  return crowned && isTreeTrunk(world, x, y);
}

/** The same numbers for the same world and addition, whenever it is asked. */
function rngFor(seed, id) {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return makeRng(h >>> 0);
}

function placeVein(world, row, rng, keep, precious) {
  const { w, tiles, surface } = world;
  const [lo, hi] = row.depth;
  const ok = (x, y) => {
    const i = x + y * w;
    if (tiles[i] !== BLOCK.STONE || keep[i]) return false;
    const d = y - surface[x];
    if (d < lo || d > hi || y > MAGMA_Y - 2) return false;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) if (precious[tiles[mod(x + dx, w) + (y + dy) * w]]) return false;
    }
    return true;
  };
  const count = Math.max(1, Math.round(w / row.spacing));
  let placed = 0;
  const spots = new Int32Array(Math.ceil(w / count) * WORLD_H);
  for (let n = 0; n < count; n++) {
    const x1 = Math.floor((n + 1) * w / count);
    let found = 0;
    for (let x = Math.floor(n * w / count); x < x1; x++) {
      const top = Math.max(1, surface[x] + lo);
      const end = Math.min(MAGMA_Y - 2, surface[x] + hi);
      for (let y = top; y <= end; y++) {
        if (ok(x, y)) spots[found++] = x + y * w;
      }
    }
    if (!found) continue;
    const pocket = [spots[Math.floor(rng() * found)]];
    const size = row.size[0] + Math.floor(rng() * (row.size[1] - row.size[0] + 1));
    for (let tries = 0; pocket.length < size && tries < 60; tries++) {
      const from = pocket[Math.floor(rng() * pocket.length)];
      const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rng() * 4)];
      const x = mod(from % w + dx, w);
      const y = Math.floor(from / w) + dy;
      if (!pocket.includes(x + y * w) && ok(x, y)) pocket.push(x + y * w);
    }
    for (const i of pocket) tiles[i] = row.block;
    placed++;
  }
  return { n: placed };
}

const solid = (t) => !!BLOCK_META[t]?.solid;

/** Would the site fit with its top left corner at (x0, y0)? */
function fits(world, row, x0, y0, keep) {
  const { w, tiles, surface, biome } = world;
  const wide = row.art[0].length;
  const high = row.art.length;
  const sink = row.sink || 0;
  const onTop = row.where !== 'cave';
  const bottom = y0 + high - 1;
  const floorTop = bottom - sink; // the lowest row that stays above the floor
  if (y0 < 4 || bottom > MAGMA_Y - 4) return false;
  const at = (x, y) => tiles[mod(x, w) + y * w];

  for (let dx = -1; dx <= wide; dx++) {
    const x = mod(x0 + dx, w);
    if (onTop && surface[x] !== floorTop) return false;
    // A new world's seas, beaches and islands stay as they were made.
    if (inOcean(world, x, BEACH)) return false;
    if (row.biomes && !row.biomes.includes(biome[x])) return false;
    for (let y = y0 - 1; y <= bottom + 1; y++) if (keep[x + y * w]) return false;
  }
  for (let dx = -2; dx <= wide + 1; dx++) {
    for (let y = y0 - 2; y <= bottom + 2; y++) {
      const t = at(x0 + dx, y);
      if (t === BLOCK.WATER || t === BLOCK.LAVA) return false;
      // No trunk, crown or cactus is cut, undermined or built into.
      if (y <= floorTop && plant[t] && !isFlora(t)) return false;
    }
  }
  const after = (dx, y) => {
    const c = y >= y0 && y <= bottom && dx >= 0 && dx < wide ? row.art[y - y0][dx] : ' ';
    return c === ' ' ? at(x0 + dx, y) : row.key[c];
  };
  for (let dx = 0; dx < wide; dx++) {
    if (!GROUND[at(x0 + dx, bottom + 1)]) return false;
    if (at(x0 + dx, y0 - 1) !== BLOCK.AIR) return false;
    for (let y = y0; y <= bottom; y++) {
      const t = at(x0 + dx, y);
      if (y > floorTop ? !GROUND[t] : !(t === BLOCK.AIR || isFlora(t))) return false;
      const next = after(dx, y);
      if ((isGravityBlock(next) || isFlora(next)) && !solid(after(dx, y + 1))) return false;
    }
  }
  // A hollow dug into the ground does not break into anything beside it.
  for (let y = floorTop + 1; y <= bottom; y++) if (!solid(at(x0 - 1, y)) || !solid(at(x0 + wide, y))) return false;
  return true;
}

function placeSite(world, row, rng, keep, full) {
  const { w, tiles, surface } = world;
  const cave = row.where === 'cave';
  const out = { n: 0, at: [] };
  // Open space in an old world may be his own digging, so no cave is used.
  if (cave && !full) return out;
  const high = row.art.length;
  const sink = row.sink || 0;
  const count = row.count || 1;
  for (let n = 0; n < count; n++) {
    const x1 = Math.floor((n + 1) * w / count);
    const spots = [];
    for (let x = Math.floor(n * w / count); x < x1; x++) {
      if (!cave) {
        const y0 = surface[x] + sink - high + 1;
        if (fits(world, row, x, y0, keep)) spots.push([x, y0]);
        continue;
      }
      for (let y = surface[x] + 8; y < MAGMA_Y - 4; y++) {
        const y0 = y + sink - high + 1;
        // Only floors are worth the longer look.
        if (tiles[x + y * w] === BLOCK.AIR && GROUND[tiles[x + (y + 1) * w]] && fits(world, row, x, y0, keep)) spots.push([x, y0]);
      }
    }
    if (!spots.length) continue;
    const [x0, y0] = spots[Math.floor(rng() * spots.length)];
    row.art.forEach((line, dy) => {
      for (let dx = 0; dx < line.length; dx++) {
        if (line[dx] !== ' ') tiles[mod(x0 + dx, w) + (y0 + dy) * w] = row.key[line[dx]];
      }
    });
    out.at.push([x0, y0]);
    out.n++;
  }
  return out;
}

/**
 * A site that stands on the ground. `prefer` ranks the countries, the last rank
 * being the last resort; within a rank it keeps `away` columns from the start
 * when it can and is one of the nearest, so that it can be found. A `unique`
 * one already in the tiles is only noted: an older copy of the game may have
 * saved the world without its record.
 */
function placeStanding(world, row, rng, keep) {
  const { w, tiles, surface, biome } = world;
  const wide = row.art[0].length;
  const high = row.art.length;
  if (row.unique) {
    const i = tiles.indexOf(row.key[row.art[0][0]]);
    if (i >= 0) return { n: 1, at: [[i % w, Math.floor(i / w)]] };
  }
  const rank = (x) => {
    const at = row.prefer.findIndex(list => list.includes(biome[x]));
    return at < 0 ? row.prefer.length - 1 : at;
  };
  const look = (mask, bare) => {
    const spots = [];
    for (let x = 0; x < w; x++) {
      const y0 = surface[x] - high + 1;
      if (!fits(world, row, x, y0, mask)) continue;
      // On ground he knows, not even a flower of his is taken.
      if (bare && row.art.some((line, dy) => [...line].some((c, dx) => tiles[mod(x + dx, w) + (y0 + dy) * w] !== BLOCK.AIR))) continue;
      const middle = mod(x + (wide >> 1), w);
      const gap = Math.abs(middle - (w >> 1));
      spots.push({ x, y0, rank: rank(middle), gap: Math.min(gap, w - gap) });
    }
    return spots;
  };
  const last = row.prefer.length - 1;
  const first = look(keep.site, false);
  let second = null;
  const later = () => (second ||= look(keep.again(), true));
  let pool = first.filter(s => s.rank < last);
  if (!pool.length) pool = later().filter(s => s.rank < last);
  if (!pool.length) pool = first.length ? first : later();
  if (!pool.length) return { n: 0, at: [] };
  const best = Math.min(...pool.map(s => s.rank));
  pool = pool.filter(s => s.rank === best);
  const far = pool.filter(s => s.gap > row.away);
  if (far.length) pool = far;
  const near = pool.reduce((n, s) => Math.min(n, s.gap), w);
  pool = pool.filter(s => s.gap <= near + 100);
  const { x, y0 } = pool[Math.floor(rng() * pool.length)];
  row.art.forEach((line, dy) => {
    for (let dx = 0; dx < line.length; dx++) {
      if (line[dx] !== ' ') tiles[mod(x + dx, w) + (y0 + dy) * w] = row.key[line[dx]];
    }
  });
  return { n: 1, at: [[x, y0]] };
}

/**
 * Put `rows` into the world's tiles and note them in meta.added. Returns
 * { id: { n, at? } }. Light is the caller's to redo.
 */
export function applyAdditions(world, rows, { saved, fresh } = {}) {
  const precious = set([...PRECIOUS, ...rows.filter(r => r.kind === 'vein').map(r => r.block)]);
  const keep = keepOut(world, saved, fresh);
  const results = {};
  for (const row of rows) {
    const rng = rngFor(world.seed, row.id);
    results[row.id] = row.kind === 'vein' ? placeVein(world, row, rng, keep.vein, precious)
      : row.stands ? placeStanding(world, row, rng, keep)
      : placeSite(world, row, rng, keep.site, keep.full);
  }
  world.meta.added = { ...world.meta.added, ...results };
  return results;
}
