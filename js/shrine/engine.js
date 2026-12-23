/**
 * The puzzle parts. Pure: room data, taps and time become tile changes.
 *
 * A sprout { type: 'sprout', id, x, y, grows: 'vine'|'root', dir, len, lit? }
 * fills `len` cells counting from its own, one every GROW_SECS while lit. The
 * staff part { type: 'staff' } is taken by walking into it.
 */
import { BLOCK } from '../content/blocks.js';
import { getTile, setTile } from '../world/index.js';
import { bodySolid } from '../world/trees.js';

export const GROW_SECS = 0.12;
export const RANGE = 14;
export const LIGHTS = 2;

const STEPS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const PLANT = { vine: BLOCK.SHRINE_VINE, root: BLOCK.ROOT };
const STOPS_LIGHT = new Set([BLOCK.SHRINE_WALL, BLOCK.SHRINE_LEAVES, BLOCK.ROOT, BLOCK.SHRINE_DOOR]);

export function plantCells(p) {
  const [dx, dy] = STEPS[p.dir];
  return Array.from({ length: p.len }, (_, i) => ({ x: p.x + dx * i, y: p.y + dy * i }));
}

/**
 * Where the light has to reach. A bridge's bud stands up out of the lip it
 * grows from, so it can be seen along the floor.
 */
export function sproutPoint(p) {
  const bridge = p.grows === 'root' && (p.dir === 'left' || p.dir === 'right');
  return { x: p.x + 0.5, y: bridge ? p.y - 0.15 : p.y + 0.5 };
}

/**
 * The beam from `from` toward `to`: where it ends, and whether something cut it
 * short. `own` is the cells of the plant aimed at, which never hide it.
 */
export function beam(world, from, to, own = []) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const far = Math.hypot(dx, dy);
  if (far > RANGE) return { x: from.x + dx / far * RANGE, y: from.y + dy / far * RANGE, blocked: true };
  const skip = new Set(own.map(c => c.x + ',' + c.y));
  const stops = (x, y) => STOPS_LIGHT.has(getTile(world, x, y)) && !skip.has(x + ',' + y);
  let x = Math.floor(from.x);
  let y = Math.floor(from.y);
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  // Parts of the whole way: to the next column and row, and between two of them.
  const dX = sx ? 1 / Math.abs(dx) : Infinity;
  const dY = sy ? 1 / Math.abs(dy) : Infinity;
  let tX = sx ? (sx > 0 ? x + 1 - from.x : from.x - x) * dX : Infinity;
  let tY = sy ? (sy > 0 ? y + 1 - from.y : from.y - y) * dY : Infinity;
  for (let t = Math.min(tX, tY); t < 1; t = Math.min(tX, tY)) {
    // Through a corner: light does not squeeze between two solid cells.
    const corner = Math.abs(tX - tY) < 1e-9;
    const pinched = corner && stops(x + sx, y) && stops(x, y + sy);
    if (corner) { x += sx; y += sy; tX += dX; tY += dY; }
    else if (tX < tY) { x += sx; tX += dX; }
    else { y += sy; tY += dY; }
    if (pinched || stops(x, y)) return { x: from.x + dx * t, y: from.y + dy * t, blocked: true };
  }
  return { x: to.x, y: to.y, blocked: false };
}

export const clearLine = (world, from, to, own) => !beam(world, from, to, own).blocked;

export function makeEngine(world, room, tool) {
  const engine = {
    world, room, tool,
    sprouts: room.parts.filter(p => p.type === 'sprout'),
    pedestal: room.parts.find(p => p.type === 'staff') || null,
    staff: false, lit: [], grown: {}, t: 0, open: false, shut: false,
  };
  engine.staff = !engine.pedestal;
  resetRoom(engine);
  return engine;
}

/** The room as it was built. A staff once taken stays taken. */
export function resetRoom(engine) {
  const { sprouts, room, world } = engine;
  engine.lit = sprouts.filter(p => p.lit).map(p => p.id);
  engine.t = 0;
  engine.grown = {};
  for (const p of sprouts) engine.grown[p.id] = 0;
  paint(engine);
  // What is lit from the start is found already grown.
  while (step(engine));
  engine.open = false;
  setDoor(world, room, BLOCK.SHRINE_DOOR);
}

function setDoor(world, room, id) {
  setTile(world, room.exit.x, room.exit.y, id);
  setTile(world, room.exit.x, room.exit.y - 1, id);
}

/** Tiles to match what has grown: vines first, then roots, which pass over them. */
function paint(engine) {
  const { world, sprouts, grown } = engine;
  const cells = sprouts.map(p => plantCells(p));
  for (const list of cells) {
    for (const c of list) {
      const id = getTile(world, c.x, c.y);
      if (id === BLOCK.SHRINE_VINE || id === BLOCK.ROOT) setTile(world, c.x, c.y, BLOCK.AIR);
    }
  }
  for (const grows of ['vine', 'root']) {
    sprouts.forEach((p, i) => {
      if (p.grows !== grows) return;
      for (let n = 0; n < grown[p.id]; n++) {
        const c = cells[i][n];
        setTile(world, c.x, c.y, PLANT[grows]);
      }
    });
  }
}

