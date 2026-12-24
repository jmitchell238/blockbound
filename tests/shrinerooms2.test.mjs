/** Forest rooms 4-6: the log, plates, inner doors and crystals, and each room played through real input. */
import { ok, section, finish, BLOCK, W, input, release } from './lib/arena.mjs';
import {
  E, S, SHRINES, buildShrine, seededRng, DT, rel, picture, inSolid, standing, leap,
  outsideWorld, enter, frame, until, col, row, tapCell, act, said, solve, SOLUTIONS,
} from './lib/shrine.mjs';

const ROOMS = SHRINES.forest.rooms.length;
const NEW = [3, 4, 5];
const [HEAVY, SHADE, CRYSTALS] = NEW;
const MODES = ['kids', 'classic'];

const over = (p, x, y) => p.x + p.w / 2 > x + 0.01 && p.x - p.w / 2 < x + 0.99 && p.y > y + 0.01 && p.y - p.h < y + 0.99;
const tile = (world, at) => W.getTile(world, at.x, at.y);
const logAt = (engine) => ({ x: engine.blocks[0].x - engine.room.x0, y: engine.blocks[0].y - engine.room.y0 });
/** Stand him with his feet at (x, y) of the room. */
const stand = (s, x, y) => Object.assign(s.player, {
  ...rel(s.shrine.rooms[s.shrine.room], x, y - 0.01), vx: 0, vy: 0,
});
/** Put the log at (x, y) of the room, as if it had got there. */
const putLog = (s, x, y) => {
  const b = s.shrine.engine.blocks[0];
  const to = rel(s.shrine.rooms[s.shrine.room], x, y);
  W.setTile(s.world, b.x, b.y, BLOCK.AIR);
  W.setTile(s.world, to.x, to.y, BLOCK.SHRINE_LOG);
  Object.assign(b, to, { from: to, slid: 1, wait: 0 });
};
const walk = (s, dir) => { release(); input.stickX = dir * 0.8; };
const wait = (s, secs) => until(s, () => false, secs);
/** A real session in room `i`, the staff in hand, standing still. */
function into(mode, i) {
  const s = enter(mode, i);
  s.shrine.engine.staff = true;
  wait(s, 0.2);
  return s;
}

await section('Rooms 4 to 6 are what they say', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  ok(rooms.slice(3, 6).map(r => r.name).join('|') === 'The Heavy Log|In the Shade|Crystals', 'three more rooms, in order');
  ok(rooms.slice(3).every(r => r.w <= 20 && r.h <= 13), 'the new ones no 20 wide or 13 high: ' + rooms.map(r => r.w + 'x' + r.h).join(' '));
  ok(rooms.every(r => r.parts.filter(p => p.opens).every(p => r.parts.some(d => d.type === 'door' && d.id === p.opens))),
    'every opener opens a door that is there');
  for (const i of NEW) {
    const engine = E.makeEngine(world, rooms[i], 'sun');
    ok(engine.doors.every(d => !d.open && tile(world, d) === BLOCK.SHRINE_DOOR && W.getTile(world, d.x, d.y - 1) === BLOCK.SHRINE_DOOR),
      `${rooms[i].id}: its inner door starts shut, two high`);
    ok(engine.blocks.every(b => tile(world, b) === BLOCK.SHRINE_LOG)
      && engine.crystals.every(c => tile(world, c) === BLOCK.SHRINE_CRYSTAL), `${rooms[i].id}: logs and crystals are solid tiles`);
    ok(Object.keys(rooms[i].moved).every(id => engine.blocks.some(b => b.id === id))
      && Object.keys(rooms[i].turned).every(id => engine.crystals.some(c => c.id === id)), `${rooms[i].id}: solved names real parts`);
  }
});

await outsideWorld();

// ── Played through real input ───────────────────────────────────────────────

