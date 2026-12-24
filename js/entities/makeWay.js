/**
 * A block going where a harmless creature is: it hops aside first, never hurt
 * and never over a fence. Bad guys are not moved; they are fought.
 */
import { WORLD_H, SKY_LIMIT } from '../core/constants.js';
import { WORLD_W } from '../core/worldSize.js';
import { BLOCK, BLOCK_META, isFence, isGate, oakOf } from '../content/blocks.js';
import { getTile, wrapX, wrapDeltaX } from '../world/index.js';
import { bodySolid, blocksWay } from '../world/trees.js';
import { surfaceIn, bodyFits } from '../world/shapes.js';
import { residentName } from '../interact/villagers.js';
import { ANIMALS } from './animals.js';

const meta = (id) => BLOCK_META[id] || {};
const isDoor = (id) => oakOf(id) === BLOCK.DOOR || oakOf(id) === BLOCK.DOOR_TOP;
const fenced = (id) => isFence(id) || isGate(id);

/** What each kind of body cannot be in, the same as when it walks. */
const RULES = {
  // Furniture holds a rabbit up, so it is in its way too.
  rabbit: { now: bodySolid, then: (id) => !!meta(id).solid },
  animal: {
    now: (w, x, y) => blocksWay(w, x, y) || isFence(getTile(w, x, y)),
    then: (id) => fenced(id) || !!(meta(id).solid && !meta(id).walkThrough),
  },
  villager: {
    now: (w, x, y) => blocksWay(w, x, y) && !isDoor(getTile(w, x, y)),
    then: (id) => !isDoor(id) && !!(meta(id).solid && !meta(id).walkThrough),
  },
};

const covers = (e, x, y) => Math.abs(wrapDeltaX(e.x, x + 0.5)) < (e.w || 0.6) / 2 + 0.4
  && e.y > y + 0.05 && e.y - (e.h || 1) < y + 0.95;

/** A free place to stand a few hops from `e` once `cells` are filled, or null. */
function spotFor(world, e, rule, cells, villager) {
  const planned = new Map(cells.map(([x, y, id]) => [wrapX(x) + ',' + y, id]));
  const then = (w, x, y) => {
    const id = planned.get(wrapX(x) + ',' + y);
    return id == null ? rule.now(w, x, y) : rule.then(id);
  };
  const wet = (w, x, y) => getTile(w, x, y) === BLOCK.WATER || getTile(w, x, y) === BLOCK.LAVA;
  const closed = (w, x, y) => then(w, x, y) || (!planned.has(wrapX(x) + ',' + y) && wet(w, x, y));
  // Nothing hops a fence: the air over one is shut as well.
  const open = (x, y) => !rule.now(world, x, y) && !wet(world, x, y)
    && ![0, 1, 2].some(d => fenced(getTile(world, x, y + d)));

  const col = Math.floor(e.x);
  const row = Math.floor(e.y - 0.01);
  const queue = [[0, row, 0]];
  const seen = new Set(['0,' + row]);
  let best = null;
  for (let i = 0; i < queue.length; i++) {
    const [dx, cy, hops] = queue[i];
    const cx = wrapX(col + dx);
    // Wide ones may stand astride two columns.
    for (const fx of villager ? [0.5] : [0.5, 0, 1]) {
      const x = ((cx + fx) % WORLD_W + WORLD_W) % WORLD_W;
      const y = surfaceIn(world, x - e.w / 2, x + e.w / 2, cy + 0.001, cy + 1, true, then);
      if (y == null || surfaceIn(world, x, x + 0.001, y - 0.001, y + 0.6, true, then) == null) continue;
      if (getTile(world, Math.floor(x), Math.floor(y + 0.001)) === BLOCK.MAGMA) continue;
      if (!bodyFits(world, x, y, e.w, e.h, closed)) continue;
      // Level ground beside it first, then on top, then down.
      const cost = hops + 1.5 * Math.max(0, e.y - y) + 0.7 * Math.max(0, y - e.y) + 0.1 * Math.abs(wrapDeltaX(e.x, x));
      if (!best || cost < best.cost) best = { x, y, cost };
    }
    for (const [nx, ny] of [[dx, cy - 1], [dx - 1, cy], [dx + 1, cy], [dx, cy + 1]]) {
      const key = nx + ',' + ny;
      if (seen.has(key) || Math.abs(nx) > 4 || Math.abs(ny - row) > 3 || ny < SKY_LIMIT || ny >= WORLD_H - 1) continue;
      if (!open(wrapX(col + nx), ny)) continue;
      seen.add(key);
      queue.push([nx, ny, hops + 1]);
    }
  }
  return best;
}

/**
 * Who has to move for `cells` ([x, y, id]) to be filled. `{ why }` when one has
 * nowhere to go, else `{ go }`, which hops them all. Nothing moves before `go`.
 */
export function makeWay(ents, folk, world, cells) {
  const moves = [];
  const all = [
    ...(ents.critters || []).map(e => [e, RULES.rabbit]),
    ...(ents.animals || []).filter(a => !a.ridden).map(e => [e, RULES.animal]),
    ...(folk || []).map(e => [e, RULES.villager]),
  ];
  for (const [e, rule] of all) {
    if (!cells.some(([x, y, id]) => rule.then(id) && covers(e, x, y))) continue;
    const spot = spotFor(world, e, rule, cells, rule === RULES.villager);
    if (!spot) {
      const who = rule === RULES.villager ? residentName(e.kind)
        : e.name || 'A ' + (ANIMALS[e.kind] ? ANIMALS[e.kind].name : e.kind).toLowerCase();
      return { why: who + ' is in the way' };
    }
    moves.push([e, rule, spot]);
  }
  return {
    go() {
      for (const [e, rule, spot] of moves) {
        e.x = spot.x;
        e.y = spot.y;
        delete e.lift;
        if (rule === RULES.rabbit) e.hop = 0.35;
        else if (rule === RULES.animal) e.hopT = 0.3;
        else {
          e.path = [];
          e.wait = 1;
          delete e.drawY;
        }
      }
    },
  };
}
