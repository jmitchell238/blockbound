/** Wide beds: two tiles, one bed. Small beds from old worlds stay as they are. */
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
const S = await load('js/core/worldSize.js');
const B = await load('js/content/blocks.js');
const { BLOCK, BLOCK_META, isBed, isBedFoot, footOf, headOf, oakOf } = B;
const T = await load('js/interact/turn.js');
const M = await load('js/interact/meta.js');
const D = await load('js/interact/decor.js');
const U = await load('js/interact/use.js');
const P = await load('js/world/prefab.js');
const Pl = await load('js/player/index.js');
const In = await load('js/input/input.js');
const I = await load('js/inventory/inventory.js');
const GC = await load('js/session/GameController.js');
const { RECIPES } = await load('js/content/recipes.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { PREFABS } = await load('js/content/prefabs.js');

const HEADS = [BLOCK.BED, BLOCK.BIRCH_BED, BLOCK.PINE_BED, BLOCK.SPRUCE_BED, BLOCK.PALM_BED, BLOCK.MAPLE_BED,
  BLOCK.CHERRY_BED, BLOCK.SOFT_BED, BLOCK.GOLD_BED];
const FEET = HEADS.map(footOf);
const nameOf = (id) => BLOCK_META[id].name;

console.log('Ids');
ok(JSON.stringify(HEADS) === JSON.stringify([23, 215, 173, 193, 233, 251, 269, 62, 63]), 'beds keep their ids ' + HEADS);
ok(FEET.join() === '282,283,284,285,286,287,288,289,290', 'feet are new ids after 281: ' + FEET);
ok(HEADS.every((h) => isBed(h) && !isBedFoot(h) && headOf(footOf(h)) === h) && FEET.every((f) => isBedFoot(f) && !isBed(f)), 'a bed is its head; the foot is not counted');
ok(FEET.every((f) => BLOCK_META[f].drops === null && BLOCK_META[f].walkThrough && BLOCK_META[f].interact === 'bed'), 'a foot drops nothing by itself and is walked past');
const cat = creativeCatalog();
ok(FEET.every((f) => !cat.includes(f)) && HEADS.every((h) => cat.includes(h)), 'feet are never in Creative');
ok(!RECIPES.some((r) => FEET.includes(r.out[0]) || r.in.some((i) => FEET.includes(i[0]))), 'nor in any recipe');

const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input: In.makeInput() });
const { world, inv, input, ui, player } = s;
const frame = (n = 1) => { for (let i = 0; i < n; i++) GC.gameUpdate(1 / 30); };
const Y = 30;
let x0 = 300;
const at = (dx) => W.wrapX(x0 + dx);
const tile = (dx, dy = 0) => W.getTile(world, at(dx), Y + dy);
const turned = (dx, dy = 0) => M.getTurned(world.meta, at(dx), Y + dy);
/** Lying there or already picked up. */
const items = (id) => s.ents.drops.concat(inv.hotbar, inv.bag).filter((d) => d && d.id === id).reduce((n, d) => n + (d.count || 1), 0);
const clear = () => {
  for (let x = -10; x < 12; x++) {
    for (let j = -10; j <= 0; j++) W.setTile(world, at(x), Y + j, BLOCK.AIR);
    W.setTile(world, at(x), Y + 1, BLOCK.STONE);
    W.setTile(world, at(x), Y + 2, BLOCK.STONE);
  }
  s.ents.drops.length = 0;
  inv.hotbar.fill(null);
  inv.bag.fill(null);
  s.ents.hostiles.length = 0;
  s.ents.critters.length = 0;
  if (s.ents.animals) s.ents.animals.length = 0;
  input.kidsQueue = [];
  input.moveTarget = null;
  input.holdMining = false;
  input.mineTx = input.mineTy = null;
  ui.turnTarget = null;
  ui.turnChoice = null;
};
const stand = (dx, facing = 1) => {
  player.x = at(dx) + 0.5;
  player.y = Y + 0.99;
  player.vx = player.vy = 0;
  player.facing = facing;
  player.placeCooldown = 0;
};
const hold = (id, count = 5) => {
  inv.hotbar.fill(null);
  inv.bag.fill(null);
  if (id != null) inv.hotbar[0] = { id, count };
  I.selectHotbar(inv, 0);
};
const held = () => inv.hotbar[0]?.count || 0;
const tap = (dx, dy = 0) => { input.tapPlace = { tx: at(dx), ty: Y + dy }; frame(8); };
/** Dig one tile the way the game does, standing where told. */
const dig = (dx, dy = 0, from = dx) => {
  stand(from);
  player.mining = null;
  const before = tile(dx, dy);
  for (let i = 0; i < 300 && tile(dx, dy) === before; i++) {
    input.holdMining = true;
    input.mineTx = at(dx);
    input.mineTy = Y + dy;
    player.energy = player.maxEnergy;
    GC.gameUpdate(1 / 30);
  }
  input.holdMining = false;
  input.mineTx = input.mineTy = null;
  return tile(dx, dy) !== before;
};
/** A wide bed set down straight into the world: head at dx. */
const bed = (dx, id = BLOCK.BED, left = false, dy = 0) => {
  const fx = dx + (left ? -1 : 1);
  W.setTile(world, at(dx), Y + dy, id);
  W.setTile(world, at(fx), Y + dy, footOf(id));
  for (const d of [dx, fx]) M.setTurned(world.meta, at(d), Y + dy, left);
};
const wide = (dx, id, left, dy = 0) => {
  const fx = dx + (left ? -1 : 1);
  const p = W.bedPair(world, at(dx), Y + dy);
  const q = W.bedPair(world, at(fx), Y + dy);
  return tile(dx, dy) === id && tile(fx, dy) === footOf(id) && !!p && !!q && p.x === at(dx) && p.fx === at(fx)
    && q.x === p.x && q.fx === p.fx && p.left === left && p.id === id;
};
const gone = (...dxs) => dxs.every((d) => tile(d) === BLOCK.AIR && !turned(d));

