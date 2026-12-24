/**
 * The second opinion on new things in an old world, asked before anything is
 * kept. It shares only the margins with additions.js and looks for itself, so
 * that one mistake there cannot also pass here. Pure.
 */
import { BLOCK, isLeaves, isFlora, isLog, BLOCK_TABLE_SIZE } from '../content/blocks.js';
import { WORLD_H, MAGMA_Y } from '../core/constants.js';
import { CELL, isExplored, unpackExplored } from '../interact/explored.js';
import { MARGINS } from './additions.js';

const SOIL = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.SAND, BLOCK.SNOW, BLOCK.CLAY, BLOCK.MOSS];
const ROCK = [...SOIL, BLOCK.STONE, BLOCK.COAL, BLOCK.COPPER, BLOCK.IRON, BLOCK.GOLD, BLOCK.SANDSTONE];
const BARE = [BLOCK.AIR, BLOCK.WATER, BLOCK.LAVA, BLOCK.MAGMA, BLOCK.BEDROCK, BLOCK.HEART_CRYSTAL];
const KEPT = [BLOCK.COAL, BLOCK.COPPER, BLOCK.IRON, BLOCK.GOLD, BLOCK.MAGMA, BLOCK.LAVA, BLOCK.BEDROCK, BLOCK.WATER];

const mod = (n, m) => ((n % m) + m) % m;
const grows = (t) => isLog(t) || isLeaves(t) || isFlora(t) || t === BLOCK.CACTUS || t === BLOCK.BAMBOO;
/** The same questions as lists to look a block up in: asked of every cell of a world. */
const table = (test) => Uint8Array.from({ length: BLOCK_TABLE_SIZE }, (_, t) => (test(t) ? 1 : 0));
const isSoil = table(t => SOIL.includes(t));
const isRock = table(t => ROCK.includes(t));
const isBare = table(t => BARE.includes(t));
const isGrown = table(grows);

/** Running totals, so "is anything within reach of here" is one sum. */
function counter(w, marks) {
  const sum = new Int32Array((w + 1) * (WORLD_H + 1));
  for (let y = 0; y < WORLD_H; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += marks[y * w + x];
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
    }
  }
  const box = (x0, x1, y0, y1) => sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1]
    - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0];
  return (x, y, [rx, ry]) => {
    const y0 = Math.max(0, y - ry);
    const y1 = Math.min(WORLD_H, y + ry + 1);
    const a = mod(x - rx, w);
    const b = a + rx * 2 + 1;
    return b <= w ? box(a, b, y0, y1) > 0 : box(a, w, y0, y1) + box(0, b - w, y0, y1) > 0;
  };
}

