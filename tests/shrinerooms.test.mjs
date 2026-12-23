/** The Sun Staff and Forest rooms 1-3: the rules, and each room played through real input. */
import { load, ok, section, finish, BLOCK, W, Save, GC, input, release } from './lib/arena.mjs';

const E = await load('js/shrine/engine.js');
const S = await load('js/shrine/session.js');
const { SHRINES } = await load('js/shrine/shrines.js');
const { buildShrine } = await load('js/shrine/rooms.js');
const { seededRng } = await load('js/render/tiles.js');
const { makePlayer, updatePlayer } = await load('js/player/index.js');
const { bodySolid } = await load('js/world/trees.js');
const { makeInput } = await load('js/input/input.js');

const ROOMS = SHRINES.forest.rooms.length;
const DT = 1 / 30;
const PLANTS = [BLOCK.SHRINE_VINE, BLOCK.ROOT];
const rel = (room, x, y) => ({ x: room.x0 + x, y: room.y0 + y });

/** The tiles of one room, door and all. */
const picture = (world, room) => {
  const out = [];
  for (let y = 0; y < room.h; y++) for (let x = 0; x < room.w; x++) out.push(W.getTile(world, room.x0 + x, room.y0 + y));
  return out.join(',');
};
/** Is any of his body inside something solid? */
const inSolid = (world, p) => {
  for (let y = Math.floor(p.y - p.h + 0.02); y <= Math.floor(p.y - 0.02); y++) {
    for (let x = Math.floor(p.x - p.w / 2 + 0.02); x <= Math.floor(p.x + p.w / 2 - 0.02); x++) {
      if (bodySolid(world, x, y)) return true;
    }
  }
  return false;
};
/** Exactly the lit plants stand, each as far as it can go. */
const standing = (world, engine) => {
  const want = new Map();
  for (const grows of ['vine', 'root']) {
    for (const p of engine.sprouts) {
      if (p.grows !== grows || !engine.lit.includes(p.id)) continue;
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
  return engine.sprouts.every(p => (engine.lit.includes(p.id) ? engine.grown[p.id] > 0 : engine.grown[p.id] === 0));
};
const settle = (engine, body) => { for (let i = 0; i < 60; i++) E.stepEngine(engine, E.GROW_SECS, body); };
/** Somewhere open in the room. */
const openSpot = (world, room, rng) => {
  for (;;) {
    const x = room.x0 + 1 + rng() * (room.w - 2);
    const y = room.y0 + 2 + rng() * (room.h - 3);
    const p = { x, y, w: 0.55, h: 1.55, vx: 0, vy: 0 };
    if (!inSolid(world, p)) return p;
  }
};

await section('The rooms are what they say', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  ok(rooms.map(r => r.name).join('|') === 'First Light|The Gap|Only Two', 'three rooms, in order');
  ok(rooms.every(r => r.solved.every(id => r.parts.some(p => p.id === id))), 'each names its solved lights');
  const [a, b, c] = rooms;
  ok(a.pedestal !== null && a.parts.some(p => p.type === 'staff') && !b.parts.some(p => p.type === 'staff'), 'the staff is found in room 1');
  const gap = (r) => new Set(r.pits.map(p => p.x)).size;
  ok(gap(b) >= 9 && gap(c) >= 9, `pits ${gap(b)} and ${gap(c)} wide`);
  const eb = E.makeEngine(world, b, 'sun');
  ok(eb.staff && eb.lit.join() === 'gate' && eb.grown.gate === 2, 'room 2 starts with its gate shut');
});

await section('Lights and plants, through random play', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  for (const room of rooms) {
    const fresh = [];
    let bad = { three: 0, oldest: 0, stand: 0, reset: 0, solid: 0, changed: 0 };
    let lit = 0;
    let third = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const rng = seededRng(seed * 101 + room.x0);
      const engine = E.makeEngine(world, room, 'sun');
      engine.staff = true;
      const own = picture(world, room);
      fresh.push(own);
      let body = openSpot(world, room, rng);
      for (let i = 0; i < 150; i++) {
        const r = rng();
        if (r < 0.4 && engine.sprouts.length) {
          const p = engine.sprouts[Math.floor(rng() * engine.sprouts.length)];
          const before = [...engine.lit];
          const tiles = picture(world, room);
          // Half from anywhere, half from right beside it.
          const to = E.sproutPoint(p);
          const from = rng() < 0.5 ? { x: body.x, y: body.y - 1.1 } : { x: to.x, y: to.y - 0.4 };
          const did = E.tapSprout(engine, p.id, from);
          if (did === 'lit') lit++;
          if (did === 'blocked' && (engine.lit.join() !== before.join() || picture(world, room) !== tiles)) bad.changed++;
          if (did === 'lit' && before.length === 2) {
            third++;
            if (engine.lit.join() !== [before[1], p.id].join()) bad.oldest++;
          }
        } else if (r < 0.44) {
          // Reset always stands him at the start again, clear of a shut door.
          E.resetRoom(engine);
          body = openSpot(world, room, rng);
        }
        else if (r < 0.5) body = openSpot(world, room, rng);
        else {
          E.stepEngine(engine, rng() * 0.3, body);
          // A plant may not leave him inside it.
          if (inSolid(world, body)) bad.solid++;
        }
        if (engine.lit.length > E.LIGHTS) bad.three++;
      }
      settle(engine, body);
      if (!standing(world, engine)) bad.stand++;
      E.resetRoom(engine);
      if (picture(world, room) !== own) bad.reset++;
    }
    ok(new Set(fresh).size === 1, `${room.id}: every new engine finds the same room`);
    ok(!bad.three && !bad.oldest && (room.parts.filter(p => p.type === 'sprout').length < 3 || third > 20),
      `${room.id}: never more than two lit, a third darkens the oldest (${lit} lights, ${third} thirds)`);
    ok(!bad.stand, `${room.id}: when growth settles exactly the lit plants stand`);
    ok(!bad.reset, `${room.id}: Reset gives back the room's own tiles`);
    ok(!bad.solid, `${room.id}: he is never left inside something solid`);
    ok(!bad.changed, `${room.id}: a blocked tap changes nothing`);
  }
});

