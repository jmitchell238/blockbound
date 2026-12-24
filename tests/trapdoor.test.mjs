/**
 * Trap doors: a floor when shut, a way through when open, never shut on anybody,
 * climbed through with a ladder, kept in a save. Then steps and trap doors on
 * the real page, with taps and with keys.
 */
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

const B = await load('js/content/blocks.js');
const W = await load('js/world/index.js');
const P = await load('js/player/index.js');
const H = await load('js/world/house.js');
const M = await load('js/entities/mobs.js');
const A = await load('js/entities/animals.js');
const V = await load('js/interact/villagers.js');
const N = await load('js/systems/nav.js');
const In = await load('js/input/input.js');
const GC = await load('js/session/GameController.js');
const { RECIPES } = await load('js/content/recipes.js');
const { familyOfItem } = await load('js/content/families.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { itemInfo } = await load('js/interact/bagOps.js');
const { toolKindFor } = await load('js/interact/autoTool.js');
const { itemName } = await load('js/content/items.js');
const { BLOCK, BLOCK_META, WOODS, TIMBER, inWood, isTrapDoor } = B;

const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input: In.makeInput() });
const { world, inv, input, ui, player } = s;
const DT = 1 / 30;
const frame = (n = 1) => { for (let i = 0; i < n; i++) GC.gameUpdate(DT); };
const x0 = 300;
const y = 30; // the floor of the room below is y + 1
const HATCH = y - 3;
const set = (x, row, id) => W.setTile(world, x, row, id);
const get = (x, row) => W.getTile(world, x, row);
const shut = (x = x0, row = HATCH) => !W.isDoorTileOpen(world, x, row);

/** Empty air over a stone floor, with nobody about. */
function clear() {
  s.ents.hostiles.length = 0;
  s.ents.critters.length = 0;
  s.ents.animals.length = 0;
  s.ents.animalsSeeded = true;
  s.ents.animalT = 1e9;
  s.folk.length = 0;
  for (let x = x0 - 8; x < x0 + 12; x++) {
    for (let j = y - 14; j <= y; j++) set(x, j, BLOCK.AIR);
    set(x, y + 1, BLOCK.STONE);
    set(x, y + 2, BLOCK.STONE);
  }
  input.kidsQueue = [];
  input.moveTarget = null;
  Object.assign(input, { left: false, right: false, up: false, down: false, jump: false });
  player.hatch = null;
}
/** An upper floor of planks with a trap door at x0, and a ladder below when asked. */
function loft({ ladder = false, id = BLOCK.TRAPDOOR, above = false } = {}) {
  clear();
  for (let x = x0 - 6; x < x0 + 8; x++) set(x, HATCH, BLOCK.PLANKS);
  set(x0, HATCH, id);
  if (ladder) for (let j = HATCH + 1; j <= y; j++) set(x0, j, BLOCK.LADDER);
  if (above) for (let j = HATCH - 3; j < HATCH; j++) set(x0, j, BLOCK.LADDER);
}
const stand = (x, feet) => Object.assign(player, { x, y: feet, vx: 0, vy: 0, onGround: true, fallDist: 0, fallVy: 0, hp: player.maxHp, hatch: null });
const toggle = () => { ui.toast = null; GC.handleUse(s, false); return ui.toast; };
const move = (keys, secs) => {
  const held = { left: false, right: false, up: false, down: false, jump: false, stickX: 0, stickY: 0 };
  for (let f = 0; f < secs * 60; f++) P.updatePlayer(player, world, { ...held, ...keys }, 1 / 60, 'hand');
};

