/** Forest rooms 7 and 8: the lifting root, the hidden chest and the Great Tree. */
import { ok, section, finish, BLOCK, W, input, release } from './lib/arena.mjs';
import {
  E, S, SHRINES, buildShrine, seededRng, DT, rel, picture, inSolid, leap,
  outsideWorld, enter, frame, until, col, row, tapCell, act, solve,
} from './lib/shrine.mjs';

const [LIFT, TREE] = [6, 7];
const NEW = [LIFT, TREE];
const MODES = ['kids', 'classic'];
const FLOWERS = ['root-flower', 'branch-flower', 'crown-flower'];

const over = (p, x, y) => p.x + p.w / 2 > x + 0.01 && p.x - p.w / 2 < x + 0.99 && p.y > y + 0.01 && p.y - p.h < y + 0.99;
const logAt = (engine) => ({ x: engine.blocks[0].x - engine.room.x0, y: engine.blocks[0].y - engine.room.y0 });
const liftNamed = (engine, id) => engine.lifts.find(p => p.id === id);
const stand = (s, x, y) => Object.assign(s.player, {
  ...rel(s.shrine.rooms[s.shrine.room], x, y - 0.01), vx: 0, vy: 0, lift: 0,
});
const putLog = (s, x, y) => {
  const b = s.shrine.engine.blocks[0];
  const to = rel(s.shrine.rooms[s.shrine.room], x, y);
  W.setTile(s.world, b.x, b.y, BLOCK.AIR);
  W.setTile(s.world, to.x, to.y, BLOCK.SHRINE_LOG);
  Object.assign(b, to, { from: to, slid: 1, wait: 0 });
};
const wait = (s, secs) => until(s, () => false, secs);
function into(mode, i) {
  const s = enter(mode, i);
  s.shrine.engine.staff = true;
  wait(s, 0.2);
  return s;
}
/** Where his feet are drawn, in the room's rows. */
const drawn = (s) => row(s) + (s.player.lift || 0);

/** What must hold after every frame. Returns what is wrong, or ''. */
function wrong(s) {
  const { engine } = s.shrine;
  const room = s.shrine.rooms[s.shrine.room];
  if (inSolid(s.world, s.player)) return `he is inside something at ${col(s).toFixed(2)} ${row(s).toFixed(2)}`;
  const tiles = picture(s.world, room).split(',').map(Number);
  if (tiles.filter(id => id === BLOCK.SHRINE_LOG).length !== engine.blocks.length) return 'a log lost or doubled';
  let cells = 0;
  for (const p of engine.lifts) {
    const n = engine.grown[p.id];
    const h = engine.high[p.id];
    if (h < 0 || h > p.len || n < h - 1e-6 || n - h >= 1 + 1e-6) return `lift ${p.id}: ${n} tiles, ${h} high`;
    if (!E.plantCells(p).every((c, i) => (W.getTile(s.world, c.x, c.y) === BLOCK.SHRINE_LIFT) === i < n)) return 'lift tiles';
    cells += n;
  }
  if (tiles.filter(id => id === BLOCK.SHRINE_LIFT).length !== cells) return 'stray lift tiles';
  for (const b of engine.blocks) {
    if (W.getTile(s.world, b.x, b.y) !== BLOCK.SHRINE_LOG) return 'the log\'s tile is not the log';
    if (b.x <= room.x0 || b.x >= room.x0 + room.w - 1 || b.y <= room.y0 || b.y >= room.y0 + room.h - 1) return 'log out of the room';
    if (over(s.player, b.x, b.y)) return 'log in him';
  }
  for (const d of engine.doors) {
    for (const c of E.doorCells(d)) {
      const shut = W.getTile(s.world, c.x, c.y) === BLOCK.SHRINE_DOOR;
      if (d.open === shut) return 'door and its tiles disagree';
      if (shut && over(s.player, c.x, c.y)) return 'door shut on him';
      if (shut && engine.blocks.some(b => b.x === c.x && b.y === c.y)) return 'door shut on a log';
    }
  }
  if (engine.lit.length > E.LIGHTS) return 'three lights';
  return '';
}