await section('Walls, leaves and roots stop the light', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  const room = rooms[0];
  const at = rel(room, 3.5, 8.5);
  const to = rel(room, 8.5, 8.5);
  const mid = rel(room, 6, 8);
  ok(E.clearLine(world, at, to), 'open air lets it by');
  for (const [name, id] of [['a wall', BLOCK.SHRINE_WALL], ['leaves', BLOCK.SHRINE_LEAVES], ['a root', BLOCK.ROOT], ['a door', BLOCK.SHRINE_DOOR]]) {
    W.setTile(world, mid.x, mid.y, id);
    ok(!E.clearLine(world, at, to), name + ' stops it');
    ok(E.clearLine(world, at, to, [mid]), 'but never the plant aimed at');
    W.setTile(world, mid.x, mid.y, BLOCK.AIR);
  }
  W.setTile(world, mid.x, mid.y, BLOCK.SHRINE_VINE);
  ok(E.clearLine(world, at, to), 'a vine does not');
  W.setTile(world, mid.x, mid.y, BLOCK.AIR);
  ok(!E.clearLine(world, at, { x: at.x + 14.5, y: at.y }), 'nor does it reach past 14 tiles');

  // The sprout up on the cliff's far side of a wall.
  const engine = E.makeEngine(world, room, 'sun');
  engine.staff = true;
  const before = picture(world, room);
  const did = E.tapSprout(engine, 'vine', rel(room, 13.5, 3.9));
  ok(did === 'blocked' && !engine.lit.length && picture(world, room) === before, 'through the cliff: blocked, nothing changes');
  ok(E.tapSprout(engine, 'vine', rel(room, 8.5, 9.9)) === 'lit' && engine.lit.join() === 'vine', 'from the floor: lit');
  ok(E.tapSprout(engine, 'vine', rel(room, 13.5, 3.9)) === 'dark' && !engine.lit.length, 'and taken back from anywhere');
});

