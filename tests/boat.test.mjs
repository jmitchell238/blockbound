/** Launching the boat: from the water or the bank, by tap, F and button, and never lost or doubled. */
import { load, ok, section, finish, BLOCK, W, Save, GC, Inv, input, world as makeWorld, run, release, arena } from './lib/arena.mjs';

const B = await load('js/interact/boat.js');
const Sys = await load('js/systems/autosave.js');
const KEYS = await load('js/input/keys.js');
const M = await load('js/entities/animals.js');
const Riding = await load('js/entities/riding.js');

let s = await makeWorld();
let floor = 30;
let x0 = 0;
let said = [];

const mode = (m) => { Save.setControlMode(m); s.ui.controlMode = m; };
const count = () => s.inv.hotbar.concat(s.inv.bag).reduce((n, q) => n + (q && q.id === 'boat' ? q.count : 0), 0);
const boats = () => count() + (s.player.inBoat ? 1 : 0)
  + s.ents.drops.filter((d) => d.id === 'boat').reduce((n, d) => n + d.count, 0);

/** Steps the game, keeping every word said on the way. */
function go(secs) {
  for (let t = 0; t < secs - 1e-9; t += 0.05) {
    run(s, 0.05);
    if (s.ui.toast && said[said.length - 1] !== s.ui.toast) said.push(s.ui.toast);
  }
}
const heard = (words) => said.includes(words);
const forget = () => { said = []; s.ui.toast = ''; s.ui.toastT = 0; };

/** Flat stone, him in the middle with one boat in hand. */
function fresh(m = 'classic') {
  ({ floor, x: x0 } = arena(s));
  mode(m);
  s.inv.hotbar.fill(null);
  s.inv.bag.fill(null);
  s.inv.hotbar[0] = { id: 'boat', count: 1 };
  Inv.selectHotbar(s.inv, 0);
  Object.assign(s.player, { inBoat: false, ride: null, flying: false, sit: null, facing: 1, onGround: true, boatHop: null });
  s._hadBoat = false;
  s.boatGoal = s.sitGoal = null;
  input.kidsQueue = [];
  input.moveTarget = null;
  s.ui.showTouch = false;
  s.ui.bagOpen = false;
}

const set = (dx, y, id) => W.setTile(s.world, x0 + dx, y, id);
/**
 * Water on side `side`, past `gap` blocks of bank, `wide` across and `depth` deep,
 * its surface `down` rows under the bank.
 */
function pool({ side = 1, gap = 0, down = 0, depth = 3, wide = 6, id = BLOCK.WATER } = {}) {
  for (let i = 0; i < wide; i++) {
    const dx = side * (gap + 1 + i);
    for (let y = floor; y < floor + down; y++) set(dx, y, BLOCK.AIR);
    for (let y = floor + down; y < floor + down + depth; y++) set(dx, y, id);
    set(dx, floor + down + depth, BLOCK.STONE);
  }
}
const stand = (dx = 0, y = floor) => Object.assign(s.player, { x: x0 + dx + 0.5, y, vx: 0, vy: 0, fallDist: 0 });
const tap = (dx, y = floor) => { input.tapPlace = { tx: W.wrapX(x0 + dx), ty: y }; go(0.05); };
const press = () => { input.usePressed = true; go(0.05); };
const WAYS = {
  F: () => press(),
  button: () => { s.ui.showTouch = true; go(0.05); if (s.ui.touchAct?.label === 'Launch') press(); s.ui.showTouch = false; },
  tap: (side, gap, down) => tap(side * (gap + 1), floor + down),
};
const hold = (action, secs) => {
  const key = KEYS.keysFor(input.bindings, action)[0];
  input.keys[key] = true;
  go(secs);
  input.keys[key] = false;
};
/** Aboard on water, not hurt, and still aboard two seconds on with nothing picked up. */
function afloat() {
  const p = s.player;
  const hp = p.hp;
  const wet = () => W.getTile(s.world, Math.floor(p.x), p.y - 0.05) === BLOCK.WATER
    && !W.isSolid(s.world, Math.floor(p.x), p.y - p.h + 0.05);
  if (!p.inBoat || !wet()) return false;
  go(2);
  return p.inBoat && wet() && p.hp >= hp && !heard('Picked up boat') && count() === 0 && boats() === 1;
}

