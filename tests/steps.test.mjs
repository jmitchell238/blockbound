/**
 * Steps and polished blocks: every wood and stone has them, they face the way he
 * faces, and whoever can manage a slope walks up and down them without a jump,
 * feet on the treads.
 */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);

globalThis.window = globalThis;
globalThis.Path2D ||= class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || (() => {}) }); } };
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const B = await load('js/content/blocks.js');
const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const SH = await load('js/world/shapes.js');
const P = await load('js/player/index.js');
const A = await load('js/entities/animals.js');
const R = await load('js/entities/riding.js');
const M = await load('js/entities/mobs.js');
const V = await load('js/interact/villagers.js');
const N = await load('js/systems/nav.js');
const I = await load('js/inventory/inventory.js');
const T = await load('js/interact/turn.js');
const { RECIPES } = await load('js/content/recipes.js');
const { familyOfItem } = await load('js/content/families.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { itemInfo } = await load('js/interact/bagOps.js');
const { toolKindFor } = await load('js/interact/autoTool.js');
const { digSeconds, getsDrop } = await load('js/interact/digging.js');
const { itemName } = await load('js/content/items.js');
const { drawShape } = await load('js/render/shapeArt.js');
const { BLOCK, BLOCK_META, WOODS, TIMBER, POLISHED, STEP_MATS, inWood } = B;
S.applyWorldSize(1024);

const DT = 1 / 60;
const FLOOR = 60;
const all = creativeCatalog();
const inOf = (r) => r.in.map(([id, n]) => [id, n]);

/** Every kind of steps: its name, its two ids, what it is made from and the tool for it. */
const STEPS = [
  ...WOODS.map((w) => ({ name: TIMBER[w].name, id: inWood(BLOCK.STEPS, w), left: inWood(BLOCK.STEPS_L, w),
    from: inWood(BLOCK.PLANKS, w), tool: 'axe' })),
  ...STEP_MATS.map((m) => ({ name: m.name, id: m.steps, left: m.stepsL, from: m.from, tool: 'pick' })),
];

/** The outline and fills of a picture, so two shapes can be told apart without a screen. */
function drawn(id) {
  const out = [];
  const g = new Proxy({}, { get: (t, k) => t[k] || ((...a) => { if (k === 'lineTo' || k === 'moveTo' || k === 'fillRect') out.push(k + a.join()); }), set: (t, k, v) => { t[k] = v; return true; } });
  drawShape(g, id, 0, 0, 100, 100);
  return out.join(' ');
}

console.log('every wood and stone');
ok(STEPS.length === WOODS.length + 6 && new Set(STEPS.flatMap((s) => [s.id, s.left])).size === STEPS.length * 2, `${STEPS.length} kinds, each with its own two ids`);
for (const s of STEPS) {
  const r = RECIPES.filter((q) => q.out[0] === s.id);
  const bad = [];
  if (itemName(s.id) !== (s.name === 'Oak' ? 'Oak' : s.name) + ' Steps') bad.push('name');
  if (r.length !== 1 || r[0].out[1] !== 2 || String(inOf(r[0])) !== String([[s.from, 1]])) bad.push('recipe');
  if (familyOfItem(s.id)?.name !== 'Steps') bad.push('family');
  if (!all.includes(s.id) || all.includes(s.left)) bad.push('Creative');
  if (!(itemInfo({ id: s.id }).length > 5)) bad.push('hint');
  if (BLOCK_META[s.id].drops !== s.id || BLOCK_META[s.left].drops !== s.id) bad.push('drop');
  if (toolKindFor(s.id) !== s.tool || toolKindFor(s.left) !== s.tool) bad.push('tool');
  const slope = drawn(BLOCK.SLOPE_WOOD);
  if (!drawn(s.id) || drawn(s.id) === slope || drawn(s.id) === drawn(BLOCK.HALF_WOOD) || drawn(s.id) === drawn(s.left)) bad.push('picture');
  if (SH.floorAt(s.id, 0.25) !== 0.5 || SH.floorAt(s.id, 0.75) !== 1 || SH.floorAt(s.left, 0.25) !== 1 || SH.floorAt(s.left, 0.75) !== 0.5) bad.push('treads');
  if (W.isLightTransparent(s.id) || W.lightBlocksPropagation(s.id) !== W.lightBlocksPropagation(BLOCK.SLOPE_WOOD)) bad.push('light');
  ok(!bad.length, `${s.name} Steps ${bad.join(', ')}`);
}

console.log('polished blocks');
ok(POLISHED.map((m) => m.name).join() === 'Polished Stone,Polished Brick,Polished Sandstone', 'three of them');
for (const m of POLISHED) {
  const bad = [];
  const one = (id) => RECIPES.filter((r) => r.out[0] === id);
  const made = (id, from, n) => one(id).length === 1 && one(id)[0].out[1] === n && String(inOf(one(id)[0])) === String([[from, 1]]) && one(id)[0].station === 'hand';
  if (!made(m.block, m.from, 1) || !made(m.half, m.block, 2) || !made(m.slope, m.block, 2)) bad.push('recipes');
  for (const tool of ['hand', 'wood_pick', 'iron_pick', 'diamond_pick', 'iron_axe']) {
    if (digSeconds(tool, m.block) !== digSeconds(tool, m.from) || getsDrop(tool, m.block) !== getsDrop(tool, m.from)) bad.push('digging with ' + tool);
  }
  if ([m.block, m.half, m.slope].some((id) => !all.includes(id) || BLOCK_META[id].drops !== id || toolKindFor(id) !== 'pick' || !(itemInfo({ id }).length > 5))) bad.push('the pieces');
  if (BLOCK_META[m.slopeL].drops !== m.slope || all.includes(m.slopeL)) bad.push('left slope');
  if (familyOfItem(m.half)?.name !== 'Half blocks' || familyOfItem(m.slope)?.name !== 'Slopes' || familyOfItem(m.block)) bad.push('families');
  if (BLOCK_META[m.block].color === BLOCK_META[m.from].color) bad.push('looks');
  ok(!bad.length, `${m.name} ${bad.join(', ')}`);
}
ok(BLOCK.HALF_WOOD === 110 && BLOCK.SLOPE_WOOD === 114 && BLOCK.SLOPE_SANDSTONE_L === 121, 'the old shapes keep their ids');

/** Flat stone ground, nothing else. */
function lane() {
  const world = W.makeWorld(1);
  world.surface.fill(FLOOR);
  for (let x = 0; x < 80; x++) for (let y = FLOOR; y < FLOOR + 4; y++) W.setTile(world, x, y, BLOCK.STONE);
  world.meta = { clock: 0, crops: {}, openDoors: {} };
  return world;
}
/** Six up from x=10, a landing, six down to x=28: climbing either way uses both kinds. */
function stairs(steps, left) {
  const world = lane();
  for (let i = 0; i < 6; i++) {
    W.setTile(world, 10 + i, FLOOR - 1 - i, steps);
    W.setTile(world, 27 - i, FLOOR - 1 - i, left);
    for (let u = 0; u < i; u++) for (const x of [10 + i, 27 - i]) W.setTile(world, x, FLOOR - 1 - u, BLOCK.PLANKS);
  }
  for (let x = 16; x < 22; x++) for (let u = 0; u < 6; u++) W.setTile(world, x, FLOOR - 1 - u, BLOCK.PLANKS);
  return world;
}
const TOP = FLOOR - 6;
const none = () => ({ left: false, right: false, up: false, down: false, jump: false, stickX: 0, stickY: 0 });
/** The highest thing under a body this wide: where its feet belong. */
const under = (world, x, y, w) => SH.surfaceIn(world, x - w / 2, x + w / 2, y - 0.6, y + 0.6);

console.log('he walks up and down a staircase of them');
for (const [steps, left] of [[BLOCK.STEPS, BLOCK.STEPS_L], [BLOCK.STEPS_POLISHED_BRICK, BLOCK.STEPS_POLISHED_BRICK_L]]) {
  for (const [how, keys, rides] of [['on foot', {}], ['crouching', { down: true }], ['sprinting', { sprint: true }], ['riding', {}, true]]) {
    for (const dir of [1, -1]) {
      const world = stairs(steps, left);
      const p = P.makePlayer(dir > 0 ? 7 : 31, FLOOR);
      p.onGround = true;
      p.autoJump = true;
      if (rides) R.mount(world, p, Object.assign(A.makeAnimal('donkey', p.x, FLOOR), { tame: true }));
      let off = 0;
      let air = 0;
      let jolt = 0;
      let top = FLOOR;
      let last = p.y;
      for (let f = 0; f < 2400 && (dir > 0 ? p.x < 30 : p.x > 8); f++) {
        P.updatePlayer(p, world, { ...none(), ...keys, left: dir < 0, right: dir > 0 }, DT, 1);
        if (rides) R.rideTick(world, p, DT);
        if (!p.onGround) air++;
        const w = p.ride ? R.RIDE_W : p.w;
        if (Math.abs(p.y - under(world, p.x, p.y, w)) > 0.02) off++;
        jolt = Math.max(jolt, Math.abs(p.y + (p.lift || 0) - last));
        last = p.y + (p.lift || 0);
        top = Math.min(top, p.y);
      }
      const done = dir > 0 ? p.x >= 30 : p.x <= 8;
      ok(done && top === TOP && Math.abs(p.y - FLOOR) < 0.02 && !air && !off && jolt < 0.25 && (!rides || p.ride),
        `${BLOCK_META[steps].name}, ${how}, going ${dir > 0 ? 'right' : 'left'} (x ${p.x.toFixed(1)}, top ${top}, air ${air}, off ${off}, jolt ${jolt.toFixed(2)})`);
    }
  }
}

console.log('tap-to-walk');
for (const [from, to] of [[7, 30], [31, 8]]) {
  const world = stairs(BLOCK.STEPS_STONE, BLOCK.STEPS_STONE_L);
  const p = P.makePlayer(from, FLOOR);
  p.onGround = true;
  const input = none();
  N.setMoveTarget(input, to, FLOOR - 1);
  let jumps = 0;
  let off = 0;
  for (let f = 0; f < 2400 && N.kidsQueueMarkers(input).length; f++) {
    Object.assign(input, none());
    N.applyKidsNav(p, world, input, DT);
    if (input.jump) jumps++;
    P.updatePlayer(p, world, input, DT, 1);
    if (Math.abs(p.y - under(world, p.x, p.y, p.w)) > 0.02) off++;
  }
  ok(Math.abs(p.x - to - 0.5) < 1 && !jumps && !off, `from ${from} to ${to} without a jump (${p.x.toFixed(2)}, jumps ${jumps}, off ${off})`);
}

console.log('animals, monsters and villagers');
const far = P.makePlayer(70, FLOOR);
for (const dir of [1, -1]) {
  for (const kind of ['sheep', 'chicken', 'cow', 'donkey', 'redpanda']) {
    const world = stairs(BLOCK.STEPS, BLOCK.STEPS_L);
    const a = A.makeAnimal(kind, dir > 0 ? 7.5 : 30.5, FLOOR);
    const ents = M.makeEntityState();
    ents.animalsSeeded = true;
    ents.animalT = 1e9;
    ents.animals.push(a);
    let off = 0;
    let top = FLOOR;
    let turned = 0;
    far.x = a.x + 20;
    for (let f = 0; f < 3000 && (dir > 0 ? a.x < 30 : a.x > 8); f++) {
      Object.assign(a, { state: 'walk', timer: 1e9, facing: dir, eatT: 0 });
      A.updateAnimals(ents, world, far, I.makeInventory(), DT, 0.5);
      if (a.facing !== dir) turned++;
      if (Math.abs(a.y - under(world, a.x, a.y, a.w)) > 0.02) off++;
      top = Math.min(top, a.y);
    }
    ok((dir > 0 ? a.x >= 30 : a.x <= 8) && top === TOP && !off && !turned, `a ${kind} going ${dir > 0 ? 'right' : 'left'} (x ${a.x.toFixed(1)}, top ${top}, off ${off}, turned ${turned})`);
  }
  for (const kind of ['rabbit', 'wolf', 'zombie', 'skeleton']) {
    const world = stairs(BLOCK.STEPS, BLOCK.STEPS_L);
    const m = M.makeMob(kind, dir > 0 ? 7.5 : 30.5, FLOOR);
    let off = 0;
    let top = FLOOR;
    for (let f = 0; f < 3000 && (dir > 0 ? m.x < 30 : m.x > 8); f++) {
      M.stepMobWalk(m, world, DT, dir * 1.5);
      if (Math.abs(m.y - under(world, m.x, m.y, m.w)) > 0.02) off++;
      top = Math.min(top, m.y);
    }
    ok((dir > 0 ? m.x >= 30 : m.x <= 8) && top === TOP && !off, `a ${kind} going ${dir > 0 ? 'right' : 'left'} (x ${m.x.toFixed(1)}, top ${top}, off ${off})`);
  }
  {
    const world = stairs(BLOCK.STEPS, BLOCK.STEPS_L);
    const rows = (x) => (x < 10 || x > 27 ? FLOOR : x < 16 ? FLOOR - 1 - (x - 10) : x > 21 ? FLOOR - 1 - (27 - x) : TOP);
    const xs = [];
    for (let x = 8; x <= 29; x++) xs.push(x);
    if (dir < 0) xs.reverse();
    const v = { kind: 'farmer', resident: { kind: 'farmer', sx: xs[0], sy: FLOOR - 1 }, x: xs[0] + 0.5, y: FLOOR, vx: 0, facing: 1, h: 1.55, w: 0.6, wait: 1e9, path: xs.slice(1).map((x) => [x, rows(x)]) };
    let worst = 0;
    let run = 0;
    let longest = 0;
    let top = FLOOR;
    for (let f = 0; f < 3000 && v.path.length; f++) {
      V.stepWalker(world, v, DT, { night: false, player: far, seen: true, rand: () => 0.5 });
      const feet = v.y + (v.lift || 0);
      // Drawn feet against the tread under them; a riser is crossed in a few frames.
      const floor = SH.surfaceIn(world, v.x - 0.3, v.x + 0.3, feet - 0.8, feet + 0.8);
      const gap = floor == null ? 9 : Math.abs(feet - floor);
      worst = Math.max(worst, gap);
      run = gap > 0.02 ? run + 1 : 0;
      longest = Math.max(longest, run);
      top = Math.min(top, feet);
    }
    ok(!v.path.length && Math.abs(top - TOP) < 0.02 && worst <= 0.5 && longest <= 6, `a villager going ${dir > 0 ? 'right' : 'left'} (left ${v.path.length}, top ${top}, worst ${worst.toFixed(2)}, for ${longest} frames)`);
  }
}

console.log('a low ceiling over the high tread');
{
  const world = lane();
  W.setTile(world, 12, FLOOR - 1, BLOCK.STEPS);
  W.setTile(world, 12, FLOOR - 3, BLOCK.STONE);
  const p = P.makePlayer(10, FLOOR);
  p.onGround = true;
  p.h = 1.45; // room over the low tread, none over the high one
  p.autoJump = false;
  let back = 0;
  let x = p.x;
  for (let f = 0; f < 120; f++) {
    P.updatePlayer(p, world, { ...none(), right: true }, DT, 1);
    back = Math.max(back, x - p.x);
    x = p.x;
  }
  ok(back < 0.02 && Math.abs(p.x - (12.5 - p.w / 2)) < 0.03 && Math.abs(p.y - (FLOOR - 0.5)) < 0.02,
    `he stops at the riser, on the low tread (${p.x.toFixed(2)},${p.y.toFixed(2)}, thrown back ${back.toFixed(2)})`);
}

console.log('placing, turning and digging');
{
  const world = lane();
  for (const [facing, want] of [[1, BLOCK.STEPS], [-1, BLOCK.STEPS_L]]) {
    const p = P.makePlayer(20, FLOOR);
    p.facing = facing;
    const x = 20 + facing * 2;
    ok(P.tryPlace(p, world, x, FLOOR - 1, BLOCK.STEPS) && W.getTile(world, x, FLOOR - 1) === want, `facing ${facing > 0 ? 'right' : 'left'} they rise that way`);
    ok(T.isTurnable(want) && T.turnPlaced(world, x, FLOOR - 1) === 'turned' && W.getTile(world, x, FLOOR - 1) === (want === BLOCK.STEPS ? BLOCK.STEPS_L : BLOCK.STEPS), 'and Turn flips them');
    ok(BLOCK_META[W.getTile(world, x, FLOOR - 1)].drops === BLOCK.STEPS, 'either way gives back the carried steps');
    W.setTile(world, x, FLOOR - 1, BLOCK.AIR);
  }
  const p = P.makePlayer(20, FLOOR);
  p.y = FLOOR - 1;
  W.setTile(world, 20, FLOOR - 1, BLOCK.STEPS);
  p.x = 20.7;
  W.setTile(world, 20, FLOOR - 1, BLOCK.STEPS_L);
  p.x = 20.8;
  p.y = FLOOR - 0.5;
  ok(T.turnPlaced(world, 20, FLOOR - 1, [{ x: p.x, y: p.y, w: p.w, h: p.h }]) === 'blocked', 'they never turn into a body standing on them');
  W.setTile(world, 30, FLOOR - 1, BLOCK.STEPS);
  W.setTile(world, 31, FLOOR - 1, BLOCK.FENCE);
  W.setTile(world, 29, FLOOR - 1, BLOCK.FENCE);
  ok((SH.fenceMask(world, 31, FLOOR - 1) & 1) === 1 && (SH.fenceMask(world, 29, FLOOR - 1) & 2) === 0, 'a fence joins their full side and not their low one');
}

console.log(failed ? `\n${failed} steps checks failed` : '\nAll steps tests passed');
process.exit(failed ? 1 : 0);
