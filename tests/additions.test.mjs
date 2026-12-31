/**
 * New things in old worlds: only ground nobody has been near, a copy first,
 * once only, and the world left alone whenever anything goes wrong. Every
 * addition here is pretend.
 */
import { load, ok, section, finish, disk, full, BLOCK, W, Save, GC, input } from './lib/arena.mjs';

const A = await load('js/world/additions.js');
const { additionsFault } = await load('js/world/additionsCheck.js');
const Copies = await load('js/save/copies.js');
const WC = await load('js/session/worldCopies.js');
const N = await load('js/session/newThings.js');
const T = await load('js/session/debugTools.js');
const S = await load('js/core/worldSize.js');
const E = await load('js/interact/explored.js');
const { isLeaves, isLog, isGravityBlock, BLOCK_META } = await load('js/content/blocks.js');
const { worldDataKey, MAGMA_Y } = await load('js/core/constants.js');

const kept = new Map();
let broken = null;
let copiesMade = 0;
Copies.setCopyStore({
  get: async (k) => {
    const rec = kept.get(k);
    return broken === 'mismatch' && rec ? { ...rec, gz: false, data: new Uint8Array(3) } : rec;
  },
  set: (k, v) => {
    if (broken === 'full') return Promise.reject(Object.assign(new Error('full'), { name: 'QuotaExceededError' }));
    if (broken === 'hang') return new Promise(() => {});
    copiesMade++;
    kept.set(k, v);
    return Promise.resolve();
  },
  del: async (k) => { kept.delete(k); },
});
const warn = console.warn;
console.warn = () => {};

const VEIN = { id: 'test-ore', kind: 'vein', block: BLOCK.BRICK, spacing: 100, size: [3, 6], depth: [10, 70] };
const HUT = { id: 'test-stone', kind: 'site', where: 'surface', count: 2, must: true, art: [' S ', 'SSS', 'PPP'], key: { S: BLOCK.BRICK, P: BLOCK.PLANKS }, sink: 1 };
const DEN = { id: 'test-den', kind: 'site', where: 'cave', count: 2, art: ['...', '.S.', 'PPP'], key: { '.': BLOCK.AIR, S: BLOCK.GLASS, P: BLOCK.PLANKS }, sink: 1 };
const ROWS = [VEIN, HUT, DEN];

const mod = (n, m) => ((n % m) + m) % m;
const gapX = (w, a, b) => Math.min(mod(a - b, w), mod(b - a, w));
const hex = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const picture = (wd) => hex(wd.tiles) + hex(wd.walls) + hex(wd.surface) + hex(wd.biome);
const metaBut = (wd) => { const { added, ...rest } = wd.meta; return JSON.stringify(rest); };
const copyOf = (wd) => ({ ...wd, tiles: wd.tiles.slice(), meta: { ...wd.meta } });
const fresh = (size, seed, rows = []) => { S.applyWorldSize(size); return W.generateWorld(seed, null, rows); };
const diff = (a, b) => {
  const out = [];
  for (let i = 0; i < a.tiles.length; i++) if (a.tiles[i] !== b.tiles[i]) out.push(i);
  return out;
};

/**
 * Play on a world, aimed at the places a vein would have gone had nobody been
 * there. Returns what was touched, as { x, y, kind }.
 */