/** Every spot the eye can be at over these columns, standing or jumping. */
function seen(world, engine, id, cols, floor) {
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

await section('Room 3: the high sprout is seen only from the island', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  const engine = E.makeEngine(world, rooms[2], 'sun');
  engine.staff = true;
  const left = seen(world, engine, 'high', [1.3, 4.9], 12);
  ok(!left, 'not from the start floor ' + (left || ''));
  E.tapSprout(engine, 'low', rel(rooms[2], 4.5, 10.9));
  settle(engine);
  const over = seen(world, engine, 'high', [4.9, 13.9], 12);
  ok(!over, 'not from the low bridge, even jumping ' + (over || ''));
  ok(!!seen(world, engine, 'high', [16.3, 16.7], 5), 'from the top of the island it is');
  const room = rooms[2];
  ok(E.clearLine(world, rel(room, 3.5, 10.9), E.sproutPoint(E.sproutById(engine, 'vine'))), 'the vine sprout shows from the start');
});

/** The farthest and highest he can get by running and jumping from anywhere on a floor. */
function leap(world, room, fromCol, floorRow, dir) {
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
        // Feet on something at least this high is as far as it counts.
        const row = p.y - room.y0;
        if (row <= floorRow + 0.01) far = dir > 0 ? Math.max(far, p.x - room.x0) : Math.min(far, p.x - room.x0);
        if (p.onGround) high = Math.min(high, row);
      }
    }
  }
  return { far, high };
}

await section('No pit can be jumped, and no ledge climbed by jumping', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  // Room 1: from the floor up to the cliff top at row 5.
  let got = leap(world, rooms[0], 6, 11, 1);
  ok(got.high >= 11 - 2.2, `room 1: he gets ${(11 - got.high).toFixed(1)} up, the cliff is 6`);
  for (const [i, from, floor, land] of [[1, 4, 8, 14], [2, 4, 12, 14]]) {
    E.makeEngine(world, rooms[i], 'sun');
    got = leap(world, rooms[i], from, floor, 1);
    ok(got.far < land - 1, `room ${i + 1}: a running jump reaches column ${got.far.toFixed(1)}, the far side is ${land}`);
  }
  // Room 3: the door's ledge from below, and from the cliff top across.
  got = leap(world, rooms[2], 2, 12, 1);
  ok(got.high >= 12 - 2.2, `room 3: from the floor he gets ${(12 - got.high).toFixed(1)} up, the ledge is 7`);
  got = leap(world, rooms[2], 16, 5, -1);
  ok(got.far > 8, `room 3: from the island top only to column ${got.far.toFixed(1)}, the ledge ends at 4`);
});

// ── Played through real input ───────────────────────────────────────────────

Save.createWorldEntry({ name: 'Shrine', worldSizeId: 'tour', difficultyId: 'normal' });
await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 7, input });

function enter(mode, i) {
  if (S.inShrine()) S.leaveShrine();
  release();
  Save.setControlMode(mode);
  S.enterShrine('forest', i);
  const s = GC.getSession();
  return s;
}
const frame = () => GC.gameUpdate(DT);
function until(s, done, secs, each) {
  for (let t = 0; t < secs; t += DT) {
    each?.();
    frame();
    if (done()) return true;
  }
  return false;
}
const col = (s) => s.player.x - s.shrine.rooms[s.shrine.room].x0;
const row = (s) => s.player.y - s.shrine.rooms[s.shrine.room].y0;
const tapCell = (s, x, y) => {
  const c = rel(s.shrine.rooms[s.shrine.room], x, y);
  input.tapPlace = { tx: c.x, ty: c.y };
};

