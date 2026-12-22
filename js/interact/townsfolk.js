/** Village life while the player is near: finding it, its folk, lamps and pen animals. Pure. */
import { wrapX, wrapDeltaX, markLightDirty, getTile, isSolid } from '../world/index.js';
import { BLOCK } from '../content/blocks.js';
import { homeSpots, makeWalker } from './villagers.js';
import { makeAnimal } from '../entities/animals.js';

/** Folk are about only when the player is this close (columns past the grounds). */
export const NEAR = 50;
const PEN_ANIMALS = 2;
const KINDS = ['sheep', 'chicken'];

const away = (v, x) => Math.abs(wrapDeltaX(x, v.cx + 0.5)) - v.w / 2;

/** Stock the pen, unless somebody is already in it. */
function stockPen(world, ents, v, i) {
  const [x0, w] = v.pen;
  const inside = (ents.animals || []).filter((a) => {
    const d = wrapDeltaX(x0, a.x);
    return d > -1 && d < w + 1;
  }).length;
  for (let n = inside; n < PEN_ANIMALS; n++) {
    // Sand and snow will do as well as grass.
    const x = wrapX(x0 + 1 + n * Math.max(1, w - 3));
    if (!isSolid(world, x, v.g) || getTile(world, x, v.g - 1) !== BLOCK.AIR) continue;
    const a = makeAnimal(KINDS[i % KINDS.length], x + 0.5, v.g);
    a.penned = true;
    ents.animals.push(a);
  }
}

/**
 * One frame. `state` is kept between frames; walkers for nearby folk are added
 * to and taken from `walkers`. Returns a village found just now, or null.
 */
export function tickVillages(world, player, walkers, ents, state) {
  const list = world.meta.villages;
  if (!list) return null;
  let found = null;
  for (let i = 0; i < list.length; i++) {
    const v = list[i];
    const d = away(v, player.x);
    const here = state[i];
    if (d > NEAR) {
      if (here) {
        for (let k = walkers.length - 1; k >= 0; k--) if (v.folk.includes(walkers[k].resident)) walkers.splice(k, 1);
        state[i] = null;
      }
      continue;
    }
    if (!here) {
      state[i] = { stocked: false };
      // Lamps made with the world have not spread their light yet.
      markLightDirty(world, v.cx, v.g);
      for (const f of v.folk) {
        const spots = homeSpots(world, f);
        walkers.push(makeWalker(f, spots[0] || [f.sx, f.sy + 1]));
      }
    }
    if (!state[i].stocked && d < 30) {
      state[i].stocked = true;
      if (ents && ents.animals) stockPen(world, ents, v, i);
    }
    if (!v.found && Math.abs(wrapDeltaX(player.x, v.cx + 0.5)) <= v.half + 6 && Math.abs(player.y - v.g) < 16) {
      v.found = 1;
      found = v;
    }
  }
  return found;
}
