/** Sitting on chairs: the same tap as a door, a real seat, a rest, and never stuck. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window = globalThis;
globalThis.Path2D ||= class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || (() => {}) }); } };
// The same chance every run.
let chance = 7;
Math.random = () => (chance = (chance * 16807) % 2147483647) / 2147483647;

const W = await load('js/world/index.js');
const { BLOCK, WOODS, inWood, oakOf } = await load('js/content/blocks.js');
const Sit = await load('js/interact/sitting.js');
const T = await load('js/interact/turn.js');
const M = await load('js/interact/meta.js');
const In = await load('js/input/input.js');
const I = await load('js/inventory/inventory.js');
const Shapes = await load('js/world/shapes.js');
const Save = await load('js/save/save.js');
const P = await load('js/world/prefab.js');
const { PREFABS } = await load('js/content/prefabs.js');
const Pose = await load('js/render/hero/pose.js');
const GC = await load('js/session/GameController.js');

Save.createWorldEntry({ name: 'Chairs', seed: 123, worldSizeId: 'tour', difficultyId: 'normal' });
let s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input: In.makeInput() });
let world, inv, input, ui, player;
const bind = () => ({ world, inv, input, ui, player } = s);
bind();
const x0 = 300;
const y = 30;
const chairs = WOODS.map((w) => inWood(BLOCK.CHAIR, w));

const frame = (n = 1) => { for (let i = 0; i < n; i++) GC.gameUpdate(1 / 30); };
const toast = () => ui.toast;
const mode = (m) => { Save.setControlMode(m); frame(); };
/** Level stone under open air, nobody about, and him standing `dx` along. */
const clear = (dx = 0) => {
  s.ents.hostiles.length = s.ents.critters.length = s.ents.drops.length = 0;
  if (s.ents.animals) s.ents.animals.length = 0;
  s.folk.length = 0;
  world.meta.villages = [];
  world.meta.villagers = { list: [] };
  for (let x = x0 - 10; x < x0 + 14; x++) {
    for (let j = y - 12; j <= y; j++) W.setTile(world, x, j, BLOCK.AIR);
    for (let j = y + 1; j <= y + 4; j++) W.setTile(world, x, j, BLOCK.STONE);
  }
  input.kidsQueue = [];
  input.moveTarget = null;
  input.keys = {};
  Object.assign(input, { pointerDown: false, holdMining: false, mineTx: null, mineTy: null, placeTx: null, placeTy: null, tapPlace: null, _kidsMining: false });
  Object.assign(player, { x: x0 + dx + 0.5, y: y + 0.999, vx: 0, vy: 0, fallDist: 0, fallVy: 0, facing: 1, sit: null, ride: null, grapple: null, invuln: 0, burning: 0 });
  player.hp = player.maxHp;
  player.energy = player.maxEnergy;
  player.hunger = player.maxHunger;
  inv.hotbar.fill(null);
  inv.bag.fill(null);
  I.selectHotbar(inv, 0);
  Object.assign(ui, { bagOpen: false, craftOpen: false, creativeOpen: false, chestOpen: null, mapOpen: null, turnTarget: null, toast: '', toastT: 0 });
  s.paused = false;
  s.sitGoal = null;
  s.timeOfDay = 0.5;
  frame(6);
};
const put = (dx, id, left = false, up = 0) => {
  W.setTile(world, x0 + dx, y - up, id);
  M.setTurned(world.meta, x0 + dx, y - up, left);
};
const tap = (dx, up = 0, frames = 3) => { input.tapPlace = { tx: x0 + dx, ty: y - up }; frame(frames); };
const hold = (action, frames) => {
  const key = KEYS.keysFor(input.bindings, action)[0];
  input.keys[key] = true;
  frame(frames);
  input.keys[key] = false;
};
const KEYS = await load('js/input/keys.js');
const give = (id, n = 5) => { inv.hotbar[0] = { id, count: n }; };
const seatedOn = (dx) => !!player.sit && player.sit.x === x0 + dx && Math.abs(player.x - (x0 + dx + 0.5)) < 0.05;
/** On his feet, inside nothing, with something under him. */
const standingFree = () => !player.sit && Shapes.bodyFits(world, player.x, Math.round(player.y), player.w, player.h) && player.onGround;
/** He can still walk off one way or the other. */
const canWalk = () => {
  const from = player.x;
  hold('left', 10);
  const l = Math.abs(player.x - from);
  hold('right', 20);
  return l > 0.2 || Math.abs(player.x - from) > 0.2;
};