console.log('Placing');
for (const id of HEADS) {
  clear(); stand(0, 1); hold(id);
  tap(2);
  ok(wide(2, id, false) && held() === 4, nameOf(id) + ': facing right, the foot goes right, one item spent');
  clear(); stand(0, -1); hold(id);
  tap(-2);
  ok(wide(-2, id, true) && held() === 4, nameOf(id) + ': facing left, the foot goes left');
}
clear(); stand(0, 1); hold(BLOCK.BED);
W.setTile(world, at(3), Y, BLOCK.STONE);
tap(2);
ok(wide(2, BLOCK.BED, true), 'no room that way: the other way');
clear(); stand(0, 1); hold(BLOCK.BED);
W.setTile(world, at(3), Y + 1, BLOCK.AIR);
tap(2);
ok(wide(2, BLOCK.BED, true), 'no floor that way: the other way');
clear(); stand(-1, 1); hold(BLOCK.BED);
W.setTile(world, at(3), Y, BLOCK.STONE);
W.setTile(world, at(1), Y + 1, BLOCK.AIR);
tap(2);
ok(tile(2) === BLOCK.AIR && held() === 5 && ui.toast === D.NO_BED_ROOM, 'no room either way: nothing placed or spent, and told why: ' + ui.toast);
clear(); stand(0, -1); hold(BLOCK.BED);
tap(1);
ok(tile(0) === BLOCK.AIR && wide(1, BLOCK.BED, false), 'never on himself: the foot goes the other way');
clear(); hold(BLOCK.BED);
W.setTile(world, at(2), Y, BLOCK.WATER);
ok(D.bedSpot(world, at(2), Y, undefined, 1)?.left === false, 'water is room, as it was for a bed');
clear(); hold(BLOCK.BED);
ok(!D.bedSpot(world, at(2), Y - 3, undefined, 1), 'not in mid air');
clear(); stand(0, 1); hold(BLOCK.BED);
ui.turnChoice = { id: BLOCK.BED, left: true };
tap(3);
ok(wide(3, BLOCK.BED, true), 'a way chosen with Turn is kept');
clear(); stand(0, 1); hold(BLOCK.BED);
W.setTile(world, at(2), Y, BLOCK.STONE);
ui.turnChoice = { id: BLOCK.BED, left: true };
tap(3);
ok(wide(4, BLOCK.BED, true), 'with no room there, the tapped tile is the foot and the way is still kept');
clear(); stand(0, 1); hold(BLOCK.BED);
input.lastPointerType = 'touch';
input.pointerDown = true; input.placeTx = at(2); input.placeTy = Y;
GC.turnStep(s);
ok(ui.turnGhosts.length === 1 && ui.turnGhosts[0].x === at(2) && ui.turnGhosts[0].fx === at(3), 'the preview shows both tiles');
input.pointerDown = false; input.placeTx = input.placeTy = null;
clear(); stand(-8, 1); hold(BLOCK.BED);
tap(3);
ok(input.kidsQueue.length === 1, 'out of reach: queued');
frame(200);
ok(wide(3, BLOCK.BED, false) && held() === 4, 'and he walks over and puts it down wide');