/** One random thing done. `never` names parts that are not tapped. */
function mess(s, mode, rng, never = []) {
  const { engine } = s.shrine;
  const room = s.shrine.rooms[s.shrine.room];
  release();
  input._touchJump = false;
  const parts = [...engine.sprouts, ...engine.crystals].filter(p => !never.includes(p.id) && !engine.woke.has(p.id));
  const b = engine.blocks[0];
  const r = rng();
  if (r < 0.3 && parts.length) {
    const p = parts[Math.floor(rng() * parts.length)];
    input.tapPlace = { tx: p.x, ty: p.y };
  } else if (r < 0.5) {
    const side = rng() < 0.7 ? 1 : -1;
    if (mode === 'kids') tapCell(s, b.x - room.x0 + side * (1 + Math.floor(rng() * 4)), b.y - room.y0);
    else input.stickX = Math.sign(b.x + 0.5 - s.player.x) * 0.9;
  } else if (r < 0.65 && engine.lifts.length) {
    const p = engine.lifts[Math.floor(rng() * engine.lifts.length)];
    if (mode === 'kids') tapCell(s, p.at.x - room.x0, p.at.y - room.y0 - engine.grown[p.id]);
    else input.stickX = Math.sign(p.at.x + 0.5 - s.player.x) * 0.6;
  } else if (mode === 'kids' && r < 0.85) tapCell(s, Math.floor(rng() * room.w), Math.floor(rng() * room.h));
  else Object.assign(input, { stickX: rng() * 2 - 1, stickY: rng() < 0.2 ? -1 : 0, _touchJump: rng() < 0.35 });
}

await section('Rooms 7 and 8 are what they say', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  ok(rooms.length === 8 && rooms[LIFT].name === 'Lift' && rooms[TREE].name === 'The Great Tree', 'eight rooms, these two last');
  ok(NEW.every(i => rooms[i].w <= 20 && rooms[i].h <= 13), 'no more than 20 by 13');
  ok(NEW.every(i => rooms[i].tip && rooms[i].tip.length <= 40), 'one short tip each');
  const lift = E.makeEngine(world, rooms[LIFT], 'sun');
  ok(lift.lifts.length === 2 && lift.chest && lift.blocks.length === 1, 'two lifting roots, a log and a chest');
  ok(lift.lifts.every(p => E.plantCells(p).every(c => W.getTile(world, c.x, c.y) === BLOCK.AIR)), 'roots start down');
  const tree = E.makeEngine(world, rooms[TREE], 'sun');
  const flowers = tree.sprouts.filter(p => p.grows === 'flower');
  ok(flowers.length === 3 && flowers.every(p => p.keeps && p.opens === 'great') && E.LIGHTS === 2, 'three flowers, two lights');
  ok(tree.doors.find(d => d.id === 'great').needs === 'all', 'the last door wants all three');
  ok(BLOCK.SHRINE_LIFT === 293, 'the lifting root has its own block');
});

await outsideWorld();

for (const mode of MODES) {
  await section(`Rooms 7 and 8 are solved (${mode})`, () => {
    for (const i of NEW) {
      const s = enter(mode, i);
      let bad = '';
      const took = solve(s, i, mode);
      bad = wrong(s);
      ok(took != null && !bad, `room ${i + 1}: ${took?.toFixed(1)} s ${bad}`);
    }
  });
}

// ── The lifting root ────────────────────────────────────────────────────────

await section('A lifting root raises him smoothly to its height and lets him down again', () => {
  for (const mode of MODES) {
    const s = into(mode, LIFT);
    const { engine } = s.shrine;
    const p = liftNamed(engine, 'raise-me');
    stand(s, 5.5, 10);
    wait(s, 0.3);
    let last = drawn(s);
    let jerk = 0;
    let turns = 0;
    let bad = '';
    let way = -1;
    const watch = () => {
      const now = drawn(s);
      jerk = Math.max(jerk, Math.abs(now - last));
      if ((now - last) * way < -0.02) turns++;
      last = now;
      bad ||= wrong(s);
    };
    engine.lit = [p.id];
    until(s, () => false, 3, watch);
    ok(Math.abs(row(s) - 5) < 0.05 && engine.grown[p.id] === p.len && !bad, `${mode}: up to the gallery, row ${row(s).toFixed(2)} ${bad}`);
    way = 1;
    engine.lit = [];
    until(s, () => false, 3, watch);
    ok(Math.abs(row(s) - 10) < 0.05 && engine.grown[p.id] === 0 && !bad, `${mode}: down again, row ${row(s).toFixed(2)} ${bad}`);
    ok(jerk <= E.LIFT_SPEED * DT + 0.02 && !turns, `${mode}: no jolt (${jerk.toFixed(3)} a frame) and no shaking (${turns})`);
  }
});

