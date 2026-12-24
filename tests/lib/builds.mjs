/**
 * Instant builds: the rules every one of them must keep, on flat ground and on
 * hills, sand, snow, water and the world seam. A new build is checked here
 * without being named. The builds are shared out between the builds*.test.mjs
 * files so that none takes too long.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
/** How many test files share the builds; each takes every PARTS-th one. */
export const PARTS = 4;
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
/** One line for a rule, with the builds that break it. */
const rule = (bad, m) => ok(!bad.length, bad.length ? `${m} -- ${bad.slice(0, +process.env.ALL || 6).join('; ')}${bad.length > 6 ? ` (+${bad.length - 6})` : ''}` : m);
async function section(name, fn) {
  console.log('\n' + name);
  try { await fn(); } catch (e) { ok(false, `${name}: ${e.stack || e.message}`); }
}

export async function runBuilds(part) {
globalThis.window = globalThis;
const store = {};
globalThis.localStorage ||= { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };

const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const B = await load('js/content/blocks.js');
const { BLOCK, BLOCK_META, isDecor, isLog, isLeaves, isPlatform, isWalkThrough, isBed, oakOf } = B;
const { PREFABS, getPrefab } = await load('js/content/prefabs.js');
const P = await load('js/world/prefab.js');
const { roomWall } = await load('js/content/walls.js');
const H = await load('js/world/house.js');
const M = await load('js/interact/meta.js');
const D = await load('js/interact/decor.js');
const F = await load('js/interact/farming.js');
const L = await load('js/world/liquid.js');
const Fell = await load('js/world/felling.js');
const Trees = await load('js/world/trees.js');
const Player = await load('js/player/index.js');
const Shelter = await load('js/world/shelter.js');
const A = await load('js/entities/animals.js');
const { tileKey } = await load('js/content/items.js');

const isDoor = (id) => oakOf(id) === BLOCK.DOOR || oakOf(id) === BLOCK.DOOR_TOP;
const isLadder = (id) => oakOf(id) === BLOCK.LADDER;

S.applyWorldSize(1024);
const GROUND = 45;
function flat() {
  const w = W.makeWorld(1);
  for (let x = 0; x < w.w; x++) {
    w.surface[x] = GROUND - 1;
    for (let y = GROUND; y < w.h; y++) w.tiles[x + y * w.w] = y === GROUND ? BLOCK.GRASS : y < GROUND + 6 ? BLOCK.DIRT : y >= w.h - 2 ? BLOCK.BEDROCK : BLOCK.STONE;
  }
  W.recomputeSkyLight(w);
  return w;
}

/** Build one on flat ground in the middle of a world. */
function onFlat(pf, x = 500, growDir = 1) {
  const world = flat();
  const res = P.placePrefab(world, pf, x, GROUND, { growDir });
  return { world, res, b: res.bounds };
}
/** The builds this file checks. */
const MINE = PREFABS.filter((_, i) => i % PARTS === part);
const built = new Map(MINE.map(pf => [pf.id, onFlat(pf)]));
/** Every cell the drawing wrote, in world terms. */
const cellsOf = (pf, b) => pf.grid.cells.map(c => ({ x: W.wrapX(b.x0 + c.c), y: b.y0 + c.r, id: c.id, wall: c.wall }));

// ── A player of 0.6 x 1.55 over whole tiles: walk, step or jump one, ladders, platforms, doors ──
function walker(world) {
  const at = (x, y) => W.getTile(world, x, y);
  const blocks = (x, y) => {
    const id = at(x, y);
    return Trees.bodySolid(world, x, y) && !isWalkThrough(id) && !isDoor(id) && !isPlatform(id);
  };
  const climbs = (x, y) => W.isClimbable(world, x, y);
  const fits = (x, y) => !blocks(x, y) && !blocks(x, y - 1);
  const held = (x, y) => {
    const below = at(x, y + 1);
    return climbs(x, y) || climbs(x, y + 1) || below === BLOCK.WATER || at(x, y) === BLOCK.WATER
      || isPlatform(below) || (Trees.bodySolid(world, x, y + 1) && !isDoor(below));
  };
  const fall = (x, y) => { while (y < world.h - 1 && !held(x, y) && fits(x, y + 1)) y++; return [x, y]; };
  return {
    fits, held,
    moves(x, y) {
      const out = [];
      for (const d of [-1, 1]) {
        const a = W.wrapX(x + d);
        if (fits(a, y)) out.push(fall(a, y));
        if (fits(x, y - 1) && fits(a, y - 1) && held(a, y - 1)) out.push([a, y - 1]);
      }
      if ((climbs(x, y) || climbs(x, y - 1)) && fits(x, y - 1)) out.push([x, y - 1]);
      if ((climbs(x, y + 1) || isPlatform(at(x, y + 1)) || climbs(x, y)) && fits(x, y + 1)) out.push(fall(x, y + 1));
      return out;
    },
  };
}

/** Everywhere reachable from the ground either side, and from where he can get back. */
function explore(world, b) {
  const walk = walker(world);
  const key = (x, y) => x + ',' + y;
  const starts = [];
  for (const x of [W.wrapX(b.x0 - 2), W.wrapX(b.x0 + b.w + 1)]) {
    for (let y = b.y0 - 3; y < b.y0 + b.h + 4; y++) if (walk.fits(x, y) && walk.held(x, y)) { starts.push([x, y]); break; }
  }
  const lo = b.x0 - 6, hi = b.x0 + b.w + 5;
  const inside = (x) => { const d = W.wrapX(x - lo); return d <= hi - lo; };
  const reach = new Set(starts.map(([x, y]) => key(x, y)));
  const back = new Map();
  const queue = starts.slice();
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [a, c] of walk.moves(x, y)) {
      if (!inside(a)) continue;
      const k = key(a, c);
      if (!back.has(k)) back.set(k, []);
      back.get(k).push(key(x, y));
      if (!reach.has(k)) { reach.add(k); queue.push([a, c]); }
    }
  }
  const home = new Set(starts.map(([x, y]) => key(x, y)));
  const q = [...home];
  for (let i = 0; i < q.length; i++) for (const k of back.get(q[i]) || []) if (!home.has(k)) { home.add(k); q.push(k); }
  return { starts: starts.length, reach, both: (x, y) => reach.has(key(x, y)) && home.has(key(x, y)) };
}

const USED = new Set([BLOCK.CHEST, BLOCK.BED, BLOCK.SOFT_BED, BLOCK.GOLD_BED, BLOCK.WORKBENCH, BLOCK.FURNACE,
  BLOCK.TABLE, BLOCK.CHAIR, BLOCK.TRAMPOLINE]);