console.log('what there is');
const HATCHES = [...WOODS.map((w) => inWood(BLOCK.TRAPDOOR, w)), BLOCK.IRON_TRAPDOOR];
const all = creativeCatalog();
ok(new Set(HATCHES).size === WOODS.length + 1 && HATCHES.every(isTrapDoor), 'one of every wood, and iron');
for (const [i, id] of HATCHES.entries()) {
  const iron = id === BLOCK.IRON_TRAPDOOR;
  const r = RECIPES.filter((q) => q.out[0] === id);
  const bad = [];
  if (itemName(id) !== (iron ? 'Iron' : TIMBER[WOODS[i]].name) + ' Trap Door') bad.push('name');
  const want = iron ? [['iron_ingot', 2], 1] : [[inWood(BLOCK.PLANKS, WOODS[i]), 3], 2];
  if (r.length !== 1 || r[0].out[1] !== want[1] || String(r[0].in.map((p) => p.slice(0, 2))) !== String([want[0]])) bad.push('recipe');
  if (familyOfItem(id)?.name !== 'Trap doors') bad.push('family');
  if (!all.includes(id)) bad.push('Creative');
  if (!(itemInfo({ id }).length > 5)) bad.push('hint');
  if (BLOCK_META[id].drops !== id) bad.push('drop');
  if (toolKindFor(id) !== (iron ? 'pick' : 'axe')) bad.push('tool');
  if (W.isLightTransparent(id) !== W.isLightTransparent(BLOCK.DOOR) || W.lightBlocksPropagation(id) !== W.lightBlocksPropagation(BLOCK.DOOR)) bad.push('light');
  ok(!bad.length, `${itemName(id)} ${bad.join(', ')}`);
}

console.log('shut it is a floor');
loft();
stand(x0 + 0.5, HATCH);
frame(30);
ok(player.y === HATCH && player.onGround && W.isSolid(world, x0, HATCH), 'he stands on it');
stand(x0 + 0.5, y + 1);
{
  let high = player.y;
  for (let f = 0; f < 80; f++) {
    P.updatePlayer(player, world, { left: false, right: false, up: false, down: false, jump: f === 0, stickX: 0, stickY: 0 }, 1 / 60, 'hand');
    high = Math.min(high, player.y - player.h);
  }
  ok(high >= HATCH + 1 - 0.01, `and his head stops under it (${high.toFixed(2)})`);
}
{
  const ents = M.makeEntityState();
  ents.drops.push({ x: x0 + 0.5, y: HATCH - 3, vx: 0, vy: 0, id: BLOCK.STONE, count: 1, life: 1e9, bob: 0, wait: 1e9 });
  for (let f = 0; f < 90; f++) M.updateDrops(ents, world, player, inv, DT);
  ok(ents.drops[0].y < HATCH, 'and a dropped thing lies on top');
}

console.log('open and shut, from above, below, beside and a ladder');
for (const [where, x, feet, ladder] of [['on it', x0 + 0.5, HATCH], ['beside it', x0 + 1.5, HATCH], ['under it', x0 + 0.5, y + 1], ['on a ladder under it', x0 + 0.5, HATCH + 2.5, true]]) {
  loft({ ladder });
  stand(x, feet);
  const first = toggle();
  const opened = !shut();
  stand(x0 + 1.5, where === 'under it' || ladder ? y + 1 : HATCH);
  const second = toggle();
  ok(opened && first === 'Trap door opened' && second === 'Trap door closed' && shut(), `${where} (${first}, ${second})`);
}
{
  loft();
  stand(x0 + 1.5, HATCH);
  ui.controlMode = 'classic';
  frame(2);
  const open = ui.prompt;
  toggle();
  frame(2);
  ok(/Open trap door/.test(open) && /Close trap door/.test(ui.prompt) && ui.touchAct.label === 'Close', `the prompts (${open} / ${ui.prompt})`);
}

console.log('opening it under him');
loft();
stand(x0 + 0.8, HATCH);
toggle();
frame(60);
ok(Math.abs(player.y - (y + 1)) < 0.02 && player.hp === player.maxHp, `he drops to the floor below, unhurt from that height (${player.y.toFixed(2)})`);
loft();
for (let x = x0 - 1; x <= x0 + 1; x++) set(x, y + 1, BLOCK.AIR);
for (let j = y + 1; j <= y + 6; j++) set(x0, j, BLOCK.AIR);
set(x0, y + 7, BLOCK.STONE);
stand(x0 + 0.5, HATCH);
toggle();
frame(90);
ok(player.y > y + 6 && player.hp < player.maxHp, `and a long fall hurts as any fall does (${player.hp})`);

