/**
 * The small map's marks, as rules for any number of places anywhere; and that
 * queued jobs put no line over the middle of the game.
 */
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

const store = {};
globalThis.localStorage ||= {
  getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
};
globalThis.window ||= {};

const M = await load('js/render/minimapMarks.js');
const World = await load('js/world/index.js');
const Portals = await load('js/interact/portals.js');
const Nav = await load('js/systems/nav.js');
const In = await load('js/input/input.js');
const GC = await load('js/session/GameController.js');
const { applyWorldSize } = await load('js/core/worldSize.js');

// The picture as drawMinimap has it.
const SIZE = { w: 88, h: 56, tilesX: 80, tilesY: 48 };
const { w, h } = SIZE;
// His blip and the two corner marks, as drawn.
const DRAWN = [{ x: 40, y: 24, w: 8, h: 8 }, { x: 0, y: 0, w: 9, h: 9 }, { x: 79, y: 47, w: 9, h: 9 }];
const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Which rules a set of marks breaks; none when all is well. */
function broken(places, player, width) {
  const marks = M.minimapMarks(places, player, SIZE);
  const round = (dx) => ((dx % width) + width + width / 2) % width - width / 2;
  const dist = (p) => Math.hypot(round(p.x - player.x), p.y - player.y);
  const off = (p) => Math.abs(round(p.x - player.x)) > 40 || Math.abs(p.y - player.y) > 24;
  const bad = [];
  const seen = marks.flatMap(m => m.members.map(p => p.id)).sort((a, b) => a - b);
  if (seen.join() !== places.map(p => p.id).sort((a, b) => a - b).join()) bad.push('every place exactly once');
  for (const side of ['left', 'right']) {
    const edge = marks.filter(m => m.type === 'edge' && m.side === side);
    const there = places.filter(p => off(p) && (round(p.x - player.x) < 0) === (side === 'left'));
    if (edge.length !== (there.length ? 1 : 0)) bad.push('one badge a side');
    if (!edge.length || !there.length) continue;
    const nearest = there.reduce((a, b) => (dist(b) < dist(a) ? b : a));
    const m = edge[0];
    if (m.members[0].id !== nearest.id || m.kind !== nearest.kind) bad.push('nearest wins off the map');
    if (m.count !== there.length || m.far !== dist(nearest) > M.FAR_TILES) bad.push('badge count or size');
    if (side === 'left' ? m.box.x > 0.01 : m.box.x + m.box.w < w - 0.01) bad.push('badge on its side');
  }
  for (const m of marks) {
    if (m.type !== 'edge' && m.members.some(off)) bad.push('off-map place drawn on the map');
    if (m.count !== m.members.length) bad.push('count');
    if (m.kind !== m.members.reduce((a, b) => (dist(b) < dist(a) ? b : a)).kind) bad.push('nearest wins');
    const b = m.box;
    if (b.x < -0.01 || b.y < -0.01 || b.x + b.w > w + 0.01 || b.y + b.h > h + 0.01) bad.push('inside the map');
    if (DRAWN.some(t => hit(t, b))) bad.push('covers him or a corner');
    // The box holds everything drawn, so clear boxes mean clear pictures.
    const parts = m.type === 'icon' ? [[m.x, m.y, 5.5]] : [[m.x, m.y, m.r]];
    if (m.tag) parts.push([m.x + m.tag.x, m.y + m.tag.y, M.TAG_R]);
    if (m.arrow) {
      const [ax, ay] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[m.arrow];
      parts.push([m.x + ax * (m.r + M.ARROW), m.y + ay * (m.r + M.ARROW), 0]);
    }
    if (parts.some(([x, y, r]) => x - r < b.x - 0.01 || x + r > b.x + b.w + 0.01 || y - r < b.y - 0.01 || y + r > b.y + b.h + 0.01)) bad.push('box too small');
  }
  if (marks.some((a, i) => marks.some((b, j) => i < j && hit(a.box, b.box)))) bad.push('two marks overlap');
  return bad;
}

let seed = 12345;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

