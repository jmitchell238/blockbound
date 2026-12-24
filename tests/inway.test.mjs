/**
 * A block going where a harmless creature is: it hops aside, unhurt and inside
 * nothing, and the block goes down. With nowhere to go, nothing is placed and
 * he is told who is in the way. Run: node tests/inway.test.mjs
 */
import { load, ok, section, finish, world, run, release, arena, input, STEP, BLOCK, W, Save, GC } from './lib/arena.mjs';

const { BLOCK_META, isFence, isGate } = await load('js/content/blocks.js');
const { blocksWay, bodySolid } = await load('js/world/trees.js');
const { makeAnimal } = await load('js/entities/animals.js');
const { makeMob, spawnCritter } = await load('js/entities/mobs.js');
const { makeWalker } = await load('js/interact/villagers.js');
const { makeWay } = await load('js/entities/makeWay.js');
const S = await load('js/core/worldSize.js');

let seed = 4;
Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const s = await world('normal', 'In the way');
const { ui, inv } = s;
let floor = 30;
let X = 0;

function mode(m) { s.ui.controlMode = m; Save.setControlMode(m); }
function hold(id, n = 20) {
  inv.hotbar.fill(null);
  if (id != null) inv.hotbar[0] = { id, count: n };
  inv.selected = 0;
}
const held = () => (inv.hotbar[0] ? inv.hotbar[0].count : 0);
function fresh(m = 'classic', id = BLOCK.STONE) {
  mode(m);
  release();
  input.kidsQueue = [];
  input.moveTarget = null;
  X = arena(s, floor).x;
  s.folk.length = 0;
  ui.toast = '';
  ui.toastT = 0;
  s.player.placeCooldown = 0;
  s.player.attackCd = 0;
  hold(id);
}
/** `dx` along from him, `up` above the floor tile (0 is the floor's top row of stone). */
const set = (dx, up, id) => W.setTile(s.world, X + dx, floor - up, id);
const tile = (dx, up) => W.getTile(s.world, X + dx, floor - up);
const rabbit = (dx, up = 1) => {
  spawnCritter(s.ents, X + dx, floor - up + 1);
  return s.ents.critters.at(-1);
};
const beast = (kind, dx, up = 1, more) => {
  const a = Object.assign(makeAnimal(kind, W.wrapX(X + dx) + 0.5, floor - up + 1), more);
  a.timer = 1e9;
  s.ents.animals.push(a);
  return a;
};
const tap = (dx, up) => {
  input.tapPlace = { tx: X + dx, ty: floor - up };
  GC.gameUpdate(STEP);
};

/** Is any part of the body (but its very edge) inside something that stops it? */
function inside(e) {
  const solid = s.ents.animals.includes(e)
    ? (x, y) => blocksWay(s.world, x, y) || isFence(W.getTile(s.world, x, y))
    : (x, y) => bodySolid(s.world, x, y);
  for (let y = Math.floor(e.y - e.h + 0.1); y <= Math.floor(e.y - 0.1); y++) {
    for (let x = Math.floor(e.x - e.w / 2 + 0.1); x <= Math.floor(e.x + e.w / 2 - 0.1); x++) {
      if (solid(W.wrapX(x), y)) return true;
    }
  }
  return false;
}
/** Two seconds on, still there, unhurt and never inside anything. */
function safe(e, name) {
  const list = s.ents.animals.includes(e) ? s.ents.animals : s.ents.critters;
  let stuck = inside(e);
  for (let t = 0; t < 2; t += STEP) {
    run(s, STEP);
    stuck ||= inside(e);
  }
  ok(list.includes(e) && e.hp === e.maxHp, `${name}: unhurt and still about`);
  ok(!stuck && e.y < floor + 4 && e.y > 2, `${name}: inside nothing for 2 seconds (at ${e.x.toFixed(2)}, ${e.y.toFixed(2)})`);
}