console.log('it never shuts on anybody');
const bodies = {
  him: () => stand(x0 + 0.5, HATCH + 0.9),
  'an animal': () => s.ents.animals.push(A.makeAnimal('sheep', x0 + 0.5, HATCH + 0.9)),
  'a villager': () => s.folk.push({ kind: 'farmer', resident: {}, x: x0 + 0.5, y: HATCH + 1, h: 1.55, w: 0.6, path: [] }),
  'a rabbit': () => s.ents.critters.push(M.makeMob('rabbit', x0 + 0.5, HATCH + 0.8)),
  'a monster': () => s.ents.hostiles.push(M.makeMob('zombie', x0 + 0.5, HATCH + 1.5)),
};
for (const [who, put] of Object.entries(bodies)) {
  loft();
  W.getTile(world, x0, HATCH);
  stand(x0 + 2.5, HATCH);
  toggle();
  put();
  const before = who === 'him' ? [player.x, player.y, player.hp] : null;
  ui.toast = null;
  GC.handleUse(s, true, { hatch: { x: x0, y: HATCH } });
  const same = !before || (player.x === before[0] && player.y === before[1] && player.hp === before[2]);
  ok(!shut() && ui.toast === 'Something is in the way.' && same, `${who}: ${ui.toast}`);
}

console.log('climbing through with a ladder');
for (const id of [BLOCK.TRAPDOOR, BLOCK.IRON_TRAPDOOR]) {
  loft({ ladder: true, id });
  stand(x0 + 0.5, y + 1);
  toggle();
  stand(x0 + 0.7, y + 1);
  move({ up: true }, 3);
  const top = [player.y, player.onGround];
  move({}, 1);
  ok(top[0] === HATCH && player.y === HATCH && player.onGround, `${itemName(id)}: up, and he stays at the top (${top[0]})`);
  move({ right: true }, 0.6);
  ok(player.x > x0 + 1.2 && player.y === HATCH && !player.hatch, `and steps off onto the floor (${player.x.toFixed(2)},${player.y})`);
  for (let f = 0; f < 120 && player.x > x0 + 0.5; f++) move({ left: true }, 1 / 60);
  move({}, 2);
  ok(player.y > HATCH + 1, `walking over it he falls in (${player.y.toFixed(2)})`);
  // Down again from the top, the key held.
  stand(x0 + 0.5, y + 1);
  move({ up: true }, 3);
  move({ right: true }, 0.2);
  player.x = x0 + 0.75;
  move({ down: true }, 3);
  ok(Math.abs(player.y - (y + 1)) < 0.02, `and climbs down it (${player.y.toFixed(2)})`);
  move({ up: true }, 3);
  move({ jump: true }, 0.1);
  ok(!player.hatch && player.y < HATCH, 'and can jump off the top of it');
}
{
  loft({ above: true });
  stand(x0 + 0.5, HATCH - 2);
  player.x = x0 + 1.5;
  player.y = HATCH;
  toggle();
  stand(x0 + 0.5, HATCH);
  player.onGround = false;
  move({ down: true }, 3);
  ok(Math.abs(player.y - (y + 1)) < 0.02, `a ladder only above: down through it (${player.y.toFixed(2)})`);
}

console.log('placing it');
const place = (at, setup) => {
  clear();
  setup?.();
  const p = P.makePlayer(x0 + 3, at + 1);
  p.y = at + 1;
  p.facing = -1;
  return P.tryPlace(p, world, x0, at, BLOCK.TRAPDOOR) && get(x0, at) === BLOCK.TRAPDOOR && shut(x0, at);
};
for (const [how, at, setup] of [
  ['against a block on the left', HATCH, () => set(x0 - 1, HATCH, BLOCK.STONE)],
  ['against a block on the right', HATCH, () => set(x0 + 1, HATCH, BLOCK.STONE)],
  ['on a ladder', HATCH, () => set(x0, HATCH + 1, BLOCK.LADDER)],
  ['under a ladder', HATCH, () => set(x0, HATCH - 1, BLOCK.LADDER)],
  ['beside another trap door', HATCH, () => set(x0 + 1, HATCH, BLOCK.IRON_TRAPDOOR)],
]) ok(place(at, setup), how);
ok(!place(HATCH), 'not in the air');
for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
  place(HATCH, () => set(x0 - 1, HATCH, BLOCK.STONE));
  set(x0 + dx, HATCH + dy, BLOCK.STONE);
  set(x0 + dx, HATCH + dy, BLOCK.AIR);
  set(x0 - 1, HATCH, BLOCK.AIR);
}
ok(get(x0, HATCH) === BLOCK.TRAPDOOR, 'it stays when its neighbours are dug');
ok(!!world.meta.turned[x0 + ',' + HATCH], 'placed facing left it hinges that way');