/** One tile more or less on every plant that wants it. False when all are still. */
function step(engine) {
  const { world, sprouts, grown, lit } = engine;
  let moved = false;
  for (const p of sprouts) {
    const n = grown[p.id];
    if (!lit.includes(p.id)) {
      if (n > 0) { grown[p.id] = n - 1; moved = true; paint(engine); }
      continue;
    }
    if (n >= p.len) continue;
    const c = plantCells(p)[n];
    const id = getTile(world, c.x, c.y);
    if (id !== BLOCK.AIR && !(p.grows === 'root' && id === BLOCK.SHRINE_VINE)) continue;
    grown[p.id] = n + 1;
    moved = true;
    paint(engine);
  }
  return moved;
}

export const sproutById = (engine, id) => engine.sprouts.find(p => p.id === id) || null;

/** The sprout a tap on this tile means: that one, or one right beside it. */
export function sproutAt(engine, tx, ty) {
  let best = null;
  let near = Infinity;
  for (const p of engine.sprouts) {
    if (Math.abs(tx - p.x) > 1 || Math.abs(ty - p.y) > 1) continue;
    const d = Math.hypot(tx - p.x, ty - p.y);
    if (d < near) { near = d; best = p; }
  }
  return best;
}

/**
 * The staff on a sprout. Taking a light back needs no sight, so no plant is
 * ever stranded.
 * @returns {'lit'|'dark'|'blocked'}
 */
export function tapSprout(engine, id, from) {
  const p = sproutById(engine, id);
  if (!p || !engine.staff) return 'blocked';
  const i = engine.lit.indexOf(id);
  if (i >= 0) {
    engine.lit.splice(i, 1);
    return 'dark';
  }
  if (!clearLine(engine.world, from, sproutPoint(p), plantCells(p))) return 'blocked';
  engine.lit.push(id);
  if (engine.lit.length > LIGHTS) engine.lit.shift();
  return 'lit';
}

/** Is any of this box inside something solid? */
function stuck(world, x, y, w, h) {
  for (let ty = Math.floor(y - h + 0.01); ty <= Math.floor(y - 0.01); ty++) {
    for (let tx = Math.floor(x - w / 2 + 0.01); tx <= Math.floor(x + w / 2 - 0.01); tx++) {
      if (bodySolid(world, tx, ty)) return true;
    }
  }
  return false;
}

/** A plant grew into him: the nearest place he fits. Up wins a tie. */
function freeBody(world, body) {
  const { w, h } = body;
  if (!stuck(world, body.x, body.y, w, h)) return;
  const tx = Math.floor(body.x);
  const xs = [body.x];
  const ys = [body.y];
  for (let d = -3; d <= 3; d++) {
    xs.push(tx + d + w / 2 + 0.001, tx + d + 1 - w / 2 - 0.001);
    ys.push(Math.floor(body.y) + d, Math.floor(body.y - h) + d + 1 + h + 0.001);
  }
  let best = null;
  let near = Infinity;
  for (const x of xs) {
    for (const y of ys) {
      // A step up is kinder than a shove sideways.
      const d = Math.abs(x - body.x) + Math.abs(y - body.y) * (y < body.y ? 0.9 : 1);
      if (d < near && !stuck(world, x, y, w, h)) { near = d; best = { x, y }; }
    }
  }
  if (best) Object.assign(body, { x: best.x, y: best.y, vx: 0, vy: 0 });
}

const overCell = (body, c) => body.x + body.w / 2 > c.x && body.x - body.w / 2 < c.x + 1
  && body.y > c.y && body.y - body.h < c.y + 1;

/**
 * Time passing, with `body` (the player) in the room.
 * @returns {{ took?: boolean, opened?: boolean, through?: boolean, end?: boolean }}
 */
export function stepEngine(engine, dt, body) {
  const out = {};
  const { world, room } = engine;
  engine.t += dt;
  while (engine.t >= GROW_SECS) {
    engine.t -= GROW_SECS;
    if (step(engine) && body) freeBody(world, body);
  }
  if (!body) return out;
  if (!engine.staff && overCell(body, engine.pedestal)) {
    engine.staff = true;
    out.took = true;
  }
  const atDoor = Math.abs(body.x - (room.exit.x + 0.5)) < 3 && Math.abs(body.y - (room.exit.y + 1)) < 1.2;
  // The last door stays shut until there is somewhere for it to go.
  if (engine.shut) out.end = atDoor;
  else if (atDoor && !engine.open) {
    engine.open = true;
    setDoor(world, room, BLOCK.AIR);
    out.opened = true;
  }
  if (engine.open && Math.floor(body.x) === room.exit.x && Math.abs(body.y - (room.exit.y + 1)) < 1.2) out.through = true;
  return out;
}