for (const mode of MODES) {
  await section(`Rooms 4 to 6 are solved (${mode})`, () => {
    for (const i of NEW) {
      const s = enter(mode, i);
      const took = solve(s, i, mode);
      ok(took != null, `room ${i + 1}: ${SOLUTIONS[i].map(said).join(', ')} (${took?.toFixed(1)} s)`);
    }
  });
  await section(`Every room, one after another (${mode})`, () => {
    const s = enter(mode, 0);
    const done = SOLUTIONS.length === ROOMS && SOLUTIONS.every((_, i) => solve(s, i, mode) != null);
    ok(done && s.shrine.room === ROOMS - 1 && s.shrine.atEnd && !s.shrine.engine.open, 'to the last door, which stays shut');
    S.leaveShrine();
  });
}

await section('The debug menu\'s "Solve this room" leaves each door open and him beside the way out', () => {
  for (const i of NEW) {
    const s = enter('classic', i);
    s.shrine.solve();
    wait(s, 0.3);
    const { engine } = s.shrine;
    const room = s.shrine.rooms[i];
    ok(engine.doors.every(d => d.open) && (engine.open || s.shrine.atEnd) && !inSolid(s.world, s.player)
      && Math.abs(s.player.x - room.exit.x) < 3, `room ${i + 1}`);
  }
});

// ── The log ─────────────────────────────────────────────────────────────────

await section('A log is pushed one tile at a time, after a short lean', () => {
  for (const mode of MODES) {
    const s = into(mode, HEAVY);
    stand(s, 3.5, 7);
    wait(s, 0.3);
    walk(s, 1);
    ok(!until(s, () => logAt(s.shrine.engine).x !== 4, E.PUSH_SECS * 0.6) && until(s, () => logAt(s.shrine.engine).x === 5, 0.5),
      `${mode}: not at once, then one tile`);
    release();
    wait(s, 1);
    ok(logAt(s.shrine.engine).x === 5, `${mode}: it stays when he stops`);
  }
});

await section('Pushing beats hopping up; a jump by hand climbs; a log that cannot move is climbed', () => {
  for (const mode of MODES) {
    const s = into(mode, HEAVY);
    act(s, { light: 'bridge' }, mode);
    stand(s, 3.2, 7);
    wait(s, 0.3);
    let top = 7;
    const seen = () => { top = Math.min(top, row(s)); };
    if (mode === 'kids') tapCell(s, 11, 6);
    until(s, () => logAt(s.shrine.engine).x >= 9, 6, () => { if (mode === 'classic') input.stickX = 0.8; seen(); });
    ok(logAt(s.shrine.engine).x >= 9 && top > 6.9, `${mode}: walked all the way, pushing, never hopping (highest ${top.toFixed(2)})`);

    s.shrine.reset();
    stand(s, 3.5, 7);
    wait(s, 0.3);
    input._touchJump = input.jump = true;
    frame();
    input._touchJump = false;
    release();
    until(s, () => row(s) < 5.8, 1);
    until(s, () => col(s) >= 4.4, 1, () => { input.stickX = 0.8; });
    release();
    ok(until(s, () => s.player.onGround, 1.5) && Math.abs(row(s) - 6) < 0.05 && logAt(s.shrine.engine).x === 4,
      `${mode}: with a jump by hand he is up on it, at ${col(s).toFixed(2)} ${row(s).toFixed(2)}`);

    // Stone beyond it: it cannot move, and walking at it hops over both.
    s.shrine.reset();
    act(s, { light: 'bridge' }, mode);
    putLog(s, 8, 6);
    const rock = rel(s.shrine.rooms[HEAVY], 9, 6);
    W.setTile(s.world, rock.x, rock.y, BLOCK.SHRINE_WALL);
    stand(s, 6.6, 7);
    wait(s, 0.3);
    if (mode === 'kids') tapCell(s, 11, 6);
    ok(until(s, () => col(s) > 10.2, 6, () => { if (mode === 'classic') input.stickX = 0.8; }) && logAt(s.shrine.engine).x === 8,
      `${mode}: a log that cannot move is climbed`);
    W.setTile(s.world, rock.x, rock.y, BLOCK.AIR);
    release();
  }
});

