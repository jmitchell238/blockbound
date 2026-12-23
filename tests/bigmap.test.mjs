/**
 * The big map: what counts as explored, how it is saved, what the picture and
 * the marks show, where the window's parts sit, and what its buttons do.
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

const C = await load('js/core/constants.js');
const { BLOCK } = await load('js/content/blocks.js');
const { tileKey } = await load('js/content/items.js');
const World = await load('js/world/index.js');
const E = await load('js/interact/explored.js');
const V = await load('js/render/mapView.js');
const P = await load('js/render/mapPaint.js');
const Meta = await load('js/interact/meta.js');
const Portals = await load('js/interact/portals.js');
const K = await load('js/input/keys.js');
const In = await load('js/input/input.js');
const GC = await load('js/session/GameController.js');
const { applyWorldSize } = await load('js/core/worldSize.js');

const H = C.WORLD_H;
const count = (exp) => exp.cols.reduce((n, c) => { for (; c; c &= c - 1) n++; return n; }, 0);
const covers = (big, small) => small.cols.every((c, i) => (big.cols[i] & c) === c);

/** An empty world with stone from row 40 down. */
function flat(width = 1024) {
  applyWorldSize(width);
  const world = World.makeWorld(1);
  world.surface.fill(39);
  for (let x = 0; x < width; x++) for (let y = 40; y < H - 2; y++) World.setTile(world, x, y, BLOCK.STONE);
  return world;
}

await section('Exploring', () => {
  const exp = E.makeExplored(1024);
  const state = {};
  const reach = E.seenReach(20, 12, false);
  E.explore(exp, state, 100, 39, reach);
  ok(E.isExplored(exp, 100, 39) && E.isExplored(exp, 115, 45), 'what is round him is marked');
  ok(!E.isExplored(exp, 160, 39) && !E.isExplored(exp, 100, 90), 'far off and deep down are not');
  const first = count(exp);
  ok(!E.explore(exp, state, 101, 39, reach) && count(exp) === first, 'no work until he crosses a block');
  const before = { cols: exp.cols.slice() };
  for (let x = 100; x < 400; x += 3) E.explore(exp, state, x, 39, reach);
  for (let x = 400; x > 100; x -= 3) E.explore(exp, state, x, 70, E.seenReach(4, 4, true));
  ok(covers(exp, before) && count(exp) > first, 'nothing marked is ever unmarked');
  const deep = E.seenReach(100, 100, true);
  const open = E.seenReach(100, 100, false);
  ok(deep.x < open.x && deep.y < open.y && open.y * 2 < H / 2, 'the reach is limited, and shorter in caves');
  const world = flat();
  ok(E.isUnderground(world, 5, 80) && !E.isUnderground(world, 5, 39), 'underground is below the surface');
});

await section('The wrap edge', () => {
  const exp = E.makeExplored(1024);
  E.markRect(exp, -20, 30, 12, 40);
  ok(E.isExplored(exp, 1010, 35) && E.isExplored(exp, 3, 35) && !E.isExplored(exp, 500, 35), 'marking goes round');
  const arc = V.exploredArc(exp);
  ok(arc.len <= 48 && arc.from >= 992, `the explored stretch is taken across the seam (${arc.from}, ${arc.len})`);
  const area = { x: 0, y: 0, w: 600, h: 300 };
  const view = { steps: [1, 3], zoom: 3, cx: 2, cy: 36, mid: 36 };
  ok(V.screenSpots(view, 1024, area, 1020, 36).some(s => s.x > 250 && s.x < 300), 'a mark just past the seam shows just left');
  V.panView(view, 60, 0, 1024, area);
  ok(view.cx > 990 && view.cx < 1024, 'panning left past 0 comes round');
});