/** What cannot be got to and back from: things to use, rooms and ladder tops. */
function outOfReach(pf, world, b) {
  const ex = explore(world, b);
  const bad = [];
  if (ex.starts < 2) bad.push('no ground beside it');
  for (const c of cellsOf(pf, b)) {
    if (!USED.has(oakOf(c.id))) continue;
    if (![-1, 0, 1].some(d => ex.both(W.wrapX(c.x + d), c.y))) bad.push(`${BLOCK_META[c.id].name} at ${c.x - b.x0},${c.y - b.y0}`);
  }
  // Every door can be walked up to from outside, whichever side he comes from.
  for (const c of cellsOf(pf, b)) {
    if (oakOf(c.id) === BLOCK.DOOR && !ex.both(c.x, c.y)) bad.push(`door at ${c.x - b.x0},${c.y - b.y0}`);
  }
  for (const q of pf.grid.pens) {
    let in_ = false;
    for (let x = q.x0; x <= q.x1; x++) if (ex.both(W.wrapX(b.x0 + x), b.y0 + q.floor - 1)) in_ = true;
    if (!in_) bad.push(`pen at ${q.x0},${q.floor}`);
  }
  for (const q of pf.grid.rooms) {
    let in_ = false;
    for (let y = b.y0 + q.y0; y <= b.y0 + q.y1; y++) for (let x = b.x0 + q.x0; x <= b.x0 + q.x1; x++) if (ex.both(W.wrapX(x), y)) in_ = true;
    if (!in_) bad.push(`room at ${q.x0},${q.y1}`);
  }
  for (const c of cellsOf(pf, b)) {
    if (!isLadder(c.id) || isLadder(W.getTile(world, c.x, c.y - 1))) continue;
    if (!ex.both(c.x, c.y) && !ex.both(c.x, c.y - 1)) bad.push(`ladder top at ${c.x - b.x0},${c.y - b.y0}`);
  }
  return bad;
}

if (part === 0) await section('Every build is checked by exactly one file', () => {
  const dir = path.join(root, 'tests');
  const parts = fs.readdirSync(dir).filter(f => /^builds.*\.test\.mjs$/.test(f))
    .map(f => /runBuilds\((\d+)\)/.exec(fs.readFileSync(path.join(dir, f), 'utf8'))?.[1]).map(Number).sort();
  ok(parts.join() === [...Array(PARTS).keys()].join(), `the files take parts ${parts.join(' and ')} of ${PARTS}`);
});

if (part === 0) await section('The catalog', () => {
  ok(PREFABS.length >= 30, `${PREFABS.length} builds`);
  ok(new Set(PREFABS.map(p => p.id)).size === PREFABS.length && new Set(PREFABS.map(p => p.name)).size === PREFABS.length, 'ids and names are all different');
  rule(PREFABS.filter(p => !(p.name && p.group && p.line && p.line.length <= 60)).map(p => p.id), 'each has a name, a group and a short line');
  for (const id of ['starter-hut', 'cosy-cottage', 'treehouse', 'manor', 'castle', 'fountain', 'swimming-pool', 'campfire-circle', 'watchtower', 'bridge']) {
    ok(!!getPrefab(id), `old id ${id} is kept`);
  }
  const sizes = PREFABS.filter(p => p.group === 'Tree Houses' && p.size).map(p => [p.size, p.grid.cells.length]);
  ok(sizes.map(s => s[0]).join() === 'Tiny,Small,Medium,Big,Giant' && sizes.every((s, i) => !i || s[1] > sizes[i - 1][1] * 1.3),
    `five tree house sizes, each plainly bigger (${sizes.map(s => s[1]).join(' ')})`);
  const shapes = PREFABS.map(p => p.grid.cells.filter(c => c.id !== BLOCK.AIR).map(c => c.c + ':' + c.r).sort().join());
  ok(new Set(shapes).size === PREFABS.length, 'no two builds are the same shape');
});

await section('Size and ground', () => {
  rule(MINE.filter(p => p.grid.h > 30 || p.grid.w > 60).map(p => `${p.id} ${p.grid.w}x${p.grid.h}`), 'fits in 60 wide and 30 high');
  rule(MINE.filter(p => !built.get(p.id).res.ok).map(p => p.id), 'every build places on flat ground');
  // A build with nothing at row 0 or under it stands on the ground and digs nothing.
  const bad = [];
  for (const pf of MINE) {
    if (pf.grid.ground < pf.grid.h) continue;
    const { world } = built.get(pf.id);
    const was = flat();
    for (let x = 400; x < 620; x++) {
      for (let y = GROUND; y < world.h; y++) if (world.tiles[x + y * world.w] !== was.tiles[x + y * world.w]) { bad.push(`${pf.id} at row ${y - GROUND}`); x = 999; break; }
    }
  }
  rule(bad, 'a build that stands on the ground leaves every ground tile as it was');
  rule(MINE.filter(p => p.group === 'Tree Houses' && p.grid.ground < p.grid.h).map(p => p.id), 'tree houses dig nothing');
});

await section('Nothing floats or hangs on nothing', () => {
  const float = [], loose = [], door = [], ladder = [];
  for (const pf of MINE) {
    const { world, b } = built.get(pf.id);
    // Everything solid or drawn is joined to the ground, by its sides or its back wall.
    const seen = new Set();
    const queue = [];
    const x0 = b.x0 - 3, x1 = b.x0 + b.w + 3;
    // From ground below the whole build, however deep it is dug.
    const deep = Math.max(GROUND + 6, b.y0 + b.h);
    for (let x = x0; x <= x1; x++) { seen.add(x + ',' + deep); queue.push([x, deep]); }
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = x + dx, c = y + dy;
        if (a < x0 || a > x1 || c < 0 || c > deep || seen.has(a + ',' + c)) continue;
        const id = W.getTile(world, a, c);
        if ((id === BLOCK.AIR || id === BLOCK.WATER) && !W.getWall(world, a, c)) continue;
        seen.add(a + ',' + c);
        queue.push([a, c]);
      }
    }
    for (const c of cellsOf(pf, b)) {
      const where = `${pf.id} ${BLOCK_META[c.id].name} ${c.x - b.x0},${c.y - b.y0}`;
      const id = W.getTile(world, c.x, c.y);
      if (id !== BLOCK.AIR && id !== BLOCK.WATER && !seen.has(c.x + ',' + c.y)) float.push(where);
      const under = W.getTile(world, c.x, c.y + 1);
      const onSomething = W.isSolid(world, c.x, c.y + 1) || isPlatform(under);
      if (oakOf(id) === BLOCK.SIGN && !onSomething && !W.getWall(world, c.x, c.y)) loose.push(where);
      if (B.isThin(id) && !D.stillHeld(world, id, c.x, c.y)) loose.push(where);
      if ((isBed(id) || oakOf(id) === BLOCK.CHEST || id === BLOCK.WORKBENCH || id === BLOCK.FURNACE || id === BLOCK.CAMPFIRE || oakOf(id) === BLOCK.DOOR) && !onSomething) loose.push(where);
      if (id === BLOCK.LANTERN && !onSomething && !W.isSolid(world, c.x, c.y - 1) && !W.getWall(world, c.x, c.y)) loose.push(where);
      if (oakOf(id) === BLOCK.DOOR && oakOf(W.getTile(world, c.x, c.y - 1)) !== BLOCK.DOOR_TOP) door.push(where);
      if (oakOf(id) === BLOCK.DOOR_TOP && oakOf(under) !== BLOCK.DOOR) door.push(where);
      // A ladder has no rung missing: nothing but floor or ground under its lowest.
      // (The wishing well's ladder goes down to the water, not to a floor.)
      if (isLadder(id) && !isLadder(under) && !onSomething && !(pf.id === 'wishing-well' && under === BLOCK.WATER)) ladder.push(where);
    }
  }
  rule(float, 'every block is joined to the ground');
  rule(loose, 'furniture stands on something, mounted things hang on a wall or block');
  rule(door, 'doors are two tall');
  rule(ladder, 'ladders reach down to a floor');
});