await section('Pushed the wrong way, the log drops down the low drain and comes home', () => {
  for (const mode of MODES) {
    const s = into(mode, HEAVY);
    stand(s, 6, 7);
    act(s, { light: 'bridge' }, mode);
    stand(s, 5.5, 7);
    wait(s, 0.3);
    if (mode === 'kids') tapCell(s, 2, 6);
    let low = 99;
    let near = 99;
    until(s, () => false, 4, () => {
      if (mode === 'classic') input.stickX = -0.8;
      low = Math.min(low, logAt(s.shrine.engine).x);
      near = Math.min(near, col(s));
    });
    release();
    wait(s, 1);
    ok(low === 1 && near > 2.2 && s.shrine.room === HEAVY && !inSolid(s.world, s.player),
      `${mode}: it goes to column ${low}, he stops at ${near.toFixed(2)}`);
    stand(s, 16.5, 7);
    putLog(s, 1, 8);
    wait(s, 1);
    ok(logAt(s.shrine.engine).x === 4 && logAt(s.shrine.engine).y === 6, `${mode}: home again`);
  }
});

await section('A log falls a tile at a time, waits over his head, and comes home from a pit', () => {
  const s = into('classic', HEAVY);
  stand(s, 2.5, 7);
  putLog(s, 8, 3);
  const rows = [];
  until(s, () => logAt(s.shrine.engine).x === 4, 4, () => {
    const y = logAt(s.shrine.engine).y;
    if (rows.at(-1) !== y) rows.push(y);
  });
  ok(rows.join() === '3,4,5,6,7,8,9' && logAt(s.shrine.engine).y === 6, `down ${rows.join(' ')}, then home`);
  ok(picture(s.world, s.shrine.rooms[HEAVY]).split(',').filter(id => +id === BLOCK.SHRINE_LOG).length === 1, 'and there is only the one');

  stand(s, 14.5, 7);
  wait(s, 0.2);
  putLog(s, 14, 3);
  wait(s, 1.5);
  ok(logAt(s.shrine.engine).y === 4 && !over(s.player, ...Object.values(rel(s.shrine.rooms[HEAVY], 14, 4))),
    'it stops on his head and waits: row ' + logAt(s.shrine.engine).y);
  stand(s, 16.5, 7);
  wait(s, 1);
  ok(logAt(s.shrine.engine).y === 6, 'and goes on when he steps away');

  // Standing where it began.
  s.shrine.reset();
  stand(s, 4.5, 7);
  putLog(s, 8, 8);
  wait(s, 1);
  ok(logAt(s.shrine.engine).x === 8 && !inSolid(s.world, s.player), 'it waits in the pit while he stands on its place');
  stand(s, 2.5, 7);
  wait(s, 0.5);
  ok(logAt(s.shrine.engine).x === 4, 'and comes home when he has left');
});

await section('A bridge taken from under the log drops it, and no root grows through it', () => {
  for (const mode of MODES) {
    const s = into(mode, HEAVY);
    stand(s, 1.5, 5);
    wait(s, 0.3);
    act(s, { light: 'bridge' }, mode);
    putLog(s, 8, 6);
    wait(s, 0.5);
    ok(logAt(s.shrine.engine).x === 8 && logAt(s.shrine.engine).y === 6, `${mode}: the bridge holds it`);
    act(s, { dark: 'bridge' }, mode);
    wait(s, 2);
    ok(logAt(s.shrine.engine).x === 4 && logAt(s.shrine.engine).y === 6, `${mode}: it falls and comes home`);

    putLog(s, 9, 7);
    stand(s, 3.5, 7);
    const b = s.shrine.engine.blocks[0];
    Object.assign(b, { slid: 0 });
    s.shrine.engine.room = { ...s.shrine.engine.room, pits: [] };
    W.setTile(s.world, b.x, b.y + 1, BLOCK.SHRINE_WALL);
    s.shrine.engine.lit = ['bridge'];
    wait(s, 2);
    ok(s.shrine.engine.grown.bridge === 3 && tile(s.world, b) === BLOCK.SHRINE_LOG, `${mode}: the root stops at it`);
    W.setTile(s.world, b.x, b.y + 1, BLOCK.AIR);
    s.shrine.engine.room = s.shrine.rooms[HEAVY];
  }
});