for (const m of ['classic', 'kids']) {
  await section(`${m}: a rabbit in a one-deep hole`, () => {
    fresh(m);
    set(2, 0, BLOCK.AIR);
    const r = rabbit(2, 0);
    tap(2, 0);
    ok(tile(2, 0) === BLOCK.STONE && held() === 19, 'the block goes down');
    ok(r.y <= floor, 'the rabbit is up out of it');
    safe(r, 'rabbit');
  });

  await section(`${m}: on flat ground, and a tap beside one`, () => {
    fresh(m);
    const r = rabbit(2);
    tap(2, 1);
    ok(tile(2, 1) === BLOCK.STONE, 'the block goes down where it sat');
    ok(Math.abs(W.wrapDeltaX(r.x, X + 2.5)) > 0.6 || r.y <= floor - 1, 'the rabbit hopped beside or on top');
    safe(r, 'rabbit');
    fresh(m);
    const n = rabbit(3);
    tap(2, 1);
    ok(tile(2, 1) === BLOCK.STONE && n.hp === n.maxHp, 'a tap next to a rabbit builds, and it is not hit');
  });

  await section(`${m}: against a wall`, () => {
    fresh(m);
    for (let up = 1; up <= 4; up++) set(3, up, BLOCK.STONE);
    const r = rabbit(2);
    tap(2, 1);
    ok(tile(2, 1) === BLOCK.STONE, 'the block goes down');
    ok(r.x < X + 3, 'it stays this side of the wall');
    safe(r, 'rabbit');
  });

  await section(`${m}: in a fenced pen`, () => {
    for (const make of [() => rabbit(3), () => beast('chicken', 3)]) {
      fresh(m);
      set(1, 1, BLOCK.FENCE);
      set(6, 1, BLOCK.FENCE);
      const a = make();
      tap(3, 1);
      ok(tile(3, 1) === BLOCK.STONE, 'the block goes down');
      ok(a.x > X + 2 && a.x < X + 6, `it is still in the pen (x ${(a.x - X).toFixed(2)})`);
      safe(a, a.kind);
    }
    fresh(m);
    set(1, 1, BLOCK.FENCE);
    set(3, 1, BLOCK.FENCE);
    const r = rabbit(2);
    tap(2, 1);
    ok(tile(2, 1) === BLOCK.STONE && Math.floor(r.x) === X + 2 && r.y <= floor - 1, 'a one-space pen: it goes on top, inside');
  });

  await section(`${m}: nowhere to go`, () => {
    fresh(m);
    set(2, 0, BLOCK.AIR);
    for (let dx = 1; dx <= 9; dx++) set(dx, 1, BLOCK.STONE);
    const r = rabbit(2, 0);
    tap(2, 0);
    ok(tile(2, 0) === BLOCK.AIR && held() === 20, 'nothing is placed or used up');
    ok(ui.toast === 'A rabbit is in the way', `he is told why (${ui.toast})`);
    ok(Math.floor(r.x) === X + 2 && r.y === floor + 1 && r.hp === r.maxHp, 'the rabbit stays in its hole, unhurt');
    ok(!(input.kidsQueue || []).some(a => a.kind === 'place'), 'and no job is left waiting');
  });

  await section(`${m}: beds, doors and big animals`, () => {
    fresh(m, BLOCK.DOOR);
    const sheep = beast('sheep', 3);
    tap(3, 1);
    ok(tile(3, 1) === BLOCK.DOOR && tile(3, 2) === BLOCK.DOOR_TOP, 'a door goes down where a wild sheep stood');
    safe(sheep, 'sheep');
    fresh(m, BLOCK.DOOR);
    const low = rabbit(2);
    tap(2, 1);
    ok(tile(2, 1) === BLOCK.DOOR, 'and where a rabbit sat');
    safe(low, 'rabbit');
    fresh(m, BLOCK.BED);
    const r = rabbit(3);
    tap(2, 1);
    ok(BLOCK_META[tile(2, 1)].walkThrough && BLOCK_META[tile(3, 1)].walkThrough, 'a wide bed goes down over a rabbit');
    safe(r, 'rabbit');
    fresh(m);
    const cow = beast('cow', 3);
    tap(3, 1);
    ok(tile(3, 1) === BLOCK.STONE, 'a block goes down where a wild cow stood');
    safe(cow, 'cow');
  });

  await section(`${m}: a monster is still hit`, () => {
    fresh(m);
    const z = makeMob('zombie', X + 1, floor);
    s.ents.hostiles.push(z);
    z.egg = true;
    tap(1, 1);
    ok(z.hp < z.maxHp && tile(1, 1) === BLOCK.AIR && held() === 20, 'he swings at it and nothing is built');
  });

  await section(`${m}: other things in hand are as before`, () => {
    fresh(m, null);
    let r = rabbit(1);
    tap(1, 1);
    ok(r.hp < r.maxHp, 'an empty hand still hits a rabbit');
    fresh(m, BLOCK.BAMBOO);
    const p = beast('redpanda', 2);
    tap(2, 1);
    ok(p.fed === 1 && tile(2, 1) === BLOCK.AIR, 'bamboo tapped on a red panda feeds it');
    fresh(m);
    const d = beast('donkey', 2, 1, { tame: true });
    tap(2, 1);
    ok(s.player.ride === d && tile(2, 1) === BLOCK.AIR, 'a friendly donkey is still ridden');
    s.player.ride = null;
    fresh(m);
    r = rabbit(0);
    tap(0, 1);
    ok(tile(0, 1) === BLOCK.AIR, 'nothing is built inside his own body');
  });
}