await section('The light taken back at any height, or given again, leaves him on it', () => {
  for (const mode of MODES) {
    let bad = '';
    for (let high = 0.1; high < 5 && !bad; high += 0.23) {
      const s = into(mode, LIFT);
      const { engine } = s.shrine;
      const p = liftNamed(engine, 'raise-me');
      stand(s, 5.5, 10);
      wait(s, 0.2);
      engine.lit = [p.id];
      until(s, () => engine.high[p.id] >= high, 3, () => { bad ||= wrong(s); });
      engine.lit = [];
      until(s, () => false, 0.2, () => { bad ||= wrong(s); });
      engine.lit = [p.id];
      until(s, () => false, 0.1, () => { bad ||= wrong(s); });
      engine.lit = [];
      until(s, () => false, 2.5, () => { bad ||= wrong(s) || (Math.abs(col(s) - 5.5) > 0.1 ? 'moved sideways' : ''); });
      if (Math.abs(row(s) - 10) > 0.05) bad ||= 'ends at row ' + row(s);
    }
    ok(!bad, `${mode}: ${bad || 'sound at every height'}`);
  }
});

await section('He walks off wherever there is room, and jumps on it without sinking through', () => {
  for (const mode of MODES) {
    let bad = '';
    // Between these it goes up through the gallery floor, with stone on both sides.
    for (const high of [0.3, 0.9, 1.5, 5]) {
      const s = into(mode, LIFT);
      const { engine } = s.shrine;
      const p = liftNamed(engine, 'raise-me');
      stand(s, 5.5, 10);
      wait(s, 0.2);
      engine.lit = [p.id];
      until(s, () => engine.high[p.id] >= high, 3);
      // Low down to the floor beside it; at the top along the gallery, the other side being shut.
      const way = high < 5 ? -1 : 1;
      if (mode === 'kids') tapCell(s, 5 + way * 2, high < 5 ? 9 : 4);
      const off = until(s, () => (col(s) - 5.5) * way > 1, 3, () => { if (mode === 'classic') input.stickX = way * 0.8; bad ||= wrong(s); });
      release();
      wait(s, 1.5);
      if (!off) bad ||= 'held on at ' + high;
      bad ||= wrong(s);
    }
    ok(!bad, `${mode}: ${bad || 'off at every height'}`);
    const s = into(mode, LIFT);
    const p = liftNamed(s.shrine.engine, 'raise-me');
    stand(s, 5.5, 10);
    wait(s, 0.2);
    s.shrine.engine.lit = [p.id];
    let t = 0;
    until(s, () => false, 4, () => {
      input._touchJump = input.jump = Math.floor((t += DT) * 2) % 2 === 0;
      bad ||= wrong(s);
    });
    input._touchJump = false;
    release();
    wait(s, 1);
    ok(!bad && Math.abs(row(s) - 5) < 0.05 && Math.abs(col(s) - 5.5) < 0.1, `${mode}: jumping on the way up ${bad} row ${row(s).toFixed(2)}`);
  }
});

await section('Tap-to-walk works standing on a raised root and off its top', () => {
  const s = into('kids', LIFT);
  const p = liftNamed(s.shrine.engine, 'raise-me');
  stand(s, 5.5, 10);
  wait(s, 0.2);
  s.shrine.engine.lit = [p.id];
  wait(s, 3);
  tapCell(s, 8, 4);
  ok(until(s, () => col(s) > 8, 4) && Math.abs(row(s) - 5) < 0.05, 'along the gallery');
  tapCell(s, 5, 4);
  ok(until(s, () => Math.abs(col(s) - 5.5) < 0.5, 4) && Math.abs(row(s) - 5) < 0.05, 'and back onto it');
});