console.log('dug or replaced, the next one is shut');
for (const how of ['dug', 'replaced']) {
  loft();
  stand(x0 + 1.5, HATCH);
  toggle();
  if (how === 'dug') {
    for (let f = 0; f < 200 && get(x0, HATCH) !== BLOCK.AIR; f++) {
      Object.assign(input, { mineTx: x0, mineTy: HATCH, holdMining: true, pointerDown: true, placeTx: x0, placeTy: HATCH });
      P.updatePlayer(player, world, input, DT, 'hand');
    }
    Object.assign(input, { mineTx: null, mineTy: null, holdMining: false, pointerDown: false });
  } else set(x0, HATCH, BLOCK.STONE);
  const gone = get(x0, HATCH) !== BLOCK.TRAPDOOR && !world.meta.openDoors[x0 + ',' + HATCH];
  set(x0, HATCH, BLOCK.TRAPDOOR);
  ok(gone && shut(), how);
}

console.log('saved and loaded');
loft();
set(x0 + 2, HATCH, BLOCK.PINE_TRAPDOOR);
stand(x0 + 1.5, HATCH);
world.meta.turned[x0 + ',' + HATCH] = true;
GC.handleUse(s, true, { hatch: { x: x0, y: HATCH } });
{
  const back = W.deserializeWorld(JSON.parse(JSON.stringify(W.serializeWorld(world))));
  ok(W.isDoorTileOpen(back, x0, HATCH) && !W.isDoorTileOpen(back, x0 + 2, HATCH) && back.meta.turned[x0 + ',' + HATCH]
    && W.getTile(back, x0 + 2, HATCH) === BLOCK.PINE_TRAPDOOR, 'open stays open, shut stays shut, hinges stay');
}

console.log('animals, monsters, villagers');
loft();
stand(x0 + 1.5, HATCH);
toggle();
stand(x0 + 7, HATCH);
{
  const sheep = A.makeAnimal('sheep', x0 - 2.5, HATCH);
  s.ents.animals.push(sheep);
  for (let f = 0; f < 300; f++) {
    Object.assign(sheep, { state: 'walk', timer: 1e9, facing: 1 });
    A.updateAnimals(s.ents, world, player, inv, DT, 0.5);
  }
  ok(sheep.y === HATCH && sheep.x < x0, `a sheep does not walk into an open one (${sheep.x.toFixed(2)})`);
  const zombie = M.makeMob('zombie', x0 - 2.5, HATCH);
  for (let f = 0; f < 300; f++) M.stepMobWalk(zombie, world, DT, 1.2);
  ok(zombie.y === HATCH && !shut(), 'a monster neither opens nor shuts it');
  ok(!H.canStand(world, x0, HATCH) && H.canStand(world, x0 - 1, HATCH), 'a villager will not plan to stand on an open one');
  GC.handleUse(s, true, { hatch: { x: x0, y: HATCH } });
  ok(H.canStand(world, x0, HATCH), 'and will on a shut one');
  const v = { kind: 'farmer', resident: { kind: 'farmer', sx: x0 - 2, sy: HATCH - 1 }, x: x0 - 1.5, y: HATCH, h: 1.55, w: 0.6, path: [[x0 - 1, HATCH], [x0, HATCH], [x0 + 1, HATCH]], wait: 1e9, facing: 1, vx: 0 };
  GC.handleUse(s, true, { hatch: { x: x0, y: HATCH } });
  for (let f = 0; f < 200; f++) V.stepWalker(world, v, DT, { night: false, player, seen: true, rand: () => 0.5 });
  ok(v.x < x0, `nor walk into one opened on their way (${v.x.toFixed(2)})`);
}

