/** Casting, the wait for a bite, and what comes up. Pure. */
import { BLOCK } from '../content/blocks.js';
import { SEED_ITEMS } from '../content/crops.js';
import { getTile, waterTop, isSolid, wrapDeltaX } from '../world/index.js';
import { selectedSlot, addItem } from '../inventory/inventory.js';
import { wearTool } from './autoTool.js';

export const ROD = 'fishing_rod';
export const CAST_REACH = 7;
export const BITE_WAIT = [2, 6];
export const BITE_WINDOW = 1.5;
export const KIDS_WINDOW = 2.3;
export const SMALL_WATER = 4;
/** A tap this soon after casting is the same tap again, not a pull. */
const SETTLE = 0.4;
/** The pond gives only so much: this many good catches waiting, one more back every REFILL seconds. */
export const STOCK_MAX = 4;
export const REFILL = 45;
const SURVEY_CAP = 40;

/** How much water is joined to this cell (up to a cap) and how deep it is here. */
export function surveyWater(world, tx, ty) {
  const seen = new Set();
  const todo = [[tx, ty]];
  while (todo.length && seen.size < SURVEY_CAP) {
    const [x, y] = todo.shift();
    const key = Math.round(wrapDeltaX(tx, x)) + ',' + y;
    if (seen.has(key) || getTile(world, x, y) !== BLOCK.WATER) continue;
    seen.add(key);
    todo.push([x - 1, y], [x + 1, y], [x, y + 1], [x, y - 1]);
  }
  let depth = 0;
  while (depth < 6 && getTile(world, tx, ty + depth) === BLOCK.WATER) depth++;
  return { size: seen.size, depth };
}

/** Can the line get from his hands to the water, over the top or straight? */
function clearPath(world, x0, y0, x1, y1) {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 5) + 1;
  return [1.4, 0].some((arc) => {
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const y = y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * arc;
      if (isSolid(world, Math.floor(x0 + (x1 - x0) * t), Math.floor(y))) return false;
    }
    return true;
  });
}

/** A cast at this tile. Null when there is no water there, so the tap means something else. */
export function planCast(world, player, tx, ty) {
  tx = Math.floor(tx);
  ty = Math.floor(ty);
  let top = waterTop(world, tx, ty);
  // Just above the water counts too: a finger is wide.
  if (top == null && getTile(world, tx, ty) === BLOCK.AIR) top = waterTop(world, tx, ty + 1);
  if (top == null) return null;
  const no = (why) => ({ ok: false, why });
  if (isSolid(world, tx, top - 1)) return no('No room for the float there');
  const dx = wrapDeltaX(player.x, tx + 0.5);
  if (Math.hypot(dx, top - (player.y - 1)) > CAST_REACH + 0.5) return no('Too far. Walk a bit closer');
  if (!clearPath(world, player.x, player.y - 1.5, player.x + dx, top - 0.1)) return no('Something is in the way');
  const water = surveyWater(world, tx, top);
  if (water.size < SMALL_WATER) return no('This puddle is too small for fish');
  return { ok: true, tx, ty: top, ...water };
}

/** The water he is facing, or null. */
export function castSpot(world, player) {
  const way = player.facing < 0 ? -1 : 1;
  const py = Math.floor(player.y);
  for (const dx of [3, 4, 2, 5, 1, 6]) {
    const tx = Math.floor(player.x + way * dx);
    for (let ty = py - 3; ty <= py + 5; ty++) {
      if (getTile(world, tx, ty) !== BLOCK.WATER || getTile(world, tx, ty - 1) === BLOCK.WATER) continue;
      const plan = planCast(world, player, tx, ty);
      if (plan && plan.ok) return plan;
      break;
    }
  }
  return null;
}

export function startFishing(plan, inv, player, rand = Math.random) {
  return {
    tx: plan.tx, ty: plan.ty, size: plan.size, depth: plan.depth,
    state: 'wait', t: 0, wait: BITE_WAIT[0] + rand() * (BITE_WAIT[1] - BITE_WAIT[0]), left: 0,
    at: inv.selected, rod: selectedSlot(inv),
    x: player.x, y: player.y, boat: !!player.inBoat, hp: player.hp,
  };
}

/** True when something has happened that ends the line. */
export function lineLost(f, world, inv, player) {
  const s = selectedSlot(inv);
  if (inv.selected !== f.at || s !== f.rod || !s || s.id !== ROD) return true;
  if (player.ride || player.grapple || !!player.inBoat !== f.boat) return true;
  if (player.hp < f.hp - 0.01 || player.hp <= 0) return true;
  f.hp = player.hp;
  if (Math.abs(wrapDeltaX(f.x, player.x)) > (f.boat ? 1.2 : 0.75) || Math.abs(player.y - f.y) > 1.2) return true;
  return getTile(world, f.tx, f.ty) !== BLOCK.WATER;
}

/** Time passing: 'bite' when the float dips, 'missed' when the moment has gone. */
export function stepFishing(f, dt, kids) {
  f.t += dt;
  if (f.state === 'wait') {
    if (f.t < f.wait) return null;
    f.state = 'bite';
    f.left = kids ? KIDS_WINDOW : BITE_WINDOW;
    return 'bite';
  }
  f.left -= dt;
  return f.left < 0 ? 'missed' : null;
}

/** A tap or F while the line is out: 'catch', 'early', or null when it is too soon to count. */
export function pull(f) {
  if (f.state === 'bite') return 'catch';
  return f.t < SETTLE ? null : 'early';
}

export const makeStock = () => ({ n: STOCK_MAX, t: 0 });

export function refillStock(stock, dt) {
  if (stock.n >= STOCK_MAX) { stock.t = 0; return; }
  stock.t += dt;
  while (stock.t >= REFILL && stock.n < STOCK_MAX) { stock.t -= REFILL; stock.n++; }
}

const pick = (list, rand) => list[Math.floor(rand() * list.length)];

/** What is on the hook. Bigger and deeper water is a bit better. */
export function rollCatch(f, stock, rand = Math.random) {
  if (stock.n <= 0) return { type: 'scrap', id: pick([BLOCK.LEAVES, 'stick'], rand), count: 1, shy: true };
  stock.n--;
  const good = Math.min(1, (f.size - SMALL_WATER) / 30) * 0.5 + Math.min(1, (f.depth - 1) / 3) * 0.5;
  const r = rand();
  const treasure = 0.015 + 0.015 * good;
  if (r < treasure) {
    const m = rand();
    return { type: 'treasure', id: m < 0.6 ? 'copper_ingot' : m < 0.9 ? 'iron_ingot' : 'gold_ingot', count: 1 };
  }
  if (r < treasure + 0.18 - 0.08 * good) {
    return { type: 'scrap', id: pick([BLOCK.LEAVES, 'stick', pick(SEED_ITEMS, rand)], rand), count: 1 };
  }
  const k = rand();
  const big = f.depth >= 3 || f.size >= 24 ? 0.06 + 0.08 * good : 0;
  const kind = k < big ? 'blue' : k < big + 0.3 ? 'orange' : 'silver';
  return { type: 'fish', kind, id: 'fish', count: kind === 'blue' ? 2 : 1 };
}

/**
 * Put the catch in the bag and wear the rod by one. `rest` is what did not fit,
 * for the caller to leave at his feet. `worn` is 'broke', 'replaced' or null.
 */
export function landCatch(inv, f, got, noWear) {
  const rest = addItem(inv, got.id, got.count);
  const worn = noWear ? null : wearTool(inv, { arr: inv.hotbar, i: f.at, slot: f.rod });
  return { rest, worn };
}