await section('The plate alone does not get him through: the door shuts behind him', () => {
  for (const mode of MODES) {
    const s = into(mode, HEAVY);
    const { engine } = s.shrine;
    stand(s, 13.5, 8);
    wait(s, 0.3);
    ok(engine.doors[0].open, `${mode}: standing on it opens the door`);
    let far = 0;
    for (const hold of [false, true]) {
      stand(s, 13.9, 8);
      wait(s, 0.4);
      walk(s, 1);
      until(s, () => false, 3, () => {
        input.stickX = 1;
        input.sprint = true;
        input.jump = input._touchJump = hold || row(s) > 7.5;
        far = Math.max(far, col(s));
      });
      input.sprint = input._touchJump = false;
      release();
    }
    ok(far < 15 && !engine.doors[0].open, `${mode}: sprinting and jumping off it he gets to column ${far.toFixed(2)}, the door is at 15`);
  }
});

await section('A door never shuts on him or on a log', () => {
  const s = into('classic', HEAVY);
  const { engine } = s.shrine;
  putLog(s, 13, 7);
  wait(s, 0.3);
  stand(s, 15.5, 7);
  wait(s, 0.3);
  putLog(s, 4, 6);
  wait(s, 1);
  ok(engine.doors[0].open && !inSolid(s.world, s.player), 'open while he is in the doorway');
  stand(s, 17, 7);
  wait(s, 0.3);
  ok(!engine.doors[0].open, 'shut once he is clear');
  putLog(s, 13, 7);
  wait(s, 0.3);
  stand(s, 3, 7);
  putLog(s, 15, 6);
  wait(s, 1);
  ok(engine.doors[0].open && logAt(engine).x === 15, 'open while a log is in it');
});

await section('Room 4: no pit is jumped, not even off the log, and no wall climbed', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  E.makeEngine(world, rooms[HEAVY], 'sun');
  let got = leap(world, rooms[HEAVY], 5, 7, 1);
  ok(got.far < 12, `from the floor a running jump reaches column ${got.far.toFixed(1)}, the far side is 13`);
  got = leap(world, rooms[HEAVY], 1, 5, 1);
  ok(got.far < 12, `from the ledge to column ${got.far.toFixed(1)}`);
  got = leap(world, rooms[HEAVY], 4, 6, 1);
  ok(got.far < 12 && got.high > 2, `from the top of the log to column ${got.far.toFixed(1)}, up to row ${got.high.toFixed(1)}`);
});

// ── Light, shade and crystals ───────────────────────────────────────────────

