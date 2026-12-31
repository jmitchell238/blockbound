/**
 * The Forest Stone: one in every world, on the ground and never in it, never
 * near anything made, and nothing afterwards can take it away.
 */
import { load, ok, section, finish, disk, full, BLOCK, W, Save, GC, input, run, release } from './lib/arena.mjs';

const A = await load('js/world/additions.js');
const { additionsFault } = await load('js/world/additionsCheck.js');
const Copies = await load('js/save/copies.js');
const WC = await load('js/session/worldCopies.js');
const F = await load('js/interact/forestStone.js');
const K = await load('js/interact/keepsakes.js');
const S = await load('js/core/worldSize.js');
const E = await load('js/interact/explored.js');
const P = await load('js/player/index.js');
const Pre = await load('js/world/prefab.js');
const Farm = await load('js/interact/farming.js');
const Use = await load('js/interact/use.js');
const Portals = await load('js/interact/portals.js');
const Nav = await load('js/systems/nav.js');
const Fight = await load('js/entities/brambleFight.js');
const Door = await load('js/shrine/session.js');
await load('js/ui/stoneDoor.js');
const T = await load('js/session/debugTools.js');
const MapV = await load('js/render/mapView.js');
const Mini = await load('js/render/minimapMarks.js');
const Liquid = await load('js/world/liquid.js');
const { getPrefab } = await load('js/content/prefabs.js');
const { SOLUTIONS, solve } = await import('./lib/shrine.mjs');
const { isFlora, isForestStone } = await load('js/content/blocks.js');
const { worldDataKey } = await load('js/core/constants.js');

const kept = new Map();
let copyBroken = false;
let copiesMade = 0;
Copies.setCopyStore({
  get: async (k) => kept.get(k),
  set: (k, v) => {
    if (copyBroken) return Promise.reject(Object.assign(new Error('full'), { name: 'QuotaExceededError' }));
    copiesMade++;
    kept.set(k, v);
    return Promise.resolve();
  },
  del: async (k) => { kept.delete(k); },
});
console.warn = () => {};

const ROW = A.ADDITIONS.find(r => r.id === 'forest-stone');
const FOREST = [0, 5];
const GREEN = [0, 3, 4, 5, 6];
const SOILS = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.SAND, BLOCK.SNOW, BLOCK.CLAY, BLOCK.MOSS, BLOCK.STONE, BLOCK.SANDSTONE];
/** [columns, rows] the stone may never come within of anything made. */
const MARGIN = { full: [24, 16], partly: [64, 32] };

const mod = (n, m) => ((n % m) + m) % m;
const gapX = (w, a, b) => Math.min(mod(a - b, w), mod(b - a, w));
const fresh = (size, seed, rows = []) => { S.applyWorldSize(size); return W.generateWorld(seed, null, rows); };
const copyOf = (wd) => ({ ...wd, tiles: wd.tiles.slice(), meta: { ...wd.meta } });
const diff = (a, b) => {
  const out = [];
  for (let i = 0; i < a.tiles.length; i++) if (a.tiles[i] !== b.tiles[i]) out.push(i);
  return out;
};
const same = (a, b) => a.tiles.length === b.tiles.length && !diff(a, b).length;
const stoneCells = (wd) => {
  const out = [];
  for (let i = 0; i < wd.tiles.length; i++) if (isForestStone(wd.tiles[i])) out.push(i);
  return out;
};
const whole = (wd) => {
  const cells = stoneCells(wd);
  const at = F.stoneSpot(wd);
  return !!at && cells.length === 9 && [...Array(9).keys()].every(i => W.getTile(wd, at.x + i % 3, at.y + Math.floor(i / 3)) === BLOCK.FOREST_STONE + i);
};

/** What is wrong with going from `before` to `after`, or ''. */
function wrong(before, after) {
  const cells = diff(before, after);
  if (!cells.length) return '';
  if (!whole(after)) return 'not one whole stone';
  const at = F.stoneSpot(after);
  for (const i of cells) {
    if (!isForestStone(after.tiles[i])) return 'a cell that is not the stone changed';
    const was = before.tiles[i];
    if (was !== BLOCK.AIR && !isFlora(was)) return `block ${was} was replaced`;
  }
  for (let dx = 0; dx < 3; dx++) {
    if (!SOILS.includes(W.getTile(after, at.x + dx, at.y + 3))) return 'no ground under it';
  }
  return '';
}

