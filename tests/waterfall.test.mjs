/** Falling into water: two deep or more breaks the fall, a puddle does not (bb-836). */
import { load, ok, section, finish, BLOCK, W, world as makeWorld, input, release, arena } from './lib/arena.mjs';

const { updatePlayer } = await load('js/player/index.js');
const s = await makeWorld();
const p = s.player;
const BOOTS = [null, null, null, { id: 'cloud_boots' }];

let floor = 30;
let x0 = 0;
/** Flat stone with a pool `deep` rows deep in it (0 is dry ground), him `high` above it. */
function drop(high, deep, boots = false) {
  ({ floor, x: x0 } = arena(s, 40));
  for (let dx = -3; dx <= 3; dx++) {
    for (let y = floor; y < floor + deep; y++) W.setTile(s.world, x0 + dx, y, BLOCK.WATER);
    W.setTile(s.world, x0 + dx, floor + deep, BLOCK.STONE);
  }
  Object.assign(p, {
    x: x0 + 0.5, y: floor - high, vx: 0, vy: 0, fallDist: 0, fallVy: 0, airY: null, airJumped: false,
    jumpWas: false, onGround: false, coyote: 0, jumpBuf: 0, swimming: 0, inBoat: false, ride: null,
    flying: false, safe: false, noFall: false, softLand: false, godMode: false, worn: boots ? BOOTS : [null, null, null, null],
    hp: p.maxHp, invuln: 0,
  });
}
/** Steps him for `secs`, and says how much falls hurt. */
function play(secs, dt) {
  let hurt = 0;
  for (let t = 0; t < secs; t += dt) {
    const r = updatePlayer(p, s.world, input, dt, 'hand');
    if (r.fall) hurt += r.hurt;
  }
  return hurt;
}
const fall = (high, deep, dt) => { drop(high, deep); release(); return play(6, dt); };
/** A jump in the air half way down, with the Cloud Boots. */
function doubleJump(high, deep, dt) {
  drop(high, deep, true);
  release();
  play(0.3, dt);
  Object.assign(input, { jump: true, jumpByHand: true });
  updatePlayer(p, s.world, input, dt, 'hand');
  release();
  return play(6, dt);
}

const STEPS = [1 / 60, 1 / 30, 0.05];
const HIGH = [5, 6.3, 9.7, 14.45, 22];

await section('into water two deep or more, from a height', () => {
  for (const deep of [2, 3, 8]) {
    const bad = [];
    for (const high of HIGH) for (const dt of STEPS) if (fall(high, deep, dt)) bad.push(`${high} at ${dt.toFixed(3)}`);
    ok(!bad.length && p.y > floor + 1, `${deep} deep: nothing hurts ${bad.slice(0, 4).join(', ')}`);
  }
});

await section('onto dry ground, or into a puddle, as before', () => {
  // What the game did before: five a row past the first 3.75, 40 at most.
  for (const [deep, name] of [[0, 'dry ground'], [1, 'a one-deep puddle']]) {
    for (const high of [3, 7, 9.7, 22]) {
      const hurt = fall(high, deep, 1 / 60);
      const want = (high + deep - 3.75) * 5;
      ok(Math.abs(hurt - Math.max(0, want)) <= 4, `${high} onto ${name} hurts ${hurt}`);
    }
  }
});

await section('with the Cloud Boots', () => {
  for (const dt of STEPS) {
    const wet = doubleJump(20, 3, dt);
    ok(!wet, `a second jump and then water: nothing hurts (${wet})`);
  }
  ok(doubleJump(20, 0, 1 / 60) > 0, 'a second jump and then dry ground still hurts');
  // Out of the pool, an ordinary hop is measured from where it starts.
  doubleJump(20, 3, 1 / 60);
  Object.assign(p, { x: x0 + 6.5, y: floor, vx: 0, vy: 0 });
  play(0.5, 1 / 60);
  Object.assign(input, { jump: true, jumpByHand: true });
  play(0.1, 1 / 60);
  release();
  ok(!play(2, 1 / 60) && p.hp === p.maxHp, 'and a hop afterwards hurts nothing');
});

finish('waterfall');
