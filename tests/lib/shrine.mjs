/** What the shrine room tests share: looking at a room, and playing it through real input. */
import { load, BLOCK, W, Save, GC, input, release } from './arena.mjs';

export const E = await load('js/shrine/engine.js');
export const S = await load('js/shrine/session.js');
export const { SHRINES } = await load('js/shrine/shrines.js');
export const { buildShrine } = await load('js/shrine/rooms.js');
export const { seededRng } = await load('js/render/tiles.js');
const { makePlayer, updatePlayer } = await load('js/player/index.js');
const { bodySolid } = await load('js/world/trees.js');
const { makeInput } = await load('js/input/input.js');

export const DT = 1 / 30;
export const PLANTS = [BLOCK.SHRINE_VINE, BLOCK.ROOT];
export const rel = (room, x, y) => ({ x: room.x0 + x, y: room.y0 + y });

/** The tiles of one room, door and all. */
export const picture = (world, room) => {
  const out = [];
  for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) out.push(W.getTile(world, room.x0 + x, room.y0 + y));
  return out.join(',');
};
/** Is any of his body inside something solid? */
export const inSolid = (world, p) => {
  for (let y = Math.floor(p.y - p.h + 0.02); y <= Math.floor(p.y - 0.02); y++) {
    for (let x = Math.floor(p.x - p.w / 2 + 0.02); x <= Math.floor(p.x + p.w / 2 - 0.02); x++) {
      if (bodySolid(world, x, y)) return true;
    }
  }
  return false;
};
/** Exactly the lit plants stand, each as far as it can go. */
export const standing = (world, engine) => {
  const want = new Map();
  for (const grows of ['vine', 'root']) {
    for (const p of engine.sprouts) {
      if (p.grows !== grows || !E.isOn(engine, p.id)) continue;
      E.plantCells(p).slice(0, engine.grown[p.id]).forEach(c => want.set(c.x + ',' + c.y, grows === 'vine' ? BLOCK.SHRINE_VINE : BLOCK.ROOT));
    }
  }
  const room = engine.room;
  for (let y = room.y0; y < room.y0 + room.h; y++) {
    for (let x = room.x0; x < room.x0 + room.w; x++) {
      const id = W.getTile(world, x, y);
      if (PLANTS.includes(id) !== want.has(x + ',' + y) || (PLANTS.includes(id) && want.get(x + ',' + y) !== id)) return false;
    }
  }
  return engine.sprouts.every(p => (E.isOn(engine, p.id) && p.len ? engine.grown[p.id] > 0 : engine.grown[p.id] === 0));
};
export const settle = (engine, body) => { for (let i = 0; i < 60; i++) E.stepEngine(engine, E.GROW_SECS, body); };
/** Somewhere open in the room. */
export const openSpot = (world, room, rng) => {
  for (;;) {
    const x = room.x0 + 1 + rng() * (room.w - 2);
    const y = room.y0 + 2 + rng() * (room.h - 3);
    const p = { x, y, w: 0.55, h: 1.55, vx: 0, vy: 0 };
    if (!inSolid(world, p)) return p;
  }
};

/** Every spot the eye can be at over these columns, standing or jumping. */
export function seen(world, engine, id, cols, floor) {
  const p = E.sproutById(engine, id);
  let from = null;
  for (let x = cols[0]; x <= cols[1]; x += 0.05) {
    for (let up = 0; up <= 2.3; up += 0.05) {
      const feet = floor - up;
      const body = { x: engine.room.x0 + x, y: engine.room.y0 + feet, w: 0.55, h: 1.55 };
      if (inSolid(world, body)) continue;
      if (E.clearLine(world, { x: body.x, y: body.y - 1.1 }, E.sproutPoint(p), E.plantCells(p))) from = from || [x.toFixed(2), feet.toFixed(2)];
    }
  }
  return from;
}

