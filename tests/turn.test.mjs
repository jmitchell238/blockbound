/** Turning chairs, beds and slopes: kept, cleared, never trapping, and the builds face right. */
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

const W = await load('js/world/index.js');
const { BLOCK, BLOCK_META, oakOf, isBed } = await load('js/content/blocks.js');
const T = await load('js/interact/turn.js');
const M = await load('js/interact/meta.js');
const In = await load('js/input/input.js');
const I = await load('js/inventory/inventory.js');
const GC = await load('js/session/GameController.js');

const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input: In.makeInput() });
const { world, inv, input, ui, player } = s;
const frame = (n = 1) => { for (let i = 0; i < n; i++) GC.gameUpdate(1 / 30); };
s.ents.hostiles.length = 0;
s.ents.critters.length = 0;
const x0 = 300;
const y = 30;
const clear = () => {
  for (let x = x0 - 8; x < x0 + 12; x++) {
    for (let j = y - 12; j <= y; j++) W.setTile(world, x, j, BLOCK.AIR);
    W.setTile(world, x, y + 1, BLOCK.STONE);
  }
  input.kidsQueue = [];
  input.moveTarget = null;
};
const stand = () => { player.x = x0 + 0.5; player.y = y + 0.99; player.vx = player.vy = 0; };
const hold = (id) => {
  inv.hotbar.fill(null);
  inv.bag.fill(null);
  if (id != null) inv.hotbar[0] = { id, count: 5 };
  I.selectHotbar(inv, 0);
};
// Long enough between taps for the place cooldown.
const tap = (tx, ty) => { input.tapPlace = { tx, ty }; frame(8); };
const press = () => { input.turnPressed = true; frame(); };

const chairs = [BLOCK.CHAIR, BLOCK.PINE_CHAIR, BLOCK.SPRUCE_CHAIR];
const beds = [BLOCK.BED, BLOCK.SOFT_BED, BLOCK.GOLD_BED, BLOCK.PINE_BED, BLOCK.SPRUCE_BED];
const slopes = Object.keys(BLOCK_META).map(Number).filter((id) => BLOCK_META[id].shape === 'up');

console.log('Turning');
clear();
ok([...chairs, ...beds, ...slopes].every((id) => T.isTurnable(id)) && slopes.length >= 8
  && ![BLOCK.TABLE, BLOCK.HALF_STONE, BLOCK.STONE, BLOCK.DOOR].some(T.isTurnable), 'chairs, beds and slopes turn, nothing else');
{
  const bad = [...chairs, ...beds, ...slopes].filter((id) => {
    W.setTile(world, x0 + 2, y, id);
    const was = T.isFacingLeft(world, x0 + 2, y);
    T.turnPlaced(world, x0 + 2, y);
    const turned = T.isFacingLeft(world, x0 + 2, y);
    T.turnPlaced(world, x0 + 2, y);
    const good = !was && turned && !T.isFacingLeft(world, x0 + 2, y) && W.getTile(world, x0 + 2, y) === id;
    W.setTile(world, x0 + 2, y, BLOCK.AIR);
    return !good;
  });
  ok(!bad.length, `every one turns and turns back (${bad.join(', ') || 'all'})`);
}

console.log('Kept and cleared');
clear();
W.setTile(world, x0 + 2, y, BLOCK.CHAIR);
T.turnPlaced(world, x0 + 2, y);
{
  const data = JSON.parse(JSON.stringify(W.serializeWorld(world)));
  ok(T.isFacingLeft(W.deserializeWorld(data), x0 + 2, y), 'it survives save and load');
  delete data.meta.turned;
  const old = W.deserializeWorld(data);
  ok(!T.isFacingLeft(old, x0 + 2, y) && !W.serializeWorld(old).meta.turned?.length
    && M.serializeMeta(old.meta).turned === undefined, 'a save with no direction loads as drawn and gains no entry');
}
W.setTile(world, x0 + 2, y, BLOCK.AIR);
W.setTile(world, x0 + 2, y, BLOCK.CHAIR);
ok(!T.isFacingLeft(world, x0 + 2, y), 'digging or replacing it forgets the direction');