await section('A crystal takes a light, turns with each tap, and gives it back', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  const room = rooms[CRYSTALS];
  const engine = E.makeEngine(world, room, 'sun');
  engine.staff = true;
  const c = engine.crystals[0];
  const door = engine.doors[0];
  const run = () => E.stepEngine(engine, 0.2, null);
  const hidden = rel(room, 1.5, 0.5);
  ok(E.tapCrystal(engine, c.id, rel(room, 17, 7.9)) === 'blocked' && !engine.lit.length, 'the first light needs sight');
  ok(E.tapCrystal(engine, c.id, rel(room, 2.5, 7.9)) === 'lit' && E.crystalDir(engine, c) === 'down', 'lit: pointing down');
  run();
  ok(!engine.fed.size && !door.open, 'down there is nothing');
  ok(E.tapCrystal(engine, c.id, hidden) === 'turned' && E.crystalDir(engine, c) === 'right', 'turned from anywhere');
  run();
  ok(engine.fed.has('sun') && door.open, 'right: the flower is lit and the door opens');
  ok(E.tapCrystal(engine, c.id, hidden) === 'dark' && !engine.lit.length && E.crystalDir(engine, c) === 'down', 'the light comes back');
  run();
  ok(!engine.fed.size && !door.open, 'and the door shuts');

  // Two lights: the crystal holds one, and what it lights costs none.
  E.tapCrystal(engine, c.id, rel(room, 2.5, 7.9));
  E.tapCrystal(engine, c.id, hidden);
  run();
  ok(engine.lit.join() === c.id && E.isOn(engine, 'sun'), 'one light, two things on');
  E.tapSprout(engine, 'bridge', rel(room, 2.5, 7.9));
  run();
  ok(engine.lit.join() === 'crystal,bridge' && E.isOn(engine, 'sun'), 'two lights');
  engine.lit.push('sun');
  engine.lit.shift();
  run();
  ok(!engine.lit.includes(c.id) && engine.rays.length === 0, 'the oldest light leaves the crystal, and its beam goes');
});

await section('The crystal\'s beam stops at what stops light', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  const room = rooms[CRYSTALS];
  const engine = E.makeEngine(world, room, 'sun');
  engine.lit = ['crystal'];
  engine.turn.crystal = 1;
  const mid = rel(room, 9, 2);
  for (const [name, id] of [['wall', BLOCK.SHRINE_WALL], ['leaves', BLOCK.SHRINE_LEAVES], ['a root', BLOCK.ROOT], ['a log', BLOCK.SHRINE_LOG], ['a door', BLOCK.SHRINE_DOOR]]) {
    W.setTile(world, mid.x, mid.y, id);
    const r = E.ray(engine, engine.crystals[0]);
    ok(!r.sprout && r.to.x === mid.x, name + ' stops it');
    W.setTile(world, mid.x, mid.y, BLOCK.AIR);
  }
  ok(E.ray(engine, engine.crystals[0]).sprout?.id === 'sun', 'clear again, it reaches the flower');
});

/** Every place on every floor, standing or jumping, from which `p` can be seen. */
function views(world, engine, p) {
  const room = engine.room;
  const out = [];
  for (let x = 1.3; x <= room.w - 1.3; x += 0.05) {
    for (let floor = 2; floor < room.h; floor++) {
      if (!inSolid(world, { ...rel(room, x, floor + 0.5), w: 0.05, h: 0.1 })) continue;
      for (let up = 0; up <= 2.5; up += 0.05) {
        const body = { ...rel(room, x, floor - up), w: 0.55, h: 1.55 };
        if (inSolid(world, body)) break;
        const eye = { x: body.x, y: body.y - 1.1 };
        if (E.clearLine(world, eye, E.sproutPoint(p), E.plantCells(p))) out.push({ x, up, floor, eye: { x, y: floor - up - 1.1 } });
      }
    }
  }
  return out;
}