await section('Rooms and homes', () => {
  const low = [], wall = [], dark = [], open = [], home = [];
  for (const pf of MINE) {
    const { world, b } = built.get(pf.id);
    let house = false;
    for (const q of pf.grid.rooms) {
      const tag = `${pf.id} room ${q.x0},${q.y1}`;
      if (q.y1 - q.y0 + 1 < 3) low.push(tag);
      let lit = false, air = null, bare = 0;
      for (let y = b.y0 + q.y0; y <= b.y0 + q.y1; y++) {
        for (let x = b.x0 + q.x0; x <= b.x0 + q.x1; x++) {
          const id = W.getTile(world, x, y);
          if (BLOCK_META[id].light) lit = true;
          if (!W.isSolid(world, x, y) && !W.getWall(world, x, y)) bare++;
          if (id === BLOCK.AIR) air = [x, y];
        }
      }
      if (bare) wall.push(`${tag} (${bare})`);
      if (!lit) dark.push(tag);
      const r = air && H.checkHouse(world, ...air);
      if (!r || !r.closed) open.push(tag);
      else if (r.ok) house = true;
    }
    const homely = pf.group === 'Houses' || pf.group === 'Tree Houses' || (pf.group === 'Town' && !pf.outdoor);
    if (homely && !house) home.push(pf.id);
    if (!pf.outdoor && !pf.grid.rooms.length) low.push(pf.id + ' has no room');
  }
  rule(low, 'rooms are at least 3 tall');
  rule(wall, 'rooms have a back wall everywhere');
  rule(dark, 'every room has a light');
  rule(open, 'no room has a hole in it');
  rule(home, 'every house, tree house and town house has a room a villager could live in');
});

await section('He can get everywhere and back', () => {
  const bad = [];
  for (const pf of MINE) {
    const { world, b } = built.get(pf.id);
    for (const m of outOfReach(pf, world, b)) bad.push(`${pf.id}: ${m}`);
  }
  rule(bad, 'every bed, chest, bench, table, room and ladder top, from the ground and back');
});

if (part === 0) await section('The real player climbs', () => {
  const press = (o) => ({ left: false, right: false, up: false, down: false, jump: false, stickX: 0, stickY: 0, ...o });
  for (const id of ['treehouse-tiny', 'treehouse-big', 'watchtower']) {
    const pf = getPrefab(id);
    const { world, b } = onFlat(pf);
    const rung = cellsOf(pf, b).filter(c => isLadder(c.id));
    const low = rung.reduce((a, c) => (c.y > a.y ? c : a));
    const top = Math.min(...rung.filter(c => c.x === low.x).map(c => c.y));
    for (const c of cellsOf(pf, b)) if (oakOf(c.id) === BLOCK.DOOR) world.meta.openDoors[tileKey(c.x, c.y)] = true;
    const p = Player.makePlayer(b.x0 - 2, GROUND);
    const run = (input, until) => { for (let i = 0; i < 900 && !until(); i++) Player.updatePlayer(p, world, press(input), 1 / 60, 1); };
    run({ right: true }, () => p.x >= low.x + 0.1);
    for (let i = 0; i < 30; i++) Player.updatePlayer(p, world, press({}), 1 / 60, 1);
    ok(p.x >= low.x && p.x < low.x + 1, `${id}: walks to the ladder`);
    run({ up: true }, () => p.y <= top + 1);
    ok(p.y <= top + 1.05, `${id}: climbs to the top (${(GROUND - p.y).toFixed(1)} up)`);
    run({ down: true }, () => p.y >= GROUND - 0.05);
    ok(p.y >= GROUND - 0.05, `${id}: and back down`);
  }
});

await section('Crops, lamps, water and trees', () => {
  const dry = [], unripe = [], lamp = [], spill = [], fell = [], fall = [];
  for (const pf of MINE) {
    const { world, b } = onFlat(pf);
    const cells = cellsOf(pf, b);
    for (const c of cells) {
      const soil = W.getTile(world, c.x, c.y + 1);
      if (B.isCrop(c.id) && !(B.isGrassy(soil) || soil === BLOCK.DIRT)) dry.push(`${pf.id} ${c.x - b.x0}`);
      if (B.isCrop(c.id) && F.cropStage(world, c.x, c.y) !== 3) unripe.push(`${pf.id} ${c.x - b.x0}`);
      if (c.id === BLOCK.LAMP_TOP && W.getTile(world, c.x, c.y + 1) !== BLOCK.LAMP_POST) lamp.push(pf.id);
      if (BLOCK_META[c.id].gravity && !W.isSolid(world, c.x, c.y + 1)) fall.push(pf.id);
    }
    if (cells.some(c => c.id === BLOCK.WATER)) {
      const water = () => { const o = []; for (let x = b.x0 - 4; x < b.x0 + b.w + 4; x++) for (let y = 2; y < GROUND + 8; y++) if (W.getTile(world, x, y) === BLOCK.WATER) o.push(x + ',' + y); return o.join(' '); };
      const was = water();
      for (let i = 0; i < 400; i++) L.tickLiquids(world, 0.2, { getTile: W.getTile, setTile: W.setTile, markDirty: () => {} });
      if (water() !== was) spill.push(pf.id);
    }
    for (const c of cells) {
      if (!isLog(c.id) || !c.wall || W.getTile(world, c.x, c.y) !== c.id) continue;
      W.setTile(world, c.x, c.y, BLOCK.AIR);
      const gone = Fell.fellTree(world, c.x, c.y);
      W.setTile(world, c.x, c.y, c.id);
      if (gone.length) { fell.push(`${pf.id} (${gone.length} at ${c.x - b.x0},${c.y - b.y0})`); break; }
    }
  }
  rule(unripe, 'crops are fully grown');
  rule(dry, 'crops grow out of soil');
  rule(lamp, 'lamp posts are two tiles');
  rule(fall, 'no sand or snow with nothing under it');
  rule(spill, 'water stays where it was put');
  rule(fell, 'digging one log of a house or a tree house takes only that log');
});

// ── Playing on them, with the real player's movement ─────────────────────────
const press = (o) => ({ left: false, right: false, up: false, down: false, jump: false, stickX: 0, stickY: 0, ...o });
const step = (p, world, o) => Player.updatePlayer(p, world, press(o), 1 / 60, 1);
/** A player standing with his feet on top of row `row`. */
function stand(x, row) {
  const p = Player.makePlayer(W.wrapX(x), row);
  p.onGround = true;
  return p;
}
const openAll = (world, pf, b) => {
  for (const c of cellsOf(pf, b)) if (oakOf(c.id) === BLOCK.DOOR) world.meta.openDoors[tileKey(c.x, c.y)] = true;
};
/** Out of the water, on his own feet. */
const dry = (world, p) => p.onGround && !p.swimming
  && W.getTile(world, Math.floor(p.x), Math.floor(p.y - 0.05)) !== BLOCK.WATER
  && W.getTile(world, Math.floor(p.x), Math.floor(p.y + 0.05)) !== BLOCK.WATER;

/**
 * Each body of water in these cells: its two ends and its deepest spot, and
 * which of them he cannot get out from, pushing either way. With `ends`, each
 * end must have a way out on its own side.
 */
function stuckInWater(world, cells, ends = false) {
  const left = new Set(cells.filter(c => W.getTile(world, c.x, c.y) === BLOCK.WATER).map(c => c.x + ',' + c.y));
  const bad = [];
  for (const first of left) {
    const body = [first];
    left.delete(first);
    for (let i = 0; i < body.length; i++) {
      const [x, y] = body[i].split(',').map(Number);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = (x + dx) + ',' + (y + dy);
        if (left.delete(k)) body.push(k);
      }
    }
    const at = body.map(k => k.split(',').map(Number));
    const by = (f) => at.reduce((a, c) => (f(c) > f(a) ? c : a));
    const west = by(([x, y]) => -x * 100 - y), east = by(([x, y]) => x * 100 - y), deep = by(([, y]) => y);
    for (const [name, [x, y], ways] of [['west end', west, ends ? ['left'] : ['left', 'right']], ['east end', east, ends ? ['right'] : ['left', 'right']], ['deepest', deep, ['left', 'right']]]) {
      // Jump held down, or else tapped, as a child does when holding it gets nowhere.
      const out = [false, true].some(tap => ways.some((way) => {
        const p = stand(x, y + 1);
        p.onGround = false;
        for (let i = 0; i < 900; i++) {
          const on = !tap || i % 100 < 20;
          step(p, world, { jump: on, up: on, [way]: true });
          if (dry(world, p)) return true;
        }
        return false;
      }));
      if (!out) bad.push(`${name} at ${x},${y}`);
    }
  }
  return bad;
}

