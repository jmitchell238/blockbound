/**
 * The big map's picture: one pixel row per tile, one pixel column per tile or,
 * zoomed far out, per few tiles. Unexplored is left clear. Pure: no DOM.
 */
import { WORLD_H } from '../core/constants.js';
import { ROW_DROP } from '../core/worldSize.js';
import { BLOCK, BLOCK_META, PORTAL_CELLS, STONE_CELLS, WOODS, TIMBER, LOG_OF } from '../content/blocks.js';
import { WALL_TYPES } from '../content/walls.js';
import { ORES } from '../content/materials.js';
import { tileKey } from '../content/items.js';
import { getTile, getWall } from '../world/index.js';
import { roomWall } from '../content/walls.js';
import { isExplored } from '../interact/explored.js';

/** Stronger and further apart than the blocks' own colors, to read when tiny. */
const COLORS = (() => {
  const c = {};
  const set = (hex, ...ids) => { for (const id of ids) c[id] = hex; };
  for (const id in BLOCK_META) if (BLOCK_META[id].color) c[id] = parseInt(BLOCK_META[id].color.slice(1, 7), 16);
  set(0x5cbf46, BLOCK.GRASS);
  set(0x2f8f55, BLOCK.LEAVES);
  set(0x3f9a4a, BLOCK.MOSS);
  set(0xc8e040, BLOCK.BAMBOO);
  set(0xff9ec4, BLOCK.BLOSSOM_LEAVES);
  set(0xd8332c, BLOCK.MAPLE_LEAVES);
  set(0x8aa832, BLOCK.PINE_LEAVES);
  set(0x2a7872, BLOCK.SPRUCE_LEAVES);
  set(0xbfe0e4, BLOCK.SNOWY_SPRUCE_LEAVES);
  set(0x2eb060, BLOCK.CACTUS);
  set(0x6fbf3c, BLOCK.PALM_LEAVES);
  set(0xa0c840, BLOCK.BIRCH_LEAVES);
  set(0xd8782a, BLOCK.AUTUMN_LEAVES);
  set(0xf4f2e4, BLOCK.DAISY);
  set(0xe0483c, BLOCK.POPPY);
  set(0x6a82e0, BLOCK.BLUEBELL);
  set(0xc8503c, BLOCK.MUSHROOM);
  set(0x8a6038, BLOCK.DIRT);
  set(0x74481f, BLOCK.WOOD);
  set(0xc99a58, BLOCK.PLANKS);
  for (const id in BLOCK_META) if (BLOCK_META[id].wood) set(parseInt(BLOCK_META[id].color.slice(1), 16), id);
  for (const w of WOODS.slice(1)) set(TIMBER[w].map, LOG_OF[w]);
  set(0x858894, BLOCK.STONE);
  set(0xe6cf84, BLOCK.SAND);
  set(0xf1f5ff, BLOCK.SNOW);
  set(0x3d8ee0, BLOCK.WATER);
  set(0xff6a10, BLOCK.LAVA);
  set(0xb23a32, BLOCK.MAGMA);
  set(0x2e2f38, BLOCK.COAL);
  for (const m of ORES) set(m.ore.map, m.ore.block);
  set(0x3b3d46, BLOCK.BEDROCK);
  set(0xff5c9a, BLOCK.HEART_CRYSTAL);
  for (let i = 0; i < PORTAL_CELLS; i++) set(0xcc66ff, BLOCK.PORTAL + i);
  for (let i = 0; i < STONE_CELLS; i++) set(0x9ad07a, BLOCK.FOREST_STONE + i);
  return c;
})();

const SKY_TOP = [104, 170, 232];
const SKY_LOW = [176, 216, 246];
const CAVE = 0x2c2230;
const rgb = (hex) => [hex >> 16, (hex >> 8) & 255, hex & 255];
const WALLS = {};
for (const k in WALL_TYPES) WALLS[k] = rgb(parseInt(WALL_TYPES[k].color.slice(1), 16)).map(v => v * 0.7);

/** The explored edge fades over this many tiles. */
const EDGE = 2;

/**
 * Paint `n` columns into `data` (RGBA, n wide and WORLD_H tall). Column i covers
 * `step` tiles from (first + i) * step.
 */
export function paintColumns(world, exp, first, n, step, data) {
  const treasure = (world.meta && world.meta.treasure) || {};
  const w = world.w;
  const tries = step === 1 ? [0] : [step >> 1, step >> 2, (step * 3) >> 2, 0];
  for (let i = 0; i < n; i++) {
    const x0 = (first + i) * step;
    for (let y = 0; y < WORLD_H; y++) {
      const o = (y * n + i) * 4;
      // The first block found among a few stands for them all.
      let tx = -1;
      let id = BLOCK.AIR;
      for (const t of tries) {
        const x = ((x0 + t) % w + w) % w;
        if (!isExplored(exp, x, y)) continue;
        let here = getTile(world, x, y);
        // Unopened treasure is left off, so the map does not give it away.
        if (here === BLOCK.CHEST && treasure[tileKey(x, y)]) here = BLOCK.AIR;
        if (tx >= 0 && here === BLOCK.AIR) continue;
        tx = x;
        id = here;
        if (here !== BLOCK.AIR) break;
      }
      if (tx < 0) { data[o + 3] = 0; continue; }
      let r;
      let g;
      let b;
      if (id !== BLOCK.AIR) {
        const hex = COLORS[id] ?? 0x8c8c99;
        r = hex >> 16;
        g = (hex >> 8) & 255;
        b = hex & 255;
      } else if (y > world.surface[tx]) {
        const wall = WALLS[roomWall(getWall(world, tx, y))];
        [r, g, b] = wall || rgb(CAVE);
      } else {
        const k = Math.max(0, Math.min(1, (y - ROW_DROP) / 48));
        r = SKY_TOP[0] + (SKY_LOW[0] - SKY_TOP[0]) * k;
        g = SKY_TOP[1] + (SKY_LOW[1] - SKY_TOP[1]) * k;
        b = SKY_TOP[2] + (SKY_LOW[2] - SKY_TOP[2]) * k;
      }
      // A faint speckle so wide fields of one block are not flat.
      if (id !== BLOCK.AIR && ((tx * 7 + y * 13) % 5 === 0)) { r *= 0.92; g *= 0.92; b *= 0.92; }
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      const near = step === 1 && (!isExplored(exp, tx - EDGE, y) || !isExplored(exp, tx + EDGE, y)
        || (y >= EDGE && !isExplored(exp, tx, y - EDGE)) || (y + EDGE < WORLD_H && !isExplored(exp, tx, y + EDGE)));
      data[o + 3] = near ? 150 : 255;
    }
  }
  return data;
}
