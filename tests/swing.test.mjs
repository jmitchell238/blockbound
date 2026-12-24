/**
 * Swinging at things: whatever is beside him is hit, up a step or down a hole,
 * never through anything solid; a tap turns him to it; and a wall goes up
 * behind a rabbit. Run: node tests/swing.test.mjs
 */
import { load, ok, section, finish, world, run, release, arena, input, STEP, BLOCK, W, Save, GC } from './lib/arena.mjs';

const { MOB, makeMob, spawnCritter, tryMeleeAttack, meleeCheck, hasLineOfSight } = await load('js/entities/mobs.js');
const { makeAnimal, ANIMALS } = await load('js/entities/animals.js');
const { TOOLS } = await load('js/content/tools.js');
const { WALL_TYPES, wallKind } = await load('js/content/walls.js');
const S = await load('js/core/worldSize.js');

let seed = 11;
Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

const s = await world('normal', 'Swing');
const { ui, inv, player } = s;
let X = 0;
let floor = 30;

const WEAPONS = ['hand', 'wood_pick', 'wood_sword', 'stone_sword', 'iron_sword', 'gold_sword', 'diamond_sword'];
const MONSTERS = Object.keys(MOB).filter(k => MOB[k].hostile);
const SMALL = [...Object.keys(MOB).filter(k => !MOB[k].hostile), ...Object.keys(ANIMALS)];
const KINDS = [...MONSTERS, ...SMALL];

function mode(m) { ui.controlMode = m; Save.setControlMode(m); }
function hold(id, n = 1) {
  inv.hotbar.fill(null);
  if (id != null && id !== 'hand') inv.hotbar[0] = { id, count: n };
  inv.selected = 0;
}
function fresh(weapon = 'hand', m = 'classic') {
  mode(m);
  release();
  input.kidsQueue = [];
  input.moveTarget = null;
  X = arena(s, floor).x;
  s.folk.length = 0;
  s.huntGoal = null;
  ui.toast = '';
  ui.toastT = 0;
  player.facing = 1;
  player.attackCd = 0;
  hold(weapon);
}
/** `dx` along from his column, `up` rows above the floor's top row of stone. */
const set = (dx, up, id) => W.setTile(s.world, X + dx, floor - up, id);
const tile = (dx, up) => W.getTile(s.world, X + dx, floor - up);

/** One of `kind`, its middle `dx` from the middle of his column, feet `feet` above the floor. */
function put(kind, dx, feet = 0, more) {
  const x = W.wrapX(X + dx) + 0.5;
  const y = floor - feet;
  let e;
  if (ANIMALS[kind]) {
    e = makeAnimal(kind, x, y);
    e.timer = 1e9;
    s.ents.animals.push(e);
  } else {
    e = makeMob(kind, x - 0.5, y);
    e.x = x;
    e.egg = true;
    (MOB[kind].hostile ? s.ents.hostiles : s.ents.critters).push(e);
  }
  return Object.assign(e, more);
}
/** One swing the way he faces. Did it hurt `e`? */
function swing(e) {
  const before = e.hp;
  player.attackCd = 0;
  tryMeleeAttack(player, inv, s.ents, s.world, 1);
  const hurt = e.hp < before || ![...s.ents.hostiles, ...s.ents.critters, ...s.ents.animals].includes(e);
  return hurt;
}
/** Every weapon against every kind; `build` sets the ground and returns the target. */
function everyone(build, want, name) {
  const wrong = [];
  for (const w of WEAPONS) {
    for (const k of KINDS) {
      fresh(w);
      const e = build(k);
      if (swing(e) !== want) wrong.push(w + '/' + k);
    }
  }
  ok(!wrong.length, `${name}: ${WEAPONS.length} weapons × ${KINDS.length} kinds${wrong.length ? ' — wrong: ' + wrong.join(', ') : ''}`);
}
/** A hole wide enough for the kind, its near side against his column. */
function hole(k) {
  const w = (ANIMALS[k] || MOB[k]).w;
  set(1, 0, BLOCK.AIR);
  if (w > 1) set(2, 0, BLOCK.AIR);
}

await section('every kind, with every weapon, is hit when it is beside him', () => {
  everyone(k => put(k, 1), true, 'on the flat');
  everyone(k => { hole(k); return put(k, 1, -1); }, true, 'in a one-deep hole');
  everyone(k => { set(1, 1, BLOCK.STONE); return put(k, 1, 1); }, true, 'a step up');
  everyone(k => { set(0, 1, BLOCK.STONE); player.y = floor - 1; return put(k, 1); }, true, 'a step down');
  everyone(k => { set(1, 2, BLOCK.STONE); return put(k, 1, 2); }, true, 'on a block at head height');
  everyone(k => { set(1, 1, BLOCK.HALF_STONE); return put(k, 1, 0.5); }, true, 'on a half block');
});