await section('Water: a way out at both ends', () => {
  const bad = [];
  for (const pf of MINE) {
    const { world, b } = onFlat(pf);
    openAll(world, pf, b);
    // A pool to swim in is got out of at both ends.
    const found = stuckInWater(world, cellsOf(pf, b), pf.id === 'swimming-pool');
    for (const m of found) bad.push(`${pf.id}: ${m}`);
  }
  rule(bad, 'from both ends and the deepest spot of any water he swims out');
});

if (part === 0) await section('(that rule can fail)', () => {
  const world = flat();
  const cells = [];
  for (let x = 500; x < 504; x++) for (let y = GROUND + 4; y < GROUND + 6; y++) { W.setTile(world, x, y, BLOCK.WATER); cells.push({ x, y }); }
  for (let x = 500; x < 504; x++) for (let y = GROUND; y < GROUND + 4; y++) W.setTile(world, x, y, BLOCK.AIR);
  const got = stuckInWater(world, cells);
  ok(got.length === 3, `a pit with its water four below the rim is reported (${got.join('; ')})`);
});

if (part === 0) await section('The village pond and well, and bridges over ponds', async () => {
  const East = await load('js/world/eastVillage.js');
  const bad = [];
  for (const [name, make] of [['pond', East.eastGarden], ['well', East.eastWell]]) {
    const world = flat();
    make({ set: (x, y, id) => W.setTile(world, x, y, id), wall: () => {}, at: (x, y) => W.getTile(world, x, y), wrap: W.wrapX }, 500, GROUND, ['jade', 'slate']);
    const cells = [];
    for (let x = 495; x < 520; x++) for (let y = GROUND - 2; y < GROUND + 4; y++) if (W.getTile(world, x, y) === BLOCK.WATER) cells.push({ x, y });
    if (!cells.length) bad.push(`${name}: no water`);
    for (const m of stuckInWater(world, cells)) bad.push(`village ${name}: ${m}`);
    if (name === 'pond') bad.push(...overBridge(world, 498, 510));
  }
  const house = onFlat(getPrefab('garden-house'));
  const span = cellsOf(getPrefab('garden-house'), house.b).filter(c => c.id === BLOCK.RED_BRIDGE).map(c => c.x);
  bad.push(...overBridge(house.world, Math.min(...span) - 1.5, Math.max(...span) + 1.5));
  rule(bad, 'he swims out of them, and walks over their bridges both ways');
});

/** He walks from west to east and back over a bridge with gaps of open water. */
function overBridge(world, west, east) {
  const bad = [];
  for (const [from, to, way] of [[west, east, 'right'], [east, west, 'left']]) {
    const p = stand(from - 0.5, GROUND);
    const there = () => (way === 'right' ? p.x >= to : p.x <= to);
    for (let i = 0; i < 600 && !there(); i++) step(p, world, { [way]: true });
    if (!there() || Math.abs(p.y - GROUND) > 0.55) bad.push(`stopped going ${way} at ${p.x.toFixed(1)}, ${(p.y - GROUND).toFixed(1)}`);
  }
  return bad;
}

await section('Dug-in rooms are dry and closed but for the way in', () => {
  const open = [], bare = [], deep = [];
  for (const pf of MINE) {
    const { world, b } = built.get(pf.id);
    const under = cellsOf(pf, b).filter(c => c.y > GROUND);
    for (const c of under) {
      const id = W.getTile(world, c.x, c.y);
      if (id === BLOCK.AIR) {
        if (!H.checkHouse(world, c.x, c.y).closed) open.push(`${pf.id} ${c.x - b.x0},${c.y - b.y0}`);
        if (!W.getWall(world, c.x, c.y)) bare.push(`${pf.id} ${c.x - b.x0},${c.y - b.y0}`);
      }
      // A pond beside a room is one deep: digging it open wets a floor and no more.
      if (pf.group === 'Secret & Underground' && id === BLOCK.WATER && W.getTile(world, c.x, c.y - 1) === BLOCK.WATER) deep.push(pf.id);
    }
  }
  rule(open, 'nothing dug out is open to the sky');
  rule(bare, 'every dug out spot has a back wall');
  rule(deep, 'water underground is never over one deep');
});

/** Walk the bridge from the left bank to the right and back, over a gap eight deep. Returns what went wrong. */
function crossing(pf, spoil) {
  const world = flat();
  const x = 500;
  const lo = x + pf.span, hi = x + pf.grid.w - 1 - pf.span;
  for (let c = lo; c <= hi; c++) for (let y = GROUND; y < GROUND + 8; y++) world.tiles[W.idx(c, y)] = BLOCK.AIR;
  const res = P.placePrefab(world, pf, x, GROUND, { growDir: 1 });
  if (!res.ok) return res.reason;
  const b = res.bounds;
  openAll(world, pf, b);
  if (spoil) spoil(world, lo, hi);
  for (let c = lo; c <= hi; c++) if (W.getTile(world, c, GROUND + 4) !== BLOCK.AIR) return 'the gap was filled';
  const p = stand(b.x0 - 2, GROUND);
  for (const [way, there] of [['right', () => p.x > b.x0 + b.w + 1], ['left', () => p.x < b.x0 - 1]]) {
    for (let i = 0; i < 900 && !there(); i++) {
      step(p, world, { [way]: true });
      if (p.y > GROUND + 0.7) return `fell in going ${way} at ${(p.x - b.x0).toFixed(1)}`;
    }
    if (!there()) return `stopped going ${way} at ${(p.x - b.x0).toFixed(1)}`;
  }
  return '';
}

await section('Bridges span a gap and can be crossed both ways', () => {
  const bad = [];
  for (const pf of MINE.filter(p => p.span)) { const m = crossing(pf); if (m) bad.push(`${pf.id}: ${m}`); }
  rule(bad, 'over a gap eight deep, bank to bank and back');
});

if (part === 0) await section('(that rule can fail)', () => {
  const m = crossing(getPrefab('bridge'), (world, lo) => {
    for (let y = GROUND - 2; y <= GROUND + 1; y++) for (let x = lo + 2; x < lo + 6; x++) W.setTile(world, x, y, BLOCK.AIR);
  });
  ok(/fell in/.test(m), `a bridge with planks missing is reported (${m})`);
});

const mine = (id) => MINE.some(p => p.id === id);

if (mine('playground') || mine('water-park')) await section('Slides are slid down', () => {
  for (const [id, slope] of [['playground', B.inWood(BLOCK.SLOPE_WOOD_L, 'maple')], ['water-park', BLOCK.JADE_ROOF_L]]) {
    if (!mine(id)) continue;
    const pf = getPrefab(id);
    const { world, b } = onFlat(pf);
    openAll(world, pf, b);
    const run = cellsOf(pf, b).filter(c => c.id === slope).sort((a, c) => a.x - c.x);
    const top = run[0], end = run[run.length - 1];
    ok(run.length >= 6 && run.every((c, i) => c.x === top.x + i && c.y === top.y + i), `${id}: an unbroken slide ${run.length} long`);
    const p = stand(top.x - 1, top.y);
    let air = 0;
    for (let i = 0; i < 600 && p.x < end.x + 1.2; i++) { step(p, world, { right: true }); if (!p.onGround && !p.swimming) air++; }
    ok(p.x >= end.x + 1.2 && p.y >= GROUND - 0.05 && p.hp === p.maxHp && air < 12, `${id}: from the top to the bottom, unhurt (${air} frames in the air)`);
  }
});

