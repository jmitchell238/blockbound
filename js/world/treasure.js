/**
 * Treasure chests and heart crystals in caves, for newly made worlds only.
 * It draws from its own random stream, so the rest of the world is unchanged.
 */
import { BLOCK, BLOCK_TABLE_SIZE } from '../content/blocks.js';
import { rollLoot, addRare } from '../content/loot.js';
import { tileKey } from '../content/items.js';
import { makeRng } from '../core/rng.js';
import { WORLD_H, MAGMA_Y, SURFACE_Y } from '../core/constants.js';
import { onMountain } from './mountains.js';

/** Nothing this close (in columns) to where the player starts. */
export const SPAWN_CLEAR = 40;
/** At least this far below the ground, here and a few columns either side. */
export const MIN_DEPTH = 8;
const SPACING = 6;

export const chestTarget = (w) => Math.round(w / 100);
export const crystalTarget = (w) => Math.max(8, Math.round(w / 256));

export function placeTreasure(world) {
  const { w, tiles, surface, meta } = world;
  const rng = makeRng((world.seed ^ 0x7f3a9c1d) >>> 0);
  const wrap = (x) => ((x % w) + w) % w;
  const at = (x, y) => tiles[wrap(x) + y * w];
  const spawn = Math.floor(w / 2);
  const placed = [];
  const liquid = (t) => t === BLOCK.WATER || t === BLOCK.LAVA;
  // No lists built here: it is asked of every cave floor in the world.
  const wet = (x, y) => liquid(at(x - 1, y)) || liquid(at(x + 1, y)) || liquid(at(x, y - 1)) || liquid(at(x, y));

  const floor = new Uint8Array(BLOCK_TABLE_SIZE);
  for (const id of [BLOCK.STONE, BLOCK.DIRT, BLOCK.COAL, BLOCK.COPPER, BLOCK.IRON, BLOCK.GOLD]) floor[id] = 1;
  // The first row in each column deep enough under it and the ground either side.
  const tops = new Int16Array(w);
  for (let x = 0; x < w; x++) {
    let low = 0;
    for (let dx = -3; dx <= 3; dx++) low = Math.max(low, surface[wrap(x + dx)]);
    // A mountain has its own chests; caves are searched under the ground it stands on.
    tops[x] = (onMountain(world, x, 3) ? SURFACE_Y : low) + MIN_DEPTH;
  }

  // A floor cell of a cave two or more tiles high.
  const fits = (x, y, near) => {
    if (wet(x, y)) return false;
    return !near.some(p => Math.abs(p.y - y) < SPACING
      && Math.min(wrap(p.x - x), wrap(x - p.x)) < SPACING);
  };

  const deepest = Math.min(MAGMA_Y - 1, WORLD_H - 2);

  // One per equal stretch of the world, so they are spread all the way round.
  const scatter = (count, put) => {
    for (let n = 0; n < count; n++) {
      const x0 = Math.floor(n * w / count);
      const x1 = Math.floor((n + 1) * w / count);
      const spots = [];
      const near = placed.filter(p => wrap(p.x - x0 + SPACING) < x1 - x0 + SPACING * 2);
      for (let x = x0; x < x1; x++) {
        if (Math.abs(x - spawn) <= SPAWN_CLEAR) continue;
        const top = tops[x];
        for (let y = top, i = x + top * w; y < deepest; y++, i += w) {
          // Most cells are rock or open air; skip those before the longer look.
          if (tiles[i] === BLOCK.AIR && floor[tiles[i + w]] && tiles[i - w] === BLOCK.AIR
            && fits(x, y, near)) spots.push(x, y);
        }
      }
      if (!spots.length) continue;
      const i = Math.floor(rng() * (spots.length / 2)) * 2;
      const x = spots[i];
      const y = spots[i + 1];
      placed.push({ x, y });
      put(x, y);
    }
  };

  const rare = makeRng((world.seed ^ 0x2b6d4e8f) >>> 0);

  // Crystals are fewer, so they choose first.
  scatter(crystalTarget(w), (x, y) => { tiles[x + y * w] = BLOCK.HEART_CRYSTAL; });
  scatter(chestTarget(w), (x, y) => {
    tiles[x + y * w] = BLOCK.CHEST;
    const key = tileKey(x, y);
    meta.chests[key] = rollLoot(rng, y - surface[x]);
    addRare(rare, meta.chests[key], y - surface[x]);
    meta.treasure[key] = 1;
  });
}