await section('From the bank', () => {
  for (const m of ['classic', 'kids']) {
    for (const [way, launch] of Object.entries(WAYS)) {
      const bad = [];
      let n = 0;
      for (const side of [1, -1]) {
        for (const gap of [0, 1]) {
          for (const down of [0, 1, 2]) {
            for (const depth of [1, 2, 3, 4]) {
              n++;
              fresh(m);
              pool({ side, gap, down, depth });
              s.player.facing = side;
              go(0.3);
              forget();
              launch(side, gap, down);
              if (!afloat()) bad.push(`side ${side} gap ${gap} down ${down} deep ${depth}: ${said.join('/')}`);
            }
          }
        }
      }
      ok(!bad.length, `${m} ${way}: both sides, gap 0 and 1, level and step down, 1 to 4 deep (${bad[0] || n + ' cases'})`);
    }
  }
});

await section('Two blocks away is too far for F and the button', () => {
  for (const m of ['classic', 'kids']) {
    for (const side of [1, -1]) {
      fresh(m);
      pool({ side, gap: 2 });
      s.player.facing = side;
      go(0.3);
      forget();
      s.ui.showTouch = true;
      go(0.05);
      const shown = s.ui.touchAct?.label === 'Launch';
      s.ui.showTouch = false;
      press();
      ok(!shown && !s.player.inBoat && heard(B.NEED_WATER) && boats() === 1, `${m} side ${side}: says to get next to water`);
    }
  }
  fresh();
  pool({ gap: 2 });
  forget();
  tap(3);
  ok(!s.player.inBoat && heard(B.GET_CLOSER) && s.player.x === x0 + 0.5, 'classic: a tap on water out of reach says to get closer');
  fresh();
  pool({ down: 3 });
  forget();
  press();
  ok(!s.player.inBoat && heard(B.NEED_WATER), 'water three steps down is not a bank');
});

await section('Standing and swimming in it', () => {
  for (const depth of [1, 2, 3, 4]) {
    for (const [way, launch] of Object.entries(WAYS)) {
      for (const where of ['bottom', 'swimming']) {
        fresh();
        // He is in the middle of the pool.
        for (let dx = -3; dx <= 3; dx++) {
          for (let y = floor; y < floor + depth; y++) set(dx, y, BLOCK.WATER);
        }
        stand(0, where === 'bottom' ? floor + depth : floor + Math.min(depth, 0.9));
        go(0.05);
        forget();
        if (way === 'tap') tap(0, floor);
        else launch();
        ok(afloat() && Math.abs(s.player.y - floor - 0.2) < 0.3, `${depth} deep, ${where}, ${way}: aboard on the surface`);
      }
    }
  }
});

await section('A tap picks the side; otherwise the way he faces', () => {
  for (const facing of [1, -1]) {
    fresh();
    pool({ side: 1 });
    pool({ side: -1 });
    s.player.facing = facing;
    go(0.1);
    press();
    ok(s.player.inBoat && Math.sign(s.player.x - (x0 + 0.5)) === facing, `F, facing ${facing}: that side`);
    for (const kids of ['classic', 'kids']) {
      fresh(kids);
      pool({ side: 1 });
      pool({ side: -1 });
      s.player.facing = facing;
      go(0.1);
      tap(-facing);
      ok(s.player.inBoat && Math.sign(s.player.x - (x0 + 0.5)) === -facing, `${kids}: a tap on the other side goes there`);
    }
  }
});