if (mine('trampoline-park')) await section('The trampolines bounce him to every ledge', () => {
  const pf = getPrefab('trampoline-park');
  const { world, b } = onFlat(pf);
  const cells = cellsOf(pf, b);
  const all = cells.filter(c => c.id === BLOCK.TRAMPOLINE).sort((a, c) => a.x - c.x);
  const tramps = all.filter((t, i) => !i || t.x > all[i - 1].x + 1);
  ok(tramps.length === 3, `${tramps.length} places to bounce`);
  const p = stand(b.x0 - 1, GROUND);
  let from = GROUND;
  for (const t of tramps) {
    // The top of the next tower: the first whole block a few columns on.
    let to = b.y0;
    while (!W.isSolid(world, t.x + 3, to) || isDecor(W.getTile(world, t.x + 3, to)) && !B.isCube(W.getTile(world, t.x + 3, to)) || isWalkThrough(W.getTile(world, t.x + 3, to))) to++;
    let up = false;
    for (let i = 0; i < 900 && !(p.onGround && Math.abs(p.y - to) < 0.05 && p.x > t.x + 1.5); i++) {
      const middle = all.some(a => a.x === t.x + 1 && a.y === t.y) ? t.x + 1 : t.x + 0.5;
      if (p.bounced && p.y < to - 0.2) up = true;
      else if (p.onGround) up = false;
      const way = up ? 'right' : p.x < middle - 0.15 ? 'right' : p.x > middle + 0.15 ? 'left' : null;
      step(p, world, { jump: p.onGround && p.y > t.y + 0.5 && Math.abs(p.x - middle) < 1.6, ...(way ? { [way]: true } : {}) });
    }
    ok(p.onGround && Math.abs(p.y - to) < 0.05 && p.hp === p.maxHp, `from ${GROUND - from} up to ${GROUND - to} up, unhurt (at ${(GROUND - p.y).toFixed(1)})`);
    from = to;
  }
});

if (mine('jump-course')) await section('The jump course: run it, miss, and try again', () => {
  const pf = getPrefab('jump-course');
  const { world, b } = onFlat(pf);
  const water = (x, y) => W.getTile(world, x, y) === BLOCK.WATER;
  const p = stand(b.x0 - 1, GROUND);
  let swam = 0;
  const done = () => p.onGround && p.y < GROUND - 3.5 && p.x > b.x0 + b.w - 12;
  for (let i = 0; i < 2400 && !done(); i++) {
    const ahead = Math.floor(p.x + 0.55);
    const bouncy = (x) => W.getTile(world, x, GROUND - 1) === BLOCK.TRAMPOLINE;
    const hop = water(ahead, GROUND) || water(ahead, Math.floor(p.y - 0.05)) || (bouncy(ahead) && !bouncy(Math.floor(p.x)));
    step(p, world, { right: true, jump: p.onGround && hop });
    if (p.swimming) { if (!swam) console.log('    wet at', (p.x - b.x0).toFixed(1)); swam++; }
  }
  ok(done(), `he can jump his way to the winner's stand (at ${(p.x - b.x0).toFixed(1)}, ${(GROUND - p.y).toFixed(1)} up)`);
  ok(!swam && p.hp === p.maxHp, `without getting wet (${swam})`);
  const hurt = [];
  const cells = cellsOf(pf, b);
  // Dropping from as high as a jump carries him over any of the water.
  for (const c of cells.filter(c => c.y === GROUND && water(c.x, c.y))) {
    const q = stand(c.x, GROUND - 2.5);
    q.onGround = false;
    for (let i = 0; i < 200; i++) step(q, world, {});
    if (q.hp < q.maxHp) hurt.push(`drop at ${c.x - b.x0}`);
  }
  // Every bounce, let go of early or late, to either side.
  for (const t of cells.filter(c => c.id === BLOCK.TRAMPOLINE)) {
    for (const way of ['left', 'right']) {
      for (let n = 0; n <= 90; n += 3) {
        const q = stand(t.x, t.y);
        for (let i = 0; i < 90; i++) step(q, world, i < n ? { [way]: true } : {});
        if (q.hp < q.maxHp) hurt.push(`bounce at ${t.x - b.x0} ${way} ${n}: ${q.maxHp - q.hp}`);
      }
    }
  }
  rule(hurt, 'no miss hurts him');
});

if (mine('swimming-pool')) await section('Off the diving board', () => {
  const pf = getPrefab('swimming-pool');
  const { world, b } = onFlat(pf);
  const board = cellsOf(pf, b).filter(c => c.id === B.inWood(BLOCK.PLATFORM, 'birch') && c.y === GROUND - 1 && W.getTile(world, c.x, GROUND) === BLOCK.WATER);
  const tip = Math.min(...board.map(c => c.x));
  const p = stand(tip + 1, GROUND - 1);
  for (let i = 0; i < 300; i++) step(p, world, i < 30 ? { left: true } : {});
  ok(board.length >= 3 && p.y > GROUND + 1 && p.hp === p.maxHp, 'walking off the end is a deep splash that does not hurt');
});

if (mine('maze')) await section('The maze: one true way, and never a trap', () => {
  const pf = getPrefab('maze');
  const fresh = () => { const m = onFlat(pf); openAll(m.world, pf, m.b); return m; };
  const { world, b } = fresh();
  const flag = cellsOf(pf, b).filter(c => c.id === BLOCK.BANNER);
  const ex = explore(world, b);
  const reached = (e, q) => { for (let y = q.y0; y <= q.y1; y++) for (let x = q.x0; x <= q.x1; x++) if (e.both(W.wrapX(b.x0 + x), b.y0 + y)) return true; return false; };
  ok(flag.length > 0 && flag.every(c => [0, 1, 2].some(d => ex.both(c.x, c.y + d))), 'the flag room can be reached, and left');
  const trap = [...ex.reach].filter((k) => { const [x, y] = k.split(',').map(Number); return !ex.both(x, y); });
  ok(!trap.length, `every spot he can get to, he can get back from (${trap.slice(0, 3)})`);
  // Shut any one door or ladder and some room is cut off: so there is no second way round.
  const ways = cellsOf(pf, b).filter(c => (oakOf(c.id) === BLOCK.DOOR || (isLadder(c.id) && W.getTile(world, c.x, c.y + 1) !== c.id && isLadder(W.getTile(world, c.x, c.y - 1)))) && c.x > b.x0 + 4);
  const loops = [];
  for (const w of ways) {
    const m = fresh();
    for (const dy of isLadder(w.id) ? [-3, -4] : [0, -1]) W.setTile(m.world, w.x, w.y + dy, BLOCK.STONE);
    const e = explore(m.world, m.b);
    if (pf.grid.rooms.every(q => reached(e, q))) loops.push(`${w.x - b.x0},${w.y - b.y0}`);
  }
  ok(pf.grid.rooms.length === 20 && ways.length === 19 && !loops.length, `20 rooms, ${ways.length} ways between them, none spare (${loops})`);
  // And the real player walks it to the flag.
  const goal = flag[0];
  const walk = walker(world);
  const start = [W.wrapX(b.x0 - 2), GROUND - 1];
  const from = new Map([[start.join(), null]]);
  const queue = [start];
  let at = null;
  for (let i = 0; i < queue.length && !at; i++) {
    const [x, y] = queue[i];
    if (x === goal.x && y >= goal.y && y <= goal.y + 2) { at = queue[i]; break; }
    for (const n of walk.moves(x, y)) if (!from.has(n.join())) { from.set(n.join(), queue[i]); queue.push(n); }
  }
  const path = [];
  for (let n = at; n; n = from.get(n.join())) path.unshift(n);
  const p = stand(start[0], GROUND);
  let k = 1;
  for (let i = 0; i < 6000 && k < path.length; i++) {
    const [x, y] = path[k];
    const dx = x + 0.5 - p.x, dy = y + 1 - p.y;
    // Let go early: he slides on a little.
    const aim = dx - p.vx * 0.12;
    if (Math.abs(dx) < 0.2 && Math.abs(dy) < 0.25) { k++; continue; }
    // On a ladder he holds up to step off its top, as a thumb on the stick does.
    const climbing = W.isClimbable(world, Math.floor(p.x), Math.floor(p.y - 0.5));
    step(p, world, { left: aim < -0.1, right: aim > 0.1, up: (dy < -0.1 && Math.abs(dx) < 0.25) || (climbing && dy < 0.05), down: dy > 0.1 && Math.abs(dx) < 0.25 });
  }
  ok(path.length > 20 && k === path.length, `the real player walks the way to the flag (${k} of ${path.length}${k < path.length ? ` stuck at ${(p.x - b.x0).toFixed(1)},${(p.y - b.y0).toFixed(1)} going to ${path[k][0] - b.x0},${path[k][1] - b.y0}` : ''})`);
});