/** One step of a written solution, the way a person would do it in this mode. */
function act(s, step, mode) {
  const room = s.shrine.room;
  const through = () => s.shrine.room !== room || s.shrine.atEnd;
  if (step.light || step.dark) {
    const p = E.sproutById(s.shrine.engine, step.light || step.dark);
    input.tapPlace = { tx: p.x, ty: p.y };
    frame();
    const done = until(s, () => s.shrine.engine.lit.includes(p.id) === !!step.light, 0.2);
    until(s, () => false, 1.8);
    return done;
  }
  if (step.walk != null) {
    const there = () => through() || (Math.abs(col(s) - step.walk - 0.5) < 0.45 && s.player.onGround);
    if (mode === 'kids') {
      tapCell(s, step.walk, Math.floor(row(s) - 0.5));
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

const SOLUTIONS = [
  [{ walk: 5 }, { walk: 8 }, { light: 'vine' }, { climb: { vine: 10, top: 5, to: 12 } }, { walk: 16 }],
  [{ walk: 3 }, { light: 'bridge' }, { dark: 'gate' }, { walk: 18 }],
  [{ walk: 3 }, { light: 'low' }, { light: 'vine' }, { climb: { vine: 15, top: 5, to: 16 } }, { light: 'high' }, { walk: 2 }],
];
const said = (step) => (step.walk != null ? 'walk to ' + step.walk : step.light ? 'light ' + step.light
  : step.dark ? 'darken ' + step.dark : 'climb to ' + step.climb.to);

/** True when the room is finished by its written steps. */
function solve(s, i, mode) {
  const start = s.shrine.t;
  for (const step of SOLUTIONS[i]) {
    if (!act(s, step, mode)) {
      console.log(`    stuck at "${said(step)}": column ${col(s).toFixed(2)}, row ${row(s).toFixed(2)}, lit ${s.shrine.engine.lit}`);
      return null;
    }
  }
  release();
  const done = i < ROOMS - 1 ? until(s, () => s.shrine.room === i + 1, 3) : until(s, () => s.shrine.atEnd, 2);
  return done ? s.shrine.t - start : null;
}

for (const mode of ['kids', 'classic']) {
  await section(`Each room is solved (${mode})`, () => {
    for (let i = 0; i < ROOMS; i++) {
      const s = enter(mode, i);
      const took = solve(s, i, mode);
      ok(took != null, `room ${i + 1}: ${SOLUTIONS[i].map(said).join(', ')} (${took?.toFixed(1)} s)`);
    }
  });
  await section(`All three, one after another (${mode})`, () => {
    const s = enter(mode, 0);
    const done = SOLUTIONS.every((_, i) => solve(s, i, mode) != null);
    ok(done && s.shrine.room === 2 && s.shrine.atEnd && !s.shrine.engine.open, 'to the last door, which stays shut');
    S.leaveShrine();
  });
}

await section('Without the staff no room is passed, and he is never in a wall', () => {
  for (const mode of ['kids', 'classic']) {
    for (let i = 0; i < ROOMS; i++) {
      let passed = 0;
      let buried = 0;
      let reach = 99;
      for (let seed = 1; seed <= 8; seed++) {
        const rng = seededRng(seed * 7 + i);
        const s = enter(mode, i);
        const { engine } = s.shrine;
        // Never taken: its stand is put out of the way.
        engine.staff = false;
        engine.pedestal = { x: -9, y: -9 };
        const room = s.shrine.rooms[i];
        let hold = 0;
        for (let t = 0; t < 60; t += DT) {
          if ((hold -= DT) <= 0) {
            hold = 0.15 + rng() * 1.2;
            release();
            if (mode === 'kids' && rng() < 0.6) tapCell(s, Math.floor(rng() * room.w), Math.floor(rng() * room.h));
            else {
              input.stickX = [-1, -0.6, 0, 0.6, 1][Math.floor(rng() * 5)];
              input.stickY = rng() < 0.2 ? -1 : 0;
              input._touchJump = rng() < 0.6;
            }
          }
          if (input._touchJump) input.jumpPressed = rng() < 0.3;
          frame();
          if (s.shrine.room !== i || s.shrine.engine.open || s.shrine.atEnd) { passed++; break; }
          if (inSolid(s.world, s.player)) buried++;
          reach = Math.min(reach, Math.hypot(s.player.x - room.exit.x - 0.5, s.player.y - room.exit.y - 1));
        }
        input._touchJump = false;
        release();
      }
      ok(!passed && !buried, `${mode} room ${i + 1}: 8 minutes of running and jumping, nearest the door ${reach.toFixed(1)} tiles`);
    }
  }
});

await section('After any mess, Reset makes the written solution work again', () => {
  for (const mode of ['kids', 'classic']) {
    for (let i = 0; i < ROOMS; i++) {
      const good = [];
      for (let seed = 1; seed <= 4; seed++) {
        const rng = seededRng(seed * 13 + i);
        const s = enter(mode, i);
        const room = s.shrine.rooms[i];
        const own = picture(s.world, room);
        for (let n = 0; n < 60 && s.shrine.room === i; n++) {
          release();
          const sprouts = s.shrine.engine.sprouts;
          const p = sprouts[Math.floor(rng() * sprouts.length)];
          if (rng() < 0.35) input.tapPlace = { tx: p.x, ty: p.y };
          else if (mode === 'kids') tapCell(s, Math.floor(rng() * room.w), Math.floor(rng() * room.h));
          else Object.assign(input, { stickX: rng() * 2 - 1, stickY: rng() < 0.3 ? -1 : 0, _touchJump: rng() < 0.3 });
          until(s, () => s.shrine.room !== i, 0.1 + rng());
        }
        input._touchJump = false;
        release();
        if (s.shrine.room !== i) s.shrine.goto(i);
        s.shrine.reset();
        // A staff already in hand is not put back.
        good.push(picture(s.world, room) === own && solve(s, i, mode) != null);
      }
      ok(good.every(Boolean), `${mode} room ${i + 1}: ${good.join(' ')}`);
    }
  }
});

// ── Review focus 2: a plant going from under him, or growing into him ────────

await section('Review focus 2: a bridge taken away, a plant growing into him', () => {
  for (const mode of ['kids', 'classic']) {
    let s = enter(mode, 1);
    const room = s.shrine.rooms[1];
    const hp = s.player.hp;
    act(s, { light: 'bridge' }, mode);
    ok(act(s, { walk: 9 }, mode) && Math.abs(row(s) - 8) < 0.05, `${mode}: out on the bridge`);
    input.tapPlace = { tx: room.x0 + 5, ty: room.y0 + 8 };
    const fell = until(s, () => col(s) < 2, 4);
    ok(fell && s.player.hp === hp && s.shrine.engine.lit.join() === 'gate' && s.shrine.engine.grown.gate === 2,
      `${mode}: it shrinks, he falls, and the room starts again with no harm`);

    // Standing in the gateway as the gate is lit again.
    for (const at of [15.2, 15.5, 15.8]) {
      s = enter(mode, 1);
      act(s, { dark: 'gate' }, mode);
      Object.assign(s.player, rel(s.shrine.rooms[1], at, 7.99), { vx: 0, vy: 0 });
      const g = E.sproutById(s.shrine.engine, 'gate');
      input.tapPlace = { tx: g.x, ty: g.y };
      until(s, () => false, 1);
      ok(s.shrine.engine.grown.gate === 2 && !inSolid(s.world, s.player) && row(s) > 6 && row(s) <= 8.01,
        `${mode}: the gate grows at ${at} and he is beside it at ${col(s).toFixed(2)}`);
    }

    // The vine going out from under him.
    s = enter(mode, 0);
    act(s, { walk: 5 }, mode);
    act(s, { walk: 8 }, mode);
    act(s, { light: 'vine' }, mode);
    act(s, { climb: { vine: 10, top: 5, to: 12 } }, mode);
    Object.assign(s.player, rel(s.shrine.rooms[0], 10.5, 6.5), { vx: 0, vy: 0 });
    input.tapPlace = { tx: s.shrine.rooms[0].x0 + 10, ty: s.shrine.rooms[0].y0 + 10 };
    ok(until(s, () => s.player.onGround && Math.abs(row(s) - 11) < 0.05, 3) && !inSolid(s.world, s.player), `${mode}: off a shrinking vine to the floor`);
  }
});

// ── Review focus 3: a tap on a sprout is only the light ─────────────────────

await section('Review focus 3: a sprout tap makes no walk or dig job', () => {
  for (const mode of ['kids', 'classic']) {
    const s = enter(mode, 2);
    const at = { x: s.player.x, y: s.player.y };
    const p = E.sproutById(s.shrine.engine, 'low');
    let jobs = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 1], [1, -1], [0, -1]]) {
      input.tapPlace = { tx: p.x + dx, ty: p.y + dy };
      const before = s.shrine.engine.lit.includes('low');
      frame();
      jobs += (input.kidsQueue || []).length + (input.moveTarget ? 1 : 0);
      ok(s.shrine.engine.lit.includes('low') !== before, `${mode}: a tap ${dx},${dy} from the sprout is the staff`);
    }
    until(s, () => false, 0.5);
    ok(!jobs && Math.abs(s.player.x - at.x) < 0.01 && Math.abs(s.player.y - at.y) < 0.05, `${mode}: nothing queued, he stays put`);
    input.tapPlace = { tx: p.x - 3, ty: p.y - 1 };
    frame();
    ok(mode === 'kids' ? !!input.moveTarget : !input.moveTarget, `${mode}: a tap elsewhere ${mode === 'kids' ? 'walks' : 'does nothing'}`);
  }
});