await section('It carries the log, or the log with him on it, and stops under anything solid', () => {
  for (const mode of MODES) {
    const s = into(mode, LIFT);
    const { engine } = s.shrine;
    const p = liftNamed(engine, 'raise-log');
    putLog(s, 11, 10);
    stand(s, 7.5, 10);
    wait(s, 0.3);
    let bad = '';
    engine.lit = [p.id];
    until(s, () => false, 3.5, () => { bad ||= wrong(s); });
    ok(!bad && logAt(engine).y === 4 && engine.grown[p.id] === p.len, `${mode}: the log alone goes to the top ${bad}`);
    engine.lit = [];
    until(s, () => false, 3.5, () => { bad ||= wrong(s); });
    ok(!bad && logAt(engine).y === 10 && !engine.grown[p.id], `${mode}: and down with it ${bad}`);

    // Him on the log: the low roof stops them before he is as high as the gallery.
    stand(s, 11.5, 10);
    wait(s, 0.3);
    engine.lit = [p.id];
    until(s, () => false, 3.5, () => { bad ||= wrong(s); });
    ok(!bad && Math.abs(row(s) - (logAt(engine).y)) < 0.05 && row(s) >= 6 - 0.05, `${mode}: both ride, and stop at row ${row(s).toFixed(2)} ${bad}`);
    engine.lit = [];
    until(s, () => false, 3.5, () => { bad ||= wrong(s); });
    ok(!bad && logAt(engine).y === 10 && Math.abs(row(s) - 10) < 0.05, `${mode}: down together ${bad}`);

    // Him alone, under the same roof.
    s.shrine.reset();
    stand(s, 11.5, 11);
    wait(s, 0.3);
    engine.lit = [p.id];
    until(s, () => false, 3.5, () => { bad ||= wrong(s); });
    ok(!bad && Math.abs(row(s) - 6) < 0.05, `${mode}: alone he stops at row ${row(s).toFixed(2)} ${bad}`);

    // A wall put over the other root part way up.
    s.shrine.reset();
    const q = liftNamed(engine, 'raise-me');
    const roof = rel(s.shrine.rooms[LIFT], 5, 5);
    W.setTile(s.world, roof.x, roof.y, BLOCK.SHRINE_WALL);
    stand(s, 5.5, 10);
    wait(s, 0.2);
    engine.lit = [q.id];
    until(s, () => false, 3, () => { bad ||= wrong(s); });
    ok(!bad && engine.grown[q.id] < q.len && row(s) - 1.55 >= 6 - 0.05, `${mode}: stops with its head room ${bad} row ${row(s).toFixed(2)}`);
    W.setTile(s.world, roof.x, roof.y, BLOCK.AIR);
    until(s, () => false, 3, () => { bad ||= wrong(s); });
    ok(!bad && Math.abs(row(s) - 5) < 0.05, `${mode}: and goes on when it is gone ${bad}`);
  }
});

await section('A log falling on a rider waits on his head, and holds the root down', () => {
  const s = into('classic', LIFT);
  const { engine } = s.shrine;
  const p = liftNamed(engine, 'raise-me');
  stand(s, 5.5, 10);
  putLog(s, 5, 6);
  wait(s, 1);
  engine.lit = [p.id];
  let bad = '';
  until(s, () => false, 2, () => { bad ||= wrong(s); });
  ok(!bad && !engine.grown[p.id] && Math.abs(row(s) - 10) < 0.05, `nothing moves ${bad}`);
});

await section('A log on a moving root cannot be shoved', () => {
  const s = into('classic', LIFT);
  const { engine } = s.shrine;
  putLog(s, 11, 10);
  stand(s, 10.5, 10);
  wait(s, 0.3);
  engine.lit = ['raise-log'];
  let moved = false;
  until(s, () => false, 0.6, () => {
    input.stickX = 1;
    moved ||= logAt(engine).x !== 11;
  });
  release();
  ok(!moved, 'it stays on the root as it starts up');
});

await section('Reset puts both roots down, the log home and him at the start, at any moment', () => {
  const s = into('classic', LIFT);
  const { engine } = s.shrine;
  const room = s.shrine.rooms[LIFT];
  const own = picture(s.world, room);
  const good = [];
  for (const secs of [0.1, 0.5, 1.3, 2, 3]) {
    putLog(s, 11, 10);
    stand(s, 5.5, 10);
    wait(s, 0.2);
    engine.lit = ['raise-log', 'raise-me'];
    wait(s, secs);
    s.shrine.reset();
    good.push(picture(s.world, room) === own && !engine.lit.length && !s.player.lift
      && engine.lifts.every(p => !engine.high[p.id] && !engine.grown[p.id]));
  }
  ok(good.every(Boolean), good.join(' '));
});