console.log('Two beds side by side');
for (const [a, b] of [[false, false], [false, true], [true, false], [true, true]]) {
  clear();
  bed(a ? 1 : 0, BLOCK.BED, a);
  bed(b ? 3 : 2, BLOCK.BED, b);
  ok(wide(a ? 1 : 0, BLOCK.BED, a) && wide(b ? 3 : 2, BLOCK.BED, b), `heads ${a ? 'right' : 'left'} and ${b ? 'right' : 'left'} each keep their own foot`);
  ok(dig(0, 0, -2) && gone(0, 1) && items(BLOCK.BED) === 1 && wide(b ? 3 : 2, BLOCK.BED, b), 'and digging one leaves the other');
}
clear(); stand(-3, 1); hold(BLOCK.BED);
tap(0); stand(-2, 1); tap(2);
ok(wide(0, BLOCK.BED, false) && wide(2, BLOCK.BED, false) && held() === 3, 'placed one after the other');

console.log('Across the world seam');
x0 = 0;
for (const [head, left] of [[-1, false], [0, true]]) {
  clear(); bed(head, BLOCK.SOFT_BED, left);
  ok(wide(head, BLOCK.SOFT_BED, left), 'pairs across the seam, head ' + (left ? 'right' : 'left'));
  const dug = dig(left ? -1 : 0, 0, -2);
  ok(dug && gone(-1, 0) && items(BLOCK.SOFT_BED) === 1, 'and digs as one ' + [dug, tile(-1), tile(0), items(BLOCK.SOFT_BED)]);
}
clear(); stand(-3, 1); hold(BLOCK.BED);
tap(-1);
ok(wide(-1, BLOCK.BED, false), 'placed across the seam');
x0 = 300;

console.log('Old small beds');
for (const id of HEADS) {
  clear();
  W.setTile(world, at(2), Y, id);
  ok(!W.bedPair(world, at(2), Y), nameOf(id) + ' alone is a small bed');
  ok(dig(2, 0, 0) && gone(2) && items(id) === 1, 'and gives itself back');
}
clear();
W.setTile(world, at(0), Y, BLOCK.BED);
bed(2, BLOCK.BED, true);
ok(!W.bedPair(world, at(0), Y) && wide(2, BLOCK.BED, true), 'a small bed never takes a neighbor\'s foot');
clear();
W.setTile(world, at(0), Y, BLOCK.BED); stand(-3, 1); hold(BLOCK.BED);
tap(1);
ok(tile(0) === BLOCK.BED && !W.bedPair(world, at(0), Y) && wide(1, BLOCK.BED, false), 'a new bed beside it overwrites nothing');
clear();
W.setTile(world, at(2), Y, BLOCK.BED);
W.setTile(world, at(2), Y + 1, BLOCK.AIR);
D.dropUnsupported(world, [{ x: at(2), y: Y + 1 }]);
ok(tile(2) === BLOCK.BED, 'it stays where it is with its floor gone, as before');
clear();
W.setTile(world, at(2), Y, BLOCK.BED);
T.turnPlaced(world, at(2), Y);
ok(tile(2) === BLOCK.BED && turned(2) && gone(1, 3), 'Turn flips it in place');

console.log('Digging either half');
for (const id of HEADS) {
  for (const half of [0, 1]) {
    clear(); bed(2, id);
    ok(dig(2 + half, 0, 0) && gone(2, 3) && items(id) === 1 && HEADS.concat(FEET).every((o) => o === id || !items(o)), `${nameOf(id)}, ${half ? 'foot' : 'head'}: the whole bed, one back`);
  }
}
clear(); bed(3, BLOCK.PINE_BED, true); dig(2, 0, 0);
ok(gone(2, 3) && items(BLOCK.PINE_BED) === 1, 'turned, from the foot');
ok(!dig(2, 0, 0) && items(BLOCK.PINE_BED) === 1, 'and no second helping');