await section('behind him, and right on top of him', () => {
  everyone(k => put(k, -1), false, 'a swing does not reach behind');
  everyone(k => put(k, -0.4), true, 'but does hit one on top of him');
  everyone(k => { player.facing = -1; return put(k, -1); }, true, 'and behind is ahead once he turns');
});

/** What is open must be hit, and the same with the thing in the way must not. */
function stopped(name, build, block, min) {
  const leaked = [];
  let tried = 0;
  for (const w of WEAPONS) {
    for (const k of KINDS) {
      fresh(w);
      if (!swing(build(k))) continue;
      tried++;
      fresh(w);
      const e = build(k);
      block();
      if (swing(e)) leaked.push(w + '/' + k);
    }
  }
  ok(tried >= min && !leaked.length, `${name}: none of ${tried} that would otherwise hit${leaked.length ? ' — went through: ' + leaked.join(', ') : ''}`);
}

await section('never through anything solid', () => {
  // He leans on the wall and it stands against the other side.
  const beyond = (k) => {
    player.x = X + 1 - player.w / 2;
    const e = put(k, 2);
    e.x = X + 2 + (ANIMALS[k] || MOB[k]).w / 2;
    return e;
  };
  stopped('a wall', beyond, () => { for (let up = 1; up <= 3; up++) set(1, up, BLOCK.STONE); }, 25);
  stopped('a closed door', beyond, () => { set(1, 1, BLOCK.DOOR); set(1, 2, BLOCK.DOOR_TOP); set(1, 3, BLOCK.STONE); }, 25);
  const under = (k) => {
    for (let dx = -2; dx <= 3; dx++) for (let d = 1; d <= 3; d++) set(dx, -d, BLOCK.AIR);
    for (let dx = -2; dx <= 3; dx++) set(dx, 0, BLOCK.AIR);
    return put(k, 1, -1 - (ANIMALS[k] || MOB[k]).h);
  };
  stopped('a floor', under, () => { for (let dx = -2; dx <= 3; dx++) set(dx, 0, BLOCK.STONE); }, 10);
  stopped('a ceiling', k => put(k, 0.4, 3), () => { for (let dx = -3; dx <= 3; dx++) set(dx, 3, BLOCK.STONE); }, 5);
  // A fence is open air to a swing, as it always was. Monsters cannot bite over one.
  everyone(k => { set(1, 1, BLOCK.FENCE); return put(k, 1); }, true, 'a fence does not stop it');
});

await section('across the world\'s wrap edge', () => {
  for (const [px, face] of [[S.WORLD_W - 1, 1], [0, -1]]) {
    player.x = px + 0.5;
    everyone(k => { player.facing = face; return put(k, face); }, true, `from column ${px}`);
    player.x = px + 0.5;
    everyone(k => { player.facing = face; set(face, 0, BLOCK.AIR); return put(k, face, -1); }, true, `into a hole over the edge from ${px}`);
  }
  player.x = 100.5;
});

await section('how far, on level ground', () => {
  // Centre to centre: [monsters, rabbits and farm animals].
  const FAR = {
    hand: [2.05, 1.5], wood_pick: [1.79, 1.38], wood_sword: [2.3, 1.9], stone_sword: [2.4, 2.0],
    iron_sword: [2.55, 2.16], gold_sword: [2.6, 2.2], diamond_sword: [2.65, 2.27],
  };
  for (const w of WEAPONS) {
    const wrong = [];
    for (const k of KINDS) {
      const d = FAR[w][MONSTERS.includes(k) ? 0 : 1];
      for (const [at, want] of [[d, true], [d + 0.12, false]]) {
        fresh(w);
        const e = put(k, 1);
        e.x = X + 0.5 + at;
        if (swing(e) !== want) wrong.push(`${k} at ${at.toFixed(2)}`);
      }
    }
    ok(!wrong.length, `${w}: monsters to ${FAR[w][0]}, small ones to ${FAR[w][1]}${wrong.length ? ' — wrong: ' + wrong.join(', ') : ''}`);
  }
});

