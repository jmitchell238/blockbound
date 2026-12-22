/** Decoration rules: what holds a piece up, falling vines and plant pots. Pure. */
import { BLOCK, isPlatform, isWalkThrough } from '../content/blocks.js';
import { SEED_ITEMS } from '../content/crops.js';
import { tileKey } from '../content/items.js';
import { getTile, getWall, setTile, isSolid } from '../world/index.js';
import { isShaped } from '../world/shapes.js';

/** A vine hangs from a full block, a platform, leaves or more vine. */
export function vineHeld(world, x, y) {
  const above = getTile(world, x, y - 1);
  return above === BLOCK.VINE || above === BLOCK.LEAVES || isPlatform(above)
    || (isSolid(world, x, y - 1) && !isWalkThrough(above));
}

/** Where a thin piece may be put. */
export function decorSupported(world, id, x, y) {
  if (id === BLOCK.VINE) return vineHeld(world, x, y);
  if (id === BLOCK.ARCH_STONE || id === BLOCK.ARCH_BRICK) {
    return isSolid(world, x, y - 1) || isPlatform(getTile(world, x, y - 1));
  }
  // Nothing stands on a half block or a slope.
  const floor = (isSolid(world, x, y + 1) && !isShaped(getTile(world, x, y + 1))) || isPlatform(getTile(world, x, y + 1));
  const side = isSolid(world, x - 1, y) || isSolid(world, x + 1, y);
  const wall = !!getWall(world, x, y);
  if (id === BLOCK.SHELF || id === BLOCK.PICTURE || id === BLOCK.WALL_LAMP) return wall || side;
  if (id === BLOCK.CANDLE) return floor || getTile(world, x, y + 1) === BLOCK.SHELF;
  if (id === BLOCK.BANNER) {
    return wall || side || isSolid(world, x, y - 1) || isPlatform(getTile(world, x, y - 1));
  }
  return floor;
}

/** Take down the vines under (x, y) that lost their hold. Returns their rows. */
export function dropVines(world, x, y) {
  const fell = [];
  for (let row = y + 1; getTile(world, x, row) === BLOCK.VINE && !vineHeld(world, x, row); row++) {
    setTile(world, x, row, BLOCK.AIR);
    fell.push(row);
  }
  return fell;
}

/** What shows in a pot: seeds, a sapling, leaves or something grown. */
const PLANTABLE = new Set([...SEED_ITEMS, BLOCK.LEAVES, 'wheat', 'carrot', 'berries', 'apple', 'pumpkin']);

export const canPot = (id) => PLANTABLE.has(id);

export function potItem(world, x, y) {
  const pots = world.meta && world.meta.pots;
  return (pots && pots[tileKey(x, y)]) || null;
}

/** `item` null empties the pot. The picture is cached, so say it changed. */
export function setPot(world, x, y, item) {
  const pots = world.meta.pots || (world.meta.pots = Object.create(null));
  if (item == null) delete pots[tileKey(x, y)];
  else pots[tileKey(x, y)] = item;
  world.decorRev = (world.decorRev || 0) + 1;
}