// ── Room 7: no way round ────────────────────────────────────────────────────

await section('Room 7: nothing is climbed without a lifting root, not even from the log', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  const room = rooms[LIFT];
  E.makeEngine(world, room, 'sun');
  for (const from of [3, 7, 9, 10]) {
    for (const dir of [-1, 1]) {
      const high = leap(world, room, from, 10, dir).high;
      ok(high > 5.5, `floor, column ${from}: up to row ${high.toFixed(1)}, the gallery is 5`);
    }
  }
  for (const at of [3, 6, 10]) {
    const c = rel(room, at, 9);
    W.setTile(world, c.x, c.y, BLOCK.SHRINE_LOG);
    for (const dir of [-1, 1]) {
      const high = leap(world, room, at, 9, dir).high;
      ok(high > 5.5, `from the log in column ${at}: up to row ${high.toFixed(1)}`);
    }
    W.setTile(world, c.x, c.y, BLOCK.AIR);
  }
});

await section('Room 7: the log\'s root never takes him to the gallery, on the log or off it', () => {
  for (const mode of MODES) {
    for (const withLog of [true, false]) {
      let top = 99;
      let bad = '';
      for (const dir of [-1, 1]) {
        for (const when of [0.2, 0.8, 1.4, 2, 3]) {
          const s = into(mode, LIFT);
          const { engine } = s.shrine;
          if (withLog) putLog(s, 11, 10);
          stand(s, 11.5, withLog ? 10 : 11);
          wait(s, 0.3);
          engine.lit = ['raise-log'];
          wait(s, when);
          until(s, () => false, 3, () => {
            input.stickX = dir;
            input.sprint = true;
            input.jump = input._touchJump = !input._touchJump;
            if (s.player.onGround) top = Math.min(top, row(s));
            bad ||= wrong(s) || (Math.abs(col(s) - 11.5) > 0.8 && row(s) < 5.5 ? 'got out at the top' : '');
          });
          input._touchJump = input.sprint = false;
          release();
        }
      }
      ok(!bad && top > 5.5, `${mode}, ${withLog ? 'on the log' : 'alone'}: highest footing row ${top.toFixed(2)} ${bad}`);
    }
  }
});

await section('Room 7: riding his root on top of the log does not pass the shut door', () => {
  for (const mode of MODES) {
    let left = 99;
    let bad = '';
    for (const when of [0.3, 0.9, 1.5, 2, 3]) {
      const s = into(mode, LIFT);
      const { engine } = s.shrine;
      putLog(s, 5, 9);
      stand(s, 5.5, 9);
      wait(s, 0.3);
      engine.lit = ['raise-me'];
      wait(s, when);
      until(s, () => false, 3, () => {
        input.stickX = -1;
        input.sprint = true;
        input.jump = input._touchJump = !input._touchJump;
        // The floor under the landing is open to him; up level with the door is not.
        if (row(s) < 5.5) left = Math.min(left, col(s));
        bad ||= wrong(s);
      });
      input._touchJump = input.sprint = false;
      release();
    }
    ok(!bad && left > 5, `${mode}: up there, no further left than column ${left.toFixed(2)} ${bad}`);
  }
});

await section('Room 7: a log pushed the wrong way goes down the drain and comes home', () => {
  for (const mode of MODES) {
    const s = into(mode, LIFT);
    stand(s, 10.5, 10);
    putLog(s, 9, 9);
    wait(s, 0.3);
    if (mode === 'kids') tapCell(s, 2, 9);
    let far = 99;
    let bad = '';
    until(s, () => far < 9 && logAt(s.shrine.engine).x === 9, 8, () => {
      if (mode === 'classic') input.stickX = -0.8;
      far = Math.min(far, logAt(s.shrine.engine).x);
      bad ||= wrong(s);
    });
    release();
    ok(!bad && logAt(s.shrine.engine).x === 9 && far <= 2 && col(s) > 2, `${mode}: to column ${far}, then home ${bad}`);
  }
});

// ── The chest ───────────────────────────────────────────────────────────────