console.log('In the game');
const Save = await load('js/save/save.js');
for (const mode of ['classic', 'kids']) {
  Save.setControlMode(mode);
  frame();
  clear(); stand(); hold(null); frame(2);
  W.setTile(world, x0 + 2, y, BLOCK.CHAIR);
  frame();
  ok(!ui.turnShow, `${mode}: no Turn with nothing to turn`);
  tap(x0 + 2, y);
  ok(ui.turnShow, `${mode}: a tapped chair brings up Turn`);
  press();
  frame(90);
  ok(T.isFacingLeft(world, x0 + 2, y) && W.getTile(world, x0 + 2, y) === BLOCK.CHAIR && !inv.hotbar[0],
    `${mode}: it turns where it stands, nothing dug or spent`);
  // Held: the next one goes down the way chosen, until another kind is held.
  // Having sat on the turned chair, he faces its way.
  clear(); stand(); player.facing = 1; hold(BLOCK.BED); frame();
  ok(ui.turnShow, `${mode}: holding a bed brings up Turn`);
  press();
  tap(x0 + 2, y);
  tap(x0 - 2, y);
  frame(90);
  ok(T.isFacingLeft(world, x0 + 2, y) && T.isFacingLeft(world, x0 - 2, y), `${mode}: the choice stays`);
  // A bed takes two tiles and follows the way he faces, so make room and look right.
  clear();
  hold(BLOCK.CHAIR); frame(); hold(BLOCK.BED); stand(); player.facing = 1; frame();
  tap(x0 + 1, y);
  frame(90);
  ok(W.getTile(world, x0 + 1, y) === BLOCK.BED && !T.isFacingLeft(world, x0 + 1, y), `${mode}: and is forgotten after holding another kind`);
  clear(); stand(); hold(BLOCK.CHAIR);
  W.setTile(world, x0 + 1, y, BLOCK.TABLE);
  frame();
  tap(x0 + 2, y);
  frame(90);
  ok(W.getTile(world, x0 + 2, y) === BLOCK.CHAIR && T.isFacingLeft(world, x0 + 2, y), `${mode}: a chair goes down facing its table`);
}
clear(); stand(); hold(BLOCK.SLOPE_STONE); frame();
player.facing = -1;
tap(x0 + 2, y);
frame(90);
ok(W.getTile(world, x0 + 2, y) === BLOCK.SLOPE_STONE_L || W.getTile(world, x0 + 2, y) === BLOCK.SLOPE_STONE,
  'a slope goes down as a slope');

console.log('A tap never digs what can be turned');
for (const mode of ['classic', 'kids']) {
  Save.setControlMode(mode);
  frame();
  for (const [id, dx, up] of [[BLOCK.SLOPE_BRICK, 2, 0], [BLOCK.JADE_ROOF, 2, 0], [BLOCK.CHAIR, 2, 0], [BLOCK.SLOPE_WOOD, 5, 6]]) {
    const name = `${mode}, ${BLOCK_META[id].name}${up ? ' up on a roof' : ''}`;
    const at = () => W.getTile(world, x0 + dx, y - up);
    const same = () => oakOf(at()) === oakOf(id) || T.isTurnable(at());
    clear(); stand(); hold(null); ui.turnTarget = null; frame(2);
    W.setTile(world, x0 + dx, y - up, id);
    tap(x0 + dx, y - up);
    const shown = ui.turnShow;
    frame(150);
    ok(shown && same() && !input.kidsQueue.length, `${name}: one tap and a long wait digs nothing`);
    press(); frame(150);
    ok(T.isFacingLeft(world, x0 + dx, y - up) && same(), `${name}: it turns, and stays`);
    press(); frame(150);
    ok(!T.isFacingLeft(world, x0 + dx, y - up) && same(), `${name}: and turns back`);
    frame(330);
    ok(!ui.turnTarget && same(), `${name}: left alone, it is let go of, not dug`);
    tap(x0 + dx, y - up);
    frame(60);
    ok(same(), `${name}: a tap much later still digs nothing`);
  }
}
console.log('Tap to pick, tap again to let go, hold to dig');
// A finger resting on a tile for `ms`, then lifted.
const press4 = (tx, ty, ms, frames) => {
  // A clock of its own, so a busy computer cannot turn a tap into a hold.
  const real = performance.now;
  let now = real.call(performance);
  performance.now = () => now;
  try {
    input.lastPointerType = 'touch';
    Object.assign(input, { pointerDown: true, holdMining: false, placeTx: tx, placeTy: ty, pressStart: now, _worldId: 7 });
    frame();
    now += ms;
    frame(frames);
    In.handlePointer(input, { x: 0, y: 0, id: 7 }, 'up', () => s.cam);
    frame(3);
  } finally {
    performance.now = real;
  }
};
for (const mode of ['classic', 'kids']) {
  Save.setControlMode(mode);
  frame();
  const fresh = (dx = 2, up = 0) => {
    clear(); stand(); hold(null); ui.turnTarget = null; frame(2);
    W.setTile(world, x0 + dx, y - up, BLOCK.SLOPE_WOOD);
  };
  const at = (dx = 2, up = 0) => W.getTile(world, x0 + dx, y - up);
  fresh();
  ok(ui.controlMode === mode, `${mode} controls are on`);
  tap(x0 + 2, y);
  const on = !!ui.turnMark;
  tap(x0 + 2, y);
  const off = !ui.turnMark && !ui.turnShow;
  frame(150);
  ok(on && off && at() !== BLOCK.AIR, `${mode}: tapped again, it is let go of and not dug`);
  tap(x0 + 2, y);
  tap(x0 - 2, y - 3);
  ok(!ui.turnMark && at() !== BLOCK.AIR, `${mode}: a tap anywhere else lets go`);
  fresh();
  press4(x0 + 2, y, 450, 2);
  ok(ui.turnMark && at() !== BLOCK.AIR, `${mode}: a slow tap still only picks`);
  fresh();
  press4(x0 + 2, y, 900, 150);
  ok(at() === BLOCK.AIR && !ui.turnMark, `${mode}: held, it is dug`);
}
clear(); stand(); hold(null); frame(2);
W.setTile(world, x0 + 7, y, BLOCK.SLOPE_WOOD);
press4(x0 + 7, y, 900, 4);
frame(300);
ok(W.getTile(world, x0 + 7, y) === BLOCK.AIR, 'kids: held from afar, he walks over and digs it');