function playOn(wd, recorded) {
  const trial = copyOf(wd);
  A.applyAdditions(trial, ROWS, { fresh: true });
  const aims = diff(wd, trial).map(i => [i % wd.w, Math.floor(i / wd.w)]);
  ok(aims.length > 10, `something would have gone in untouched (${aims.length} cells)`);
  const explored = E.makeExplored(wd.w);
  const touched = [];
  const see = (x, y) => E.markRect(explored, x - 14, y - 9, x + 14, y + 9);
  const put = (x, y, id, kind = 'made') => {
    if (y < 3 || y > MAGMA_Y - 2) return;
    W.setTile(wd, x, y, id, { silent: true });
    touched.push({ x: mod(x, wd.w), y, kind });
    see(x, y);
  };
  const key = (x, y) => mod(x, wd.w) + ',' + y;
  const floorOf = (x) => wd.surface[mod(x, wd.w)];
  // Spread over the aims: every third one gets something done at it.
  const picks = aims.filter((_, i) => i % Math.ceil(aims.length / 14) === 0);
  picks.forEach(([ax, ay], n) => {
    const g = floorOf(ax);
    const job = n % 7;
    if (job === 0) { // a tunnel, its middle filled in again
      for (let dx = -10; dx <= 10; dx++) for (let dy = 0; dy < 2; dy++) put(ax + dx, ay + dy, BLOCK.AIR, 'dug');
      for (let dx = -2; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) put(ax + dx, ay + dy, BLOCK.STONE, 'refill');
    } else if (job === 1) { // a shaft straight down
      for (let y = g + 1; y <= ay; y++) put(ax, y, BLOCK.AIR, 'dug');
    } else if (job === 2) { // a house underground: walls, door, torch and chest
      for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 0; dy++) put(ax + dx, ay + dy, Math.abs(dx) === 3 || dy === -3 ? BLOCK.PLANKS : BLOCK.AIR);
      W.setWall(wd, ax, ay - 1, 1);
      put(ax - 2, ay, BLOCK.CHEST);
      wd.meta.chests[key(ax - 2, ay)] = [{ id: 'bread', count: 1 }];
      put(ax + 1, ay, BLOCK.TORCH);
      wd.meta.torchFacing[key(ax + 1, ay)] = 'floor';
    } else if (job === 3) { // a farm and a tower of dirt on top
      put(ax, g, BLOCK.CARROT_CROP);
      wd.meta.crops[key(ax, g)] = [1, 0, 0];
      for (let y = g; y > g - 5; y--) put(ax + 4, y, BLOCK.DIRT);
    } else if (job === 4) { // a portal and a sign
      put(ax, g, BLOCK.PORTAL);
      wd.meta.portals[key(ax, g)] = { name: 'Here' };
      put(ax + 3, g, BLOCK.SIGN);
      wd.meta.signText[key(ax + 3, g)] = 'mine';
    } else if (job === 5) { // water moved
      put(ax, ay, BLOCK.WATER, 'dug');
      wd.meta.liquid[key(ax, ay)] = 3;
    } else { // topsoil dug
      for (let dx = -2; dx <= 2; dx++) put(ax + dx, floorOf(ax + dx) + 1, BLOCK.AIR, 'dug');
    }
  });
  if (recorded) wd.meta.explored = E.packExplored(explored);
  else delete wd.meta.tracked;
  W.recomputeSkyLight(wd);
  return touched;
}

/** How near a touched cell of each kind a change may never come: [columns, rows]. */
const NEVER = {
  full: { made: [20, 14], dug: [14, 9], refill: [14, 9] },
  partly: { made: [48, 24], dug: [5, 5], refill: [3, 3] },
};

function judge(before, after, touched, results, mode) {
  const w = before.w;
  const bad = [];
  const cells = diff(before, after);
  const sites = new Set();
  for (const row of ROWS) {
    if (row.kind !== 'site') continue;
    for (const [x0, y0] of results[row.id].at) {
      row.art.forEach((line, dy) => [...line].forEach((c, dx) => { if (c !== ' ') sites.add(mod(x0 + dx, w) + (y0 + dy) * w); }));
    }
  }
  const near = (x, y) => [BLOCK.COAL, BLOCK.COPPER, BLOCK.IRON, BLOCK.GOLD, BLOCK.MAGMA, BLOCK.LAVA, BLOCK.BEDROCK, BLOCK.WATER]
    .includes(before.tiles[mod(x, w) + y * w]);
  for (const i of cells) {
    const x = i % w;
    const y = Math.floor(i / w);
    for (const t of touched) {
      const [rx, ry] = NEVER[mode][t.kind];
      if (gapX(w, x, t.x) <= rx && Math.abs(y - t.y) <= ry) { bad.push(`${x},${y} is by ${t.kind} ${t.x},${t.y}`); break; }
    }
    const was = before.tiles[i];
    if (!sites.has(i)) {
      if (was !== BLOCK.STONE || after.tiles[i] !== VEIN.block) bad.push(`${x},${y} ${was} became ${after.tiles[i]}`);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (near(x + dx, y + dy)) bad.push(`${x},${y} touches ore or water`);
    } else {
      if (isLog(was) || isLeaves(was) || was === BLOCK.WATER || was === BLOCK.LAVA) bad.push(`${x},${y} site over ${was}`);
      for (let dx = -1; dx <= 1; dx++) if (before.tiles[mod(x + dx, w) + y * w] === BLOCK.WATER) bad.push(`${x},${y} site by water`);
    }
    for (const j of [i, i - w]) {
      if (isGravityBlock(after.tiles[j]) && !BLOCK_META[after.tiles[j + w]].solid) bad.push(`${x},${y} hanging sand`);
    }
    if (isLog(after.tiles[i - w]) && !BLOCK_META[after.tiles[i]].solid && !isLog(after.tiles[i])) bad.push(`${x},${y} floating tree`);
  }
  if (metaBut(before) !== metaBut(after)) bad.push('meta changed');
  if (hex(before.walls) !== hex(after.walls)) bad.push('walls changed');
  return { bad, cells };
}

