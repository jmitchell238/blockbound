/** Little fish in the water near the player. Never tiles; only hatched ones (`egg`) are kept and saved. */
import { BLOCK } from '../content/blocks.js';
import { getTile, wrapDeltaX, wrapX } from '../world/index.js';

export const FISH_CAP = 6;
/** And more where the water by the player is this deep. */
export const DEEP_CAP = 14;
export const DEEP_WATER = 8;
export const FISH = {
  silver: { len: 0.42, speed: 1.1 },
  orange: { len: 0.46, speed: 0.9 },
  blue: { len: 0.78, speed: 0.7 },
};
const NEAR = 16;
const FAR = 24;

const water = (world, x, y) => getTile(world, Math.floor(x), Math.floor(y)) === BLOCK.WATER;

/** Water two or more deep. */
export const deep = (world, x, y) => water(world, x, y) && (water(world, x, y - 1) || water(world, x, y + 1));

/** Whole body in the water: nose, tail, back and belly. */
export function fits(world, kind, x, y) {
  const half = FISH[kind].len / 2;
  return deep(world, x, y) && water(world, x - half, y) && water(world, x + half, y)
    && water(world, x, y - 0.2) && water(world, x, y + 0.2);
}

/** Deep water by the player? A few columns, only as far down as it takes to know. */
function deepNear(world, player) {
  const py = Math.floor(player.y);
  return [0, -6, 6, -12, 12].some((dx) => {
    const x = Math.floor(player.x) + dx;
    let y = py - 2;
    while (y < py + 8 && !water(world, x, y)) y++;
    if (!water(world, x, y)) return false;
    let n = 1;
    for (let d = 1; n < DEEP_WATER && water(world, x, y - d); d++) n++;
    for (let d = 1; n < DEEP_WATER && water(world, x, y + d); d++) n++;
    return n >= DEEP_WATER;
  });
}

function spawn(ents, world, player, rand) {
  for (let i = 0; i < 16; i++) {
    const x = wrapX(Math.floor(player.x + (rand() * 2 - 1) * NEAR) + 0.5);
    const y = Math.floor(player.y + rand() * 18 - 7) + 0.5;
    if (!deep(world, x, y)) continue;
    let column = 1;
    for (let d = 1; d < 3 && water(world, x, y - d); d++) column++;
    for (let d = 1; d < 3 && water(world, x, y + d); d++) column++;
    const r = rand();
    const kind = column >= 3 && r < 0.18 ? 'blue' : r < 0.45 ? 'orange' : 'silver';
    // A few per pool, not a soup of them.
    if (!fits(world, kind, x, y) || ents.fish.filter(f => !f.egg && Math.abs(wrapDeltaX(f.x, x)) < 4 && Math.abs(f.y - y) < 4).length >= 3) continue;
    const f = makeFish(kind, x, y, rand);
    delete f.egg;
    ents.fish.push(f);
    return;
  }
}

/** A fish from an egg unless the caller says otherwise. */
export function makeFish(kind, x, y, rand = Math.random) {
  return { kind, x, y, dir: rand() < 0.5 ? -1 : 1, vy: 0, turn: 1 + rand() * 3, scared: 0, t: rand() * 9, egg: true };
}

export const saveFish = (ents) => (ents.fish || []).filter(f => f.egg).map(f => ({ k: f.kind, x: f.x, y: f.y }));

export function loadFish(list) {
  return (Array.isArray(list) ? list : [])
    .filter(d => d && Object.hasOwn(FISH, d.k) && Number.isFinite(d.x) && Number.isFinite(d.y))
    .map(d => makeFish(d.k, d.x, d.y));
}

export function updateFish(ents, world, player, dt, rand = Math.random) {
  const list = ents.fish || (ents.fish = []);
  for (let i = list.length - 1; i >= 0; i--) {
    const f = list[i];
    const away = Math.abs(wrapDeltaX(player.x, f.x)) > FAR || Math.abs(f.y - player.y) > FAR;
    if (away && f.egg) continue;   // waits for him
    if (away || !water(world, f.x, f.y)) {
      list.splice(i, 1);
      continue;
    }
    const fast = f.scared > 0 ? 3.5 : 1;
    f.t += dt * fast;
    f.scared = Math.max(0, f.scared - dt);
    f.turn -= dt;
    if (f.turn <= 0) {
      f.turn = 1.5 + rand() * 3;
      if (rand() < 0.4) f.dir = -f.dir;
      f.vy = (rand() - 0.5) * 0.5;
    }
    const nx = wrapX(f.x + f.dir * FISH[f.kind].speed * fast * dt);
    if (fits(world, f.kind, nx, f.y)) f.x = nx;
    else f.dir = -f.dir;
    const ny = f.y + f.vy * fast * dt;
    if (fits(world, f.kind, f.x, ny)) f.y = ny;
    else f.vy = -f.vy;
  }
  ents.fishT = (ents.fishT || 0) - dt;
  if (ents.fishT <= 0) {
    ents.fishT = 0.5;
    const wild = list.filter(f => !f.egg).length;
    if (wild < FISH_CAP || (wild < DEEP_CAP && deepNear(world, player))) spawn(ents, world, player, rand);
  }
}

/** A splash: everything close darts away from it. */
export function scareFish(ents, x, y, reach = 4) {
  for (const f of ents.fish || []) {
    const dx = wrapDeltaX(x, f.x);
    if (Math.hypot(dx, f.y - y) > reach) continue;
    f.dir = dx < 0 ? -1 : 1;
    f.vy = f.y < y ? -0.6 : 0.6;
    f.scared = 1.2;
    f.turn = 1.2;
  }
}