console.log('Every chair, both ways, both control modes');
for (const m of ['classic', 'kids']) {
  mode(m);
  const bad = [];
  for (const chair of chairs) {
    for (const left of [false, true]) {
      clear();
      put(1, chair, left);
      tap(1, 0, 20);
      const sat = seatedOn(1) && player.facing === (left ? -1 : 1) && Math.abs(player.y - (y + 1)) < 0.05
        && Pose.selectClip(player) === 'sit';
      tap(1, 0, 6);
      if (!sat || !standingFree() || W.getTile(world, x0 + 1, y) !== chair) bad.push(chair + (left ? ' left' : ' right'));
    }
  }
  ok(chairs.length >= 7 && !bad.length, `${m}: tap sits, facing the chair's way; tap again stands (${bad.join(', ') || chairs.length * 2 + ' cases'})`);
}

console.log('Getting there');
for (const m of ['classic', 'kids']) {
  mode(m);
  clear();
  put(2, BLOCK.CHAIR, true);
  tap(2, 0, 60);
  ok(seatedOn(2), `${m}: a chair two steps off: he walks over and sits`);
  clear(4);
  put(2, BLOCK.CHAIR);
  tap(2, 0, 60);
  ok(seatedOn(2), `${m}: from the other side too`);
}
mode('kids');
clear();
put(8, BLOCK.CHAIR);
tap(8, 0, 4);
ok(!player.sit, 'kids: a far chair is walked to, not jumped to');
frame(150);
ok(seatedOn(8), 'kids: and he sits when he gets there');
clear();
W.setTile(world, x0 + 2, y, BLOCK.STONE);
for (let x = 3; x < 6; x++) W.setTile(world, x0 + x, y, BLOCK.STONE);
put(4, BLOCK.CHAIR, false, 1);
tap(4, 1, 150);
ok(seatedOn(4) && player.sit.y === y - 1, 'kids: a chair up a step: he hops up and sits');
clear();
put(8, BLOCK.CHAIR);
tap(8, 0, 10);
tap(-3, 0, 200);
ok(!player.sit && !s.sitGoal && player.x < x0 + 3, 'kids: told to go elsewhere on the way, the chair is forgotten');
clear();
for (let j = 0; j < 8; j++) W.setTile(world, x0 + 3, y - j, BLOCK.STONE);
put(5, BLOCK.CHAIR);
tap(5, 0, 300);
ok(!player.sit && !s.sitGoal && /reach|get to/.test(toast()), `kids: no way there: a short line (${toast()})`);
mode('classic');
clear();
put(8, BLOCK.CHAIR);
tap(8, 0, 20);
ok(!player.sit && /closer/.test(toast()) && Math.abs(player.x - x0 - 0.5) < 0.1, 'classic: a chair far off says walk closer');
clear();
W.setTile(world, x0 + 1, y, BLOCK.STONE);
W.setTile(world, x0 + 1, y - 1, BLOCK.STONE);
put(2, BLOCK.CHAIR);
tap(2, 0, 20);
ok(!player.sit && !s.sitGoal && toast() === 'Can’t get to that chair', 'classic: a wall in the way: a short line');

console.log('Room to sit');
for (const m of ['classic', 'kids']) {
  mode(m);
  clear();
  put(1, BLOCK.CHAIR);
  for (let x = 1; x < 4; x++) W.setTile(world, x0 + x, y - 1, BLOCK.STONE);
  tap(1, 0, 20);
  ok(!player.sit && !s.sitGoal && toast() === Sit.NO_SEAT_ROOM, `${m}: under a ceiling one tile up: no room, and said so`);
  clear();
  put(1, BLOCK.CHAIR);
  for (let x = -2; x < 4; x++) W.setTile(world, x0 + x, y - 2, BLOCK.STONE);
  tap(1, 0, 20);
  ok(seatedOn(1), `${m}: the room he stands in is room enough to sit in`);
  tap(1, 0);
  ok(standingFree(), `${m}: and to stand up in`);
}
mode('kids');
clear();
put(1, BLOCK.CHAIR);
W.setTile(world, x0 + 1, y + 1, BLOCK.AIR);
tap(1, 0, 20);
ok(!player.sit && toast() === Sit.NO_SEAT_FLOOR, 'a chair over a hole is not sat on');
for (const m of ['classic', 'kids']) {
  mode(m);
  const bad = [];
  for (const side of [-1, 1]) {
    for (const left of [false, true]) {
      clear(side * -1 + side * 0);
      // A wall on one side, him coming from the other.
      clear(-side);
      put(0, BLOCK.CHAIR, left);
      for (let j = 0; j < 4; j++) W.setTile(world, x0 + side, y - j, BLOCK.STONE);
      tap(0, 0, 30);
      const sat = seatedOn(0);
      tap(0, 0, 6);
      if (!sat || !standingFree() || !canWalk()) bad.push(`wall ${side}, ${left ? 'left' : 'right'}`);
    }
  }
  ok(!bad.length, `${m}: a chair against a wall either side, facing either way (${bad.join('; ') || 'all'})`);
}