await section('Any places anywhere', () => {
  for (const width of [1024, 4096]) {
    applyWorldSize(width);
    const found = new Set();
    let trials = 0;
    let worst = null;
    for (let t = 0; t < 4000; t++) {
      // Him anywhere, often at the seam; places crowded near him, mid off or anywhere.
      const player = { x: t % 3 === 0 ? rnd() * 20 : t % 3 === 1 ? width - rnd() * 20 : rnd() * width, y: 10 + rnd() * 110 };
      const spread = [6, 30, 60, width][t % 4];
      const n = Math.floor(rnd() * 13) + (t % 5 ? Math.floor(rnd() * 12) : 0);
      const places = [];
      for (let id = 0; id < n; id++) {
        places.push({
          id, kind: rnd() < 0.6 ? 'portal' : 'village',
          x: ((player.x + (rnd() - 0.5) * spread) % width + width) % width,
          y: spread < width ? player.y + (rnd() - 0.5) * Math.min(120, spread) : rnd() * 127,
        });
      }
      for (const r of broken(places, player, width)) { found.add(r); worst ||= { width, t, n }; }
      trials++;
    }
    ok(!found.size, `${width} wide, ${trials} layouts keep every rule ${found.size ? [...found].join('; ') + ' ' + JSON.stringify(worst) : ''}`);
  }
});

await section('Particular places', () => {
  applyWorldSize(4096);
  const me = { x: 10, y: 40 };
  const at = (list) => M.minimapMarks(list.map(([x, y, kind = 'portal'], id) => ({ id, kind, x, y })), me, SIZE);
  ok(at([]).length === 0, 'nothing there, nothing drawn');
  const one = at([[30, 30]])[0];
  ok(one.type === 'icon' && one.x === 44 + 20 * 1.1 && Math.abs(one.y - (28 - 10 * 56 / 48)) < 1e-9, 'a lone place is drawn where it is');
  const close = at([[30, 30], [31, 30], [32, 31, 'village']]);
  ok(close.length === 1 && close[0].type === 'group' && close[0].count === 3, 'three close together are one badge of 3');
  const seam = at([[4000, 40, 'village'], [2000, 40]]);
  ok(seam.find(m => m.side === 'left').kind === 'village' && seam.length === 2, 'round the seam, a place just behind him is on his left');
  const near = at([[110, 40]])[0];
  const far = at([[710, 40]])[0];
  ok(!near.far && far.far && far.r < near.r && near.arrow === 'right', 'a badge far off is smaller');
  const deep = at([[12, 110], [14, 100], [3000, 40], [700, 40]]);
  ok(deep.length === 2 && deep.every(m => m.type === 'edge'), 'far above, below and aside share the two badges');
  ok(deep.find(m => m.side === 'right').arrow === 'down' && deep.find(m => m.side === 'right').count === 3, 'one below him points down');
  ok(at([[8, 2]])[0].arrow === 'up' && at([[8, 2]])[0].side === 'left', 'one high above, a little left, points up from the left');
});

await section('From the world', () => {
  applyWorldSize(1024);
  const world = World.makeWorld(1);
  world.surface.fill(39);
  for (let x = 0; x < 1024; x++) World.setTile(world, x, 40, 1);
  Portals.placePortal(world, 1022, 39);
  Portals.placePortal(world, 300, 39);
  world.meta.portals['500,39'] = { name: 'Broken' };
  world.meta.villages = [{ name: 'A', found: 1, cx: 600, g: 39 }, { name: 'B', found: 0, cx: 700, g: 39 }];
  const places = M.minimapPlaces(world);
  ok(places.filter(p => p.kind === 'portal').length === 2 && places.filter(p => p.kind === 'village').length === 1,
    'standing portals and found villages only');
  ok(M.MINI_KINDS.every(k => k.kind && k.shape && k.fill && k.find), 'each kind is one full row');
});

await section('No line over the middle for queued jobs', async () => {
  const input = In.makeInput();
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input });
  const { ui, player, world, inv } = s;
  const frame = () => GC.gameUpdate(1 / 60);
  ui.controlMode = 'kids';
  inv.hotbar.fill(null);
  // Out in the open, away from anything with a button of its own.
  player.x += 40;
  player.y = world.surface[Math.floor(player.x)] - 1;
  for (let i = 0; i < 60; i++) frame();
  const before = ui.prompt;
  const tx = Math.floor(player.x) + 3;
  let queued = 0;
  for (let i = 0; i < 3; i++) {
    const ty = Math.floor(player.y) - 1 - i;
    World.setTile(world, tx + i, ty, 3);
    Nav.queueMine(input, world, tx + i, ty);
    frame();
    queued = Math.max(queued, input.kidsQueue.length);
    ok(ui.prompt === before && ui.prompt === null, `${input.kidsQueue.length} queued: no prompt (${ui.prompt})`);
  }
  ok(queued >= 2, 'the jobs really were queued');
});

console.log(failed ? `\n${failed} failed` : '\nAll small map tests passed');
process.exit(failed ? 1 : 0);