await section('Room 5: the flower is seen only from inside the shaft of light', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  const room = rooms[SHADE];
  const engine = E.makeEngine(world, room, 'sun');
  const p = engine.sprouts[0];
  // The canopy top cannot be reached: row 5 is its top, the floor is 11.
  const got = views(world, engine, p).filter(v => v.floor === 11);
  ok(leap(world, room, 7, 11, 1).high >= 11 - 2.6, 'he cannot jump up through the gap');
  const flower = { x: p.x - room.x0 + 0.5, y: p.y - room.y0 + 0.5 };
  const to = { x: room.shaft.x - room.x0, y: room.shaft.y - room.y0 };
  const off = (v) => Math.abs(v.eye.x - (flower.x + (to.x - flower.x) * (v.eye.y - flower.y) / (to.y - flower.y)));
  const worst = Math.max(...got.map(off));
  ok(got.length > 20 && worst < 1.6, `${got.length} seeing places, none more than ${worst.toFixed(2)} from the light`);
  const floor = got.filter(v => !v.up).map(v => v.x);
  const lo = Math.min(...floor);
  const hi = Math.max(...floor);
  ok(hi - lo >= 1.4 && lo <= to.x && hi >= to.x, `standing: ${lo.toFixed(2)} to ${hi.toFixed(2)}, round the pool at ${to.x.toFixed(1)}`);
  ok(floor.length === Math.round((hi - lo) / 0.05) + 1, 'one unbroken place');
  for (const mode of MODES) {
    for (const [from, cell] of [[2.5, 7], [13.5, 7], [2.5, 8], [13.5, 8]]) {
      if (mode === 'classic') continue;
      const s = into(mode, SHADE);
      stand(s, from, 11);
      wait(s, 0.2);
      tapCell(s, cell, 10);
      wait(s, 3);
      input.tapPlace = { tx: s.shrine.rooms[SHADE].x0 + 13, ty: s.shrine.rooms[SHADE].y0 + 1 };
      frame();
      ok(s.shrine.engine.lit.join() === 'sun', `${mode}: a tap on the pool (column ${cell}, from ${from}) and there it can be lit: ${col(s).toFixed(2)}`);
    }
  }
});

await section('Room 6: the flower is never seen straight, only reached by the turned crystal', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  const engine = E.makeEngine(world, rooms[CRYSTALS], 'sun');
  const flower = E.sproutById(engine, 'sun');
  const before = views(world, engine, flower);
  engine.lit = ['bridge'];
  for (let i = 0; i < 40; i++) E.stepEngine(engine, E.GROW_SECS, null);
  const after = views(world, engine, flower);
  engine.doors[0].open = true;
  for (const c of [engine.doors[0], { x: engine.doors[0].x, y: engine.doors[0].y - 1 }]) W.setTile(world, c.x, c.y, BLOCK.AIR);
  const through = views(world, engine, flower);
  ok(!before.length && !after.length && !through.length, `not from the start, the bridge or past the door (${before.length} ${after.length} ${through.length})`);
  const c = engine.crystals[0];
  ok(E.clearLine(world, rel(rooms[CRYSTALS], 2.5, 7.9), { x: c.x + 0.5, y: c.y + 0.5 }, [c]), 'the crystal itself is in plain view');
  ok(engine.crystals[0].dirs[engine.crystals[0].at || 0] !== 'right', 'and it does not start turned the right way');
});

await section('A door can be held by any part that opens it: here a vine, once grown', () => {
  const data = {
    name: 'Made up', light: 15, wall: 2,
    rooms: [{
      id: 'r', name: 'r', art: ['########', '#......#', '#....#.#', '#S.v.dE#', '########'],
      key: { v: { type: 'sprout', id: 'v', grows: 'vine', dir: 'up', len: 3, opens: 'd' }, d: { type: 'door', id: 'd' } },
    }],
  };
  const { world, rooms } = buildShrine(data);
  const engine = E.makeEngine(world, rooms[0], 'sun');
  engine.lit = ['v'];
  E.stepEngine(engine, E.GROW_SECS, null);
  ok(!engine.doors[0].open, 'not while it is growing');
  for (let i = 0; i < 5; i++) E.stepEngine(engine, E.GROW_SECS, null);
  ok(engine.doors[0].open, 'open once grown');
});

await section('The keyboard: F reaches a crystal over his head', () => {
  const s = into('classic', CRYSTALS);
  stand(s, 3.5, 9);
  wait(s, 0.3);
  input.usePressed = true;
  frame();
  ok(s.shrine.engine.lit.join() === 'crystal', 'F: ' + s.shrine.engine.lit);
  input.usePressed = true;
  frame();
  ok(E.crystalDir(s.shrine.engine, s.shrine.engine.crystals[0]) === 'right', 'F again turns it');
});