await section('Save and load', () => {
  const world = flat();
  const exp = E.makeExplored(1024);
  E.markRect(exp, 90, 20, 180, 60);
  E.markRect(exp, 1000, 100, 1030, 120);
  world.meta.explored = exp;
  const data = JSON.parse(JSON.stringify(Meta.serializeMeta(world.meta)));
  world.meta = Meta.deserializeMeta(data);
  const back = E.exploredOf(world, { x: 500, y: 39 });
  ok(back.cols.every((c, i) => c === exp.cols[i]), 'the same blocks come back');
  ok(Meta.serializeMeta(Meta.deserializeMeta(data)).explored === data.explored, 'saved again unopened, it is unchanged');
  ok(Meta.serializeMeta(Meta.makeWorldMeta()).explored === undefined, 'nothing to save adds nothing');
  ok(E.unpackExplored('junk', 1024) === null && E.unpackExplored(data.explored, 4096) === null, 'a bad map is refused');
});

await section('Size limit', () => {
  const full = E.makeExplored(16384);
  full.cols.fill(0xffff);
  const walked = E.makeExplored(16384);
  for (let x = 0; x < 16384; x += 6) E.markRect(walked, x - 30, 28 + Math.sin(x / 90) * 14, x + 30, 52 + Math.sin(x / 90) * 14);
  // As ragged as it can be.
  const ragged = E.makeExplored(16384);
  for (let i = 0; i < ragged.cols.length; i++) ragged.cols[i] = (i * 40503 + 7) & 0xffff;
  for (const [name, exp] of [['all explored', full], ['walked right round', walked], ['ragged', ragged]]) {
    const text = E.packExplored(exp);
    ok(JSON.stringify(text).length < 2048, `16384 wide, ${name}: ${text.length} characters`);
    ok(covers(E.unpackExplored(text, 16384), exp), `${name}: loads with nothing lost`);
  }
});

await section('Old saves', () => {
  const world = flat(4096);
  Portals.placePortal(world, 1000, 39);
  world.meta.villages = [
    { name: 'Found', found: 1, cx: 2000, half: 20, g: 39 },
    { name: 'Hidden', found: 0, cx: 3000, half: 20, g: 39 },
  ];
  const data = JSON.parse(JSON.stringify(Meta.serializeMeta(world.meta)));
  ok(data.explored === undefined, 'an older save has no map');
  world.meta = Meta.deserializeMeta(data);
  const exp = E.exploredOf(world, { x: 100, y: 39, spawnX: 600, spawnY: 39 });
  ok(E.isExplored(exp, 100, 39), 'it starts with what is round him');
  ok(E.isExplored(exp, 1000, 39) && E.isExplored(exp, 600, 39), 'and round portals and the bed');
  ok(E.isExplored(exp, 2000, 39) && !E.isExplored(exp, 3000, 39), 'and found villages, not unfound ones');
  ok(!E.isExplored(exp, 1500, 39), 'and not the land between');
});

await section('Nothing given away', () => {
  const world = flat();
  World.setTile(world, 10, 39, BLOCK.CHEST);
  World.setTile(world, 12, 39, BLOCK.CHEST);
  world.meta.treasure[tileKey(10, 39)] = 1;
  const exp = E.makeExplored(1024);
  E.markRect(exp, 0, 0, 40, 60);
  const colour = (x, y) => Array.from(P.paintColumns(world, exp, x, 1, 1, new Uint8ClampedArray(H * 4)).slice(y * 4, y * 4 + 4)).join();
  ok(colour(10, 39) === colour(11, 39), 'an unopened treasure chest looks like empty air');
  ok(colour(12, 39) !== colour(11, 39), 'his own chest shows');
  ok(colour(300, 50).endsWith(',0'), 'unexplored land is not painted');
  const far = P.paintColumns(world, exp, 0, 4, 8, new Uint8ClampedArray(4 * H * 4));
  ok(far[(50 * 4) * 4 + 3] === 255 && far[(100 * 4) * 4 + 3] === 0, 'zoomed far out the same holds');
  world.meta.villages = [{ name: 'Found', found: 1, cx: 20, g: 39 }, { name: 'Hidden', found: 0, cx: 30, g: 39 }];
  const marks = V.mapMarks(world, { x: 5, y: 39, facing: -1, spawnX: null }, []);
  ok(marks.some(m => m.name === 'Found') && !marks.some(m => m.name === 'Hidden'), 'unfound villages are not marked');
  ok(marks[0].kind === 'you' && marks[0].facing === -1 && !marks.some(m => m.kind === 'bed'), 'him, facing his way; no bed yet');
});