console.log('Losing the floor');
for (const [half, left] of [[0, false], [1, false], [0, true], [1, true]]) {
  clear(); bed(left ? 3 : 2, BLOCK.GOLD_BED, left);
  ok(dig(2 + half, 1, 0) && gone(2, 3) && items(BLOCK.GOLD_BED) === 1, `digging under tile ${half} (turned ${left}) drops it once`);
}
for (const half of [0, 1]) {
  clear();
  W.setTile(world, at(2 + half), Y + 1, BLOCK.SAND);
  bed(2, BLOCK.BED);
  W.setTile(world, at(2 + half), Y + 2, BLOCK.AIR);
  W.scheduleGravity(world, at(2 + half), Y + 1);
  stand(-6);
  frame(30);
  ok(gone(2, 3) && items(BLOCK.BED) === 1, 'sand falling from under tile ' + half);
}
clear();
W.setTile(world, at(2), Y, BLOCK.BED_FOOT);
ok(!W.bedPair(world, at(2), Y), 'a lone foot is no bed');
ok(!U.nearInteract(world, world.meta, at(1) + 0.5, Y + 0.99), 'nothing to sleep in');
ok(T.turnPlaced(world, at(2), Y) === null, 'nothing to turn');
ok(dig(2, 0, 0) && gone(2) && HEADS.concat(FEET).every((o) => !items(o)), 'it digs away and gives nothing');

console.log('Turning');
for (const half of [0, 1]) {
  for (const id of [BLOCK.BED, BLOCK.CHERRY_BED, BLOCK.GOLD_BED]) {
    clear(); bed(2, id); stand(0); hold(null);
    input.lastPointerType = 'touch';
    ui.turnTarget = { x: at(2 + half), y: Y, left: 9 };
    input.turnPressed = true; frame();
    ok(wide(3, id, true) && !items(id) && !s.ents.drops.length, `${nameOf(id)}, tapped on the ${half ? 'foot' : 'head'}: head and foot swap`);
    ok(ui.turnMark?.w === 2 && ui.turnMark.x === at(2), 'marked round both tiles');
    input.turnPressed = true; frame();
    ok(wide(2, id, false), 'and back');
  }
}

console.log('Sleeping and waking');
for (const id of HEADS) {
  for (const half of [0, 1]) {
    clear(); bed(2, id); hold(null);
    stand(half ? 5 : 0);
    s.timeOfDay = 0.9;
    player.spawnX = player.spawnY = null;
    tap(2 + half);
    const home = Pl.findSpawn(world, player);
    ok(s.timeOfDay < 0.5 && player.spawnX === at(2) && home.atBed && home.y === Y && Math.abs(W.wrapDeltaX(at(2), home.x)) <= 2,
      `${nameOf(id)}: sleeps from the ${half ? 'foot' : 'head'} and wakes beside it`);
  }
}
clear(); bed(2, BLOCK.BED); player.spawnX = at(2); player.spawnY = Y;
T.turnPlaced(world, at(2), Y);
ok(Pl.findSpawn(world, player).atBed, 'still home after it is turned');
W.setTile(world, at(2), Y, BLOCK.AIR);
ok(!Pl.findSpawn(world, player).atBed && gone(2, 3), 'anything that takes one half takes both, and home with it');

console.log('Saved and loaded');
clear(); bed(2, BLOCK.MAPLE_BED, true, 0); W.setTile(world, at(5), Y, BLOCK.BED);
S.applyWorldSize(world.w);
const back = W.deserializeWorld(JSON.parse(JSON.stringify(W.serializeWorld(world))));
const p = W.bedPair(back, at(2), Y);
ok(p && p.left && p.fx === at(1) && W.getTile(back, at(1), Y) === BLOCK.MAPLE_BED_FOOT, 'a wide bed loads whole');
ok(W.getTile(back, at(5), Y) === BLOCK.BED && !W.bedPair(back, at(5), Y), 'and a small one loads small');