console.log('Nothing built comes down by a tap');
{
  const things = ['PLANKS', 'BRICK', 'GLASS', 'LANTERN', 'TORCH', 'FENCE', 'SHELF', 'TABLE', 'WHITE_WOOL', 'PLATFORM', 'LADDER', 'HALF_STONE'];
  for (const mode of ['classic', 'kids']) {
    Save.setControlMode(mode);
    const lost = [], kept = [];
    for (const name of things) {
      clear(); stand(); hold(null); frame(2);
      W.setTile(world, x0 + 2, y, BLOCK[name]);
      tap(x0 + 2, y); tap(x0 + 2, y);
      press4(x0 + 2, y, 450, 2);
      frame(150);
      if (W.getTile(world, x0 + 2, y) !== BLOCK[name]) lost.push(name);
      press4(x0 + 2, y, 900, 200);
      if (W.getTile(world, x0 + 2, y) === BLOCK[name]) kept.push(name);
    }
    ok(!lost.length, `${mode}: taps, even slow ones, leave it standing (${lost.join(', ') || 'all'})`);
    ok(!kept.length, `${mode}: a hold takes it (${kept.join(', ') || 'all'})`);
  }
  clear(); stand(); hold(null); frame(2);
  W.setTile(world, x0 + 2, y, BLOCK.DIRT);
  tap(x0 + 2, y);
  frame(200);
  ok(W.getTile(world, x0 + 2, y) === BLOCK.AIR, 'kids: a tap still digs the ground');
  // A back wall, with the same wall in hand.
  const { WALL } = await load('js/content/walls.js');
  const { WALL_TYPES } = await load('js/content/walls.js');
  clear(); stand();
  hold(WALL_TYPES[WALL.WOOD].item);
  W.setWall(world, x0 + 2, y, WALL.WOOD);
  frame();
  tap(x0 + 2, y); tap(x0 + 2, y);
  ok(W.getWall(world, x0 + 2, y) === WALL.WOOD, 'a tap leaves a back wall up');
  press4(x0 + 2, y, 900, 10);
  ok(!W.getWall(world, x0 + 2, y), 'a hold takes a back wall down');
}

console.log('No trapping');
clear();
W.setTile(world, x0, y, BLOCK.SLOPE_STONE);
{
  // Standing on the low end of a rising slope: turned, he would be inside it.
  const body = { x: x0 + 0.15, y: y + 1 - 0.3, w: 0.3, h: 1.6 };
  ok(T.turnPlaced(world, x0, y, [body]) === 'blocked' && W.getTile(world, x0, y) === BLOCK.SLOPE_STONE,
    'a slope that would close on a body stays as it is');
  ok(T.turnPlaced(world, x0, y, [{ ...body, y: y - 0.5 }]) === 'turned', 'clear of it, it turns');
  // In play the check covers every kind of creature.
  stand();
  player.x = x0 + 2.5;
  hold(null);
  input.lastPointerType = 'touch';
  const turnWith = (list, who) => {
    W.setTile(world, x0, y, BLOCK.SLOPE_STONE);
    ui.turnTarget = { x: x0, y };
    list.push(who);
    input.turnPressed = true;
    GC.turnStep(s);
    list.splice(list.indexOf(who), 1);
    return W.getTile(world, x0, y) !== BLOCK.SLOPE_STONE;
  };
  s.folk ||= [];
  const kinds = { critters: s.ents.critters, animals: s.ents.animals, hostiles: s.ents.hostiles, villagers: s.folk };
  const closed = Object.keys(kinds).filter((k) => turnWith(kinds[k], { ...body }));
  ok(!closed.length, `no slope closes on any creature (${closed.join(', ') || 'none'})`);
  ok(turnWith([], {}), 'with nobody there it turns');
}