await section('Played worlds: only untouched ground changes', async () => {
  const totals = { partly: [0, 0, 0], full: [0, 0, 0] };
  for (const [size, seed] of [[1024, 5], [1024, 99], [4096, 7], [4096, 2024], [8192, 42]]) {
    for (const mode of ['partly', 'full']) {
      const wd = fresh(size, seed);
      const touched = playOn(wd, mode === 'full');
      const saved = { player: { x: wd.w / 2 + 3, y: wd.surface[wd.w / 2], spawnX: 40, spawnY: 30 } };
      const after = copyOf(wd);
      const results = A.applyAdditions(after, ROWS, { saved });
      const { bad, cells } = judge(wd, after, touched, results, mode);
      ok(!bad.length, `${size}/${seed} ${mode}: ${cells.length} cells changed, veins ${results['test-ore'].n}, `
        + `sites ${results['test-stone'].n}+${results['test-den'].n}` + (bad.length ? ': ' + bad.slice(0, 3).join('; ') : ''));
      const fault = additionsFault(wd, after, ROWS, results, saved);
      ok(fault === null, `${size}/${seed} ${mode}: the second opinion agrees${fault ? ' (' + fault + ')' : ''}`);
      [results['test-ore'].n, results['test-stone'].n, results['test-den'].n].forEach((n, i) => { totals[mode][i] += n; });
    }
  }
  ok(totals.full.every(n => n > 0) && totals.partly[0] > 0 && totals.partly[1] > 0, `every kind found room somewhere (${JSON.stringify(totals)})`);
  ok(totals.partly[2] === 0, 'no cave is used in a partly recorded world');
});

await section('The second opinion refuses what the rules forbid', async () => {
  const wd = fresh(4096, 7);
  delete wd.meta.tracked;
  const good = copyOf(wd);
  const results = A.applyAdditions(good, ROWS, {});
  const refuses = (label, spoil) => {
    const after = copyOf(good);
    spoil(after);
    ok(additionsFault(wd, after, ROWS, results, {}) !== null, label);
  };
  const find = (test) => wd.tiles.findIndex((t, i) => i > wd.w * 4 && test(t, i));
  const spawn = wd.w / 2 + wd.surface[wd.w / 2] * wd.w;
  refuses('a change by the start', a => { a.tiles[spawn + wd.w * 12] = VEIN.block; });
  refuses('dirt turned to ore', a => { a.tiles[find((t, i) => t === BLOCK.DIRT && i % wd.w < 200)] = VEIN.block; });
  refuses('rock opened to air', a => { a.tiles[find((t, i) => t === BLOCK.STONE && i % wd.w < 200)] = BLOCK.AIR; });
  refuses('a rewritten chest', a => { a.meta = { ...a.meta, chests: {} }; });
  const open = copyOf(wd);
  const i = diff(wd, good).find(j => good.tiles[j] === VEIN.block && Math.floor(j / wd.w) > wd.surface[j % wd.w] + 9);
  open.tiles[i + 3] = BLOCK.AIR;
  const dug = copyOf(good);
  dug.tiles[i + 3] = BLOCK.AIR;
  ok(additionsFault(open, dug, ROWS, results, {}) !== null, 'a vein near open space');
});

const KEY = () => worldDataKey(Save.activeWorldId);
const { readWorldText } = await load('js/save/worldStore.js');
/** The plain save text, however it is stored. */
const stored = () => readWorldText(Save.activeWorldId);

