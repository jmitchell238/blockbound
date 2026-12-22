/** Walking in front of trees: which wood is a tree, and what that lets bodies do. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
async function section(name, fn) {
  console.log('\n' + name);
  try { await fn(); } catch (e) { ok(false, `${name}: ${e.stack || e.message}`); }
}
globalThis.window = globalThis;
globalThis.performance = globalThis.performance || { now: () => Date.now() };

const { BLOCK } = await load('js/content/blocks.js');
const W = await load('js/world/index.js');
const T = await load('js/world/trees.js');
const Fe = await load('js/world/felling.js');
const P = await load('js/player/index.js');
const M = await load('js/entities/mobs.js');
const Size = await load('js/core/worldSize.js');

const G = 80; // the ground row
function field() {
  Size.applyWorldSize(1024);
  const w = W.makeWorld(1);
  w.surface.fill(G - 1);
  for (let x = 0; x < 1024; x++) W.setTile(w, x, G, BLOCK.GRASS);
  return w;
}
const put = (w, x, y, id) => W.setTile(w, x, y, id);
/** A generated-style tree: trunk, then leaves over and beside its top. */
function tree(w, x, h = 4) {
  for (let i = 0; i < h; i++) put(w, x, G - 1 - i, BLOCK.WOOD);
  const top = G - 1 - h;
  for (let dy = -2; dy <= 1; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (Math.abs(dx) + Math.abs(dy) <= 3 && W.getTile(w, x + dx, top + dy) === BLOCK.AIR) put(w, x + dx, top + dy, BLOCK.LEAVES);
    }
  }
}
const trunk = (w, x, y = G - 1) => T.isTreeTrunk(w, x, y);
const input = (keys) => Object.assign({ left: false, right: false, up: false, down: false, jump: false }, keys);
function run(w, p, keys, secs) {
  for (let i = 0; i < secs * 60; i++) P.updatePlayer(p, w, input(keys), 1 / 60, 1);
}
function hero(w, x) {
  const p = P.makePlayer(x, G);
  run(w, p, {}, 0.3);
  return p;
}

await section('What is a tree', () => {
  const w = field();
  tree(w, 10);
  ok(trunk(w, 10) && !T.blocksWay(w, 10, G - 1) && W.isSolid(w, 10, G - 1), 'a trunk: no wall to bodies, still solid to light and support');
  for (let i = 0; i < 4; i++) put(w, 30, G - 1 - i, BLOCK.WOOD);
  ok(!trunk(w, 30), 'a bare pillar is solid');
  put(w, 30, G - 6, BLOCK.WOOD);
  tree(w, 50, 4); tree(w, 51, 3);
  ok(trunk(w, 50) && trunk(w, 51), 'two trunks side by side');
  [60, 61, 62, 63, 64].forEach((x, i) => tree(w, x, 3 + (i % 3)));
  ok(trunk(w, 62), 'a planted row of five');
  tree(w, 80); tree(w, 84);
  ok(trunk(w, 80) && trunk(w, 84), 'canopies touching');
  tree(w, 0); put(w, 1023, G - 1, BLOCK.WOOD); put(w, 1023, G - 2, BLOCK.WOOD); put(w, 1023, G - 3, BLOCK.LEAVES);
  ok(trunk(w, 0) && trunk(w, -1), 'across the world seam');
});

await section('What stays solid', () => {
  const w = field();
  // Log walls under a plank roof, with leaves hung on them.
  for (const x of [10, 16]) for (let i = 0; i < 4; i++) put(w, x, G - 1 - i, BLOCK.WOOD);
  for (let x = 10; x <= 16; x++) put(w, x, G - 5, BLOCK.PLANKS);
  put(w, 9, G - 4, BLOCK.LEAVES); put(w, 9, G - 5, BLOCK.LEAVES);
  ok(!trunk(w, 10), 'plank-roofed log wall with leaf decoration');
  // Log roof, leaves on top of every bit of it.
  for (const x of [30, 36]) for (let i = 0; i < 4; i++) put(w, x, G - 1 - i, BLOCK.WOOD);
  for (let x = 30; x <= 36; x++) { put(w, x, G - 5, BLOCK.WOOD); put(w, x, G - 6, BLOCK.LEAVES); }
  ok(!trunk(w, 30) && !trunk(w, 33, G - 5), 'log house under a leafy log roof');
  // A wall touching a tree: under a roof both are solid.
  tree(w, 50); for (let i = 0; i < 4; i++) put(w, 51, G - 1 - i, BLOCK.WOOD);
  put(w, 51, G - 5, BLOCK.PLANKS); put(w, 52, G - 5, BLOCK.PLANKS);
  ok(!trunk(w, 51) && !trunk(w, 50), 'log wall against a tree trunk');
  for (let i = 0; i < 8; i++) put(w, 70, G - 1 - i, BLOCK.WOOD);
  put(w, 70, G - 9, BLOCK.LEAVES);
  ok(!trunk(w, 70), 'a pillar too tall to be a tree, leaves planted on top');
  tree(w, 90); W.setWall(w, 90, G - 2, 1);
  ok(!trunk(w, 90), 'wood with a back wall behind it');
  tree(w, 100); put(w, 100, G - 3, BLOCK.AIR); Fe.fellTree(w, 100, G - 3);
  ok(!trunk(w, 100), 'the stump left after chopping halfway');
});