await section('kids: a queued build, when he gets there', () => {
  fresh('kids');
  const r = rabbit(9);
  tap(9, 1);
  ok(tile(9, 1) === BLOCK.AIR && (input.kidsQueue || []).some(a => a.kind === 'place'), 'far off: it is queued');
  for (let t = 0; t < 8 && tile(9, 1) === BLOCK.AIR; t += STEP) {
    r.x = W.wrapX(X + 9) + 0.5;
    r.y = floor;
    run(s, STEP);
  }
  ok(tile(9, 1) === BLOCK.STONE, 'he walks there and builds');
  safe(r, 'rabbit');

  fresh('kids');
  for (let dx = 4; dx <= 14; dx++) set(dx, 2, BLOCK.STONE);
  set(9, 0, BLOCK.AIR);
  const q = rabbit(9, 0);
  tap(9, 0);
  for (let t = 0; t < 8 && (input.kidsQueue || []).length; t += STEP) {
    q.x = W.wrapX(X + 9) + 0.5;
    q.y = floor + 1;
    q.vx = 0;
    run(s, STEP);
  }
  ok(tile(9, 0) === BLOCK.STONE && q.hp === q.maxHp && !inside(q), 'queued under a low roof: built, the rabbit not hurt or shut in');
});

await section('across the world\'s wrap edge', () => {
  floor = 30;
  for (const [px, dx] of [[S.WORLD_W - 1, 1], [0, -1]]) {
    for (const m of ['classic', 'kids']) {
      s.player.x = px + 0.5;
      fresh(m);
      set(dx, 0, BLOCK.AIR);
      const r = rabbit(dx, 0);
      r.x = W.wrapX(X + dx) + 0.5;
      tap(dx, 0);
      ok(tile(dx, 0) === BLOCK.STONE && r.x >= 0 && r.x < S.WORLD_W, `${m}: built at column ${W.wrapX(X + dx)}, rabbit inside the world`);
      safe(r, 'rabbit');
    }
  }
  s.player.x = 100.5;
});

await section('names, pets and villagers', () => {
  const box = (dx) => [[X + dx, floor - 1, BLOCK.STONE]];
  const shut = () => { for (let dx = -2; dx <= 9; dx++) set(dx, 2, BLOCK.STONE); for (const dx of [1, 3]) set(dx, 1, BLOCK.STONE); };
  for (const [kind, more, words] of [['redpanda', {}, 'A red panda is in the way'], ['redpanda', { name: 'Mochi', tame: true }, 'Mochi is in the way'], ['chicken', {}, 'A chicken is in the way']]) {
    fresh();
    shut();
    beast(kind, 2, 1, more);
    ok(makeWay(s.ents, s.folk, s.world, box(2)).why === words, words);
  }
  fresh();
  const v = makeWalker({ kind: 'builder' }, [X + 2, floor]);
  s.folk.push(v);
  makeWay(s.ents, s.folk, s.world, box(2)).go();
  set(2, 1, BLOCK.STONE);
  ok(Math.floor(v.x) !== X + 2 || v.y === floor - 1, 'a villager steps out of the way of a queued block');
  ok(Number.isInteger(v.y) && blocksWay(s.world, Math.floor(v.x), v.y) && !blocksWay(s.world, Math.floor(v.x), v.y - 1), 'onto somewhere to stand');
});

await section('a gate is never hopped', () => {
  fresh();
  const gate = Object.keys(BLOCK_META).map(Number).find(isGate);
  set(1, 1, gate);
  set(3, 1, gate);
  set(2, 2, BLOCK.STONE);
  const r = rabbit(2);
  ok(makeWay(s.ents, s.folk, s.world, [[X + 2, floor - 1, BLOCK.STONE]]).why, 'no room inside two gates: it is not put outside');
  ok(Math.floor(r.x) === X + 2, 'and stays');
});

finish('in the way');