console.log('Building over, and Undo');
const hut = PREFABS.find((q) => q.id === 'starter-hut');
/** A flat patch wide enough to build on. */
const patch = () => {
  clear();
  for (let x = -30; x < 40; x++) {
    for (let j = -14; j <= 0; j++) W.setTile(world, at(x), Y + j, BLOCK.AIR);
    for (let j = 1; j < 6; j++) W.setTile(world, at(x), Y + j, BLOCK.STONE);
  }
};
patch();
const first = P.placePrefab(world, hut, at(0), Y + 1, { growDir: 1 });
const inside = new Set(first.undo.map((u) => u.x + ',' + u.y));
P.undoPrefab(world, first.undo);
const xs = first.undo.map((u) => W.wrapDeltaX(x0, u.x));
const edge = Math.max(...xs);
bed(edge, BLOCK.SOFT_BED);
ok(inside.has(at(edge) + ',' + Y) && !inside.has(at(edge + 1) + ',' + Y), 'a bed standing half inside the build\'s ground');
const over = P.placePrefab(world, hut, at(0), Y + 1, { growDir: 1 });
ok(tile(edge) !== BLOCK.SOFT_BED && tile(edge + 1) !== BLOCK.SOFT_BED_FOOT, 'building over one half takes the whole bed');
P.undoPrefab(world, over.undo);
ok(wide(edge, BLOCK.SOFT_BED, false), 'and Undo puts the whole bed back');
patch();
const built = P.placePrefab(world, hut, at(0), Y + 1, { growDir: 1 });
for (let j = -14; j <= 0; j++) for (const d of [edge, edge + 1]) W.setTile(world, at(d), Y + j, BLOCK.AIR);
bed(edge, BLOCK.GOLD_BED);
ui.lastPrefabUndo = built.undo;
s.ents.drops.length = 0;
GC.undoLastPrefab();
ok(gone(edge, edge + 1) && items(BLOCK.GOLD_BED) === 1, 'a bed put half inside since is handed back once by Undo');
ok(![...Array(60)].some((_, i) => isBed(tile(i - 25)) || isBedFoot(tile(i - 25))), 'and the build\'s own bed goes with the build, whole');

console.log('Picking, and the cheat');
clear(); bed(2, BLOCK.PINE_BED); stand(0);
s.ui.creative = true;
hold(null);
input.pickTile = { tx: at(3), ty: Y };
frame();
ok(!inv.hotbar.concat(inv.bag).some((q) => q && isBedFoot(q.id)), 'picking the foot never hands out a foot');
const A = await load('js/session/debugTools.js');
const kept = new Map();
(await load('js/save/copies.js')).setCopyStore({ get: async (k) => kept.get(k), set: async (k, v) => kept.set(k, v), del: async (k) => kept.delete(k) });
clear(); stand(0); player.y = Y + 1; player.spawnX = player.spawnY = null;
const home = await A.runDebug(s, 'setHome');
const made = [-3, -2, -1, 0, 1, 2, 3].filter((d) => isBed(tile(d)));
ok(made.length === 1 && !!W.bedPair(world, at(made[0]), Y), 'Set home puts down a wide bed: ' + home.msg);

console.log('Ready-made builds');
let count = 0;
const small = [];
const unfloored = [];
for (const pf of PREFABS) {
  const g = pf.grid;
  const isTurned = (c, r) => g.meta.some((m) => m.map === 'turned' && m.c === c && m.r === r);
  for (const c of g.cells) {
    if (!isBed(c.id) && !isBedFoot(c.id)) continue;
    const head = isBed(c.id);
    const left = isTurned(c.c, c.r);
    const other = c.c + (head ? 1 : -1) * (left ? -1 : 1);
    if (head) count++;
    if (g.idAt(other, c.r) !== (head ? footOf(c.id) : headOf(c.id)) || isTurned(other, c.r) !== left) small.push(`${pf.id} ${c.c},${c.r}`);
    const under = g.idAt(c.c, c.r + 1);
    const m = BLOCK_META[under];
    // Nothing drawn at ground level or lower is the ground itself.
    if (!(under === undefined && c.r + 1 >= g.ground) && !(m && ((m.solid && !m.shape) || m.platform))) unfloored.push(`${pf.id} ${c.c},${c.r}`);
  }
}
ok(count >= 45, count + ' beds in the builds');
ok(!small.length, 'every one is a whole wide bed ' + small.slice(0, 5));
ok(!unfloored.length, 'with floor under both halves ' + unfloored.slice(0, 5));

console.log('Village houses');
let beds = 0;
const broken = [];
for (const seed of [1, 7, 42]) {
  S.applyWorldSize(4096);
  const w = W.generateWorld(seed);
  for (let i = 0; i < w.tiles.length; i++) {
    const id = w.tiles[i];
    if (!isBed(id) && !isBedFoot(id)) continue;
    const x = i % w.w;
    const y = Math.floor(i / w.w);
    if (isBed(id)) beds++;
    if (!W.bedPair(w, x, y) || !W.isSolid(w, x, y + 1)) broken.push(`${seed}: ${x},${y}`);
  }
}
ok(beds > 5 && !broken.length, `${beds} village beds, all wide and on a floor ` + broken.slice(0, 5));

console.log(failed ? `\n${failed} FAILED` : '\nAll wide bed checks passed');
process.exit(failed ? 1 : 0);