await section('Every new world has one, on the ground', async () => {
  for (const [size, seeds] of [[1024, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]], [4096, [7, 31, 99, 2024]], [8192, [42]], [16384, [5]]]) {
    let bad = '';
    let forest = 0;
    for (const seed of seeds) {
      const plain = fresh(size, seed);
      const made = fresh(size, seed, A.ADDITIONS);
      // Trees and villages aside, the two are the same world but for the stone.
      const why = wrong(plain, made) || (stoneCells(made).length === 9 ? '' : `${stoneCells(made).length} stone cells`);
      const at = F.stoneSpot(made);
      if (why || !at) bad = bad || `seed ${seed}: ${why || 'none'}`;
      else {
        const biome = made.biome[W.wrapX(at.x + 1)];
        if (FOREST.includes(biome)) forest++;
        if (!GREEN.includes(biome)) bad = bad || `seed ${seed}: in country ${biome}`;
        if (gapX(size, at.x + 1, size / 2) <= 60) bad = bad || `seed ${seed}: ${gapX(size, at.x + 1, size / 2)} from the start`;
      }
    }
    ok(!bad && forest === seeds.length, `${size} wide, ${seeds.length} seeds: one stone each, in a forest, away from the start ${bad}`);
  }
});

/** An old world's tiles, and meta as if recorded (or not) from its first day. */
function played(seed, { size = 1024, recorded = true, seen = 'none', change } = {}) {
  const wd = fresh(size, seed);
  const map = E.makeExplored(size);
  if (seen === 'all') map.cols.fill(0xffff);
  if (recorded) wd.meta.explored = E.packExplored(map);
  else delete wd.meta.tracked;
  change?.(wd);
  return wd;
}

/** Apply to a copy; check the stone against what was made (`marks`: [x, y]). */
function grow(label, wd, { saved = {}, marks = [], mode = 'full', none = false } = {}) {
  const after = copyOf(wd);
  const results = A.applyAdditions(after, A.ADDITIONS, { saved });
  let why = wrong(wd, after) || (additionsFault(wd, after, A.ADDITIONS, results, saved) ?? '');
  const [rx, ry] = MARGIN[mode];
  for (const i of diff(wd, after)) {
    const x = i % wd.w;
    const y = Math.floor(i / wd.w);
    const near = marks.find(([mx, my]) => gapX(wd.w, x, mx) <= rx && Math.abs(y - my) <= ry);
    if (near) why = why || `by something made at ${near}`;
  }
  const r = results['forest-stone'];
  ok(!why && (none ? r.n === 0 && !diff(wd, after).length : r.n === 1 && whole(after)),
    `${label}: ${r.n ? 'stone' : 'no stone'} ${why}`);
  return { after, results };
}

/** Something of his on the ground every `step` columns where `where` says. */
function build(wd, step, where, job) {
  const marks = [];
  for (let x = 0; x < wd.w; x += step) {
    if (!where(x)) continue;
    const y = wd.surface[x];
    job(wd, x, y, marks);
  }
  return marks;
}
const plankAt = (wd, x, y, marks) => { W.setTile(wd, x, y, BLOCK.PLANKS, { silent: true }); marks.push([x, y]); };