await section('The keyboard: F lights the nearest sprout in view', () => {
  const s = enter('classic', 2);
  input.usePressed = true;
  frame();
  ok(s.shrine.engine.lit.join() === 'low', 'F: ' + s.shrine.engine.lit);
  input.usePressed = true;
  frame();
  ok(!s.shrine.engine.lit.length, 'F again takes it back');
  const r = enter('classic', 0);
  input.usePressed = true;
  frame();
  ok(!r.shrine.engine.staff && !r.shrine.engine.lit.length, 'and nothing without the staff');
  r.shrine.engine.staff = true;
  input.usePressed = true;
  frame();
  ok(r.shrine.engine.lit.join() === 'vine', 'F with it');
});

await section('The staff: taken once, with one line of help', () => {
  const s = enter('kids', 0);
  ok(!s.shrine.engine.staff && !s.shrine.hint, 'not yet');
  act(s, { walk: 5 }, 'kids');
  ok(s.shrine.engine.staff && s.shrine.hint > 0, 'walking into it takes it, and the line shows');
  s.shrine.reset();
  ok(s.shrine.engine.staff, 'Reset does not take it back');
  until(s, () => false, 7);
  ok(s.shrine.hint <= 0, 'the line goes');
  act(s, { walk: 5 }, 'kids');
  ok(s.shrine.hint <= 0, 'and is not said again');
});

// ── Review focus 5: fast taps and Reset during growth ───────────────────────

await section('Review focus 5: fast taps and Reset during growth keep lights and plants together', () => {
  for (const mode of ['kids', 'classic']) {
    for (let i = 0; i < ROOMS; i++) {
      const s = enter(mode, i);
      const rng = seededRng(99 + i);
      let bad = 0;
      s.shrine.engine.staff = true;
      for (let n = 0; n < 600; n++) {
        const { engine } = s.shrine;
        const p = engine.sprouts[Math.floor(rng() * engine.sprouts.length)];
        if (rng() < 0.5) input.tapPlace = { tx: p.x, ty: p.y };
        if (rng() < 0.02) s.shrine.reset();
        frame();
        if (engine.lit.length > 2) bad++;
      }
      release();
      until(s, () => false, 3);
      ok(!bad && standing(s.world, s.shrine.engine) && !inSolid(s.world, s.player), `${mode} room ${i + 1}: ${s.shrine.engine.lit.join() || 'none'} lit and standing`);
    }
  }
});

S.leaveShrine();
finish('shrinerooms');