await section('what can bite him, he can hit', () => {
  const grounds = {
    'flat': () => {},
    'holes either side': () => { set(1, 0, BLOCK.AIR); set(-1, 0, BLOCK.AIR); },
    'steps either side': () => { set(1, 1, BLOCK.STONE); set(-1, 1, BLOCK.HALF_STONE); },
    'him on a block': () => { set(0, 1, BLOCK.STONE); player.y = floor - 1; },
    'him in a hole': () => { set(0, 0, BLOCK.AIR); player.y = floor + 1; },
    'a low roof': () => { for (let dx = -3; dx <= 3; dx++) if (dx) set(dx, 2, BLOCK.STONE); },
  };
  for (const [name, make] of Object.entries(grounds)) {
    const unfair = [];
    let bites = 0;
    for (const k of MONSTERS) {
      for (let dx = -1.4; dx <= 1.4; dx += 0.1) {
        for (let feet = -1.4; feet <= 1.4; feet += 0.1) {
          fresh();
          make();
          const x = player.x + dx;
          const y = player.y - feet;
          // The same three things its bite asks.
          const reach = k === 'skeleton' ? 1.35 : 1.2;
          if (Math.hypot(dx, feet) >= reach) continue;
          if (!hasLineOfSight(s.world, x, y - MOB[k].h * 0.5, player.x, player.y - player.h * 0.45)) continue;
          bites++;
          for (const w of ['hand', 'wood_pick']) {
            if (meleeCheck(s.world, player, TOOLS[w], { kind: k, x, y }, false) !== 'hit') unfair.push(`${w}/${k} ${dx.toFixed(1)},${feet.toFixed(1)}`);
          }
        }
      }
    }
    ok(bites && !unfair.length, `${name}: all ${bites} places it could bite from${unfair.length ? ' — safe from him: ' + unfair.slice(0, 5).join('; ') : ''}`);
  }
});

await section('friends are never hurt', () => {
  for (const w of ['hand', 'diamond_sword']) {
    for (const k of Object.keys(ANIMALS)) {
      for (const more of [{ tame: true }, { fed: 1 }]) {
        fresh(w);
        ok(!swing(put(k, 1, 0, more)), `${w}: a ${more.tame ? 'tame' : 'fed'} ${k}`);
      }
    }
  }
  for (const m of ['classic', 'kids']) {
    fresh('diamond_sword', m);
    const d = put('donkey', 1, 0, { tame: true });
    const c = put('chicken', 1, 0, { tame: true });
    tap(1, 1);
    player.ride = null;
    ok(d.hp === 8 && c.hp === 8, `${m}: a tap on tame ones`);
  }
  fresh('diamond_sword');
  const v = { kind: 'builder', x: X + 1.5, y: floor, w: 0.6, h: 1.55, hp: 8 };
  s.folk.push(v);
  tryMeleeAttack(player, inv, s.ents, s.world, 1);
  ok(v.hp === 8 && s.folk.includes(v), 'and a villager');
});

function tap(dx, up) {
  input.tapPlace = { tx: X + dx, ty: floor - up };
  GC.gameUpdate(STEP);
}
/** Holds the thing still (and about) while time passes. */
function hold2(e, secs) {
  const { x, y } = e;
  for (let t = 0; t < secs; t += STEP) {
    Object.assign(e, { x, y, vx: 0, invulnT: 0 });
    player.invuln = 0;
    run(s, STEP, { wild: true });
    s.ents.hostiles = s.ents.hostiles.filter(h => h.egg);
  }
}

for (const m of ['classic', 'kids']) {
  await section(`${m}: a tap turns him to it`, () => {
    for (const k of ['rabbit', 'zombie', 'sheep']) {
      fresh('wood_sword', m);
      const e = put(k, -1);
      tap(-1, 1);
      ok(player.facing === -1 && e.hp < e.maxHp || player.facing === -1 && k === 'sheep' && e.hp < 8, `${k} behind him: turned and hit`);
    }
    fresh('hand', m);
    set(1, 0, BLOCK.AIR);
    const r = put('rabbit', 1, -1);
    tap(1, 0);
    ok(r.hp < r.maxHp, 'a bare hand on a rabbit in a hole');
  });

  await section(`${m}: walls go up behind a harmless creature`, () => {
    const wall = Object.values(WALL_TYPES)[0].item;
    for (const k of ['rabbit', 'sheep']) {
      fresh(null, m);
      hold(wall, 5);
      const e = put(k, 2);
      const at = [e.x, e.y];
      tap(2, 1);
      ok(W.getWall(s.world, X + 2, floor - 1) === wallKind(wall) && inv.hotbar[0].count === 4, `${k}: the wall is up`);
      ok((e.hp === e.maxHp || e.hp === 8) && Math.abs(e.x - at[0]) < 0.2, `${k}: not hit and not moved`);
      player.attackCd = 0;
      tap(2, 1);
      ok(ui.toast === 'Hold it to take it down' && (e.hp === e.maxHp || e.hp === 8), `${k}: tapped again, he is told to hold`);
      input.placeTx = X + 2;
      input.placeTy = floor - 1;
      input.pointerDown = input.holdMining = true;
      GC.turnStep(s, STEP);
      input.pointerDown = input.holdMining = false;
      input.placeTx = input.placeTy = null;
      ok(!W.getWall(s.world, X + 2, floor - 1) && (e.hp === e.maxHp || e.hp === 8), `${k}: and holding takes it down`);
      W.setWall(s.world, X + 2, floor - 1, 0);
    }
    fresh(null, m);
    hold(wall, 5);
    const z = put('zombie', 1);
    tap(1, 1);
    ok(z.hp < z.maxHp && !W.getWall(s.world, X + 1, floor - 1) && inv.hotbar[0].count === 5, 'a monster is still hit');
  });
}

