/**
 * The puzzle parts. Pure: room data, taps and time become tile changes.
 *
 * A sprout { type: 'sprout', id, x, y, grows: 'vine'|'root', dir, len, lit? }
 * fills `len` cells counting from its own, one every GROW_SECS while lit. One
 * that grows a 'flower' fills none. The staff part { type: 'staff' } is taken by
 * walking into it.
 *
 * A block { type: 'block', id, x, y } is a log: pushed, falling, and back where
 * it began from a pit. A button { type: 'button', id, x, y } is down under the
 * log or him. A door { type: 'door', id, x, y } is two high. A crystal
 * { type: 'crystal', id, x, y, dirs, at? } holds a light and sends it on.
 *
 * A lifting root is a sprout with `grows: 'lift'`: `x, y` is its bud, `at` the
 * lowest cell of its column and `len` how many tiles it rises, carrying him and
 * any log on top. A flower with `keeps` stays awake once lit, and costs no
 * light. A chest { type: 'chest', id, x, y } is opened by walking into it.
 *
 * Any part with `opens: doorId` holds that door open while it is active: a
 * button while down, a sprout while lit and grown. A door with `needs: 'all'`
 * wants every one of its openers; `tall: 1` makes it a single cell.
 */
import { BLOCK } from '../content/blocks.js';
import { getTile, setTile } from '../world/index.js';
import { bodySolid } from '../world/trees.js';

export const GROW_SECS = 0.12;
export const RANGE = 14;
export const LIGHTS = 2;
/** Leaning on the log this long moves it one tile. */
export const PUSH_SECS = 0.25;
const FALL_SECS = 0.08;
/** Tiles a second a lifting root rises and sinks. */
export const LIFT_SPEED = 2.5;
export const SLIDE_SECS = 0.16;

const STEPS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const PLANT = { vine: BLOCK.SHRINE_VINE, root: BLOCK.ROOT };
const STOPS_LIGHT = new Set([
  BLOCK.SHRINE_WALL, BLOCK.SHRINE_LEAVES, BLOCK.ROOT, BLOCK.SHRINE_DOOR, BLOCK.SHRINE_LOG, BLOCK.SHRINE_CRYSTAL,
  BLOCK.SHRINE_LIFT,
]);