console.log('Every way of getting up');
const sit = () => {
  clear();
  put(1, BLOCK.CHAIR);
  tap(1, 0, 20);
  if (!seatedOn(1)) throw new Error('did not sit: ' + toast());
};
const ups = {
  'left key': () => hold('left', 3),
  'right key': () => hold('right', 3),
  'jump': () => { input.jumpPressed = true; hold('jump', 3); },
  'down key': () => hold('down', 3),
  'the stick': () => { input.stickX = 1; frame(3); input.stickX = 0; },
  'a tap away': () => tap(-3, 0),
  'F or the button': () => { input.usePressed = true; frame(3); },
  'being hit': () => { player.hp -= 8; player.invuln = 0.7; frame(3); },
  'fire': () => { player.burning = 0.75; frame(3); },
  'an attack': () => { input.attackPressed = true; frame(3); },
  'the chair gone': () => { W.setTile(world, x0 + 1, y, BLOCK.AIR); frame(3); },
  'the chair turned': () => { T.turnPlaced(world, x0 + 1, y); frame(3); },
  'the Turn button': () => { ui.turnTarget = { x: x0 + 1, y, left: 10 }; input.turnPressed = true; frame(3); },
  'the floor gone': () => { W.setTile(world, x0 + 1, y + 1, BLOCK.AIR); frame(40); },
  'a block over his head': () => { W.setTile(world, x0 + 1, y - 1, BLOCK.STONE); frame(3); },
  'carried somewhere else': () => { player.x = x0 - 4.5; frame(3); },
};
for (const m of ['classic', 'kids']) {
  mode(m);
  const bad = [];
  for (const [name, how] of Object.entries(ups)) {
    sit();
    how();
    frame(30);
    // A block dropped on his head is the one thing that leaves no room: it was put there on purpose.
    const fine = name === 'a block over his head' ? !player.sit : standingFree();
    if (!fine) bad.push(name);
    else if (name !== 'a block over his head' && !canWalk()) bad.push(name + ' (stuck)');
  }
  ok(!bad.length, `${m}: up, on his feet and free after ${Object.keys(ups).length} things (${bad.join(', ') || 'all'})`);
}
sit();
player.hp = 0;
frame(5);
ok(!player.sit, 'dying: he is up');
sit();
frame(600);
ok(seatedOn(1), 'left alone, he stays sitting');

console.log('Digging and turning');
for (const m of ['classic', 'kids']) {
  mode(m);
  for (const seated of [true, false]) {
    if (seated) sit();
    else { clear(); put(1, BLOCK.CHAIR); frame(3); }
    Object.assign(input, { holdMining: true, placeTx: x0 + 1, placeTy: y, mineTx: x0 + 1, mineTy: y, pointerDown: true });
    frame(60);
    Object.assign(input, { holdMining: false, pointerDown: false, mineTx: null, mineTy: null, placeTx: null, placeTy: null });
    frame(10);
    ok(W.getTile(world, x0 + 1, y) === BLOCK.AIR && standingFree(), `${m}: holding digs the chair ${seated ? 'he sits on, and he stands' : 'as before'}`);
  }
  clear();
  put(1, BLOCK.CHAIR);
  tap(1, 0, 20);
  ok(ui.turnShow && !ui.turnMark, `${m}: sat down, Turn is offered and no frame is drawn round him`);
  input.turnPressed = true;
  frame(10);
  ok(T.isFacingLeft(world, x0 + 1, y) && standingFree(), `${m}: Turn turns the chair and he stands`);
  tap(1, 0, 20);
  ok(seatedOn(1) && player.facing === -1, `${m}: and sits the new way`);
}