await section('kids: just out of reach', () => {
  fresh('hand', 'kids');
  const z = put('zombie', 2);
  z.x = X + 0.5 + 2.3;
  z.atkCd = 1e9;
  tap(2, 1);
  ok(z.hp === z.maxHp && (input.kidsQueue || []).some(a => a.kind === 'go'), 'he sets off toward it');
  hold2(z, 1.5);
  ok(z.hp < z.maxHp && !input.kidsQueue.length && !s.huntGoal, 'and swings once he is near enough');
  const hp = z.hp;
  z.x += 3;
  hold2(z, 1.5);
  ok(z.hp === hp && Math.abs(player.x - z.x) > 2.5, 'one swing: he does not chase');

  const walking = () => {
    fresh('hand', 'kids');
    const e = put('zombie', 2);
    e.x = X + 0.5 + 2.3;
    e.atkCd = 1e9;
    tap(2, 1);
    return e;
  };
  let e = walking();
  input.keys.a = true;
  GC.gameUpdate(STEP);
  input.keys = {};
  hold2(e, 1);
  ok(e.hp === e.maxHp && !s.huntGoal, 'steering calls it off');
  e = walking();
  tap(-5, 1);
  hold2(e, 1.5);
  ok(e.hp === e.maxHp && !s.huntGoal && player.x < X + 0.5, 'so does a new tap');
  e = walking();
  e.x += 4;
  hold2(e, 3);
  ok(e.hp === e.maxHp && !s.huntGoal && !input.kidsQueue.length && ui.toast === 'Too far to hit', `if it got away he says so (${ui.toast})`);

  fresh('hand', 'kids');
  set(2, 0, BLOCK.AIR);
  e = put('rabbit', 2, -1);
  tap(2, 0);
  hold2(e, 1.5);
  ok(e.hp < e.maxHp && player.y === floor, 'one in a hole a step off: he goes to the edge, not in, and hits it');

  fresh('hand', 'kids');
  for (let up = 1; up <= 3; up++) set(1, up, BLOCK.STONE);
  e = put('zombie', 2);
  e.x = X + 2.3;
  const x = player.x;
  tap(2, 1);
  ok(ui.toast === 'Can’t reach it' && !input.kidsQueue.length && e.hp === e.maxHp, `behind a wall: a plain word (${ui.toast})`);
  ok(player.x === x, 'and he stays where he is');

  // Never into danger for the sake of a swing.
  for (const [what, dig] of [
    ['lava', () => { set(1, 0, BLOCK.LAVA); }],
    ['magma', () => { set(1, 0, BLOCK.MAGMA); }],
    ['lava down a step', () => { set(1, 0, BLOCK.AIR); set(1, -1, BLOCK.LAVA); }],
    ['a deep gap', () => { for (let d = 0; d < 4; d++) set(1, -d, BLOCK.AIR); }],
  ]) {
    fresh('hand', 'kids');
    dig();
    e = put('zombie', 2);
    e.x = X + 0.5 + 2.3;
    e.atkCd = 1e9;
    const at = player.x;
    tap(2, 1);
    hold2(e, 1);
    ok(player.x === at && player.y === floor && !s.huntGoal && ui.toast === 'Too far to hit', `${what} between: he stays put and says so (${ui.toast})`);
    for (let d = 0; d < 4; d++) set(1, -d, BLOCK.STONE);
  }

  fresh('hand', 'kids');
  e = put('rabbit', 0.4, 3);
  tap(0, 4);
  ok(ui.toast === 'Too far to hit' && !input.kidsQueue.length, `high up: ${ui.toast}`);
});

finish('swing');