await section('Where it will not go', () => {
  const blocked = (name, build, words) => {
    fresh();
    build();
    go(0.3);
    forget();
    press();
    ok(!s.player.inBoat && heard(words) && boats() === 1 && count() === 1, `${name}: "${said.join('/')}"`);
  };
  blocked('lava', () => pool({ id: BLOCK.LAVA }), B.NEED_WATER);
  blocked('a one-tile puddle', () => pool({ wide: 1, depth: 1 }), B.SMALL_WATER);
  blocked('a one-tile well he stands in', () => { set(0, floor, BLOCK.WATER); stand(0, floor + 1); }, B.SMALL_WATER);
  blocked('a low roof over the water', () => {
    pool();
    for (let dx = 1; dx <= 6; dx++) set(dx, floor - 2, BLOCK.STONE);
  }, B.NO_ROOM);
  blocked('a wall between', () => {
    pool({ gap: 1 });
    for (let y = floor - 3; y < floor; y++) set(1, y, BLOCK.STONE);
  }, B.NEED_WATER);
  blocked('glass between', () => {
    pool({ gap: 1 });
    for (let y = floor - 3; y < floor; y++) set(1, y, BLOCK.GLASS);
  }, B.NEED_WATER);
  fresh();
  pool();
  const d = Object.assign(M.makeAnimal('donkey', x0 + 0.5, floor), { tame: true });
  s.ents.animals.push(d);
  Riding.mount(s.world, s.player, d);
  go(0.1);
  forget();
  tap(1);
  ok(s.player.ride && !s.player.inBoat && heard('Get off the donkey first') && boats() === 1, 'a tap from a donkey');
  forget();
  press();
  ok(!s.player.ride && !s.player.inBoat && boats() === 1, 'F on a donkey gets him off, as before');
});

await section('Flying, falling and ladders', () => {
  fresh();
  pool({ gap: 0 });
  Object.assign(s.player, { canFly: true, flying: true, y: floor - 1, onGround: false });
  press();
  s.player.canFly = false;
  ok(!s.player.flying && afloat(), 'flying low beside water: he lands in the boat');
  fresh();
  pool();
  Object.assign(s.player, { y: floor - 8, onGround: false });
  press();
  ok(!s.player.inBoat && boats() === 1, 'high in the air: not from there');
  fresh();
  pool({ down: 1 });
  Object.assign(s.player, { y: floor - 1, onGround: false, vy: 12, fallDist: 30, hp: s.player.maxHp });
  press();
  ok(s.player.hp === s.player.maxHp && afloat(), 'falling by the water: no fall hurt');
  fresh();
  pool();
  for (let y = floor - 3; y < floor; y++) set(0, y, BLOCK.LADDER);
  stand(0, floor - 0.5);
  press();
  ok(afloat(), 'from a ladder by the water');
});

await section('Out, along, and in again', () => {
  fresh();
  pool({ wide: 10 });
  go(0.3);
  press();
  ok(s.player.boatHop && s.player.boatHop.dx < 0, 'he is drawn hopping over from the bank');
  go(0.5);
  ok(!s.player.boatHop, 'and the hop ends');
  let from = s.player.x;
  hold('right', 1);
  const right = s.player.x - from;
  from = s.player.x;
  hold('left', 0.6);
  ok(right > 2 && from - s.player.x > 1 && s.player.inBoat, 'he sails both ways');
  forget();
  press();
  ok(!s.player.inBoat && count() === 1 && boats() === 1 && heard('Left the boat'), 'F gets out, the boat in his bag');
  press();
  go(1);
  ok(s.player.inBoat && count() === 0 && boats() === 1, 'and launches again');
  press();
  ok(!s.player.inBoat && boats() === 1, 'and out again');

  fresh();
  pool();
  press();
  s.inv.hotbar.fill({ id: BLOCK.STONE, count: 99 });
  s.inv.bag.fill({ id: BLOCK.STONE, count: 99 });
  forget();
  press();
  ok(!s.player.inBoat && heard('Bag full - boat is on the ground') && boats() === 1, 'bag full: the boat is left, not lost');
});