await section('The hidden chest opens once, is remembered for the visit, and is never needed', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  const engine = E.makeEngine(world, rooms[LIFT], 'sun');
  const body = { x: engine.chest.x + 0.5, y: engine.chest.y + 0.99, w: 0.55, h: 1.55, vx: 0, vy: 0 };
  ok(E.stepEngine(engine, DT, body).chest === 'chest', 'walking into it is an event');
  ok(!E.stepEngine(engine, DT, body).chest, 'only once');

  for (const mode of MODES) {
    const s = into(mode, LIFT);
    ok(!s.shrine.engine.found, `${mode}: shut on a new visit`);
    stand(s, 12.5, 10);
    wait(s, 0.3);
    if (mode === 'kids') tapCell(s, 14, 9);
    const got = until(s, () => s.shrine.engine.found, 4, () => { if (mode === 'classic') input.stickX = 0.8; });
    release();
    ok(got && s.shrine.cheer > 0 && s.particles.list.length > 0, `${mode}: walked to, with a cheer and a burst`);
    s.shrine.reset();
    ok(s.shrine.engine.found, `${mode}: Reset leaves it open`);
    s.shrine.goto(TREE);
    s.shrine.goto(LIFT);
    ok(s.shrine.engine.found, `${mode}: so does coming back to the room`);
    const t = into(mode, LIFT);
    ok(solve(t, LIFT, mode) != null, `${mode}: the room is finished without it`);
  }
});

// ── Room 8 ──────────────────────────────────────────────────────────────────

await section('A flower that keeps its light costs none, and takes no more taps', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  const room = rooms[TREE];
  const engine = E.makeEngine(world, room, 'sun');
  engine.staff = true;
  engine.lit = ['bridge', 'raise-me'];
  const eye = rel(room, 4.5, 9.9);
  ok(E.tapSprout(engine, 'root-flower', eye) === 'woke' && engine.lit.join() === 'bridge,raise-me', 'awake, and both lights kept');
  const p = E.sproutById(engine, 'root-flower');
  ok(E.tapSprout(engine, p.id, eye) === 'woke' && E.isOn(engine, p.id) && !E.targetAt(engine, p.x, p.y), 'it stays awake');
  E.resetRoom(engine);
  ok(!engine.woke.size, 'until Reset');
});

await section('The last door opens only for all three flowers', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  const engine = E.makeEngine(world, rooms[TREE], 'sun');
  const door = engine.doors.find(d => d.id === 'great');
  for (const left of FLOWERS) {
    engine.woke = new Set(FLOWERS.filter(f => f !== left));
    E.stepEngine(engine, 0.2, null);
    ok(!door.open, 'shut without ' + left);
  }
  engine.woke = new Set(FLOWERS);
  E.stepEngine(engine, 0.2, null);
  ok(door.open, 'open with all of them');
});

/** Every place on every footing, standing or jumping, from which `p` can be seen. */
function views(world, engine, p) {
  const room = engine.room;
  const out = [];
  for (let x = 1.3; x <= room.w - 1.3; x += 0.05) {
    for (let floor = 2; floor < room.h; floor++) {
      if (!inSolid(world, { ...rel(room, x, floor + 0.5), w: 0.05, h: 0.1 })) continue;
      for (let up = 0; up <= 2.5; up += 0.05) {
        const body = { ...rel(room, x, floor - up), w: 0.55, h: 1.55 };
        if (inSolid(world, body)) break;
        if (E.clearLine(world, { x: body.x, y: body.y - 1.1 }, E.sproutPoint(p), E.plantCells(p))) out.push({ x, floor, row: floor - up });
      }
    }
  }
  return out;
}