await section('A tap on a log walks to it, never at a sprout beside it', () => {
  const s = into('kids', HEAVY);
  act(s, { light: 'bridge' }, 'kids');
  putLog(s, 6, 6);
  stand(s, 4.5, 7);
  wait(s, 0.3);
  const at = rel(s.shrine.rooms[HEAVY], 6, 6);
  input.tapPlace = { tx: at.x, ty: at.y };
  frame();
  ok(s.shrine.engine.lit.join() === 'bridge' && !!input.moveTarget, 'the light stays and he walks');
  wait(s, 3);
  ok(logAt(s.shrine.engine).x === 7, 'pushing it one tile: ' + logAt(s.shrine.engine).x);
});

// ── Long random play ────────────────────────────────────────────────────────

/** What must hold after every frame. Returns what is wrong, or ''. */
function wrong(s) {
  const { engine } = s.shrine;
  const room = s.shrine.rooms[s.shrine.room];
  if (inSolid(s.world, s.player)) return 'he is inside something';
  const logs = picture(s.world, room).split(',').filter(id => +id === BLOCK.SHRINE_LOG).length;
  if (logs !== engine.blocks.length) return logs + ' logs';
  for (const b of engine.blocks) {
    if (tile(s.world, b) !== BLOCK.SHRINE_LOG) return 'the log\'s tile is not the log';
    if (b.x <= room.x0 || b.x >= room.x0 + room.w - 1 || b.y <= room.y0 || b.y >= room.y0 + room.h - 1) return 'log out of the room';
    if (over(s.player, b.x, b.y)) return 'log in him';
    if (engine.sprouts.some(p => E.plantCells(p).slice(0, engine.grown[p.id]).some(c => c.x === b.x && c.y === b.y))) return 'plant through the log';
  }
  for (const c of engine.crystals) if (tile(s.world, c) !== BLOCK.SHRINE_CRYSTAL) return 'crystal gone';
  for (const d of engine.doors) {
    for (const y of [d.y, d.y - 1]) {
      const id = W.getTile(s.world, d.x, y);
      if (d.open ? id === BLOCK.SHRINE_DOOR : id !== BLOCK.SHRINE_DOOR) return 'door and its tiles disagree';
      if (!d.open && over(s.player, d.x, y)) return 'door shut on him';
      if (!d.open && engine.blocks.some(b => b.x === d.x && b.y === y)) return 'door shut on a log';
    }
  }
  if (engine.lit.length > E.LIGHTS) return 'three lights';
  return '';
}

/** One random thing done, aimed often enough at what there is to do. */
function mess(s, mode, rng) {
  const { engine } = s.shrine;
  const room = s.shrine.rooms[s.shrine.room];
  release();
  input._touchJump = false;
  const parts = [...engine.sprouts, ...engine.crystals];
  const b = engine.blocks[0];
  const r = rng();
  if (r < 0.3) {
    const p = parts[Math.floor(rng() * parts.length)];
    input.tapPlace = { tx: p.x, ty: p.y };
  } else if (b && r < 0.55) {
    // Beside the log, to push it.
    const side = rng() < 0.7 ? 1 : -1;
    if (mode === 'kids') tapCell(s, b.x - room.x0 + side * (1 + Math.floor(rng() * 5)), b.y - room.y0);
    else input.stickX = Math.sign(b.x + 0.5 - s.player.x) * 0.9;
  } else if (mode === 'kids' && r < 0.85) tapCell(s, Math.floor(rng() * room.w), Math.floor(rng() * room.h));
  else Object.assign(input, { stickX: rng() * 2 - 1, stickY: rng() < 0.2 ? -1 : 0, _touchJump: rng() < 0.35 });
}