/** A saved world made with no additions, as though by an older version. */
async function oldWorld(seed, { size = 'standard', recorded = false, change } = {}) {
  Save.createWorldEntry({ name: 'Old ' + seed, worldSizeId: size, difficultyId: 'normal' });
  const s = await GC.enterPlay(false, { worldSizeId: size, difficultyId: 'normal', seed, input, additions: [] });
  Save.persistSession(s.world, s.player, s.inv, s.timeOfDay, s.stats, s.ents, s.difficultyId);
  // An older version did not squeeze its worlds either.
  delete Save.getWorldMeta(Save.activeWorldId).packed;
  const data = JSON.parse(stored());
  if (!recorded) delete data.world.meta.tracked;
  change?.(data);
  disk[KEY()] = JSON.stringify(data);
  return stored();
}

async function open(additions = ROWS) {
  const id = Save.activeWorldId;
  Save.loadWorldData(id);
  S.applyWorldSize(Save.getWorldMeta(id).worldSize);
  return GC.enterPlay(true, { input, additions });
}
const onDisk = (text) => { S.applyWorldSize(JSON.parse(text).world.w); return W.deserializeWorld(JSON.parse(text).world); };

await section('Opening an old world', async () => {
  const before = await oldWorld(7);
  const was = onDisk(before);
  const s = await open();
  const cells = diff(was, s.world);
  ok(cells.length > 0 && ROWS.every(r => r.id in s.world.meta.added), `new things are there (${cells.length} cells) and recorded`);
  const copy = await Copies.getCopy(Save.activeWorldId, 'new');
  ok(copy.payload === before, 'the spare copy is the save exactly as it was');
  ok(picture(onDisk(stored())) === picture(s.world) && JSON.parse(stored()).world.meta.added['test-ore'], 'and the new world is saved');
  const rest = (t) => { const d = JSON.parse(t); delete d.world; return JSON.stringify(d); };
  ok(rest(stored()) === rest(before), 'player, bag and the rest of the save are untouched');

  const once = picture(s.world);
  const made = copiesMade;
  const again = await open();
  ok(picture(again.world) === once && copiesMade === made, 'opening again changes nothing and makes no copy');

  disk[KEY()] = before;
  const twice = await open();
  ok(picture(twice.world) === once, 'the same save gives the same result');

  const more = { ...VEIN, id: 'test-later', block: BLOCK.GLASS };
  const later = await open([...ROWS, more]);
  ok(later.world.meta.added['test-later'].n > 0 && diff(twice.world, later.world).every(i => later.world.tiles[i] === BLOCK.GLASS),
    'a later addition arrives on its own');
  ok([...kept.keys()].filter(k => k.startsWith(Save.activeWorldId)).length === 1, 'one spare copy per world');
});

await section('Unknown ids and a damaged map', async () => {
  await oldWorld(8, { change: d => { d.world.meta.added = { 'from-the-future': { n: 4 } }; } });
  const s = await open();
  Save.persistSession(s.world, s.player, s.inv, s.timeOfDay, s.stats, s.ents, s.difficultyId);
  const added = JSON.parse(stored()).world.meta.added;
  ok(added['from-the-future']?.n === 4 && added['test-ore'], 'an id this version does not know is kept');

  const wd = fresh(1024, 5);
  wd.meta.explored = 'nonsense';
  const after = copyOf(wd);
  const r = A.applyAdditions(after, [DEN], {});
  ok(r['test-den'].n === 0, 'a map that does not read counts as partly recorded');
});

await section('A new world', async () => {
  const plain = fresh(4096, 31);
  const made = fresh(4096, 31, ROWS);
  ok(ROWS.every(r => made.meta.added[r.id].n > 0), 'has every addition, recorded at creation');
  const results = made.meta.added;
  const bad = judge(plain, made, [], results, 'full').bad.filter(b => !b.startsWith('meta'));
  ok(!bad.length && diff(plain, made).length > 0, 'differs from the plain one only by them ' + bad.slice(0, 2).join('; '));
  ok(made.meta.tracked === 1 && A.siteSpot(made, 'test-stone'), 'is marked as recorded from the start, and a site can be found');

  Save.createWorldEntry({ name: 'New', worldSizeId: 'standard', difficultyId: 'normal' });
  const s = await GC.enterPlay(false, { worldSizeId: 'standard', difficultyId: 'normal', seed: 31, input, additions: ROWS });
  Save.persistSession(s.world, s.player, s.inv, s.timeOfDay, s.stats, s.ents, s.difficultyId);
  const n = copiesMade;
  const text = stored();
  await open();
  ok(stored() === text && copiesMade === n, 'and opening it later does nothing');
});

