/**
 * The Forest Stone in play: where it is, whether he has been near it, and what
 * villagers say. Its blocks are placed by world/additions.js. Pure: no DOM.
 */
import { BLOCK, STONE_CELLS } from '../content/blocks.js';
import { siteSpot } from '../world/additions.js';
import { getTile, wrapX, wrapDeltaX } from '../world/index.js';

/** Set by ui/stoneDoor.js: what touching the stone does. */
export const stoneHooks = { touch: null };

/** Near enough that it has been on his screen: [columns, rows]. */
const SEE = [12, 9];

/** Its top left corner, or null when this world has no stone. */
export function stoneSpot(world) {
  const at = siteSpot(world, 'forest-stone');
  if (!at) return null;
  const [x, y] = at;
  // Any one cell will do: an older copy of the game may have built over some.
  for (let i = 0; i < STONE_CELLS; i++) {
    if (getTile(world, x + (i % 3), y + Math.floor(i / 3)) === BLOCK.FOREST_STONE + i) return { x, y };
  }
  return null;
}

/** The ground in front of its middle: where something beside it stands. */
export const stoneFoot = (spot) => ({ x: wrapX(spot.x + 1) + 0.5, y: spot.y + 3 });

export function canSeeStone(spot, p) {
  return Math.abs(wrapDeltaX(p.x, spot.x + 1.5)) <= SEE[0] && Math.abs(p.y - 1 - (spot.y + 1.5)) <= SEE[1];
}

/** What a villager says about it, or null in a world without one. East is to the right. */
export function stoneWords(world, p) {
  const spot = stoneSpot(world);
  if (!spot) return null;
  if (world.meta.shrines?.forest?.done) return 'The forest is glad. Its old stone glows bright.';
  const dx = wrapDeltaX(p.x, spot.x + 1.5);
  if (Math.abs(dx) <= 25) return 'The old stone is very close. Go gently.';
  const side = dx > 0 ? 'east (right)' : 'west (left)';
  return Math.abs(dx) > 200 ? `At night a light stands far to the ${side}.`
    : `At night, look ${side} for a soft light.`;
}