await section('Room 8: each flower has its own way of being woken', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  const room = rooms[TREE];
  const engine = E.makeEngine(world, room, 'sun');
  const [low, branch, crown] = FLOWERS.map(id => E.sproutById(engine, id));
  const start = { x: room.start.x + 0.5, y: room.start.y + 0.99 - 1.1 };
  ok(E.clearLine(world, start, E.sproutPoint(low), []), 'the low one is in view from the start');
  const got = views(world, engine, branch);
  ok(got.length > 0 && got.every(v => v.floor <= 6), `the branch one only from up high (${got.length} places, floors ${[...new Set(got.map(v => v.floor))]})`);
  ok(!views(world, engine, crown).length, 'the crown one is never seen straight');
  const shutter = engine.doors.find(d => d.id === 'shutter');
  for (const c of E.doorCells(shutter)) W.setTile(world, c.x, c.y, BLOCK.AIR);
  ok(!views(world, engine, crown).length, 'not even with its shutter open');
  engine.lit = ['crystal'];
  engine.turn.crystal = 1;
  ok(E.ray(engine, engine.crystals[0]).sprout?.id === crown.id, 'only the turned crystal reaches it');
  for (const c of E.doorCells(shutter)) W.setTile(world, c.x, c.y, BLOCK.SHRINE_DOOR);
  ok(!E.ray(engine, engine.crystals[0]).sprout, 'and not while the shutter is down');
});

await section('Room 8: the gap is not jumped, the gallery not climbed, the plate not stood on', () => {
  const { world, rooms } = buildShrine(SHRINES.forest);
  const room = rooms[TREE];
  const engine = E.makeEngine(world, room, 'sun');
  const got = leap(world, room, 5, 6, 1);
  ok(got.far < 11, `from the left gallery to column ${got.far.toFixed(1)}, the far side is 11`);
  for (const [from, dir] of [[2, 1], [7, -1], [7, 1], [9, 1]]) {
    const high = leap(world, room, from, 11, dir).high;
    ok(high > 6.5, `floor, column ${from}: up to row ${high.toFixed(1)}`);
  }
  // From the right gallery, running at the chute.
  const s = into('classic', TREE);
  let inside = false;
  stand(s, 12.5, 6);
  putLog(s, 6, 10);
  wait(s, 0.2);
  until(s, () => false, 3, () => {
    input.stickX = 1;
    input.sprint = true;
    input.jump = input._touchJump = !input._touchJump;
    inside ||= col(s) > 14.3 && row(s) < 9;
  });
  input._touchJump = input.sprint = false;
  release();
  const plate = engine.buttons[0];
  ok(!inside && !E.pressed(s.shrine.engine, s.shrine.engine.buttons[0], s.player) && plate.id === 'plate', 'he cannot get into the chute');
});

await section('Room 8: the log can only be pushed the right way, and stays in the chute', () => {
  for (const mode of MODES) {
    const s = into(mode, TREE);
    const { engine } = s.shrine;
    engine.lit = ['bridge'];
    wait(s, 1);
    stand(s, 8.5, 6);
    ok(act(s, { walk: 13, row: 5 }, mode), `${mode}: across the bridge`);
    wait(s, 1);
    ok(logAt(engine).x === 14 && logAt(engine).y === 7 && engine.doors.find(d => d.id === 'shutter').open,
      `${mode}: the log drops onto the plate and the shutter opens`);
  }
});

// ── Not passed without the key steps ────────────────────────────────────────

/** Random play for a while with something never done. Returns { passed, bad }. */
function play(mode, i, { staff = true, never = [], keep, seeds = 6, secs = 60 }) {
  let passed = 0;
  let bad = '';
  for (let seed = 1; seed <= seeds; seed++) {
    const rng = seededRng(seed * 17 + i);
    const s = enter(mode, i);
    const { engine } = s.shrine;
    engine.staff = staff;
    for (let t = 0; t < secs; t += DT) {
      if (rng() < DT * 1.6) mess(s, mode, rng, never);
      if (input._touchJump) input.jumpPressed = rng() < 0.3;
      frame();
      if (s.shrine.room !== i || engine.open || s.shrine.atEnd) { passed++; break; }
      keep?.(s);
      bad ||= wrong(s);
    }
    input._touchJump = false;
    release();
  }
  return { passed, bad };
}

await section('Without the staff rooms 7 and 8 are not passed', () => {
  for (const mode of MODES) {
    for (const i of NEW) {
      const got = play(mode, i, { staff: false });
      ok(!got.passed && !got.bad, `${mode} room ${i + 1} ${got.bad}`);
    }
  }
});