await section('Kids: a tap on water farther off walks, then launches', () => {
  for (const side of [1, -1]) {
    for (const down of [0, 1]) {
      fresh('kids');
      pool({ side, down, wide: 8 });
      stand(-side * 6);
      go(0.3);
      forget();
      tap(side * 3, floor + down);
      const walking = !s.player.inBoat && !!s.boatGoal;
      for (let i = 0; i < 100 && !s.player.inBoat; i++) go(0.05);
      ok(walking && afloat(), `side ${side}, ${down} down: walked over and aboard`);
    }
  }
  const setOff = () => {
    fresh('kids');
    pool({ side: 1 });
    pool({ side: -1, gap: 14 });
    stand(-6);
    go(0.3);
    tap(3);
    go(0.2);
  };
  setOff();
  tap(-9);
  go(6);
  ok(!s.player.inBoat && !s.boatGoal && s.player.x < x0 - 5, 'a new tap elsewhere cancels it');
  setOff();
  hold('left', 0.1);
  go(6);
  ok(!s.player.inBoat && !s.boatGoal && boats() === 1, 'steering cancels it');
  setOff();
  Inv.selectHotbar(s.inv, 1);
  go(6);
  ok(!s.player.inBoat && !s.boatGoal && boats() === 1, 'so does putting the boat away');
  fresh('kids');
  stand(-6);
  tap(3);
  go(5);
  ok(Math.abs(s.player.x - (x0 + 3.5)) < 1 && !s.player.inBoat, 'a tap on dry ground with the boat in hand just walks');
});

await section('The words', () => {
  fresh();
  go(0.1);
  ok(s.ui.prompt === B.NEED_WATER, 'PC, dry: ' + s.ui.prompt);
  pool();
  go(0.1);
  ok(/Launch boat/.test(s.ui.prompt), 'PC, by water: ' + s.ui.prompt);
  s.ui.showTouch = true;
  go(0.1);
  ok(s.ui.touchAct?.label === 'Launch' && s.ui.touchAct.boat && s.ui.prompt === 'Tap Launch', 'touch: the button says Launch');
  press();
  go(0.1);
  ok(s.ui.touchAct?.label === 'Leave', 'aboard it says Leave');
  s.ui.showTouch = false;
  fresh('kids');
  go(0.1);
  ok(s.ui.prompt === 'Tap water to launch the boat', 'kids, dry: ' + s.ui.prompt);
});

await section('Saved and reopened aboard', async () => {
  fresh();
  pool();
  press();
  go(1);
  Sys.saveSession(s);
  release();
  s = await GC.enterPlay(true, { worldSizeId: 'tour', difficultyId: 'normal', input });
  mode('classic');
  forget();
  go(2);
  ok(s.player.inBoat && count() === 0 && boats() === 1 && !heard('Picked up boat'), 'still aboard, one boat');
  press();
  ok(!s.player.inBoat && count() === 1 && boats() === 1, 'and can get out');
});

await section('Across the edge where the world wraps', () => {
  for (const [at, side] of [[0, -1], [W.wrapX(-1), 1]]) {
    for (const m of ['classic', 'kids']) {
      s.player.x = at + 0.5;
      fresh(m);
      pool({ side });
      s.player.facing = side;
      go(0.3);
      forget();
      tap(side);
      const hop = s.player.boatHop;
      ok(!!hop && Math.abs(hop.dx) < 2.5 && afloat(), `${m}: from column ${at} over the edge`);
      s.player.x = at + 0.5;
      fresh('kids');
      pool({ side, wide: 8 });
      stand(-side * 6);
      go(0.3);
      forget();
      tap(side * 3);
      for (let i = 0; i < 100 && !s.player.inBoat; i++) go(0.05);
      ok(afloat(), `kids walk across it too (${at})`);
    }
  }
});

finish('boat');
