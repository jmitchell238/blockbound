/** What grows on new land: a kind of tree for each country, cacti and flowers. */
import { BLOCK, isLeaves, isGrassy, BAMBOO_BIOME, isLog } from '../content/blocks.js';
import { SKY_LIMIT, WORLD_H } from '../core/constants.js';
import { makeRng } from '../core/rng.js';
import { loopNoise, ROCK_LINE } from './land.js';
import { BEACH, inOcean } from './ocean.js';
import { bareColumns, onMountain } from './mountains.js';

/**
 * Canopies as [row from the tile above the trunk, half width], and how tall the
 * trunk under one may be.
 */
export const TREES = {
  oak: { leaf: BLOCK.LEAVES, trunk: [3, 5], rows: [[-2, 1], [-1, 2], [0, 2], [1, 2]] },
  bushy: { leaf: BLOCK.LEAVES, trunk: [3, 4], rows: [[-2, 1], [-1, 3], [0, 3], [1, 2]] },
  birch: { log: BLOCK.BIRCH_WOOD, leaf: BLOCK.BIRCH_LEAVES, trunk: [4, 5], rows: [[-3, 0], [-2, 1], [-1, 1], [0, 1], [1, 1]] },
  // Tall and bare below, its needles in tufts at the top.
  pine: { log: BLOCK.PINE_WOOD, leaf: BLOCK.PINE_LEAVES, trunk: [5, 6], rows: [[-2, 1], [-1, 2], [0, 0], [2, 2, 1]] },
  // A full narrow cone from low down, with or without snow on it.
  spruce: { log: BLOCK.SPRUCE_WOOD, leaf: BLOCK.SPRUCE_LEAVES, trunk: [4, 5], rows: [[-3, 0], [-2, 0], [-1, 1], [0, 1], [1, 1], [2, 2], [3, 2]] },
  snowspruce: { log: BLOCK.SPRUCE_WOOD, leaf: BLOCK.SNOWY_SPRUCE_LEAVES, trunk: [4, 5], rows: [[-3, 0], [-2, 0], [-1, 1], [0, 1], [1, 1], [2, 2], [3, 2]] },
  // Two tufts on top, fronds reaching out and their tips hanging.
  palm: { log: BLOCK.PALM_WOOD, leaf: BLOCK.PALM_LEAVES, trunk: [4, 5], rows: [[-2, 2, 1], [-1, 3], [0, 0], [0, 3, 3]] },
  maple: { leaf: BLOCK.AUTUMN_LEAVES, trunk: [3, 5], rows: [[-2, 1], [-1, 2], [0, 2], [1, 2]] },
  redwood: { leaf: BLOCK.AUTUMN_LEAVES, trunk: [3, 4], rows: [[-2, 1], [-1, 3], [0, 3], [1, 2]] },
  blossom: { log: BLOCK.CHERRY_WOOD, leaf: BLOCK.BLOSSOM_LEAVES, trunk: [3, 4], rows: [[-2, 1], [-1, 3], [0, 3], [1, 2]] },
  redmaple: { log: BLOCK.MAPLE_WOOD, leaf: BLOCK.MAPLE_LEAVES, trunk: [3, 5], rows: [[-2, 1], [-1, 2], [0, 2], [1, 2]] },
};

/** The cells of one tree's leaves, from the tile above its trunk. */
export function canopy(kind) {
  const out = [];
  for (const [dy, half, from = 0] of TREES[kind].rows) {
    for (let dx = -half; dx <= half; dx++) if (Math.abs(dx) >= from) out.push([dx, dy]);
  }
  // Round the corners of the plain oak, as it has always been.
  return kind === 'oak' || kind === 'maple' || kind === 'redmaple' ? out.filter(([dx, dy]) => Math.abs(dx) + Math.abs(dy) <= 3) : out;
}

/** The tree a sapling in this column grows into, on land that has kinds. */
export function saplingKind(world, x, roll) {
  const b = world.biome[x];
  if (b === 1) return 'palm';
  if (b === BAMBOO_BIOME) return roll % 2 ? 'blossom' : 'redmaple';
  if (b === 5) return 'maple';
  return roll % 4 === 0 ? 'birch' : 'oak';
}

