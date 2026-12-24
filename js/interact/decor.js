/** Decoration rules: what holds a piece up, falling vines and plant pots. Pure. */
import { BLOCK, BLOCK_META, isPlatform, isThin, isWalkThrough, isLeaves, oakOf, isBed, isBedFoot, isForestStone } from '../content/blocks.js';
import { SEED_ITEMS } from '../content/crops.js';
import { tileKey } from '../content/items.js';
import { getTile, getWall, setTile, isSolid, wrapX, wrapDeltaX, bedPair, isFixed } from '../world/index.js';
import { isShaped } from '../world/shapes.js';

/** A vine hangs from a full block, a platform, leaves or more vine. */
export function vineHeld(world, x, y) {
  const above = getTile(world, x, y - 1);
  return above === BLOCK.VINE || isLeaves(above) || isPlatform(above)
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
  if (id === BLOCK.PAPER_LANTERN) {
    return isSolid(world, x, y - 1) || isPlatform(getTile(world, x, y - 1)) || !!getWall(world, x, y)
      || isSolid(world, x - 1, y) || isSolid(world, x + 1, y);
  }
  // Posts and trunks stand on one another; a bridge holds on to its neighbours.
  if (id === BLOCK.RED_POST || id === BLOCK.GARDEN_TREE) {
    return floor || getTile(world, x, y + 1) === id || (id === BLOCK.RED_POST && isSolid(world, x, y + 1));
  }
  if (id === BLOCK.WELL_POST) return floor || getTile(world, x, y + 1) === id;
  // The beam rests on a post or a block, or the whole thing on a floor.
  if (id === BLOCK.WELL_BUCKET) {
    return floor || !!getWall(world, x, y) || isSolid(world, x, y - 1) || isPlatform(getTile(world, x, y - 1))
      || [-1, 1].some(d => isSolid(world, x + d, y) || getTile(world, x + d, y) === BLOCK.WELL_POST);
  }
  if (id === BLOCK.RED_BRIDGE) return floor || isSolid(world, x - 1, y) || isSolid(world, x + 1, y);
  if (id === BLOCK.BAMBOO) return floor || getTile(world, x, y + 1) === BLOCK.BAMBOO;
  if (id === BLOCK.CACTUS) return getTile(world, x, y + 1) === BLOCK.SAND || getTile(world, x, y + 1) === BLOCK.CACTUS;
  const side = isSolid(world, x - 1, y) || isSolid(world, x + 1, y);
  const wall = !!getWall(world, x, y);
  if (oakOf(id) === BLOCK.SHELF || id === BLOCK.PICTURE || id === BLOCK.WALL_LAMP) return wall || side;
  if (id === BLOCK.CANDLE) return floor || oakOf(getTile(world, x, y + 1)) === BLOCK.SHELF;
  if (id === BLOCK.BANNER) {
    return wall || side || isSolid(world, x, y - 1) || isPlatform(getTile(world, x, y - 1));
  }
  return floor;
}

/** A full block or a platform under it: what each half of a wide bed stands on. */
const bedFloor = (world, x, y) => (isSolid(world, x, y + 1) && !isShaped(getTile(world, x, y + 1)))
  || isPlatform(getTile(world, x, y + 1));

/**
 * Where a wide bed would go from a tap on (tx, ty): { x (head), fx (foot), left
 * (head on the right) }, or null with no room. Without `turn` the foot goes the
 * way he faces, else the other way. A way chosen with Turn is kept, and the
 * tapped tile is the head, else the foot. `box` is his body, to stay out of.
 */
export function bedSpot(world, tx, ty, turn, facing = 1, box = null) {
  const free = (x) => {
    const id = getTile(world, x, ty);
    if ((id !== BLOCK.AIR && id !== BLOCK.WATER) || !bedFloor(world, x, ty)) return false;
    if (!box) return true;
    const rel = (box.left + box.right) / 2 + wrapDeltaX((box.left + box.right) / 2, x + 0.5) - 0.5;
    return !(box.right > rel && box.left < rel + 1 && box.bottom > ty && box.top < ty + 1);
  };
  const left = turn ?? facing < 0;
  const tries = turn == null ? [[tx, left], [tx, !left]] : [[tx, left], [tx + (left ? 1 : -1), left]];
  for (const [x, l] of tries) {
    const fx = x + (l ? -1 : 1);
    if (free(x) && free(fx)) return { x: wrapX(x), fx: wrapX(fx), left: l };
  }
  return null;
}

export const NO_BED_ROOM = 'A bed needs 2 spaces side by side, with floor under both';

const BESIDE = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]];

export function stillHeld(world, id, x, y) {
  const below = getTile(world, x, y + 1);
  // The head of a lamp post stands on its post.
  if (id === BLOCK.LAMP_TOP) return below === BLOCK.LAMP_POST;
  // A village well's poles are lamp posts, one on the other on a half block.
  if (id === BLOCK.LAMP_POST && (below === BLOCK.LAMP_POST || isSolid(world, x, y + 1))) return true;
  return decorSupported(world, id, x, y);
}

/**
 * Tiles at `changed` went or moved: take down every piece beside them that
 * nothing holds now, and whatever that piece was holding. Signs stay.
 * Returns [{ x, y, items }], items being what each one leaves behind.
 */
export function dropUnsupported(world, changed) {
  const queue = changed.slice();
  const fell = [];
  for (let i = 0; i < queue.length; i++) {
    for (const [dx, dy] of BESIDE) {
      const x = wrapX(queue[i].x + dx);
      const y = queue[i].y + dy;
      const id = getTile(world, x, y);
      // A wide bed falls when the floor under either half goes.
      const bed = (isBed(id) || isBedFoot(id)) && bedPair(world, x, y);
      if (bed && !(bedFloor(world, bed.x, y) && bedFloor(world, bed.fx, y))) {
        setTile(world, bed.x, y, BLOCK.AIR);
        fell.push({ x: bed.x, y, items: [bed.id] }, { x: bed.fx, y, items: [] });
        queue.push({ x: bed.x, y }, { x: bed.fx, y });
        continue;
      }
      // Fixed things never fall; trying would be refused, and tried for ever.
      if (!isThin(id) || isForestStone(id) || isFixed(world, x, y) || oakOf(id) === BLOCK.HOUSE_SIGN || stillHeld(world, id, x, y)) continue;
      const items = BLOCK_META[id].drops != null ? [BLOCK_META[id].drops] : [];
      if (id === BLOCK.PLANT_POT && potItem(world, x, y)) {
        items.push(potItem(world, x, y));
        setPot(world, x, y, null);
      }
      setTile(world, x, y, BLOCK.AIR);
      fell.push({ x, y, items });
      queue.push({ x, y });
    }
  }
  return fell;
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
const PLANTABLE = new Set([...SEED_ITEMS, 'wheat', 'carrot', 'berries', 'apple', 'pumpkin']);

export const canPot = (id) => PLANTABLE.has(id) || isLeaves(id);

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