console.log('tap-to-walk');
for (const open of [false, true]) {
  loft();
  stand(x0 + 1.5, HATCH);
  if (open) toggle();
  stand(x0 - 4.5, HATCH);
  const walk = In.makeInput();
  N.setMoveTarget(walk, x0 + 4, HATCH - 1);
  let said = null;
  for (let f = 0; f < 400 && N.kidsQueueMarkers(walk).length; f++) {
    Object.assign(walk, { left: false, right: false, up: false, down: false, jump: false });
    said = N.applyKidsNav(player, world, walk, DT).toast || said;
    P.updatePlayer(player, world, walk, DT, 1);
  }
  ok(open ? player.x < x0 && player.y === HATCH && said === 'The trap door is open' : Math.abs(player.x - x0 - 4.5) < 1 && player.y === HATCH,
    `${open ? 'never across an open one' : 'across a shut one'} (${player.x.toFixed(2)},${player.y})`);
}

console.log('a house with one');
{
  clear();
  for (let x = x0 - 3; x <= x0 + 3; x++) { set(x, y - 6, BLOCK.PLANKS); set(x, y + 1, BLOCK.STONE); }
  for (let j = y - 6; j <= y + 1; j++) { set(x0 - 3, j, BLOCK.PLANKS); set(x0 + 3, j, BLOCK.PLANKS); }
  set(x0, y + 1, BLOCK.TRAPDOOR);
  set(x0 + 1, y - 6, BLOCK.TRAPDOOR);
  const r = H.checkHouse(world, x0, y - 2);
  const door = r.checks.find((c) => c.id === 'door');
  ok(r.closed && door.ok === false, `floor and roof, and not the door (closed ${r.closed}, door ${door.ok})`);
}