/** Why `after` must not be kept in place of `before`, or null when it may. */
export function additionsFault(before, after, rows, results, saved) {
  const { w, tiles, surface, meta } = before;
  const same = (a, b) => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  };
  if (after.w !== w || after.tiles.length !== tiles.length) return 'the world changed shape';
  if (!same(before.walls, after.walls) || !same(surface, after.surface) || !same(before.biome, after.biome)) {
    return 'walls or land changed';
  }
  const { added: had = {}, ...rest } = meta;
  const { added: has = {}, ...restAfter } = after.meta;
  if (JSON.stringify(rest) !== JSON.stringify(restAfter)) return 'something else in the world changed';
  // Only a must row that had found no room may be written over.
  const retried = (k) => had[k]?.n === 0 && !had[k].no && rows.some(r => r.id === k && r.must);
  if (Object.keys(had).some(k => !retried(k) && JSON.stringify(had[k]) !== JSON.stringify(has[k]))) return 'the record was rewritten';

  const changed = [];
  for (let i = 0; i < tiles.length; i++) if (tiles[i] !== after.tiles[i]) changed.push(i);
  if (!changed.length) return null;

  const map = typeof meta.explored === 'string' ? unpackExplored(meta.explored, w) : meta.explored;
  const full = !!meta.tracked && !!map && map.w === w;
  const m = full ? MARGINS.full : MARGINS.partly;

  const madeHere = new Uint8Array(tiles.length);
  const note = (x, y) => {
    if (Number.isFinite(x) && Number.isFinite(y)) {
      madeHere[mod(Math.floor(x), w) + Math.max(0, Math.min(WORLD_H - 1, Math.floor(y))) * w] = 1;
    }
  };
  const treasure = meta.treasure || {};
  for (const name of ['chests', 'signText', 'portals', 'crops', 'pots', 'torchFacing', 'turned', 'lanternMode', 'openDoors', 'liquid']) {
    for (const key in meta[name] || {}) {
      if (!(name === 'chests' && treasure[key])) note(...key.split(',').map(Number));
    }
  }
  for (const v of meta.villagers?.list || []) note(v.sx, v.sy);
  for (const v of meta.villages || []) {
    for (let x = v.x; x < v.x + v.w; x++) for (let y = v.g - 10; y <= v.g + 6; y++) note(x, y);
  }
  note(w >> 1, surface[w >> 1]);
  const people = [saved?.player, ...Object.values(saved?.others || {}).map(o => o?.player)];
  const ents = saved?.ents || {};
  for (const p of people) {
    if (!p) continue;
    note(p.x, p.y);
    if (p.spawnX != null) note(p.spawnX, p.spawnY);
  }
  for (const list of [ents.pets, ents.hatched, ents.hfish, ents.drops, ents.critters?.filter(c => c.e)]) {
    for (const a of list || []) note(a.x, a.y);
  }

  const openHere = new Uint8Array(tiles.length);
  for (let y = 0, i = 0; y < WORLD_H; y++) {
    for (let x = 0; x < w; x++, i++) {
      const t = tiles[i];
      const d = y - surface[x];
      // Plain sky and plain rock, which is nearly all of it.
      if (!before.walls[i] && ((t === BLOCK.AIR && d <= 0) || (t === BLOCK.STONE && d > 0))) continue;
      if (d > 0 && (t === BLOCK.AIR || t === BLOCK.WATER || isGrown[t] || (t === BLOCK.LAVA && y < MAGMA_Y))) openHere[i] = 1;
      let odd;
      if (before.walls[i]) odd = true;
      else if (t === BLOCK.CHEST) odd = !treasure[x + ',' + y];
      else if (d <= 0) odd = isRock[t] || !(isBare[t] || isGrown[t]);
      else if (isSoil[t]) odd = d > 9;
      else if (t === BLOCK.SANDSTONE) odd = d > 12;
      else if (isGrown[t]) odd = d > 6;
      else odd = !(isBare[t] || isRock[t]);
      if (odd) madeHere[i] = 1;
    }
  }
  const made = counter(w, madeHere);
  let seen = null;
  if (map && map.w === w) {
    const marks = new Uint8Array(tiles.length);
    // The map is kept in blocks of CELL, so each answer does for a whole block.
    for (let y = 0; y < WORLD_H; y += CELL) {
      for (let x = 0; x < w; x += CELL) {
        if (!isExplored(map, x, y)) continue;
        for (let k = 0; k < CELL; k++) marks.fill(1, (y + k) * w + x, (y + k) * w + x + CELL);
      }
    }
    seen = counter(w, marks);
  }
  const open = !full && counter(w, openHere);

  const sites = new Map(); // cell -> the block a placed site wants there
  for (const row of rows) {
    if (row.kind !== 'site') continue;
    for (const [x0, y0] of results[row.id]?.at || []) {
      row.art.forEach((line, dy) => {
        for (let dx = 0; dx < line.length; dx++) {
          if (line[dx] !== ' ') {
            sites.set(mod(x0 + dx, w) + (y0 + dy) * w, { id: row.key[line[dx]], cave: row.where === 'cave', stands: !!row.stands });
          }
        }
      });
    }
  }
  // What stands on the ground stands on ground.
  for (const row of rows) {
    if (!row.stands) continue;
    for (const [x0, y0] of results[row.id]?.at || []) {
      for (let dx = 0; dx < row.art[0].length; dx++) {
        const under = tiles[mod(x0 + dx, w) + (y0 + row.art.length) * w];
        const x = mod(x0 + dx, w);
        if (changed.includes(x + y0 * w) && !(isSoil[under] || under === BLOCK.STONE || under === BLOCK.SANDSTONE)) {
          return 'a standing thing with no ground under it at ' + x + ',' + y0;
        }
      }
    }
  }

  /**
   * For what stands on ground he has seen, a look of its own for his digging
   * and his logs: openings just under the ground, logs with no leaves at their
   * head, and logs noted as put down.
   */
  let marked = null;
  const dug = () => {
    if (marked) return marked;
    const marks = new Uint8Array(tiles.length);
    for (let y = 0, i = 0; y < WORLD_H; y++) {
      for (let x = 0; x < w; x++, i++) {
        if (openHere[i] && y - surface[x] <= 6) marks[i] = 1;
        else if (isLog(tiles[i])) {
          let top = y;
          while (top > 0 && isLog(tiles[x + (top - 1) * w])) top--;
          let leaf = false;
          for (let up = 0; up <= 1 && up <= top; up++) {
            for (let dx = -1; dx <= 1; dx++) leaf ||= isLeaves(tiles[mod(x + dx, w) + (top - up) * w]);
          }
          if (!leaf) marks[i] = 1;
        }
      }
    }
    for (const key in meta.placedLogs || {}) {
      const [x, y] = key.split(',').map(Number);
      marks[mod(x, w) + Math.max(0, Math.min(WORLD_H - 1, y)) * w] = 1;
    }
    marked = counter(w, marks);
    return marked;
  };

  const veins = rows.filter(r => r.kind === 'vein').map(r => r.block);
  const kept = [...KEPT, ...veins];

  for (const i of changed) {
    const x = i % w;
    const y = Math.floor(i / w);
    const was = tiles[i];
    const now = after.tiles[i];
    const here = `at ${x},${y}`;
    if (made(x, y, m.made)) return 'too near something made ' + here;
    const site = sites.get(i);
    const known = seen && seen(x, y, m.seen);
    if (known && !(site && site.stands && site.id === now)) return 'too near ground he has seen ' + here;
    if (site && site.stands && site.id === now) {
      if (!(was === BLOCK.AIR || (!known && isFlora(was)))) return 'a standing thing over something it may not replace ' + here;
      if (known && dug()(x, y, m.made)) return 'too near something dug or built ' + here;
    }
    if (site && site.id === now) {
      if (!(was === BLOCK.AIR || isFlora(was) || SOIL.includes(was) || was === BLOCK.STONE || was === BLOCK.SANDSTONE)) {
        return 'a site over something it may not replace ' + here;
      }
      if (open && (site.cave || open(x, y, m.openSite))) return 'a site near open space ' + here;
      continue;
    }
    if (was !== BLOCK.STONE || !veins.includes(now)) return 'a change nothing accounts for ' + here;
    if (open && open(x, y, m.openVein)) return 'a vein near open space ' + here;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (kept.includes(tiles[mod(x + dx, w) + (y + dy) * w])) return 'a vein beside ore or water ' + here;
      }
    }
  }
  return null;
}