await section('Old worlds', async () => {
  grow('nothing explored', played(3));
  grow('explored everywhere', played(3, { seen: 'all' }));
  grow('explored everywhere, the widest sort', played(8, { size: 4096, seen: 'all' }));
  grow('partly recorded', played(3, { recorded: false }), { mode: 'partly' });
  grow('tiny, explored, another seed', played(12, { seen: 'all' }));

  let marks = [];
  let wd = played(4, { seen: 'all', change: (w) => { marks = build(w, 30, () => true, plankAt); } });
  grow('built everywhere', wd, { marks, none: true });
  wd = played(4, { recorded: false, change: (w) => { marks = build(w, 100, () => true, plankAt); } });
  grow('built everywhere, partly recorded', wd, { marks, mode: 'partly', none: true });

  const forests = (w) => (x) => FOREST.includes(w.biome[x]);
  for (const [label, seen, recorded] of [['explored', 'all', true], ['unexplored', 'none', true], ['partly recorded', 'none', false]]) {
    wd = played(6, {
      size: 4096, seen, recorded,
      change: (w) => { marks = build(w, 8, forests(w), plankAt); },
    });
    const { after } = grow(`a base beside every forest, ${label}`, wd, { marks, mode: recorded ? 'full' : 'partly' });
    const at = F.stoneSpot(after);
    ok(at && !forests(wd)(W.wrapX(at.x + 1)), 'it went to other green land');
  }

  wd = played(5, { change: (w) => { for (let x = 0; x < w.w; x++) if (FOREST.includes(w.biome[x])) w.biome[x] = 3; } });
  let got = F.stoneSpot(grow('no forest', wd).after);
  ok(got && [3, 4, 6].includes(wd.biome[W.wrapX(got.x + 1)]), 'it is in green land');
  wd = played(5, { change: (w) => w.biome.fill(1) });
  got = F.stoneSpot(grow('nothing but desert', wd).after);
  ok(!!got, 'the desert takes it when there is nothing else');

  // A second player who has made a home beside the forests.
  wd = played(6, { seen: 'all' });
  const trial = copyOf(wd);
  A.applyAdditions(trial, A.ADDITIONS, { saved: {} });
  const first = F.stoneSpot(trial);
  const saved = { player: { x: wd.w / 2, y: 30 }, others: { b: { player: { x: first.x, y: first.y + 3, spawnX: first.x + 2, spawnY: first.y + 2 } } } };
  grow('a second player lives there', wd, { saved, marks: [[first.x, first.y + 3], [first.x + 2, first.y + 2]] });

  // Digging, logs and flowers on ground he knows, where the stone would have gone.
  const spoil = [
    ['a hole he dug', (w, at, m) => { W.setTile(w, at.x, at.y + 3, BLOCK.AIR); m.push([at.x, at.y + 3]); }],
    ['a log he put down', (w, at, m) => { W.setTile(w, at.x + 6, at.y + 2, BLOCK.WOOD); m.push([at.x + 6, at.y + 2]); }],
    ['a noted log with leaves', (w, at, m) => { w.meta.placedLogs = { [`${at.x},${at.y + 2}`]: 1 }; m.push([at.x, at.y + 2]); }],
    ['a sapling he planted', (w, at, m) => { W.setTile(w, at.x + 4, at.y + 2, BLOCK.SAPLING); m.push([at.x + 4, at.y + 2]); }],
  ];
  for (const [label, job] of spoil) {
    let list = [];
    const w = played(6, { seen: 'all', change: (q) => job(q, first, list) });
    grow(label, w, { marks: list });
  }
});

await section('A wrong placement is refused', async () => {
  const good = (wd, x, y) => {
    const after = copyOf(wd);
    for (let i = 0; i < 9; i++) after.tiles[W.wrapX(x + i % 3) + (y + Math.floor(i / 3)) * wd.w] = BLOCK.FOREST_STONE + i;
    after.meta.added = { ...wd.meta.added, 'forest-stone': { n: 1, at: [[x, y]] } };
    return after;
  };
  const fault = (wd, x, y, saved = {}, rows = A.ADDITIONS) => additionsFault(wd, good(wd, x, y), rows, good(wd, x, y).meta.added, saved);
  const refused = (label, ...args) => ok(fault(...args) !== null, label);
  const wd = played(2, { seen: 'all' });
  const trial = copyOf(wd);
  A.applyAdditions(trial, A.ADDITIONS, { saved: {} });
  const { x, y } = F.stoneSpot(trial);
  ok(fault(wd, x, y) === null, 'the right place is agreed to');
  refused('sunk into the ground', wd, x, y + 1);
  refused('hanging in the air', wd, x, y - 2);
  refused('by where he is', wd, x, y, { player: { x: x + 10, y: y + 2 } });
  const dug = played(2, { seen: 'all', change: (w) => W.setTile(w, x + 8, y + 3, BLOCK.AIR) });
  refused('by a hole, on ground he has seen', dug, x, y);
  const log = played(2, { seen: 'all', change: (w) => W.setTile(w, x + 8, y + 2, BLOCK.WOOD) });
  refused('by his log, on ground he has seen', log, x, y);
  const part = played(2, { recorded: false, change: (w) => W.setTile(w, x + 40, y + 2, BLOCK.PLANKS) });
  refused('partly recorded, within the wide margin', part, x, y);
  // Any other row is still kept off ground he has seen.
  const other = [{ ...ROW, stands: false }];
  refused('a row that does not stand, on ground he has seen', wd, x, y, {}, other);
  const written = copyOf(wd);
  written.meta = { ...wd.meta, added: { 'forest-stone': { n: 0, no: 1 } } };
  refused('over a turned down record', written, x, y);
});