console.log('Ready-made builds and villages');
const { PREFABS } = await load('js/content/prefabs.js');
{
  const wrong = [];
  let chairsSeen = 0;
  for (const p of PREFABS) {
    const g = p.grid;
    if (!g || !g.cells) continue;
    const left = new Set((g.meta || []).filter((m) => m.map === 'turned').map((m) => m.c + ',' + m.r));
    for (const c of g.cells) {
      if (oakOf(c.id) !== BLOCK.CHAIR) continue;
      chairsSeen++;
      const t = (dx) => oakOf(g.idAt(c.c + dx, c.r)) === BLOCK.TABLE;
      const facing = left.has(c.c + ',' + c.r) ? -1 : 1;
      if ((t(-1) || t(1)) && !t(facing)) wrong.push(`${p.id} ${c.c},${c.r}`);
    }
  }
  ok(chairsSeen > 50 && !wrong.length, `no chair beside a table has its back to it in any build (${wrong.join('; ') || 'none'})`);
}
{
  const wrong = [];
  let seen = 0;
  for (const seed of [1, 2, 3]) {
    const made = W.generateWorld(seed);
    for (let j = 1; j < 127; j++) {
      for (let x = 0; x < made.w; x++) {
        if (oakOf(W.getTile(made, x, j)) !== BLOCK.CHAIR) continue;
        const t = (dx) => oakOf(W.getTile(made, x + dx, j)) === BLOCK.TABLE;
        if (!t(-1) && !t(1)) continue;
        seen++;
        if (!t(T.isFacingLeft(made, x, j) ? -1 : 1)) wrong.push(`seed ${seed} ${x},${j}`);
      }
    }
  }
  ok(seen > 0 && !wrong.length, `nor in ${seen} village house chairs (${wrong.join('; ') || 'none'})`);
}

console.log('The button');
const C = await load('js/core/constants.js');
const H = await load('js/render/hudLayout.js');
for (const [w, h] of [[640, 400], [390, 600], [1024, 768]]) {
  C.applyViewport(w, h);
  const bad = [];
  for (const flying of [false, true]) {
    H.CHROME.flying = flying;
    const L = H.chromeLayout(C.W, C.H);
    const t = L.turn;
    if (t.x < 0 || t.y < 0 || t.x + t.w > C.W || t.y + t.h > C.H || t.w < 38) bad.push('off screen');
    for (const name of ['menu', 'bag', 'craft', 'blocks', 'fly', 'act', 'undo']) {
      const r = L[name];
      if (r && t.x < r.x + r.w && t.x + t.w > r.x && t.y < r.y + r.h && t.y + t.h > r.y) bad.push('on ' + name);
    }
    const pads = [[H.STICK.x, C.H - H.STICK.up, H.STICK.r], [C.W - H.JUMP.right, C.H - H.JUMP.up, 50]];
    const hit = H.attackPad(flying);
    pads.push([C.W - hit.right, C.H - hit.up, hit.r]);
    if (flying) pads.push([C.W - H.DOWN_PAD.right, C.H - H.DOWN_PAD.up, H.DOWN_PAD.r]);
    for (const [cx, cy, r] of pads) {
      if (Math.hypot(cx - Math.max(t.x, Math.min(t.x + t.w, cx)), cy - Math.max(t.y, Math.min(t.y + t.h, cy))) < r) bad.push('on a pad');
    }
    if (t.x < C.W - 8 && t.x + t.w > C.W - 104 && t.y < 96 && t.y + t.h > 32) bad.push('on the small map');
  }
  H.CHROME.flying = false;
  ok(!bad.length, `${w}x${h}: inside the screen and on nothing (${bad.join(', ') || 'clear'})`);
}

if (failed) { console.error(failed + ' failed'); process.exit(1); }
console.log('All turn tests passed');
process.exit(0);