for (const mode of MODES) {
  await section(`Long random play: the log, doors, lights and him stay sound (${mode})`, () => {
    for (const i of NEW) {
      let bad = '';
      let pushes = 0;
      const rng = seededRng(311 * i + (mode === 'kids' ? 1 : 2));
      const s = into(mode, i);
      let where = '';
      for (let n = 0; n < 700 && !bad; n++) {
        if (s.shrine.room !== i) { s.shrine.goto(i); s.shrine.engine.staff = true; }
        if (rng() < 0.015) s.shrine.reset();
        mess(s, mode, rng);
        until(s, () => bad || s.shrine.room !== i, 0.1 + rng() * 0.9, () => {
          if (s.shrine.room !== i) return;
          const at = s.shrine.engine.blocks[0];
          const now = at ? at.x + ',' + at.y : '';
          if (now !== where) pushes++;
          where = now;
          bad ||= wrong(s);
        });
      }
      input._touchJump = false;
      release();
      ok(!bad && (i !== HEAVY || pushes > 30), `room ${i + 1}: ${bad || 'sound'}${i === HEAVY ? `, the log moved ${pushes} times` : ''}`);
    }
  });
}

await section('Without the staff rooms 4 to 6 are not passed', () => {
  for (const mode of MODES) {
    for (const i of NEW) {
      let passed = 0;
      let bad = '';
      let reach = 99;
      for (let seed = 1; seed <= 8; seed++) {
        const rng = seededRng(seed * 7 + i);
        const s = enter(mode, i);
        const { engine } = s.shrine;
        engine.staff = false;
        const room = s.shrine.rooms[i];
        for (let t = 0; t < 60; t += DT) {
          if (rng() < DT * 1.6) mess(s, mode, rng);
          if (input._touchJump) input.jumpPressed = rng() < 0.3;
          frame();
          if (s.shrine.room !== i || engine.open || s.shrine.atEnd) { passed++; break; }
          bad ||= wrong(s);
          reach = Math.min(reach, Math.hypot(s.player.x - room.exit.x - 0.5, s.player.y - room.exit.y - 1));
        }
        input._touchJump = false;
        release();
      }
      ok(!passed && !bad, `${mode} room ${i + 1}: 8 minutes, nearest the door ${reach.toFixed(1)} tiles ${bad}`);
    }
  }
});

await section('After any mess, Reset puts every part back and the written solution works', () => {
  for (const mode of MODES) {
    for (const i of NEW) {
      const good = [];
      for (let seed = 1; seed <= 4; seed++) {
        const rng = seededRng(seed * 13 + i);
        const s = enter(mode, i);
        s.shrine.engine.staff = true;
        const room = s.shrine.rooms[i];
        const own = picture(s.world, room);
        for (let n = 0; n < 80 && s.shrine.room === i; n++) {
          mess(s, mode, rng);
          until(s, () => s.shrine.room !== i, 0.1 + rng());
        }
        input._touchJump = false;
        release();
        if (s.shrine.room !== i) s.shrine.goto(i);
        s.shrine.reset();
        const { engine } = s.shrine;
        const reset = picture(s.world, room) === own && engine.crystals.every(c => engine.turn[c.id] === 0) && !engine.fed.size;
        good.push(reset && solve(s, i, mode) != null);
      }
      ok(good.every(Boolean), `${mode} room ${i + 1}: ${good.join(' ')}`);
    }
  }
});

await section('Fast taps and Reset during growth keep lights and plants together', () => {
  for (const mode of MODES) {
    for (const i of NEW) {
      const s = into(mode, i);
      const rng = seededRng(99 + i);
      let bad = '';
      for (let n = 0; n < 600; n++) {
        const parts = [...s.shrine.engine.sprouts, ...s.shrine.engine.crystals];
        const p = parts[Math.floor(rng() * parts.length)];
        if (rng() < 0.5) input.tapPlace = { tx: p.x, ty: p.y };
        if (rng() < 0.02) s.shrine.reset();
        frame();
        bad ||= wrong(s);
      }
      release();
      wait(s, 3);
      ok(!bad && standing(s.world, s.shrine.engine), `${mode} room ${i + 1}: ${bad || 'sound'}`);
    }
  }
});

S.leaveShrine();
finish('shrinerooms2');