/** Trunk up from row `base`, leaves into whatever air is round its head. */
function plant(world, x, base, kind, high) {
  const { w, tiles } = world;
  const top = base - high;
  if (top + TREES[kind].rows[0][0] <= SKY_LIMIT) return false;
  for (let y = base; y > top; y--) {
    const i = x + y * w;
    if (tiles[i] !== BLOCK.AIR && !isLeaves(tiles[i])) return false;
  }
  for (let y = base; y > top; y--) tiles[x + y * w] = TREES[kind].log || BLOCK.WOOD;
  for (const [dx, dy] of canopy(kind)) {
    const i = ((x + dx + w) % w) + (top + dy) * w;
    if (top + dy < WORLD_H && tiles[i] === BLOCK.AIR) tiles[i] = TREES[kind].leaf;
  }
  return true;
}

/** A cane standing on soil, as high as there is air for, up to `high`. */
function bambooAt(world, x, base, high) {
  const { w, tiles } = world;
  const ground = tiles[x + (base + 1) * w];
  if (!isGrassy(ground) && ground !== BLOCK.DIRT) return;
  for (let y = base; y > base - high && y > SKY_LIMIT && tiles[x + y * w] === BLOCK.AIR; y--) tiles[x + y * w] = BLOCK.BAMBOO;
}

/** Room for a trunk: soil underfoot, and no other trunk within two columns. */
function room(world, x, base) {
  const { w, tiles } = world;
  const ground = tiles[x + (base + 1) * w];
  if (!isGrassy(ground) && ground !== BLOCK.SNOW && ground !== BLOCK.DIRT && ground !== BLOCK.SAND) return false;
  if (tiles[x + base * w] !== BLOCK.AIR) return false;
  for (let dx = -2; dx <= 2; dx++) {
    const col = (x + dx + w) % w;
    for (let y = base - 7; y <= base + 2; y++) if (isLog(tiles[col + y * w])) return false;
  }
  return true;
}

/** Columns a cave mouth has opened, which nothing grows on. */
function mouthGround(world) {
  const out = new Uint8Array(world.w);
  for (const m of world.land.mouths) {
    for (let k = -2; k <= 6; k++) out[(m.x + m.dir * k + world.w) % world.w] = 1;
  }
  return out;
}

export function plantTrees(world) {
  const { w, surface, biome, land, seed } = world;
  const rng = makeRng((seed ^ 0x2f9d81c7) >>> 0);
  const grove = loopNoise(w, 34, seed + 500);
  const mouth = mouthGround(world);
  const bare = bareColumns(world);
  // Smaller clumps than the woods, so a forest has many.
  const canes = loopNoise(w, 15, seed + 503);
  const beach = (x) => {
    for (let d = -5; d <= 5; d++) if (land.water[(x + d + w) % w]) return true;
    return false;
  };
  const edge = (x) => biome[(x + 14) % w] !== biome[x] || biome[(x - 14 + w) % w] !== biome[x];
  for (let x = 0; x < w; x++) {
    // Beaches and islands are open sand.
    if (land.water[x] || mouth[x] || bare[x] || inOcean(world, x, BEACH)) continue;
    const s = surface[x];
    const b = biome[x];
    const thick = grove(x);
    let kind = null;
    const r = rng();
    const pick = rng();
    if (b === BAMBOO_BIOME) {
      // Groves of bamboo, with blossom and maples between them.
      if (canes(x) > 0.4) {
        if (r < 0.82) bambooAt(world, x, s, 3 + Math.floor(pick * 6));
      } else if (r < 0.16) kind = pick < 0.55 ? 'blossom' : 'redmaple';
    } else if (b === 1) {
      if (r < 0.3 && beach(x)) kind = 'palm';
    } else if (b === 2) {
      // Snow land is spruce country.
      if (r < 0.04 + thick * 0.2) kind = pick < 0.5 ? 'snowspruce' : 'spruce';
    } else if (onMountain(world, x)) {
      // Thick pine forest round the foot.
      if (r < 0.14 + thick * 0.2) kind = 'pine';
    } else if (s <= ROCK_LINE) {
      if (r < 0.06 + thick * 0.16) kind = 'pine';
    } else if ((s <= ROCK_LINE + 5 && pick < 0.6) || (b === 0 && edge(x))) {
      // Pines on the hills and along the edges of the forest.
      if (r < 0.05 + thick * 0.14) kind = 'pine';
    } else if (b === 0) {
      if (r < 0.05 + thick * 0.24) kind = thick > 0.62 && pick < 0.7 ? 'birch' : pick < 0.45 ? 'bushy' : pick < 0.85 ? 'oak' : 'birch';
    } else if (b === 3) {
      if (r < (thick > 0.6 ? 0.14 : 0.015)) kind = pick < 0.5 ? 'oak' : 'bushy';
    } else if (b === 4) {
      if (r < (thick > 0.68 ? 0.09 : 0.012)) kind = pick < 0.6 ? 'birch' : 'bushy';
    } else if (r < 0.06 + thick * 0.2) {
      kind = pick < 0.5 ? 'maple' : pick < 0.8 ? 'redwood' : 'birch';
    }
    const high = rng();
    if (!kind || !room(world, x, s)) continue;
    const [lo, hi] = TREES[kind].trunk;
    plant(world, x, s, kind, lo + Math.floor(high * (hi - lo + 1)));
  }

  // Cacti: well apart, two to five tall.
  const start = w >> 1;
  let last = -9;
  for (let x = 0; x < w; x++) {
    if (biome[x] !== 1 || rng() > 0.14) continue;
    const high = 2 + Math.floor(rng() * 4);
    if (x - last < 4 || land.water[x] || mouth[x] || inOcean(world, x, BEACH) || Math.abs(x - start) <= 40) continue;
    const s = surface[x];
    if (world.tiles[x + (s + 1) * w] !== BLOCK.SAND || world.tiles[x + s * w] !== BLOCK.AIR) continue;
    last = x;
    for (let y = s; y > s - high && y > SKY_LIMIT && world.tiles[x + y * w] === BLOCK.AIR; y--) world.tiles[x + y * w] = BLOCK.CACTUS;
  }
  plantFlowers(world, mouth.map((v, x) => v || bare[x]));
}