/** The farthest and highest he can get by running and jumping from anywhere on a floor. */
export function leap(world, room, fromCol, floorRow, dir) {
  const keys = makeInput();
  let far = fromCol;
  let high = floorRow;
  for (let take = 0; take <= 3; take += 0.1) {
    for (const hold of [0.05, 0.3, 2]) {
      const p = makePlayer(room.x0, room.y0);
      p.noFall = true;
      p.x = room.x0 + fromCol + 0.5 - dir * take;
      p.y = room.y0 + floorRow;
      p.onGround = true;
      let landedAt = null;
      for (let t = 0; t < 2.5; t += DT) {
        Object.assign(keys, { right: dir > 0, left: dir < 0, sprint: true, jump: (p.x - room.x0 - fromCol - 0.5) * dir >= -0.05 && (landedAt ??= t) + hold > t });
        updatePlayer(p, world, keys, DT);
        // A pit puts him back at the start, so the jump is over.
        if (room.pits.some(q => q.x === Math.floor(p.x) && q.y === Math.floor(p.y - 0.05))) break;
        // Feet on something at least this high is as far as it counts.
        const row = p.y - room.y0;
        if (row <= floorRow + 0.01) far = dir > 0 ? Math.max(far, p.x - room.x0) : Math.min(far, p.x - room.x0);
        if (p.onGround) high = Math.min(high, row);
      }
    }
  }
  return { far, high };
}

/** A world to leave from. Call once before `enter`. */
export async function outsideWorld() {
  Save.createWorldEntry({ name: 'Shrine', worldSizeId: 'tour', difficultyId: 'normal' });
  await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 7, input });
}

export function enter(mode, i) {
  if (S.inShrine()) S.leaveShrine();
  release();
  Save.setControlMode(mode);
  S.enterShrine('forest', i);
  const s = GC.getSession();
  return s;
}
export const frame = () => GC.gameUpdate(DT);
export function until(s, done, secs, each) {
  for (let t = 0; t < secs; t += DT) {
    each?.();
    frame();
    if (done()) return true;
  }
  return false;
}
export const col = (s) => s.player.x - s.shrine.rooms[s.shrine.room].x0;
export const row = (s) => s.player.y - s.shrine.rooms[s.shrine.room].y0;
export const tapCell = (s, x, y) => {
  const c = rel(s.shrine.rooms[s.shrine.room], x, y);
  input.tapPlace = { tx: c.x, ty: c.y };
};

/** One step of a written solution, the way a person would do it in this mode. */
export function act(s, step, mode) {
  const room = s.shrine.room;
  const through = () => s.shrine.room !== room || !!s.shrine.ending;
  if (step.light || step.dark) {
    const p = E.sproutById(s.shrine.engine, step.light || step.dark);
    input.tapPlace = { tx: p.x, ty: p.y };
    frame();
    const done = until(s, () => s.shrine.engine.lit.includes(p.id) === !!step.light, 0.2);
    until(s, () => false, 1.8);
    return done;
  }
  // A flower that stays awake: its light comes straight back.
  if (step.wake) {
    const p = E.sproutById(s.shrine.engine, step.wake);
    input.tapPlace = { tx: p.x, ty: p.y };
    frame();
    until(s, () => false, 0.5);
    return s.shrine.engine.woke.has(p.id);
  }
  // Lean on the log until it is in column `shove`, from where he cannot follow.
  if (step.shove != null) {
    const b = s.shrine.engine.blocks[0];
    const there = () => b.x - s.shrine.rooms[s.shrine.room].x0 === step.shove;
    const side = Math.sign(step.shove + 0.5 - col(s));
    if (mode === 'kids') tapCell(s, b.x - s.shrine.rooms[s.shrine.room].x0, step.row);
    const done = until(s, there, 8, () => { if (mode !== 'kids') input.stickX = side * 0.8; });
    input.stickX = 0;
    until(s, () => false, 0.5);
    return done;
  }
  if (step.turn) {
    const c = E.crystalById(s.shrine.engine, step.turn);
    const was = () => s.shrine.engine.lit.includes(c.id) + ':' + s.shrine.engine.turn[c.id];
    const before = was();
    input.tapPlace = { tx: c.x, ty: c.y };
    frame();
    const done = was() !== before;
    until(s, () => false, 0.5);
    return done;
  }
  if (step.walk != null) {
    const there = () => through() || (Math.abs(col(s) - step.walk - 0.5) < 0.45 && s.player.onGround);
    if (mode === 'kids') {
      tapCell(s, step.walk, step.row ?? Math.floor(row(s) - 0.5));
      return until(s, there, 8);
    }
    const done = until(s, there, 8, () => { input.stickX = Math.sign(step.walk + 0.5 - col(s)) * 0.8; });
    input.stickX = 0;
    until(s, () => false, 0.2);
    return done;
  }
  // Up a vine to the floor at `top`, ending in column `to`.
  const { vine, top, to } = step.climb;
  const there = () => through() || (Math.abs(row(s) - top) < 0.05 && s.player.onGround && Math.abs(col(s) - to - 0.5) < 0.6);
  if (mode === 'kids') {
    // A child who is not there yet taps again.
    for (let i = 0; i < 3; i++) {
      tapCell(s, to, top - 1);
      if (until(s, there, 6)) return true;
    }
    return false;
  }
  until(s, () => Math.abs(col(s) - vine - 0.5) < 0.15, 6, () => { input.stickX = Math.sign(vine + 0.5 - col(s)) * 0.6; });
  input.stickX = 0;
  until(s, () => row(s) < top - 0.3, 6, () => { input.stickY = -1; });
  const done = until(s, there, 4, () => {
    input.stickY = row(s) > top - 0.2 ? -1 : 0;
    input.stickX = Math.sign(to + 0.5 - col(s)) * 0.6;
  });
  input.stickX = input.stickY = 0;
  return done;
}