const KEY = () => worldDataKey(Save.activeWorldId);
const { readWorldText } = await load('js/save/worldStore.js');
/** The plain save text, however it is stored. */
const stored = () => readWorldText(Save.activeWorldId);
const onDisk = (text) => { S.applyWorldSize(JSON.parse(text).world.w); return W.deserializeWorld(JSON.parse(text).world); };

async function oldWorld(seed, { change } = {}) {
  Save.createWorldEntry({ name: 'Old ' + seed, worldSizeId: 'tour', difficultyId: 'normal' });
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed, input, additions: [] });
  Save.persistSession(s.world, s.player, s.inv, s.timeOfDay, s.stats, s.ents, s.difficultyId);
  // An older version did not squeeze its worlds either.
  delete Save.getWorldMeta(Save.activeWorldId).packed;
  const data = JSON.parse(stored());
  change?.(data);
  disk[KEY()] = JSON.stringify(data);
  return stored();
}
async function open() {
  const id = Save.activeWorldId;
  Save.loadWorldData(id);
  S.applyWorldSize(Save.getWorldMeta(id).worldSize);
  return GC.enterPlay(true, { input });
}
const keep = (s) => Save.persistSession(s.world, s.player, s.inv, s.timeOfDay, s.stats, s.ents, s.difficultyId);
const rest = (text) => { const d = JSON.parse(text); delete d.world; return JSON.stringify(d); };

await section('Opening an old world', async () => {
  const before = await oldWorld(7, { change: d => { d.inv.hotbar[0] = { id: BLOCK.BRICK, count: 7 }; } });
  const was = onDisk(before);
  let s = await open();
  ok(whole(s.world) && !wrong(was, s.world), 'the stone is there');
  ok((await Copies.getCopy(Save.activeWorldId, 'new')).payload === before, 'the spare copy is the save as it was');
  ok(rest(stored()) === rest(before) && whole(onDisk(stored())), 'saved at once, bag and player untouched');
  const made = copiesMade;
  const once = copyOf(s.world);
  s = await open();
  ok(same(s.world, once) && copiesMade === made && whole(s.world), 'opened again: still one, no new copy');
  keep(s);
  ok(rest(stored()) === rest(before) || JSON.parse(stored()).inv.hotbar[0].count === 7, 'the bag is as it was');

  // Closed at any moment: before the save is written, the old save opens as ever.
  disk[KEY()] = before;
  copyBroken = true;
  s = await open();
  copyBroken = false;
  ok(same(s.world, was) && stored() === before, 'the copy fails: nothing changes');
  full.saves = true;
  s = await open();
  full.saves = false;
  ok(same(s.world, was) && stored() === before, 'storage is full: nothing changes');
  s = await open();
  ok(whole(s.world), 'and next time it is there');

  // An older copy of the game saves the world and drops the record.
  const data = JSON.parse(stored());
  delete data.world.meta.added;
  disk[KEY()] = JSON.stringify(data);
  s = await open();
  ok(stoneCells(s.world).length === 9 && A.siteSpot(s.world, 'forest-stone'), 'a lost record is found again, not a second stone');

  disk[KEY()] = before;
  await open();
  const r = await WC.restoreCopy(GC.getSession(), 'new');
  ok(r.ok && same(GC.getSession().world, was), 'Put it back gives the old world');
  s = await open();
  ok(same(s.world, was) && !F.stoneSpot(s.world) && F.stoneWords(s.world, s.player) === null, 'turned down, it stays away and nobody speaks of it');
});

await section('No room, and then room', async () => {
  let blocks = [];
  const before = await oldWorld(9, {
    change: d => {
      const wd = onDisk(JSON.stringify(d));
      blocks = build(wd, 30, () => true, plankAt);
      d.world = W.serializeWorld(wd);
    },
  });
  const was = onDisk(before);
  const n = copiesMade;
  let s = await open();
  ok(same(s.world, was) && copiesMade === n && stored() === before && s.world.meta.added['forest-stone'].n === 0, 'no room: nothing changes, no copy');
  keep(s);
  s = await open();
  ok(same(s.world, was) && copiesMade === n, 'looked for again, quietly');
  for (const [x, y] of blocks) W.setTile(s.world, x, y, BLOCK.AIR);
  keep(s);
  s = await open();
  ok(whole(s.world) && copiesMade === n + 1 && s.world.meta.added['forest-stone'].n === 1, 'once there is room it comes, with a copy first');
});