console.log('on the page, with taps and with keys');
const G = await load('tests/lib/gamePage.mjs');
for (const [name, options] of [['390x600 taps', G.touchDevice(390, 600)], ['640x400 keys', { viewport: { width: 640, height: 400 } }]]) {
  await G.section(name, async () => {
    const touch = !!options.hasTouch;
    const { page, context, errors } = await G.open(options, { creative: true, before: (p) => p.addInitScript(G.handFrames) });
    await page.evaluate(async () => {
      const W2 = await import('/js/world/index.js');
      const { BLOCK: K } = await import('/js/content/blocks.js');
      const s2 = window.__s();
      const { world: w, player: p, inv: bag } = s2;
      const tx = 300;
      const floor = 31;
      for (let x = tx - 14; x < tx + 15; x++) {
        for (let j = floor - 16; j < floor; j++) W2.setTile(w, x, j, K.AIR);
        W2.setTile(w, x, floor, K.STONE);
        W2.setTile(w, x, floor + 1, K.STONE);
      }
      s2.ents.hostiles.length = 0;
      s2.ents.animals.length = 0;
      s2.ents.critters.length = 0;
      s2.ents.animalsSeeded = true;
      s2.ents.animalT = 1e9;
      Object.assign(p, { x: tx + 0.5, y: floor, vx: 0, vy: 0, flying: false });
      s2.cam.x = p.x;
      s2.cam.y = p.y - 2;
      bag.hotbar.fill(null);
      bag.hotbar[0] = { id: K.STEPS, count: 20 };
      bag.hotbar[1] = { id: K.TRAPDOOR, count: 20 };
      window.__t = { tx, floor };
    });
    await page.evaluate(() => { window.__hold(); });
    await page.waitForFunction(() => window.__held() > 0, null, { polling: 50 });
    const step = (n = 30) => page.evaluate((k) => window.__step(k), n);
    await step(60);
    /** Tap the middle of tile (x, y), where the camera has it now. */
    const tapTile = async (x, row) => {
      const at = await page.evaluate(async ([tx, ty]) => {
        const { W: sw, H: sh } = await import('/js/core/constants.js');
        const s2 = window.__s();
        const ts = s2.cam.ts || (await import('/js/core/constants.js')).TILE;
        const c = document.querySelector('canvas#game') || document.querySelector('canvas');
        const box = c.getBoundingClientRect();
        return { x: box.left + ((tx + 0.5 - s2.cam.x) * ts + sw / 2) * box.width / sw, y: box.top + ((ty + 0.5 - s2.cam.y) * ts + sh / 2) * box.height / sh };
      }, [x, row]);
      if (touch) await page.touchscreen.tap(at.x, at.y);
      else await page.mouse.click(at.x, at.y);
      await step(20);
    };
    const tile = (dx, up) => page.evaluate(async ([a, b]) => (await import('/js/world/index.js')).getTile(window.__s().world, window.__t.tx + a, window.__t.floor - b), [dx, up]);
    const open = (up) => page.evaluate(async (b) => (await import('/js/world/index.js')).isDoorTileOpen(window.__s().world, window.__t.tx, window.__t.floor - b), up);
    const pick = async (slot) => {
      await page.evaluate(async (i) => (await import('/js/inventory/inventory.js')).selectHotbar(window.__s().inv, i), slot);
      if (!touch) await page.keyboard.press(String(slot + 1));
      await step(10);
    };
    const hold = async (key, n) => { await page.keyboard.down(key); await step(n); await page.keyboard.up(key); await step(5); };
    const at = await page.evaluate(() => window.__t);
    await pick(0);
    // Facing is the way he last walked; a tap or a key both set it.
    const face = async (dir) => page.evaluate((d) => { window.__s().player.facing = d; }, dir);
    await face(1);
    await tapTile(at.tx + 2, at.floor - 1);
    await face(-1);
    await tapTile(at.tx - 2, at.floor - 1);
    const B2 = await page.evaluate(async () => { const { BLOCK: K } = await import('/js/content/blocks.js'); return { r: K.STEPS, l: K.STEPS_L, t: K.TRAPDOOR }; });
    G.ok(await tile(2, 1) === B2.r && await tile(-2, 1) === B2.l, 'steps placed facing each way');
    if (!touch) {
      await hold('d', 70);
      const up = await page.evaluate(() => [window.__s().player.x, window.__s().player.y]);
      G.ok(up[0] > at.tx + 2, `and walked over with a key (${up[0].toFixed(2)},${up[1].toFixed(2)})`);
    }
    // A loft two blocks up, with a ladder, and him beside the hole on top of it.
    await page.evaluate(async () => {
      const W2 = await import('/js/world/index.js');
      const { BLOCK: K } = await import('/js/content/blocks.js');
      const { world: w, player: p, cam } = window.__s();
      const { tx, floor } = window.__t;
      for (let x = tx - 5; x <= tx + 5; x++) {
        W2.setTile(w, x, floor - 1, K.AIR);
        W2.setTile(w, x, floor - 4, x === tx ? K.AIR : K.PLANKS);
      }
      for (let j = floor - 3; j < floor; j++) W2.setTile(w, tx, j, K.LADDER);
      Object.assign(p, { x: tx + 1.6, y: floor - 4, vx: 0, vy: 0, facing: -1, hatch: null });
      cam.x = p.x;
      cam.y = p.y;
    });
    await step(90);
    await pick(1);
    await tapTile(at.tx, at.floor - 4);
    G.ok(await tile(0, 4) === B2.t && !(await open(4)), 'a trap door placed over the ladder, shut');
    const work = async () => {
      if (touch) await tapTile(at.tx, at.floor - 4);
      else { await page.keyboard.press('f'); await step(20); }
    };
    await work();
    G.ok(await open(4), 'opened from above');
    await work();
    G.ok(!(await open(4)), 'and shut');
    await page.evaluate(() => {
      const { player: p, cam } = window.__s();
      Object.assign(p, { x: window.__t.tx + 1.4, y: window.__t.floor, vx: 0, vy: 0 });
      cam.x = p.x;
      cam.y = p.y - 2;
    });
    await step(90);
    await work();
    G.ok(await open(4), 'opened from below');
    await work();
    G.ok(!(await open(4)), 'and shut from below');
    G.ok(!errors.length, `no errors ${errors.join(' | ')}`);
    await context.close();
  });
}

if (failed) console.log(`\n${failed} trap door checks failed before the page`);
const pageDone = G.finish;
if (failed) G.ok(false, 'see the checks above');
await pageDone('trap door');