export const SOLUTIONS = [
  [{ walk: 5 }, { walk: 8 }, { light: 'vine' }, { climb: { vine: 10, top: 5, to: 12 } }, { walk: 16 }],
  [{ walk: 3 }, { light: 'bridge' }, { dark: 'gate' }, { walk: 18 }],
  [{ walk: 3 }, { light: 'low' }, { light: 'vine' }, { climb: { vine: 15, top: 5, to: 16 } }, { light: 'high' }, { walk: 1 }],
  // Down off the ledge behind the log, then push it all the way onto the plate.
  [{ light: 'bridge' }, { walk: 14, row: 6 }, { walk: 18 }],
  // Into the pool of light on the floor.
  [{ walk: 8 }, { light: 'sun' }, { walk: 18 }],
  // In the crystal, turned once, then the bridge.
  [{ turn: 'crystal' }, { turn: 'crystal' }, { light: 'bridge' }, { walk: 18 }],
  // The log goes onto one root and up; he goes up the other and pushes it home.
  [{ walk: 10, row: 9 }, { light: 'raise-log' }, { walk: 5, row: 9 }, { light: 'raise-me' }, { shove: 12, row: 4 }, { walk: 1 }],
  // Wake what can be seen, ride up, cross, drop the log, turn the crystal.
  [{ wake: 'root-flower' }, { walk: 1, row: 10 }, { light: 'raise-me' }, { wake: 'branch-flower' }, { light: 'bridge' },
    { walk: 13, row: 5 }, { turn: 'crystal' }, { turn: 'crystal' }, { walk: 1, row: 10 }, { walk: 18 }],
];

export const said = (step) => (step.walk != null ? 'walk to ' + step.walk : step.light ? 'light ' + step.light
  : step.dark ? 'darken ' + step.dark : step.wake ? 'wake ' + step.wake : step.shove != null ? 'push the log to ' + step.shove : step.turn ? 'tap ' + step.turn : 'climb to ' + step.climb.to);

/** True when the room is finished by its written steps. */
export function solve(s, i, mode) {
  const start = s.shrine.t;
  for (const step of SOLUTIONS[i]) {
    if (!act(s, step, mode)) {
      console.log(`    stuck at "${said(step)}": column ${col(s).toFixed(2)}, row ${row(s).toFixed(2)}, lit ${s.shrine.engine.lit}`);
      return null;
    }
  }
  release();
  const done = i < SHRINES.forest.rooms.length - 1 ? until(s, () => s.shrine.room === i + 1, 3) : until(s, () => !!s.shrine.ending, 3);
  return done ? s.shrine.t - start : null;
}