console.log('With things in his hand');
for (const m of ['classic', 'kids']) {
  mode(m);
  clear();
  put(1, BLOCK.CHAIR);
  give(BLOCK.STONE);
  tap(1, 0, 20);
  ok(!player.sit && W.getTile(world, x0 + 1, y) === BLOCK.CHAIR, `${m}: with a block chosen a tap does not sit`);
  clear();
  put(1, BLOCK.CHAIR);
  give('apple', 4);
  player.hunger = 60;
  tap(1, 0, 20);
  ok(seatedOn(1), `${m}: food in hand, the chair still sits`);
  tap(1, 0);
  ok(seatedOn(1) && inv.hotbar[0].count === 3 && player.hunger > 60, `${m}: a tap on him eats, and he stays`);
  ok(ui.touchAct == null || ui.touchAct.label === 'Eat', `${m}: the button says Eat`);
  input.usePressed = true;
  frame(3);
  ok(seatedOn(1) && inv.hotbar[0].count === 2, `${m}: so does the button or F`);
  input.eatPressed = true;
  frame(3);
  ok(seatedOn(1), `${m}: and the eat key`);
}

console.log('The button');
mode('kids');
ui.showTouch = true;
clear();
put(1, BLOCK.CHAIR);
frame(3);
ok(ui.touchAct && ui.touchAct.label === 'Sit', 'beside a chair it says Sit');
input.usePressed = true;
frame(30);
ok(seatedOn(1) && ui.touchAct.label === 'Get up', 'pressed, he sits and it says Get up');
input.usePressed = true;
frame(3);
ok(standingFree() && ui.touchAct.label === 'Sit', 'pressed again, he gets up');

console.log('F keeps what he holds for its own use');
clear();
put(1, BLOCK.CHAIR);
for (const id of ['heart_crystal', 'iron_helmet']) {
  give(id, 1);
  inv.worn && inv.worn.fill(null);
  input.usePressed = true;
  frame(10);
  ok(!player.sit && !s.sitGoal && !inv.hotbar[0], `${id}: F uses it, beside a chair`);
}

console.log('Windows');
sit();
for (const key of ['bagToggle', 'craftToggle', 'mapToggle', 'pauseToggle']) {
  input[key] = true;
  frame(10);
  hold('left', 3);
  const open = s.paused || ui.bagOpen || ui.craftOpen || ui.mapOpen;
  input[key] = true;
  frame(10);
  ok(open && seatedOn(1), `${key.replace('Toggle', '')} opens and shuts and he stays in his chair`);
}

console.log('Resting');
const rest = (seated, { hunger = 100, burning = false } = {}) => {
  clear();
  if (seated) { put(1, BLOCK.CHAIR); tap(1, 0, 20); }
  player.energy = 20;
  player.hp = 40;
  player.hunger = hunger;
  if (seated) player.sit.hp = 40;
  for (let i = 0; i < 30; i++) {
    if (burning) player.burning = 0.75;
    frame();
  }
  return { energy: player.energy - 20, hp: player.hp - 40 };
};
const stood = rest(false);
const sat = rest(true);
ok(sat.energy > stood.energy * 2, `energy comes back faster sitting (${sat.energy.toFixed(1)} against ${stood.energy.toFixed(1)} a second)`);
ok(sat.hp > stood.hp * 2 && stood.hp > 0, `hearts heal faster when fed (${sat.hp.toFixed(1)} against ${stood.hp.toFixed(1)})`);
ok(rest(true, { hunger: 30 }).hp <= 0.01, 'hungry, sitting does not heal');
ok(rest(true, { burning: true }).hp <= 0.01, 'on fire, nothing heals');

console.log('The first time');
delete world.meta.sat;
sit();
ok(toast() === 'Resting: energy and hearts come back faster', 'the first sit says what it is for');
sit();
ok(toast() !== 'Resting: energy and hearts come back faster' && world.meta.sat === 1, 'once in a world');
ok(M.deserializeMeta(M.serializeMeta(world.meta)).sat === 1 && !('sat' in JSON.parse(JSON.stringify(M.serializeMeta(M.makeWorldMeta())))),
  'kept in the world, and a world never sat in saves nothing new');