await section('Pens hold real animals when the gates are shut', () => {
  const out = [];
  let tries = 0;
  for (const pf of MINE) {
    for (const [n, q] of pf.grid.pens.entries()) {
      for (const kind of ['sheep', 'chicken', 'cow', 'donkey']) {
        const { world, b } = onFlat(pf);
        world.meta.openDoors = Object.create(null);
        const lo = b.x0 + q.x0, hi = b.x0 + q.x1 + 1;
        const a = A.makeAnimal(kind, (lo + hi) / 2, b.y0 + q.floor);
        a.tame = true;
        const food = { sheep: 'wheat', cow: 'wheat', donkey: 'carrot', chicken: 'seed_wheat' }[kind];
        const inv = { selected: 0, hotbar: [{ id: food, count: 1 }], bag: [] };
        const ents = { animals: [a], animalsSeeded: true, animalT: 1e9 };
        tries++;
        // He calls it from each side in turn with its food, so it follows, hopping if it can; then it wanders.
        for (const [at, held] of [[lo - 4, true], [hi + 4, true], [lo - 4, false]]) {
          inv.hotbar[0] = held ? { id: food, count: 1 } : null;
          for (let i = 0; i < 600; i++) A.updateAnimals(ents, world, { x: at, y: b.y0 + q.floor }, inv, 1 / 30, 0.5);
          if (a.x < lo || a.x > hi) { out.push(`${pf.id} pen ${n} ${kind} at ${(a.x - b.x0).toFixed(1)}`); break; }
        }
      }
    }
  }
  rule(out, `${tries} animals stay where they were put`);
});

// ── Make-believe, statues and holidays ──────────────────────────────────────
const SHOWN = ['Fantasy', 'Big Statues', 'Snow & Holidays', 'Bamboo Village'];

/** Open spots with no back wall that would be painted as a cave: a dark box. */
function darkSpots(world, b) {
  const out = [];
  for (let y = b.y0; y < Math.min(GROUND, b.y0 + b.h); y++) {
    for (let x = b.x0; x < b.x0 + b.w; x++) {
      if (W.getTile(world, x, y) === BLOCK.AIR && !roomWall(W.getWall(world, x, y)) && Shelter.isShelteredAir(world, x, y)) out.push(`${x - b.x0},${y - b.y0}`);
    }
  }
  return out;
}

/** Blocks of the drawing that do not reach the ground through other blocks: back walls hold nothing here. */
function loose(world, pf, b) {
  const x0 = b.x0 - 1, x1 = b.x0 + b.w, deep = Math.max(GROUND, b.y0 + b.h);
  const seen = new Set();
  const queue = [];
  for (let x = x0; x <= x1; x++) { seen.add(x + ',' + deep); queue.push([x, deep]); }
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = x + dx, c = y + dy;
      if (a < x0 || a > x1 || c < 0 || c > deep || seen.has(a + ',' + c) || W.getTile(world, a, c) === BLOCK.AIR) continue;
      seen.add(a + ',' + c);
      queue.push([a, c]);
    }
  }
  return cellsOf(pf, b).filter(c => W.getTile(world, c.x, c.y) !== BLOCK.AIR && !B.isThin(W.getTile(world, c.x, c.y)) && !seen.has(c.x + ',' + c.y)).map(c => `${c.x - b.x0},${c.y - b.y0}`);
}

/** Dark spots that are meant, by build: how many, and why. */
const DARK_OK = { stable: 1 /* the mouth of the horse's head is a gap in the picture */ };

await section('Pictures in blocks: no dark boxes, no loose blocks', () => {
  const dark = [], off = [];
  for (const pf of MINE) {
    const { world, b } = built.get(pf.id);
    const d = darkSpots(world, b);
    if (d.length > (DARK_OK[pf.id] || 0)) dark.push(`${pf.id} ${d.length} from ${d[0]}`);
    if (pf.group !== 'Big Statues') continue;
    const l = loose(world, pf, b);
    if (l.length) off.push(`${pf.id} ${l.length} from ${l[0]}`);
  }
  rule(dark, 'nothing open is painted as a cave');
  rule(off, 'every block of a statue rests on blocks down to the ground');
});

const isFence = (id) => oakOf(id) === BLOCK.FENCE;
/** Builds whose lone fence under a block is not a post, and why. */
const STICK_OK = {
  farmhouse: 'the pole of the scarecrow',
  'crop-field': 'the pole of the scarecrow',
};

/**
 * A fence on its own, above ground, with something resting on it: a thin stick
 * where a post belongs. Fences side by side are a rail or a raised gate, and
 * under ground they are bars.
 */
function thinPosts(world, b) {
  const out = [];
  for (let y = b.y0; y < Math.min(GROUND, b.y0 + b.h); y++) {
    for (let x = b.x0; x < b.x0 + b.w; x++) {
      const over = W.getTile(world, x, y - 1);
      if (!isFence(W.getTile(world, x, y)) || over === BLOCK.AIR || isFence(over)) continue;
      // Looked at where it meets its load: rails are joined end to end there.
      if (!isFence(W.getTile(world, x - 1, y)) && !isFence(W.getTile(world, x + 1, y))) out.push(`${x - b.x0},${y - b.y0}`);
    }
  }
  return out;
}

/** Ladders with nothing to lean on: no block beside and no wall behind, all the way up. */
function freeLadders(world, b) {
  const out = [];
  const leans = (x, y) => !!roomWall(W.getWall(world, x, y)) || [-1, 1].some(d => W.isSolid(world, x + d, y) && !isWalkThrough(W.getTile(world, x + d, y)));
  for (let x = b.x0; x < b.x0 + b.w; x++) {
    for (let y = b.y0; y < b.y0 + b.h; y++) {
      if (!isLadder(W.getTile(world, x, y)) || isLadder(W.getTile(world, x, y - 1))) continue;
      let held = false, wet = false;
      for (let r = y; isLadder(W.getTile(world, x, r)); r++) {
        if (leans(x, r)) held = true;
        else if ([-1, 1].some(d => W.getTile(world, x + d, r) === BLOCK.WATER)) wet = true;
      }
      if (!held || wet) out.push(`${x - b.x0},${y - b.y0}`);
    }
  }
  return out;
}