/** A new world with its stone, him standing in front of it. */
async function atStone(difficultyId = 'normal', seed = 7) {
  Save.createWorldEntry({ name: 'S', worldSizeId: 'tour', difficultyId });
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId, seed, input });
  s.ui.controlMode = 'classic';
  Save.setControlMode('classic');
  release();
  const at = F.stoneSpot(s.world);
  Object.assign(s.player, { x: at.x + 1.5, y: at.y + 3, vx: 0, vy: 0, fallDist: 0, flying: false });
  run(s, 0.3);
  return { s, at };
}

await section('Never carried', async () => {
  const { creativeCatalog } = await load('js/core/difficulty.js');
  ok(!creativeCatalog().some(id => isForestStone(id)), 'not among the Creative blocks');
});

await section('Nothing takes it away', async () => {
  const { s, at } = await atStone();
  const wd = s.world;
  const cells = [...Array(12).keys()].map(i => [at.x + i % 3, at.y + Math.floor(i / 3)]);
  const read = () => cells.map(([x, y]) => W.getTile(wd, x, y)).join();
  const before = read();
  const held = () => read() === before;

  for (const id of [BLOCK.AIR, BLOCK.PLANKS, BLOCK.WATER, BLOCK.SAND]) for (const [x, y] of cells) W.setTile(wd, x, y, id);
  ok(held(), 'setTile refuses the stone and the ground under it');
  // An older copy of the game may have dug there: that can be put right.
  const under = W.wrapX(at.x + 1) + (at.y + 3) * wd.w;
  const soil = wd.tiles[under];
  wd.tiles[under] = BLOCK.AIR;
  ok(W.setTile(wd, at.x + 1, at.y + 3, soil) && held(), 'a hole under it can be filled');

  s.inv.hotbar[0] = { id: 'diamond_pick', count: 1 };
  s.inv.hotbar[1] = { id: 'diamond_shovel', count: 1 };
  for (const god of [false, true]) {
    for (const [x, y] of cells) {
      s.player.godMode = god;
      s.player.mining = null;
      input.mineTx = x;
      input.mineTy = y;
      for (let t = 0; t < 60; t++) P.updatePlayer(s.player, wd, input, 0.1);
      Object.assign(s.player, { x: at.x + 1.5, y: at.y + 3, vy: 0 });
    }
    ok(held() && !s.player.mining, `${god ? 'Creative' : 'Survival'} digging gets nowhere`);
  }
  release();
  s.player.godMode = false;
  input.kidsQueue = [];
  for (const [x, y] of cells) Nav.queueMine(input, wd, x, y);
  const out = Nav.applyKidsNav(s.player, wd, input, 0.1);
  ok(held() && input.mineTx == null && !out.minedDone, 'a queued dig is dropped');
  Nav.clearKidsQueue(input);

  for (const id of [BLOCK.PLANKS, BLOCK.TORCH, BLOCK.DOOR, BLOCK.VINE, BLOCK.BED, BLOCK.PORTAL, BLOCK.SAND]) {
    for (const [x, y] of cells) { s.player.placeCooldown = 0; P.tryPlace(s.player, wd, x, y, id); }
    ok(held(), `placing ${id} on it changes neither`);
    // Whatever went in beside it is cleared again.
    for (let x = at.x - 3; x < at.x + 6; x++) for (let y = at.y - 2; y < at.y + 3; y++) if (!isForestStone(W.getTile(wd, x, y))) W.setTile(wd, x, y, BLOCK.AIR);
  }

  s.inv.selected = 2;
  for (const id of ['bucket_water', 'bucket']) {
    s.inv.hotbar[2] = { id, count: 1 };
    for (const [x, y] of cells) Use.tryBucket(s.inv, wd, s.player, x, y);
  }
  ok(held(), 'the bucket leaves it');

  for (const seed of ['sapling', 'seed_carrot']) for (const [x, y] of cells) Farm.plant(wd, x, y, seed);
  ok(held(), 'nothing is planted in it');
  // A tree beside it that would spread over it.
  W.setTile(wd, at.x - 1, at.y + 2, BLOCK.AIR);
  if (Farm.plant(wd, at.x - 1, at.y + 2, 'sapling')) {
    wd.meta.clock = 1e6;
    Farm.tendCrops(wd, at.x);
  }
  ok(held(), 'a growing tree leaves it');

  // Sand: on top of it, and as the ground under it.
  W.setTile(wd, at.x, at.y - 1, BLOCK.SAND);
  W.scheduleGravityNear(wd, at.x, at.y, 4);
  for (let i = 0; i < 20; i++) W.tickGravity(wd);
  ok(held(), 'falling sand stays out of it');
  W.setTile(wd, at.x, at.y - 1, BLOCK.AIR);
  wd.tiles[W.wrapX(at.x + 1) + (at.y + 3) * wd.w] = BLOCK.SAND;
  wd.tiles[W.wrapX(at.x + 1) + (at.y + 4) * wd.w] = BLOCK.AIR;
  const sandy = read();
  W.scheduleGravityNear(wd, at.x + 1, at.y + 3, 4);
  W.tickGravity(wd);
  W.tickGravityNear(wd, at.x + 1, at.y + 3, 4);
  ok(read() === sandy, 'sand under it does not fall away');
  wd.tiles[W.wrapX(at.x + 1) + (at.y + 3) * wd.w] = BLOCK.GRASS;
  wd.tiles[W.wrapX(at.x + 1) + (at.y + 4) * wd.w] = BLOCK.DIRT;

  for (const x of [at.x - 1, at.x + 3]) W.setTile(wd, x, at.y + 2, BLOCK.WATER);
  W.setTile(wd, at.x + 1, at.y - 1, BLOCK.WATER);
  for (let i = 0; i < 100; i++) Liquid.tickLiquids(wd, Liquid.WATER_STEP, { getTile: W.getTile, setTile: W.setTile });
  ok(held(), 'water runs round it');
  for (let x = at.x - 12; x < at.x + 15; x++) for (let y = at.y - 2; y <= at.y + 2; y++) if (W.getTile(wd, x, y) === BLOCK.WATER) W.setTile(wd, x, y, BLOCK.AIR);

  ok(Portals.portalPlace(wd, at.x, at.y + 2) === null || held(), 'no portal in it');
  Portals.placePortal(wd, at.x, at.y + 2);
  ok(held(), 'or over it');

  for (const id of ['cottage', 'house', 'castle', 'tower', 'farm', 'bridge', 'well']) {
    const prefab = getPrefab(id);
    if (!prefab) continue;
    for (const dx of [-6, 0, 1, 6]) {
      for (const dy of [3, 0, 8]) {
        const r = Pre.placePrefab(wd, prefab, at.x + dx, at.y + dy, { growDir: Math.sign(dx) });
        if (r.ok) Pre.undoPrefab(wd, r.undo);
        if (!held()) break;
      }
    }
    ok(held() && whole(wd), `a ready-made ${id} leaves it`);
  }

  Object.assign(s.player, { x: at.x + 1.5, y: at.y + 3, vy: 0 });
  input.pickTile = { tx: at.x + 1, ty: at.y + 1 };
  const bar = JSON.stringify(s.inv.hotbar);
  run(s, 0.1);
  ok(JSON.stringify(s.inv.hotbar) === bar, 'middle-click takes nothing');
  input.tapPlace = null;

  for (const id of ['st_water', 'st_cave', 'fell']) await T.runDebug(s, id);
  ok(whole(wd), 'the debug states leave it');
});