export function plantCells(p) {
  if (p.grows === 'lift') {
    return Array.from({ length: p.len }, (_, i) => ({ x: p.at.x, y: p.at.y - i }));
  }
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
  const of = (type) => room.parts.filter(p => p.type === type);
  const engine = {
    world, room, tool,
    sprouts: of('sprout'), crystals: of('crystal'), buttons: of('button'),
    pedestal: of('staff')[0] || null,
    blocks: of('block').map(p => ({ id: p.id, home: { x: p.x, y: p.y }, x: p.x, y: p.y })),
    doors: of('door').map(p => ({ id: p.id, x: p.x, y: p.y, open: false, needs: p.needs, tall: p.tall || 2 })),
    lifts: of('sprout').filter(p => p.grows === 'lift'), chest: of('chest')[0] || null, found: false,
    staff: false, lit: [], fed: new Set(), woke: new Set(), turn: {}, rays: [], grown: {}, high: {}, moving: new Set(),
    t: 0, pushT: 0, open: false, shut: false,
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
  engine.pushT = 0;
  engine.grown = {};
  engine.woke = new Set();
  engine.high = {};
  engine.moving = new Set();
  for (const p of sprouts) engine.grown[p.id] = 0;
  for (const p of engine.lifts) {
    engine.high[p.id] = 0;
    for (const c of plantCells(p)) if (getTile(world, c.x, c.y) === BLOCK.SHRINE_LIFT) setTile(world, c.x, c.y, BLOCK.AIR);
  }
  for (const c of engine.crystals) {
    engine.turn[c.id] = c.at || 0;
    setTile(world, c.x, c.y, BLOCK.SHRINE_CRYSTAL);
  }
  // Every log is lifted before any is put down.
  for (const b of engine.blocks) if (getTile(world, b.x, b.y) === BLOCK.SHRINE_LOG) setTile(world, b.x, b.y, BLOCK.AIR);
  for (const d of engine.doors) shutDoor(world, d);
  paint(engine);
  for (const b of engine.blocks) putBlock(engine, b, b.home.x, b.home.y, false);
  // What is lit from the start is found already grown.
  while (step(engine));
  holdDoors(engine, null);
  engine.open = false;
  setDoor(world, room, BLOCK.SHRINE_DOOR);
}

function setDoor(world, room, id) {
  setTile(world, room.exit.x, room.exit.y, id);
  setTile(world, room.exit.x, room.exit.y - 1, id);
}

export const doorCells = (d) => Array.from({ length: d.tall }, (_, i) => ({ x: d.x, y: d.y - i }));

function shutDoor(world, d) {
  d.open = false;
  for (const c of doorCells(d)) setTile(world, c.x, c.y, BLOCK.SHRINE_DOOR);
}

/** Lit by the staff, by a crystal that holds a light, or awake for good. */
export const isOn = (engine, id) => engine.lit.includes(id) || engine.fed.has(id) || engine.woke.has(id);

export const crystalDir = (engine, c) => c.dirs[engine.turn[c.id]];

/**
 * Where a lit crystal's light goes: along its direction to the first sprout, or
 * to what stops it. The sprout's own plant never hides it.
 * @returns {{ from: object, to: object, sprout: object|null }}
 */
export function ray(engine, c) {
  const [dx, dy] = STEPS[crystalDir(engine, c)];
  const along = (p) => {
    const at = sproutPoint(p);
    const n = (Math.floor(at.x) - c.x) * dx + (Math.floor(at.y) - c.y) * dy;
    return n > 0 && n <= RANGE && Math.floor(at.x) === c.x + dx * n && Math.floor(at.y) === c.y + dy * n ? n : 0;
  };
  let aim = null;
  let far = RANGE;
  for (const p of engine.sprouts) {
    const n = along(p);
    if (n && n <= far) { aim = p; far = n; }
  }
  const own = aim ? plantCells(aim) : [];
  const from = { x: c.x + 0.5, y: c.y + 0.5 };
  for (let n = 1; n <= far; n++) {
    const x = c.x + dx * n;
    const y = c.y + dy * n;
    if (!STOPS_LIGHT.has(getTile(engine.world, x, y)) || own.some(q => q.x === x && q.y === y)) continue;
    return { from, to: { x: from.x + dx * (n - 0.5), y: from.y + dy * (n - 0.5) }, sprout: null };
  }
  return { from, to: aim ? sproutPoint(aim) : { x: from.x + dx * far, y: from.y + dy * far }, sprout: aim };
}

/** What the crystals light now. */
function feed(engine) {
  engine.rays = engine.crystals.filter(c => engine.lit.includes(c.id)).map(c => ray(engine, c));
  engine.fed = new Set(engine.rays.filter(r => r.sprout).map(r => r.sprout.id));
  for (const id of engine.fed) if (sproutById(engine, id).keeps) engine.woke.add(id);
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
  const { world, sprouts, grown } = engine;
  let moved = false;
  feed(engine);
  for (const p of sprouts) {
    // A lifting root moves with the frames, not by the tile: see moveLifts.
    if (p.grows === 'lift') continue;
    const n = grown[p.id];
    if (!isOn(engine, p.id)) {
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

export const crystalById = (engine, id) => engine.crystals.find(c => c.id === id) || null;

/** How far beside a part that is not lit a tap still means it, in tiles. */
export const TAP_REACH = 1.4;

/**
 * The sprout or crystal a tap at this place means: the nearest, in its own cell
 * or one beside it. One that is not lit is reached from farther off when `sees`
 * says so. A tap on a log is never one.
 */
export function targetAt(engine, x, y, sees = () => false) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (engine.blocks.some(b => b.x === tx && b.y === ty)) return null;
  let best = null;
  let near = Infinity;
  for (const p of [...engine.sprouts, ...engine.crystals]) {
    // What is awake for good takes no more taps.
    if (engine.woke.has(p.id)) continue;
    if (Math.abs(tx - p.x) > 1 || Math.abs(ty - p.y) > 1) {
      const gap = Math.hypot(Math.max(p.x - x, 0, x - p.x - 1), Math.max(p.y - y, 0, y - p.y - 1));
      if (gap > TAP_REACH || engine.lit.includes(p.id) || !sees(p)) continue;
    }
    const d = Math.hypot(x - p.x - 0.5, y - p.y - 0.5);
    if (d < near) { near = d; best = p; }
  }
  return best;
}

/** A third light takes back the oldest. */
function take(engine, id) {
  engine.lit.push(id);
  if (engine.lit.length > LIGHTS) engine.lit.shift();
}

const drop = (engine, id) => engine.lit.splice(engine.lit.indexOf(id), 1);

/**
 * The staff on a sprout. Taking a light back needs no sight, so no plant is
 * ever stranded.
 * @returns {'lit'|'woke'|'dark'|'blocked'}
 */
export function tapSprout(engine, id, from) {
  const p = sproutById(engine, id);
  if (!p || !engine.staff) return 'blocked';
  if (engine.woke.has(id)) return 'woke';
  if (engine.lit.includes(id)) {
    drop(engine, id);
    feed(engine);
    return 'dark';
  }
  if (!clearLine(engine.world, from, sproutPoint(p), plantCells(p))) return 'blocked';
  // Its light comes straight back to the staff.
  if (p.keeps) {
    engine.woke.add(id);
    return 'woke';
  }
  take(engine, id);
  feed(engine);
  return 'lit';
}

/**
 * The staff on a crystal. The first tap puts a light in it, which needs sight.
 * Each tap after turns it, and past its last direction the light comes back.
 * @returns {'lit'|'turned'|'dark'|'blocked'}
 */
export function tapCrystal(engine, id, from) {
  const c = crystalById(engine, id);
  if (!c || !engine.staff) return 'blocked';
  let did = 'turned';
  if (!engine.lit.includes(id)) {
    if (!clearLine(engine.world, from, { x: c.x + 0.5, y: c.y + 0.5 }, [c])) return 'blocked';
    take(engine, id);
    did = 'lit';
  } else {
    engine.turn[id] = (engine.turn[id] + 1) % c.dirs.length;
    if (engine.turn[id] === (c.at || 0)) {
      drop(engine, id);
      did = 'dark';
    }
  }
  feed(engine);
  return did;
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

// ─── The log ────────────────────────────────────────────────────────────────

function putBlock(engine, b, x, y, slide) {
  const { world } = engine;
  if (getTile(world, b.x, b.y) === BLOCK.SHRINE_LOG) setTile(world, b.x, b.y, BLOCK.AIR);
  b.from = slide ? { x: b.x, y: b.y } : { x, y };
  b.slid = slide ? 0 : 1;
  b.wait = 0;
  Object.assign(b, { x, y });
  setTile(world, x, y, BLOCK.SHRINE_LOG);
}

/** May a log go into this cell? Never into him, a wall, a plant or a doorway out. */
function free(engine, x, y, body) {
  const { exit } = engine.room;
  if (getTile(engine.world, x, y) !== BLOCK.AIR) return false;
  if (x === exit.x && (y === exit.y || y === exit.y - 1)) return false;
  return !(body && overCell(body, { x, y }));
}

const resting = (engine, b) => getTile(engine.world, b.x, b.y + 1) !== BLOCK.AIR;

/** The log he would push walking `ix`, `reach` past his side, if it can move. */
export function pushable(engine, body, ix, reach = 0.06) {
  if (!ix || !body.onGround) return null;
  const x = Math.floor(body.x + ix * (body.w / 2 + reach));
  const y = Math.floor(body.y - 0.05);
  const b = engine.blocks.find(q => q.x === x && q.y === y);
  return b && resting(engine, b) && !onMovingLift(engine, b) && free(engine, x + ix, y, body) ? b : null;
}

function moveBlocks(engine, dt, body, ix) {
  const { room } = engine;
  for (const b of engine.blocks) b.slid = Math.min(1, b.slid + dt / SLIDE_SECS);
  const leant = body ? pushable(engine, body, ix) : null;
  if (leant && leant.slid >= 1) {
    engine.pushT += dt;
    if (engine.pushT >= PUSH_SECS) {
      engine.pushT = 0;
      putBlock(engine, leant, leant.x + ix, leant.y, true);
    }
  } else engine.pushT = 0;
  for (const b of engine.blocks) {
    if (b.slid < 1) continue;
    if (room.pits.some(p => p.x === b.x && p.y === b.y)) {
      if (free(engine, b.home.x, b.home.y, body)) putBlock(engine, b, b.home.x, b.home.y, false);
    } else if (!resting(engine, b)) {
      b.wait += dt;
      if (b.wait >= FALL_SECS && free(engine, b.x, b.y + 1, body)) putBlock(engine, b, b.x, b.y + 1, true);
    } else b.wait = 0;
  }
}

// ─── The lifting root ───────────────────────────────────────────────────────

const onMovingLift = (engine, b) => engine.lifts.some(p => engine.moving.has(p.id)
  && b.x === p.at.x && b.y === p.at.y - engine.grown[p.id]);

/** Does his box reach over this column? */
const across = (body, x) => body.x + body.w / 2 > x && body.x - body.w / 2 < x + 1;

/** The logs standing on the lift at height `n`, the ones on top of others first. */
function cargo(engine, p, n) {
  const out = [];
  for (let y = p.at.y - n; ; y--) {
    const b = engine.blocks.find(q => q.x === p.at.x && q.y === y);
    if (!b) return out;
    out.unshift(b);
  }
}

/** Is he standing on the lift, or on a log that is? */
function aboard(p, n, logs, body) {
  if (!body) return false;
  if (across(body, p.at.x) && Math.abs(body.y - (p.at.y + 1 - n)) < 0.08) return true;
  return logs.some(b => across(body, b.x) && Math.abs(body.y - b.y) < 0.08);
}

/** Logs and tiles for a lift going from height `n` to `to`, one apart. */
function shift(engine, p, logs, n, to) {
  const { world } = engine;
  for (const b of logs) setTile(world, b.x, b.y, BLOCK.AIR);
  if (to > n) setTile(world, p.at.x, p.at.y - n, BLOCK.SHRINE_LIFT);
  else setTile(world, p.at.x, p.at.y - to, BLOCK.AIR);
  for (const b of logs) {
    b.y -= to - n;
    Object.assign(b, { from: { x: b.x, y: b.y }, slid: 1, wait: 0 });
    setTile(world, b.x, b.y, BLOCK.SHRINE_LOG);
  }
}

/**
 * One tile up, with him and the logs on it. False, and nothing changed, when
 * something solid is overhead.
 */
function raise(engine, p, body) {
  const { world, room } = engine;
  const n = engine.grown[p.id];
  const logs = cargo(engine, p, n);
  const top = p.at.y - n - logs.length;
  const { exit } = room;
  if (top < room.y0 || getTile(world, p.at.x, top) !== BLOCK.AIR
    || (p.at.x === exit.x && (top === exit.y || top === exit.y - 1))) return false;
  // In the air over it counts too: he is picked up, never passed through.
  const rides = aboard(p, n, logs, body)
    || (!!body && across(body, p.at.x) && body.y > p.at.y - n && body.y - body.h < p.at.y + 1 - n);
  if (!rides && body && logs.length && overCell(body, { x: p.at.x, y: top })) return false;
  shift(engine, p, logs, n, n + 1);
  if (rides) {
    // Onto the new top, or one up with the log under his feet.
    const onLog = logs.length && body.y < p.at.y - n + 0.5;
    const y = onLog ? body.y - 1 : p.at.y - n;
    if (stuck(world, body.x, y, body.w, body.h)) {
      shift(engine, p, logs, n + 1, n);
      return false;
    }
    Object.assign(body, { y, vy: 0, onGround: true });
  }
  engine.grown[p.id] = n + 1;
  return true;
}

/** One tile down. What was on it goes with it, unless something else holds it. */
function lower(engine, p, body) {
  const { world } = engine;
  const n = engine.grown[p.id];
  const logs = cargo(engine, p, n);
  const rides = aboard(p, n, logs, body);
  // A log with him under it stays where it is, and falls when he has gone.
  const lowest = logs.at(-1);
  const takes = lowest && !(body && !rides && overCell(body, { x: p.at.x, y: p.at.y - n + 1 })) ? logs : [];
  shift(engine, p, takes, n, n - 1);
  engine.grown[p.id] = n - 1;
  if (!rides) return;
  const y = body.y + 1;
  if (!stuck(world, body.x, y, body.w, body.h)) Object.assign(body, { y, vy: 0, onGround: true });
}

/** Up while lit, down again when not: gently, and never through anything. */
function moveLifts(engine, dt, body) {
  engine.moving.clear();
  for (const p of engine.lifts) {
    const was = engine.high[p.id];
    const want = isOn(engine, p.id) ? p.len : 0;
    let h = was < want ? Math.min(want, was + LIFT_SPEED * dt) : Math.max(want, was - LIFT_SPEED * dt);
    // The tiles are always at the height above: he is drawn coming up to them.
    const n = engine.grown[p.id];
    if (h > was && h > n + 1e-9) {
      h = raise(engine, p, body) ? Math.min(h, n + 1) : n;
    } else if (h < was && h <= n - 1 + 1e-9) lower(engine, p, body);
    engine.high[p.id] = h;
    if (h !== was) engine.moving.add(p.id);
  }
}

/** The logs on a lifting root now. */
export const riding = (engine, p) => cargo(engine, p, engine.grown[p.id]);

/** How far below its tiles the lift under these feet is still drawn; null off one. */
export function liftOf(engine, body) {
  for (const p of engine.lifts) {
    const n = engine.grown[p.id];
    if (aboard(p, n, cargo(engine, p, n), body)) return n - engine.high[p.id];
  }
  return null;
}

// ─── Buttons and doors ──────────────────────────────────────────────────────

/** Is the log or he on this button? */
export function pressed(engine, p, body) {
  if (engine.blocks.some(b => b.x === p.x && b.y === p.y)) return true;
  return !!body && body.x + body.w / 2 > p.x + 0.15 && body.x - body.w / 2 < p.x + 0.85
    && body.y > p.y + 0.6 && body.y < p.y + 1.05;
}

const ACTIVE = {
  button: pressed,
  sprout: (engine, p) => isOn(engine, p.id) && engine.grown[p.id] >= p.len,
};

/** Doors open while anything holds them, and shut only when the doorway is empty. */
function holdDoors(engine, body) {
  const { world, room } = engine;
  let changed = false;
  for (const d of engine.doors) {
    const openers = room.parts.filter(p => p.opens === d.id);
    const active = (p) => !!ACTIVE[p.type]?.(engine, p, body);
    const held = openers.length > 0 && (d.needs === 'all' ? openers.every(active) : openers.some(active));
    if (held === d.open) continue;
    const cells = doorCells(d);
    if (held) {
      d.open = true;
      for (const c of cells) setTile(world, c.x, c.y, BLOCK.AIR);
    } else if (cells.every(c => getTile(world, c.x, c.y) === BLOCK.AIR && !(body && overCell(body, c)))) {
      shutDoor(world, d);
    } else continue;
    changed = true;
  }
  return changed;
}

/**
 * Time passing, with `body` (the player) in the room, walking `ix` (-1, 0, 1).
 * @returns {{ took?: boolean, chest?: string, opened?: boolean, through?: boolean, end?: boolean, door?: boolean }}
 */
export function stepEngine(engine, dt, body, ix = 0) {
  const out = {};
  const { world, room } = engine;
  engine.t += dt;
  while (engine.t >= GROW_SECS) {
    engine.t -= GROW_SECS;
    if (step(engine) && body) freeBody(world, body);
  }
  moveLifts(engine, dt, body);
  moveBlocks(engine, dt, body, ix);
  feed(engine);
  if (holdDoors(engine, body)) out.door = true;
  if (!body) return out;
  if (!engine.staff && engine.pedestal && overCell(body, engine.pedestal)) {
    engine.staff = true;
    out.took = true;
  }
  if (engine.chest && !engine.found && overCell(body, engine.chest)) {
    engine.found = true;
    out.chest = engine.chest.id;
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