await section('Marks', () => {
  const world = flat();
  Portals.placePortal(world, 100, 39);
  world.meta.villagers = { list: [{ kind: 'farmer', sx: 101, sy: 38 }] };
  const player = { x: 101, y: 39, facing: 1, spawnX: 100, spawnY: 39 };
  const marks = V.mapMarks(world, player, []);
  ok(['you', 'bed', 'portal', 'friend'].every(k => marks.some(m => m.kind === k)), 'him, bed, portal and friend');
  const area = { x: 20, y: 60, w: 600, h: 300 };
  for (const zoom of [0.25, 1, 3, 8]) {
    const view = { steps: [zoom], zoom, cx: 101, cy: 38, mid: 38 };
    const placed = V.placeMarks(marks, view, 1024, area, t => t.length * 7);
    const boxes = placed.map(m => ({ x: m.sx - 7, y: m.sy - 7, w: 14, h: 14 })).concat(placed.map(m => m.label).filter(Boolean));
    const clear = boxes.every((a, i) => boxes.every((b, j) => i === j
      || a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h));
    const within = boxes.every(r => r.x >= area.x && r.y >= area.y && r.x + r.w <= area.x + area.w && r.y + r.h <= area.y + area.h);
    ok(placed[0].kind === 'you' && clear && within, `zoom ${zoom}: nothing overlaps, all inside (${placed.length} shown)`);
  }
});

await section('Layout', () => {
  const inside = (r, o) => r.x >= o.x && r.y >= o.y && r.x + r.w <= o.x + o.w && r.y + r.h <= o.y + o.h;
  for (const [w, h, scale] of [[640, 400, 1], [1100, 400, 2], [580, 400, 1.8], [390, 600, 1], [390, 844, 1], [711, 400, 1.8], [866, 400, 0.9]]) {
    const L = V.mapLayout(w, h, scale);
    const screen = { x: 0, y: 0, w, h };
    const buttons = [L.me, L.zoomOut, L.zoomIn, L.close];
    ok(inside(L.win, screen) && [...buttons, L.area, L.legend, L.title].every(r => inside(r, L.win))
      && buttons.every(r => r.w * scale >= 44 && r.h * scale >= 44 && r.y + r.h <= L.area.y)
      && buttons.every((r, i) => !i || r.x >= buttons[i - 1].x + buttons[i - 1].w)
      && L.title.w >= 60 && L.area.h > 200 && L.legend.y >= L.area.y + L.area.h,
    `${w}x${h} at ${scale}: inside the window, buttons 44px or more`);
    const tap = V.minimapTapRect(w, scale);
    ok(inside(tap, screen) && tap.w * scale >= 44 && tap.h * scale >= 44, `${w}x${h}: the small map is big enough to tap`);
    const exp = E.makeExplored(16384);
    E.markRect(exp, 0, 20, 300, 60);
    const view = V.makeView(exp, { x: 100, y: 39 }, L.area);
    ok(300 * view.steps[0] <= L.area.w && view.steps.includes(view.zoom) && view.steps.at(-1) >= 3,
      `${w}x${h}: zooms from the whole explored stretch to close up`);
  }
});

await section('Keys', () => {
  const map = K.defaultKeys();
  ok(map.map === 'm' && map.minimap !== 'm' && new Set(Object.values(map)).size === K.ACTIONS.length, 'M is the big map, no clash');
  const mine = K.keyMap({ jump: 'm', left: 'n' });
  ok(mine.jump === 'm' && mine.left === 'n' && new Set(Object.values(mine)).size === K.ACTIONS.length,
    'keys chosen earlier are kept and the maps take spare ones');
});