await section('Touching it, the guardian, the shrine and after', async () => {
  const { s, at } = await atStone();
  let touched = 0;
  const real = F.stoneHooks.touch;
  F.stoneHooks.touch = () => { touched++; };
  input.usePressed = true;
  run(s, 0.1);
  ok(touched === 1, 'the use key touches it');
  input.tapPlace = { tx: at.x + 1, ty: at.y + 1, x: at.x + 1.5, y: at.y + 1.5 };
  run(s, 0.1);
  ok(touched === 2, 'and a tap on it');
  ok(s.ui.touchAct === null || s.ui.touchAct.label === 'Touch', 'the big button says Touch');
  Save.setControlMode('kids');
  s.ui.controlMode = 'kids';
  Object.assign(s.player, { x: at.x - 6.5, y: at.y + 3 });
  run(s, 0.3);
  input.tapPlace = { tx: at.x + 2, ty: at.y, x: at.x + 2.5, y: at.y + 0.5 };
  run(s, 6);
  ok(touched === 3, 'a tap from afar walks him to it and touches it');
  Save.setControlMode('classic');
  s.ui.controlMode = 'classic';

  ok(K.stoneFound(s.world.meta), 'found once he is near');
  ok(MapV.mapMarks(s.world, s.player, []).some(m => m.kind === 'stone' && m.name === 'Forest Stone'), 'on the big map');
  ok(Mini.minimapPlaces(s.world).some(m => m.kind === 'stone'), 'and the small one');
  K.forgetStone(s.world.meta);
  ok(!Mini.minimapPlaces(s.world).some(m => m.kind === 'stone'), 'not before it is found');
  K.findStone(s.world.meta);

  const far = { x: at.x - 400, y: at.y };
  ok(/far to the east/.test(F.stoneWords(s.world, far)) && /west/.test(F.stoneWords(s.world, { x: at.x + 300, y: at.y })), 'villagers point the right way');

  Object.assign(s.player, { x: at.x - 1.5, y: at.y + 3 });
  const r = Fight.wakeBramble(s, () => 0.5, F.stoneFoot(at));
  const b = s.bramble?.b;
  ok(r.ok && Math.abs(W.wrapDeltaX(b.x, at.x + 1.5)) <= 12, `he wakes beside the stone (${r.why || ''})`);
  touched = 0;
  Object.assign(s.player, { x: at.x + 1.5, y: at.y + 3 });
  input.usePressed = true;
  run(s, 0.1);
  ok(touched === 0 && s.ui.toast === 'Old Bramble is awake!', 'while he is up the stone only says so');
  Fight.dismiss(s);

  // Walls of his close on both sides: nowhere for him, and never inside.
  for (const dx of [-1, 3]) for (let y = at.y; y < at.y + 3; y++) W.setTile(s.world, at.x + dx, y, BLOCK.BRICK);
  const no = Fight.wakeBramble(s, () => 0.5, F.stoneFoot(at));
  ok(!no.ok && /no room/.test(no.why) && !s.bramble, 'walled in, he says there is no room');
  for (const dx of [-1, 3]) for (let y = at.y; y < at.y + 3; y++) W.setTile(s.world, at.x + dx, y, BLOCK.AIR);
  for (let dx = -14; dx <= 16; dx++) W.setTile(s.world, at.x + dx, at.y - 4, BLOCK.PLANKS);
  ok(!Fight.wakeBramble(s, () => 0.5, F.stoneFoot(at)).ok, 'under a roof of his, neither');
  for (let dx = -14; dx <= 16; dx++) W.setTile(s.world, at.x + dx, at.y - 4, BLOCK.AIR);
  F.stoneHooks.touch = real;

  // Through the shrine: the heart lights and he is where he was.
  K.giveForestHeart(s.world.meta);
  Object.assign(s.player, { x: at.x + 1.5, y: at.y + 3 });
  const inv = JSON.stringify(s.inv);
  const got = Door.enterShrine('forest');
  ok(got.ok, 'in');
  const inside = GC.getSession();
  const rooms = SOLUTIONS.every((_, i) => solve(inside, i, 'classic') != null);
  ok(rooms && inside.shrine.ending, 'all eight rooms played through');
  for (let i = 0; i < 300 && GC.getSession().shrine; i++) GC.gameUpdate(0.05);
  release();
  ok(GC.getSession() === s && s.player.x === at.x + 1.5 && JSON.stringify(s.inv) === inv, 'home, by the stone, as he was');
  ok(K.forestHeart(s.world.meta) === 'lit' && JSON.parse(stored()).world.meta.milestones.keep_forest_heart === 'lit', 'the Forest Heart is lit and saved');
  ok(/glad/.test(F.stoneWords(s.world, far)), 'villagers say so');

  // A shrine done before this, the heart still dim.
  s.world.meta.milestones.keep_forest_heart = 'dim';
  keep(s);
  const again = await open();
  ok(K.forestHeart(again.world.meta) === 'lit' && again.ui.toast === 'The Forest Heart shines!', 'lit on opening');
});

finish('forest stone');