/** Clumps of leaves with no trunk, nothing under them and nothing over them. */
function floatingLeaves(world, b) {
  const out = [], seen = new Set();
  for (let y0 = b.y0; y0 < b.y0 + b.h; y0++) {
    for (let x0 = b.x0; x0 < b.x0 + b.w; x0++) {
      if (!isLeaves(W.getTile(world, x0, y0)) || seen.has(x0 + ',' + y0)) continue;
      const clump = [[x0, y0]];
      seen.add(x0 + ',' + y0);
      let held = false;
      for (let i = 0; i < clump.length; i++) {
        const [x, y] = clump[i];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const id = W.getTile(world, x + dx, y + dy);
          if (isLeaves(id)) {
            const k = (x + dx) + ',' + (y + dy);
            if (!seen.has(k)) { seen.add(k); clump.push([x + dx, y + dy]); }
          } else if (isLog(id) || (dy && id !== BLOCK.AIR)) held = true;
        }
      }
      if (!held) out.push(`${x0 - b.x0},${y0 - b.y0}`);
    }
  }
  return out;
}

await section('Posts, ladders and leaves', () => {
  const stick = [], ladder = [], tuft = [];
  for (const pf of MINE) {
    const { world, b } = built.get(pf.id);
    const s = STICK_OK[pf.id] ? [] : thinPosts(world, b);
    const l = freeLadders(world, b), t = floatingLeaves(world, b);
    if (s.length) stick.push(`${pf.id} ${s.length} at ${s[0]}`);
    if (l.length) ladder.push(`${pf.id} ${l.length} at ${l[0]}`);
    if (t.length) tuft.push(`${pf.id} ${t.length} at ${t[0]}`);
  }
  rule(stick, 'nothing is held up by a thin stick');
  rule(ladder, 'every ladder leans on something, and against the edge if it is in water');
  rule(tuft, 'no leaves float free');
});

if (part === 0) await section('(and those can fail)', () => {
  const world = flat();
  const put = (x, y, id) => W.setTile(world, x, y, id);
  put(502, GROUND - 1, BLOCK.FENCE); put(502, GROUND - 2, BLOCK.PLANKS);
  put(506, GROUND - 1, BLOCK.LADDER); put(506, GROUND - 2, BLOCK.LADDER);
  put(510, GROUND - 4, BLOCK.LEAVES); put(511, GROUND - 4, BLOCK.LEAVES); put(512, GROUND - 4, BLOCK.PLANKS);
  const b = { x0: 500, y0: GROUND - 6, w: 20, h: 6 };
  ok(thinPosts(world, b).join() === '2,5', 'a plank on a lone fence is reported');
  ok(freeLadders(world, b).join() === '6,4', 'a ladder in the open is reported');
  ok(floatingLeaves(world, b).join() === '10,2', 'leaves held only by their side are reported');
});

if (part === 0) await section('(those rules can fail)', () => {
  const world = flat();
  for (let x = 500; x < 540; x++) W.setTile(world, x, GROUND - 4, BLOCK.PLANKS);
  W.setTile(world, 500, GROUND - 1, BLOCK.STONE);
  const b = { x0: 500, y0: GROUND - 6, w: 40, h: 6 };
  ok(darkSpots(world, b).length > 0, 'the middle of a long low roof is reported as dark');
  W.setTile(world, 520, GROUND - 6, BLOCK.RED_WOOL);
  const pf = { grid: { cells: [{ c: 20, r: 0, id: BLOCK.RED_WOOL }] } };
  ok(loose(world, pf, b).join() === '20,0', 'a block hanging in the air is reported as loose');
});

await section('No spot in a room of theirs is a trap or cut off', () => {
  const bad = [];
  for (const pf of MINE.filter(p => SHOWN.includes(p.group))) {
    const { world, b } = built.get(pf.id);
    const walk = walker(world);
    const ex = explore(world, b);
    for (const q of pf.grid.rooms) {
      for (let y = b.y0 + q.y0; y <= b.y0 + q.y1; y++) {
        for (let x = b.x0 + q.x0; x <= b.x0 + q.x1; x++) {
          if (walk.fits(x, y) && walk.held(x, y) && !ex.both(W.wrapX(x), y)) bad.push(`${pf.id} ${x - b.x0},${y - b.y0}`);
        }
      }
    }
    // Bamboo Village is homes: a villager could live in every one.
    if (pf.group === 'Bamboo Village') {
      for (const q of pf.grid.rooms) {
        const r = H.checkHouse(world, b.x0 + q.x0, b.y0 + q.y0);
        if (!r.ok) bad.push(`${pf.id} home ${q.x0},${q.y1}: ${H.firstNeed(r)}`);
      }
    }
  }
  rule(bad, 'every place to stand indoors is got to and left, and every bamboo home passes the house check');
});

/** Walk one way, hopping when stopped, until `there`. Returns the player. */
function hike(world, p, way, there) {
  let last = p.x, still = 0;
  for (let i = 0; i < 2400 && !there(p); i++) {
    still = Math.abs(p.x - last) < 0.01 ? still + 1 : 0;
    last = p.x;
    step(p, world, { [way]: true, jump: still > 2 && p.onGround });
  }
  return p;
}

if (mine('rainbow')) await section('Over the rainbow', () => {
  const pf = getPrefab('rainbow');
  const { world, b } = onFlat(pf);
  for (const [from, way, there] of [[b.x0 - 2, 'right', (p) => p.x > b.x0 + b.w + 1], [b.x0 + b.w + 1, 'left', (p) => p.x < b.x0 - 1]]) {
    let top = GROUND;
    const p = stand(from, GROUND);
    hike(world, p, way, (q) => { if (q.onGround) top = Math.min(top, q.y); return there(q); });
    ok(there(p) && GROUND - top >= 14 && p.hp === p.maxHp, `going ${way} he walks right over it, ${(GROUND - top).toFixed(0)} up`);
  }
});

if (mine('dragon')) await section('Up the dragon’s back', () => {
  const pf = getPrefab('dragon');
  const { world, b } = onFlat(pf);
  const p = stand(b.x0 - 2, GROUND);
  // Column 40 of the drawing is the top of his head, between the horns.
  hike(world, p, 'right', (q) => q.x >= b.x0 + 36 && q.onGround);
  ok(p.y <= GROUND - 16.9, `from the tail to the top of his head (${(GROUND - p.y).toFixed(1)} up)`);
});