await section('In the game', async () => {
  const input = In.makeInput();
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input });
  const { ui, player, world } = s;
  const frame = () => GC.gameUpdate(1 / 60);
  frame();
  ok(E.isExplored(E.exploredOf(world, player), player.x, player.y), 'where he starts is explored');
  ok(!ui.mapOpen, 'closed to begin with');
  const tap = V.minimapTapRect(C.W);
  ok(!GC.mapTap(tap.x - 5, tap.y) && GC.mapTap(tap.x + tap.w / 2, tap.y + tap.h / 2) && !!ui.mapOpen, 'a tap on the small map opens it');
  ok(!input.moveTarget && input.mineTx == null, 'and does not walk or dig');

  // The buttons the drawing would have put there.
  const L = V.mapLayout(C.W, C.H);
  const rects = () => [['me', L.me], ['out', L.zoomOut], ['in', L.zoomIn], ['close', L.close]].map(([kind, r]) => ({ kind, ...r }));
  const press = (r, phase) => GC.gameUiPointer(r.x + r.w / 2, r.y + r.h / 2, phase, { id: 1 });
  const click = (r) => { ui.mapHit = rects(); press(r, 'down'); press(r, 'up'); };
  const view = ui.mapOpen.view;
  const z = view.zoom;
  click(L.zoomIn);
  ok(view.zoom > z, '+ zooms in');
  click(L.zoomOut);
  ok(view.zoom === z, '- zooms out');
  const at = { x: L.area.x + 100, y: L.area.y + 80, w: 0, h: 0 };
  const cx = view.cx;
  press(at, 'down');
  press({ ...at, x: at.x + 90 }, 'move');
  press({ ...at, x: at.x + 90 }, 'up');
  ok(Math.abs(cx - view.cx - 90 / z) < 0.01, 'a drag pans');
  click(L.me);
  ok(Math.abs(view.cx - player.x) < 0.01, 'Me goes back to him');
  const two = (id, x, phase) => GC.gameUiPointer(x, L.area.y + 90, phase, { id, touch: true });
  const mid = L.area.x + L.area.w / 2;
  two(1, mid - 40, 'down'); two(2, mid + 40, 'down'); two(1, mid - 110, 'move'); two(1, mid - 110, 'up'); two(2, mid + 40, 'up');
  ok(view.zoom > z, 'two fingers spreading zoom in');
  GC.gameMenuWheel(100, mid, L.area.y + 90);
  ok(view.zoom === z, 'the wheel zooms');
  click(L.close);
  ok(!ui.mapOpen, 'X closes');

  input.mapToggle = true; frame();
  ok(!!ui.mapOpen, 'M opens');
  input.moveTarget = { x: player.x + 5, y: player.y };
  input.left = true;
  const x = player.x;
  for (let i = 0; i < 10; i++) frame();
  ok(player.x === x, 'the game holds still behind it');
  input.mapToggle = true; frame();
  ok(!ui.mapOpen, 'M closes');
  input.mapToggle = true; frame();
  input.pauseToggle = true; frame();
  ok(!ui.mapOpen && !s.paused, 'Esc closes without pausing');
  input.mapToggle = true; frame();
  GC.gameUiPointer(1, 1, 'down', { id: 1 });
  ok(!ui.mapOpen, 'a tap outside closes');
  input.mapToggle = true; frame();
  input.bagToggle = true; frame();
  ok(!ui.mapOpen && ui.bagOpen, 'another window key swaps to that window');
  input.mapToggle = true; frame();
  ok(!!ui.mapOpen && !ui.bagOpen, 'and M swaps back');
  input.mapToggle = true; frame();
  ui.showMinimap = false;
  ok(!GC.mapTap(tap.x + tap.w / 2, tap.y + tap.h / 2), 'no tap target with the small map off');
  input.mapToggle = true; frame();
  ok(!!ui.mapOpen, 'M still works then');
});

console.log(failed ? `\n${failed} failed` : '\nAll big map tests passed');
process.exit(failed ? 1 : 0);