console.log('Saved while sitting');
sit();
const saved = JSON.parse(Save.sessionSaveText(world, player, inv, s.timeOfDay, s.ents));
ok(!('sit' in saved.player) && Math.abs(saved.player.x - (x0 + 1.5)) < 0.05, 'the save holds where he would stand, not that he sat');
GC.enterMenu();
s = await GC.enterPlay(true, { worldSizeId: 'tour', difficultyId: 'normal', input: In.makeInput() });
bind();
frame(20);
ok(standingFree() && Math.abs(player.x - (x0 + 1.5)) < 0.1 && W.getTile(world, x0 + 1, y) === BLOCK.CHAIR && canWalk(),
  'reopened, he stands free by the chair');

console.log('Ready-made builds and villages');
mode('kids');
{
  const found = [];
  const bad = [];
  for (const pf of PREFABS) {
    clear(-9);
    for (let x = x0 - 40; x < x0 + 60; x++) {
      for (let j = 2; j < 90; j++) W.setTile(world, x, j, j <= 60 ? BLOCK.AIR : BLOCK.STONE);
    }
    const res = P.placePrefab(world, pf, x0, 61, { growDir: 1 });
    if (!res.ok) continue;
    for (let x = res.bounds.x0; x < res.bounds.x0 + res.bounds.w; x++) {
      for (let j = res.bounds.y0; j < res.bounds.y0 + res.bounds.h; j++) {
        if (!Sit.isChair(W.getTile(world, x, j))) continue;
        found.push({ pf, x, j });
        if (Sit.seatProblem(world, player, x, j)) bad.push(`${pf.id} ${x - x0},${61 - j}`);
      }
    }
  }
  ok(found.length >= 10 && !bad.length, `every chair in a ready-made build can be sat on (${found.length}; ${bad.slice(0, 8).join(', ') || 'all'})`);
  // And for real, by tapping, in the first of them.
  const { pf, x, j } = found[0];
  clear(-9);
  for (let cx = x0 - 40; cx < x0 + 60; cx++) for (let cy = 2; cy < 90; cy++) W.setTile(world, cx, cy, cy <= 60 ? BLOCK.AIR : BLOCK.STONE);
  P.placePrefab(world, pf, x0, 61, { growDir: 1 });
  Object.assign(player, { x: x + 0.5, y: j + 0.999 });
  frame(6);
  input.tapPlace = { tx: x, ty: j };
  frame(20);
  ok(player.sit && player.sit.x === x && player.sit.y === j, `he sits in the ${pf.name}`);
}
{
  // A fresh world's own village houses.
  s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 4242, input: In.makeInput() });
  bind();
  const seats = [];
  for (let j = 2; j < 120; j++) {
    for (let x = 0; x < 1024; x++) {
      const id = W.getTile(world, x, j);
      if (oakOf(id) === BLOCK.CHAIR) seats.push({ x, j });
    }
  }
  const bad = seats.filter((c) => Sit.seatProblem(world, player, c.x, c.j));
  ok(seats.length >= 1 && !bad.length, `every village house chair can be sat on (${seats.length}, ${bad.length} cannot)`);
  if (seats.length) {
    const c = seats[0];
    s.ents.hostiles.length = 0;
    Object.assign(player, { x: c.x + 0.5, y: c.j + 0.999, vx: 0, vy: 0, fallDist: 0 });
    frame(10);
    input.tapPlace = { tx: c.x, ty: c.j };
    frame(20);
    ok(player.sit && player.sit.x === c.x, 'he sits in a village house');
  }
}

console.log('The checks can fail');
mode('kids');
clear();
put(1, BLOCK.CHAIR);
tap(1, 0, 20);
ok(seatedOn(1) && !standingFree(), 'someone sitting is not counted as standing');
W.setTile(world, x0 + 1, y, BLOCK.STONE);
player.sit = null;
ok(!standingFree(), 'someone inside a block is not counted as free');
ok(Sit.seatProblem(world, player, x0 + 1, y - 0) === Sit.NO_SEAT_ROOM, 'a chair filled with stone has no room');

console.log(failed ? `\n${failed} sitting checks failed` : '\nAll sitting tests passed');
process.exit(failed ? 1 : 0);