// ── Real land ────────────────────────────────────────────────────────────────
// Without the Forest Stone, which no build may cover (foreststone.test.mjs).
const base = W.generateWorld(4242, null, []);
base.meta.villages = [];
const snapshot = (w) => ({ tiles: Uint8Array.from(w.tiles), walls: Uint8Array.from(w.walls), surface: Int16Array.from(w.surface), meta: JSON.stringify(M.serializeMeta(w.meta)) });
const same = (a, b) => ['tiles', 'walls', 'surface'].filter(k => a[k].some((v, i) => v !== b[k][i])).concat(a.meta === b.meta ? [] : ['meta']);
const landTop = (x) => { x = W.wrapX(x); for (let y = 2; y < base.h; y++) { const t = base.tiles[x + y * base.w]; if (t !== BLOCK.AIR && !isLeaves(t) && !isLog(t) && !B.isFlora(t) && t !== BLOCK.WATER && t !== BLOCK.BAMBOO && t !== BLOCK.CACTUS) return y; } return base.h; };
function sites() {
  // Room for the tallest build above it.
  const all = Array.from({ length: base.w }, (_, i) => i).filter(x => landTop(x) >= 34 && landTop(x + 30) >= 34 && landTop(x - 30) >= 34);
  const slope = (x) => Math.abs(landTop(x + 16) - landTop(x));
  const best = (list, score) => list.reduce((a, x) => (score(x) > score(a) ? x : a), list[0]);
  const by = (biome) => all.filter(x => base.biome[x] === biome && base.biome[W.wrapX(x + 40)] === biome);
  const wet = all.filter(x => W.getTile(base, x, landTop(x) - 1) === BLOCK.WATER);
  const out = { hill: best(all, slope), forest: best(by(0).length ? by(0) : all, x => -slope(x)), seam: base.w - 6 };
  if (by(1).length) out.desert = by(1)[10];
  if (by(2).length) out.snow = by(2)[10];
  if (wet.length) out.water = W.wrapX(wet[0] - 4);
  return out;
}

await section('On hills, sand, snow, beside water and across the seam', () => {
  const places = sites();
  ok(['hill', 'forest', 'desert', 'snow', 'water', 'seam'].every(k => places[k] != null), 'every kind of ground is found: ' + JSON.stringify(places));
  const refused = [], undo = [], steep = [], buried = [], lost = [], shut = [];
  const slowest = { ms: 0 };
  let tries = 0;
  const world = base;
  const before = snapshot(world);
  for (const [site, x] of Object.entries(places)) {
    for (const [i, pf] of MINE.entries()) {
      const dir = i % 2 ? -1 : 1;
      const tag = `${pf.id} ${site}`;
      const t0 = performance.now();
      const res = P.placePrefab(world, pf, x, landTop(x), { growDir: dir });
      const ms = performance.now() - t0;
      if (ms > slowest.ms) Object.assign(slowest, { ms, tag, pf, x, dir });
      tries++;
      if (!res.ok) { refused.push(`${tag}: ${res.reason}`); continue; }
      const b = res.bounds;
      if (pf.snapToGround !== false) {
        const ground = b.y0 + pf.grid.ground;
        // Doors open onto the level: nothing in the way, something to stand on.
        for (const c of cellsOf(pf, b)) {
          if (c.id !== BLOCK.DOOR && oakOf(c.id) !== BLOCK.DOOR) continue;
          for (const d of [-1, 1]) {
            const a = W.wrapX(c.x + d);
            if (cellsOf(pf, b).some(o => o.x === a && o.y === c.y)) continue;
            if (W.isSolid(world, a, c.y) && !isWalkThrough(W.getTile(world, a, c.y))) buried.push(tag);
          }
        }
        // Beyond the flat margin the land only steps a tile a column.
        for (const [edge, d] of [[b.x0 - P.MARGIN, -1], [b.x0 + b.w - 1 + P.MARGIN, 1]]) {
          let last = ground;
          for (let n = 1; n < 12; n++) {
            const cx = W.wrapX(edge + d * n);
            const top = landTop(cx);
            if (top === landTopWas(before, cx)) break;
            if (Math.abs(top - last) > 1) { steep.push(`${tag} ${top - last}`); break; }
            last = top;
          }
        }
        for (const m of outOfReach(pf, world, b)) lost.push(`${tag}: ${m}`);
      }
      const p = Player.makePlayer(W.wrapX(b.x0 + (b.w >> 1)), ground_(b, pf));
      P.liftClear(world, p);
      const row = Math.floor(p.y - 0.1);
      if (Trees.blocksWay(world, Math.floor(p.x), row) && !isPlatform(W.getTile(world, Math.floor(p.x), row))) shut.push(tag);
      P.undoPrefab(world, res.undo);
      const diff = same(snapshot(world), before);
      if (diff.length) { undo.push(`${tag} ${diff.join()}`); Object.assign(world.tiles, before.tiles); }
    }
  }
  rule(refused, `${tries} placements all go in`);
  rule(undo, 'undo puts back every tile, wall, surface row and crop, pot and sign');
  rule(steep, 'the land beside steps at most a tile a column');
  rule(buried, 'no door is buried');
  rule(lost, 'he can still get everywhere and back');
  rule(shut, 'he is never shut inside a block');
  // A busy computer can stall any one of them, so the slowest gets a few more tries; the best is the true cost.
  for (let i = 0; i < 4; i++) {
    const t0 = performance.now();
    const res = P.placePrefab(world, slowest.pf, slowest.x, landTop(slowest.x), { growDir: slowest.dir });
    slowest.ms = Math.min(slowest.ms, performance.now() - t0);
    P.undoPrefab(world, res.undo);
  }
  // A slower computer than ours is allowed longer, by as much as it is slower at a fixed
  // piece of work, which took 19 ms where the 250 ms was set.
  const pace = Math.max(1, yardstick() / 19);
  ok(slowest.ms < 250 * pace, `the slowest placement takes ${slowest.ms.toFixed(0)} ms of ${(250 * pace).toFixed(0)} (${slowest.tag})`);
});
/** The best of a few goes at walking a world-sized grid the way placing does. */
function yardstick() {
  const w = 1200, h = 400;
  const grid = new Uint16Array(w * h);
  let best = Infinity;
  for (let go = 0; go < 5; go++) {
    const t0 = performance.now();
    let sum = go;
    for (let pass = 0; pass < 20; pass++) {
      for (let x = 0; x < w; x++) for (let y = 1; y < h; y++) sum = (sum + (grid[x + y * w] = (sum ^ grid[x + (y - 1) * w]) & 1023)) | 0;
    }
    best = Math.min(best, performance.now() - t0);
    if (sum === 0.5) break;
  }
  return best;
}
function ground_(b, pf) { return b.y0 + pf.grid.ground; }
function landTopWas(before, x) {
  for (let y = 2; y < base.h; y++) {
    const t = before.tiles[x + y * base.w];
    if (t !== BLOCK.AIR && !isLeaves(t) && !isLog(t) && !B.isFlora(t) && t !== BLOCK.WATER && t !== BLOCK.BAMBOO && t !== BLOCK.CACTUS) return y;
  }
  return base.h;
}

if (part === 0) await section('Portals, chests and what he built are left alone', () => {
  const world = flat();
  world.tiles[W.idx(505, GROUND - 1)] = BLOCK.CHEST;
  world.tiles[W.idx(496, GROUND - 1)] = BLOCK.PLANKS;
  world.tiles[W.idx(496, GROUND - 2)] = BLOCK.PLANKS;
  const res = P.placePrefab(world, getPrefab('castle'), 500, GROUND, { growDir: 1 });
  ok(res.ok && W.getTile(world, 505, GROUND - 1) === BLOCK.CHEST, 'a chest in the way is not built over');
  ok(W.getTile(world, 496, GROUND - 1) === BLOCK.PLANKS && W.getTile(world, 496, GROUND - 2) === BLOCK.PLANKS, 'his own wall beside the site stays');
  const high = P.placePrefab(flat(), getPrefab('castle'), 500, 6);
  ok(!high.ok && /high/.test(high.reason), `too high up says so (${high.reason})`);
});

console.log(failed ? `\n${failed} builds checks failed` : `\nAll builds tests passed (${MINE.length} of ${PREFABS.length} builds)`);
process.exit(failed ? 1 : 0);
}