await section('No room', async () => {
  const before = await oldWorld(9, {
    recorded: true,
    change: d => {
      const all = E.makeExplored(d.world.w);
      all.cols.fill(0xffff);
      d.world.meta.explored = E.packExplored(all);
    },
  });
  const was = onDisk(before);
  const n = copiesMade;
  const s = await open();
  ok(picture(s.world) === picture(was) && copiesMade === n, 'nothing changes and no copy is needed');
  ok(ROWS.every(r => s.world.meta.added[r.id].n === 0) && A.siteSpot(s.world, 'test-stone') === null,
    'each is recorded as none, and the site reads as null');
});

await section('Anything going wrong leaves the world alone', async () => {
  let reads = 0;
  const cases = [
    ['the copy fails', { broke: 'full' }],
    ['the copy does not match', { broke: 'mismatch' }],
    ['the copy never finishes', { broke: 'hang' }],
    ['an error half way', { rows: [VEIN, { ...HUT, get count() { throw new Error('boom'); } }] }],
    ['the check refuses', { rows: [{ ...VEIN, get block() { return ++reads > 2 ? BLOCK.GLASS : BLOCK.BRICK; } }] }],
    ['storage is full', { disk: true }],
  ];
  let seed = 20;
  for (const [label, c] of cases) {
    const before = await oldWorld(seed++);
    const was = onDisk(before);
    broken = c.broke || null;
    // Only the copy that never finishes is waited on briefly: a real one takes longer on a busy PC.
    N.copyWait.ms = broken === 'hang' ? 100 : 8000;
    full.saves = !!c.disk;
    reads = 0;
    const s = await open(c.rows || ROWS);
    broken = null;
    N.copyWait.ms = 8000;
    ok(picture(s.world) === picture(was) && !s.world.meta.added && stored() === before, `${label}: identical and not recorded`);
    for (let t = 0; t < 20; t++) GC.gameUpdate(0.05);
    ok(!s.paused && Number.isFinite(s.player.y), `${label}: still playable`);
    full.saves = false;
    disk[KEY()] = before;
    const next = await open();
    ok(diff(was, next.world).length > 0, `${label}: tried again next time`);
  }
});

await section('Putting it back', async () => {
  const before = await oldWorld(40);
  const was = onDisk(before);
  const s = await open();
  ok(diff(was, s.world).length > 0 && (await WC.copiesOfWorld()).new?.size > 0, 'the copy is listed');
  const r = await WC.restoreCopy(s, 'new');
  let now = GC.getSession();
  ok(r.ok && picture(now.world) === picture(was), 'the old world is back exactly');
  ok(ROWS.every(row => now.world.meta.added[row.id].no), 'and they are noted as turned down');
  now = await open();
  ok(picture(now.world) === picture(was), 'so it stays that way');
  const auto = await Copies.getCopy(Save.activeWorldId, 'auto');
  ok(auto && picture(onDisk(auto.payload)) !== picture(was), 'the changed world was kept as the debug copy');
  const id = Save.activeWorldId;
  Save.deleteWorld(id);
  await new Promise(res => setTimeout(res, 20));
  ok(![...kept.keys()].some(k => k.startsWith(id + '|')), 'a deleted world takes its copy');
});

await section('Nothing to add', async () => {
  const before = await oldWorld(50);
  const n = copiesMade;
  const s = await open([]);
  ok(stored() === before && copiesMade === n, 'opening writes nothing');
  Save.persistSession(s.world, s.player, s.inv, s.timeOfDay, s.stats, s.ents, s.difficultyId);
  const meta = JSON.parse(stored()).world.meta;
  ok(!('added' in meta) && !('tracked' in meta), 'and saving adds no field');
  const a = fresh(4096, 50);
  S.applyWorldSize(4096);
  const b = W.generateWorld(50);
  ok(A.ADDITIONS.length > 0 || picture(a) === picture(b), 'new worlds are the same as before');
  const played = await open([]);
  played.world.meta.tracked = 1;
  await T.runDebug(played, 'mapNone');
  ok(!played.world.meta.tracked, 'wiping the map in the debug menu ends the whole record');
});

console.warn = warn;
finish('additions');