await section('Changes are noticed', () => {
  const w = field();
  tree(w, 10);
  ok(trunk(w, 10), 'tree');
  put(w, 10, G - 5, BLOCK.PLANKS);
  ok(!trunk(w, 10), 'a roof on top makes it a build');
  put(w, 10, G - 5, BLOCK.LEAVES);
  ok(trunk(w, 10), 'and back');
  W.setWall(w, 10, G - 1, 1);
  ok(!trunk(w, 10), 'back wall');
  W.setWall(w, 10, G - 1, 0);
  for (let dy = -8; dy <= 0; dy++) for (let dx = -2; dx <= 2; dx++) if (W.getTile(w, 10 + dx, G + dy - 1) === BLOCK.LEAVES) put(w, 10 + dx, G + dy - 1, BLOCK.AIR);
  ok(!trunk(w, 10), 'leaves all gone');
});

await section('Walking', () => {
  const w = field();
  for (const x of [12, 16, 17, 21]) tree(w, x, 3 + (x % 3));
  const p = hero(w, 8);
  run(w, p, { right: true }, 4);
  ok(p.x > 25 && Math.abs(p.y - G) < 0.05, `walks past the trees on the ground (x ${p.x.toFixed(1)})`);
  p.x = 12.5; p.y = G - 6; p.vx = 0; p.vy = 0;
  run(w, p, {}, 1.5);
  ok(Math.abs(p.y - G) < 0.05, 'does not land on a trunk');
  run(w, p, { jump: true }, 0.2);
  ok(p.y < G - 0.3 && Math.abs(p.x - 12.5) < 0.01, 'jumps in front of one');
});

await section('Animals, enemies and houses', () => {
  const w = field();
  tree(w, 12);
  const z = M.makeMob('zombie', 9.5, G);
  for (let i = 0; i < 240; i++) M.stepMobWalk(z, w, 1 / 60, 1.5);
  ok(z.x > 14 && z.y === G, 'a zombie walks past a trunk');
  ok(M.hasLineOfSight(w, 9.5, G - 1, 15.5, G - 1), 'and sees past it');
  for (const x of [20, 26]) for (let i = 0; i < 4; i++) put(w, x, G - 1 - i, BLOCK.WOOD);
  for (let x = 20; x <= 26; x++) put(w, x, G - 5, BLOCK.PLANKS);
  put(w, 19, G - 4, BLOCK.LEAVES);
  const out = M.makeMob('zombie', 17.5, G);
  let far = 0;
  for (let i = 0; i < 600; i++) { M.stepMobWalk(out, w, 1 / 60, out.facing < 0 && i ? -1.5 : 1.5); far = Math.max(far, out.x); }
  ok(far < 20, `a zombie is kept out of the log house (${far.toFixed(2)})`);
  const p = hero(w, 17);
  run(w, p, { right: true }, 2);
  ok(p.x < 20, 'so is he');
});

await section('Never trapped', () => {
  const w = field();
  tree(w, 12);
  const p = hero(w, 12);
  put(w, 12, G - 5, BLOCK.PLANKS);
  ok(!trunk(w, 12), 'the trunk turns solid round him');
  run(w, p, {}, 1);
  ok(Math.abs(p.x - 12.5) < 0.01 && Math.abs(p.y - G) < 0.05, `stays put, no shoving (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
  run(w, p, { jump: true }, 0.25);
  ok(p.y < G - 1, `can jump, not just bump his head (${p.y.toFixed(2)})`);
  run(w, p, {}, 1);
  run(w, p, { left: true }, 1);
  ok(p.x < 11.5 && Math.abs(p.y - G) < 0.05, 'walks out');
  run(w, p, { right: true }, 1);
  ok(p.x < 12, 'and it is a wall from outside');
  const z = M.makeMob('zombie', 12, G);
  for (let i = 0; i < 120; i++) M.stepMobWalk(z, w, 1 / 60, -1.5);
  ok(z.x < 11.5 && z.y === G, 'a zombie caught in it walks out too');
});

await section('Felling unchanged', () => {
  const w = field();
  tree(w, 10);
  put(w, 10, G - 1, BLOCK.AIR);
  const gone = Fe.fellTree(w, 10, G - 1);
  ok(gone.filter((t) => t.id === BLOCK.WOOD).length === 3 && gone.some((t) => t.id === BLOCK.LEAVES), 'chopping the base fells it');
});

await section('Cost', () => {
  const w = field();
  for (let x = 0; x < 1024; x += 4) tree(w, x);
  for (let x = 0; x < 1024; x += 4) trunk(w, x);
  const t0 = performance.now();
  for (let i = 0; i < 200000; i++) T.blocksWay(w, (i * 4) % 1024, G - 1);
  const us = (performance.now() - t0) * 1000 / 200000;
  ok(us < 3, `remembered answer costs ${us.toFixed(3)} us`);
});

console.log(failed ? `\n${failed} failed` : '\nAll tree tests passed');
process.exit(failed ? 1 : 0);