await section('With the staff, still not passed while one key step is left out', () => {
  // The log is put home whenever it reaches the place that would finish.
  const home = (there) => (s) => {
    const b = s.shrine.engine.blocks[0];
    if (there(logAt(s.shrine.engine))) {
      putLog(s, b.home.x - s.shrine.rooms[s.shrine.room].x0, b.home.y - s.shrine.rooms[s.shrine.room].y0);
    }
  };
  const cases = [
    [LIFT, 'his root never lit', { never: ['raise-me'] }],
    [LIFT, 'the log\'s root never lit', { never: ['raise-log'] }],
    [LIFT, 'the log never in its niche', { keep: home(at => at.x === 12 && at.y === 4) }],
    [TREE, 'the crystal never used', { never: ['crystal'] }],
    [TREE, 'the root never lifting', { never: ['raise-me'] }],
    [TREE, 'no bridge', { never: ['bridge'] }],
    [TREE, 'the log never in the chute', { keep: home(at => at.x === 14) }],
  ];
  for (const [i, name, how] of cases) {
    for (const mode of MODES) {
      const got = play(mode, i, { ...how, seeds: 3 });
      ok(!got.passed && !got.bad, `${mode} room ${i + 1}, ${name} ${got.bad}`);
    }
  }
});

await section('Long random play leaves him, the log and the roots sound', () => {
  for (const mode of MODES) {
    for (const i of NEW) {
      const rng = seededRng(911 * i + (mode === 'kids' ? 1 : 2));
      const s = into(mode, i);
      let bad = '';
      let rode = 0;
      for (let n = 0; n < 700 && !bad; n++) {
        if (s.shrine.room !== i) { s.shrine.goto(i); s.shrine.engine.staff = true; }
        if (rng() < 0.01) s.shrine.reset();
        // Often enough put on a root or the log sent to one, so that they ride.
        const p = s.shrine.engine.lifts[Math.floor(rng() * s.shrine.engine.lifts.length)];
        const x = p.at.x - s.shrine.rooms[i].x0;
        const y = p.at.y - s.shrine.rooms[i].y0 - s.shrine.engine.grown[p.id];
        if (rng() < 0.06) {
          const free = W.getTile(s.world, ...Object.values(rel(s.shrine.rooms[i], x, y))) === BLOCK.AIR;
          if (free && i === LIFT && rng() < 0.4 && !over(s.player, ...Object.values(rel(s.shrine.rooms[i], x, y)))) putLog(s, x, y);
          else {
            const was = { x: s.player.x, y: s.player.y };
            stand(s, x + 0.5, y + 1);
            if (inSolid(s.world, s.player)) Object.assign(s.player, was);
          }
        }
        mess(s, mode, rng);
        until(s, () => bad || s.shrine.room !== i, 0.1 + rng() * 0.9, () => {
          if (s.shrine.room !== i) return;
          if (s.player.lift) rode++;
          bad ||= wrong(s);
        });
      }
      input._touchJump = false;
      release();
      ok(!bad && rode > 50, `${mode} room ${i + 1}: ${bad || 'sound'}, ${rode} frames riding`);
    }
  }
});

await section('After any mess, Reset puts every part back and the written solution works', () => {
  for (const mode of MODES) {
    for (const i of NEW) {
      const good = [];
      for (let seed = 1; seed <= 3; seed++) {
        const rng = seededRng(seed * 13 + i);
        const s = into(mode, i);
        const room = s.shrine.rooms[i];
        s.shrine.reset();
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
        const reset = picture(s.world, room) === own && !engine.fed.size && !engine.woke.size && !engine.lit.length;
        good.push(reset && solve(s, i, mode) != null);
      }
      ok(good.every(Boolean), `${mode} room ${i + 1}: ${good.join(' ')}`);
    }
  }
});

await section('The debug menu\'s "Solve this room" leaves each door open and him beside the way out', () => {
  for (const i of NEW) {
    const s = into('classic', i);
    s.shrine.solve();
    wait(s, 0.5);
    const { engine } = s.shrine;
    const room = s.shrine.rooms[i];
    ok(engine.doors.every(d => d.open) && (engine.open || s.shrine.atEnd) && !wrong(s)
      && Math.abs(s.player.x - room.exit.x) < 3, `room ${i + 1} ${wrong(s)}`);
  }
});

await section('The keyboard: F reaches a root\'s knot', () => {
  const s = into('classic', LIFT);
  input.usePressed = true;
  frame();
  ok(s.shrine.engine.lit.join() === 'raise-me', 'F: ' + s.shrine.engine.lit);
});

S.leaveShrine();
finish('shrinerooms3');