function plantFlowers(world, mouth) {
  const { w, tiles, surface, biome, seed } = world;
  const rng = makeRng((seed ^ 0x6b2e44d1) >>> 0);
  const patch = loopNoise(w, 11, seed + 501);
  const which = loopNoise(w, 17, seed + 502);
  const blooms = [BLOCK.DAISY, BLOCK.POPPY, BLOCK.BLUEBELL];
  for (let x = 0; x < w; x++) {
    const s = surface[x];
    const r = rng();
    const odd = rng();
    if (mouth[x] || tiles[x + s * w] !== BLOCK.AIR || !isGrassy(tiles[x + (s + 1) * w])) continue;
    const b = biome[x];
    const thick = patch(x);
    const chance = b === 4 ? (thick > 0.35 ? 0.6 : 0.12) : b === 3 ? (thick > 0.65 ? 0.3 : 0.02)
      : b === 5 ? 0.08 : b === BAMBOO_BIOME ? 0.05 : thick > 0.72 ? 0.2 : 0.015;
    if (r >= chance) continue;
    const bloom = blooms[Math.min(2, Math.floor(which(x) * 3.3))];
    tiles[x + s * w] = b === 5 || b === BAMBOO_BIOME || (b === 0 && odd < 0.4) ? BLOCK.MUSHROOM : odd < 0.25 ? blooms[Math.floor(odd * 12)] : bloom;
  }
}

/** A couple of trees within reach of the start, whatever the land is like there. */
export function plantByStart(world) {
  const { w, surface } = world;
  const start = w >> 1;
  const trunk = (x) => isLog(world.tiles[x + surface[x] * w]);
  let have = 0;
  for (let d = -18; d <= 18; d++) if (trunk(start + d)) have++;
  for (const d of [7, -8, 13, -14, 18, -18, 10, -11, 5, -5]) {
    if (have >= 3) return;
    const x = start + d;
    // Flowers make way.
    const t = world.tiles[x + surface[x] * w];
    if (t >= BLOCK.DAISY && t <= BLOCK.MUSHROOM) world.tiles[x + surface[x] * w] = BLOCK.AIR;
    if (room(world, x, surface[x]) && plant(world, x, surface[x], world.biome[x] === 5 ? 'maple' : 'oak', 3 + (d & 1))) have++;
  }
}
