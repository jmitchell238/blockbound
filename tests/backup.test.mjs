/** Backing worlds up to a file and bringing them in again: the rules. */
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
async function section(name, fn) {
  console.log('\n' + name);
  try { await fn(); } catch (e) { ok(false, `${name}: ${e.stack || e.message}`); }
}
// Refusals are logged on purpose; they would bury the results.
console.warn = () => {};

globalThis.window = globalThis;
globalThis.Path2D ||= class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || (() => {}) }); } };
let store = {};
/** Set to a function of (key) that says whether this write fails. */
let failWrite = null;
globalThis.localStorage = {
  getItem: k => store[k] ?? null,
  setItem: (k, v) => {
    if (failWrite && failWrite(k)) throw new Error('QuotaExceededError');
    store[k] = String(v);
  },
  removeItem: k => { delete store[k]; },
};

const { BLOCK, BLOCK_META } = await load('js/content/blocks.js');
const { GAME_VERSION, GAME_NAME } = await load('js/core/constants.js');
const WS = await load('js/core/worldSize.js');
const Wld = await load('js/world/index.js');
const Save = await load('js/save/save.js');
const B = await load('js/save/backup.js');
const C = await load('js/save/characters.js');
const GC = await load('js/session/GameController.js');
const { makeInventory } = await load('js/inventory/inventory.js');
const { makeEntityState } = await load('js/entities/state.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { makeInput } = await load('js/input/input.js');

const copy = (v) => JSON.parse(JSON.stringify(v));
const LIB = 'blockbound-library-v1';
const keyOf = (id) => 'blockbound-w-' + id;
const { readWorldText } = await load('js/save/worldStore.js');
const fresh = () => { store = {}; failWrite = null; Save.loadSave(); };

/** A saved world made the way the game saves one, without playing it. */
function makeWorld(name, sizeId = 'tour', seed = 5) {
  const meta = Save.createWorldEntry({ name, worldSizeId: sizeId, difficultyId: 'normal', seedInput: seed });
  WS.applyWorldSize(meta.worldSize);
  const world = Wld.generateWorld(meta.seed);
  const inv = makeInventory();
  inv.bag[3] = { id: BLOCK.STONE, count: 7 };
  inv.bag[4] = { id: 'wood_pick', count: 1, durability: 9 };
  Save.persistSession(world, { x: 5.5, y: 20, hp: 80, energy: 90, hunger: 70, spawnX: 5, spawnY: 20 },
    inv, 0.4, null, makeEntityState(), 'normal');
  return meta.id;
}
const worldsOf = (ids) => ids.map(id => ({ id, ...Save.worldForBackup(id) }));
const pack = (ids, opts) => B.packBackup(worldsOf(ids), Save.library.players, opts);
const open = async (text) => {
  const r = await B.readBackup(text);
  if (!r.ok) throw new Error(r.why);
  return r.worlds;
};
/** Every stored key but the list, which an import is meant to change. */
const others = (skip = []) => JSON.stringify(Object.entries(store).filter(([k]) => k !== LIB && !skip.includes(k)).sort());

/** A file made by hand: whatever entries say, with sound sums unless told. */
function forge(entries, head = {}) {
  const body = JSON.stringify({ worlds: entries });
  return JSON.stringify({
    mark: B.MARK, format: 1, version: GAME_VERSION, made: 1, count: entries.length, gz: false, data: body, ...head,
  });
}
const resum = (e) => ({ ...e, sum: B.checksum(JSON.stringify([e.meta, e.players, e.save])) });
const entriesOf = async (ids) => JSON.parse(JSON.parse((await pack(ids, { gzip: false })).text).data).worlds;

await section('A world comes back exactly, in every size', async () => {
  for (const size of ['tour', 'standard', 'vast', 'epic']) {
    fresh();
    const id = makeWorld('Big ' + size, size);
    const before = store[keyOf(id)];
    const made = await pack([id]);
    const [w] = await open(made.text);
    const r = B.bringIn(w);
    ok(r.ok && r.id !== id && store[keyOf(r.id)] === before && store[keyOf(id)] === before,
      `${size}: a new world with the same save text (save ${(before.length / 1024) | 0} KB, file ${(made.text.length / 1024) | 0} KB)`);
  }
  fresh();
  const id = makeWorld('Plain');
  const plain = await pack([id], { gzip: false });
  const [w] = await open(plain.text);
  ok(JSON.parse(plain.text).gz === false && w.save === readWorldText(id), 'without compression too');
});

await section('After playing: walls, chests, signs, animals, a second player', async () => {
  fresh();
  const input = makeInput();
  Save.createWorldEntry({ name: 'Played', worldSizeId: 'tour', difficultyId: 'easy' });
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'easy', seed: 7, input });
  for (let i = 0; i < 40; i++) GC.gameUpdate(0.05);
  s.world.walls[5000] = 1;
  s.world.meta.chests['4,4'] = [{ id: BLOCK.GOLD, count: 3 }, null];
  s.world.meta.signText['6,4'] = '<b>Home</b>';
  s.world.meta.shrines = { forest: { room: 2 } };
  s.ents.drops.push({ x: 2, y: 3, id: 'apple', count: 1, life: 20 });
  const text = Save.sessionSaveText(s.world, s.player, s.inv, s.timeOfDay, s.ents);
  const stored = JSON.stringify(store);
  const made = await B.packBackup([{ id: Save.activeWorldId, meta: Save.getWorldMeta(Save.activeWorldId), save: text }], Save.library.players);
  ok(JSON.stringify(store) === stored, 'making a backup of the open world writes nothing');
  ok(made.ok && WS.WORLD_W === 1024, 'and leaves the running world’s width alone');
  const [w] = await open(made.text);
  ok(w.save === text, 'the save text is byte for byte the world as it was');
  const r = B.bringIn(w);
  Save.loadWorldData(r.id);
  const t = await GC.enterPlay(true, { worldSizeId: 'tour', difficultyId: 'easy', input });
  ok(t.world.walls[5000] === 1 && t.world.meta.chests['4,4'][0].count === 3
    && t.world.meta.signText['6,4'] === '<b>Home</b>' && t.ents.drops.some(d => d.id === 'apple')
    && t.world.meta.shrines.forest.room === 2 && t.difficultyId === 'easy', 'the brought in world plays with everything in it');
});

await section('Always a new world; nothing else changes', async () => {
  fresh();
  const a = makeWorld('Castle');
  const b = makeWorld('Other', 'tour', 9);
  store['blockbound-copies-test'] = 'x';
  const made = await pack([a]);
  const before = others();
  const lib = copy(Save.library);
  const [w] = await open(made.text);
  const r1 = B.bringIn(w);
  const r2 = B.bringIn(w);
  ok(r1.ok && r2.ok && r1.id !== r2.id, 'the same file twice makes two worlds');
  ok(r1.name === 'Castle (2)' && r2.name === 'Castle (3)', 'named (2), (3)');
  ok(others([keyOf(r1.id), keyOf(r2.id)]) === before, 'no other stored key is changed');
  const now = Save.library;
  ok(JSON.stringify(now.worlds.slice(0, 2)) === JSON.stringify(lib.worlds)
    && JSON.stringify(now.players) === JSON.stringify(lib.players) && now.playerId === lib.playerId
    && JSON.stringify(now.defaults) === JSON.stringify(lib.defaults), 'the other list entries, people and settings are the same');
  ok(now.selectedWorldId === r2.id && Save.activeWorldId === r2.id, 'the new one is picked');
  ok(now.worlds.find(x => x.id === r1.id).hasData === true && !now.worlds.find(x => x.id === r1.id).backedUpAt, 'it has data and was never backed up');
  ok(b !== r1.id, 'ids are new');
  const long = 'x'.repeat(40);
  ok(B.freeName(long, [long]).length === 40 && B.freeName(long, [long]).endsWith(' (2)'), 'the number fits within 40 letters');
  ok(B.freeName('A (2)', ['A (2)', 'A']) === 'A (3)', 'numbers do not pile up');
});

await section('No room: nothing changes, whichever write fails', async () => {
  fresh();
  const a = makeWorld('Full');
  const [w] = await open((await pack([a])).text);
  for (const [what, fails] of [
    ['the world write', k => k.startsWith('blockbound-w-')],
    ['the list write', k => k === LIB],
    ['every write', () => true],
  ]) {
    const all = JSON.stringify(store);
    const lib = JSON.stringify(Save.library);
    failWrite = fails;
    const r = B.bringIn(w);
    failWrite = null;
    ok(!r.ok && r.why === 'room' && JSON.stringify(store) === all && JSON.stringify(Save.library) === lib, `${what} failing leaves everything as it was`);
  }
  const get = localStorage.getItem;
  localStorage.getItem = k => (k.startsWith('blockbound-w-') && store[k] && store[k] !== store[keyOf(a)] ? 'junk' : get(k));
  const short = JSON.stringify(store);
  let r = B.bringIn({ ...w, save: w.save + ' ' });
  localStorage.getItem = get;
  ok(!r.ok && JSON.stringify(store) === short, 'a write that reads back differently is taken out again');
  const good = store[LIB];
  store[LIB] = '{broken';
  r = B.bringIn(w);
  ok(!r.ok && r.why === 'unsure' && store[LIB] === '{broken', 'a list that cannot be read is never written over');
  store[LIB] = good;
});

await section('Bad files are refused, each with its own words', async () => {
  fresh();
  const a = makeWorld('Sound');
  const file = (await pack([a])).text;
  const plain = (await pack([a], { gzip: false })).text;
  const code = async (t, limits) => {
    const r = await B.readBackup(t, limits);
    return r.ok ? 'ok' : r.code;
  };
  const all = JSON.stringify(store);
  for (const [what, t] of [['nothing', ''], ['a picture', '\u0089PNG\r\n\u001a\n123'], ['other JSON', '{"hello":1}'],
    ['a list', '[1,2]'], ['a word', 'blockbound'], ['another mark', file.replace(B.MARK, 'world-backup-zzzz')]]) {
    ok(await code(t) === 'notours', `${what}: not one of ours`);
  }
  const head = (over) => JSON.stringify({ ...JSON.parse(file), ...over });
  ok(await code(head({ format: 2 })) === 'newer', 'a newer format');
  ok(await code(head({ version: '99.0.0' })) === 'newer', 'a newer game');
  ok(await code(head({ version: '1.9.0' })) === 'ok', 'an older game is fine');
  ok(await code(file, { ...B.LIMITS, file: 100 }) === 'big', 'too big a file');
  ok(await code(file, { ...B.LIMITS, unpacked: 1000 }) === 'big', 'unpacking stops at the limit');
  const bomb = head({ data: zlib.gzipSync(Buffer.alloc(80e6, 32)).toString('base64') });
  const t0 = Date.now();
  ok(bomb.length < B.LIMITS.file && await code(bomb) === 'big', `a zip bomb is stopped (${Date.now() - t0} ms)`);
  // Cut off far past the limit: only a reader that stops at the limit can say "big".
  const whole = zlib.gzipSync(Buffer.alloc(8e6, 32));
  const broken = head({ data: whole.subarray(0, whole.length - 20).toString('base64') });
  ok(await code(broken, { ...B.LIMITS, unpacked: 1e6 }) === 'big', 'it stops there without unpacking the rest');
  const DS = globalThis.DecompressionStream;
  globalThis.DecompressionStream = undefined;
  ok(await code(file) === 'unpack' && await code(plain) === 'ok', 'a browser that cannot unpack says so, and reads plain files');
  globalThis.DecompressionStream = DS;
  ok(Object.values(B.MESSAGES).length === new Set(Object.values(B.MESSAGES)).size, 'every message is different');

  let cut = 0;
  let places = 0;
  for (const t of [file, plain]) {
    const lens = [1, 2, 9, 12, 30, 60, 100, t.length - 2, t.length - 1];
    for (let i = 1; i <= 20; i++) lens.push(Math.floor(t.length * i / 21));
    for (const n of lens) {
      places++;
      if (await code(t.slice(0, n)) !== (n > 8 ? 'damaged' : 'notours')) cut++;
    }
  }
  ok(cut === 0, `cut short anywhere (${places} places, packed and plain): damaged, never taken`);

  for (const [name, t] of [['packed', file], ['plain', plain]]) {
    const good = (await open(t))[0];
    let wrong = 0;
    const step = Math.max(1, Math.floor(t.length / 150));
    let tried = 0;
    for (let i = 0; i < t.length; i += i < 200 ? 3 : step) {
      const flipped = t.slice(0, i) + String.fromCharCode(t.charCodeAt(i) ^ 1) + t.slice(i + 1);
      const r = await B.readBackup(flipped);
      tried++;
      // Refused, or (a changed date in the header) exactly the same world.
      if (r.ok && !r.worlds.every(w => !w.ok || (w.save === good.save && JSON.stringify(w.meta) === JSON.stringify(good.meta)))) wrong++;
    }
    ok(wrong === 0, `one byte changed (${name}, ${tried} places): never a different world`);
  }
  ok(JSON.stringify(store) === all, 'reading writes nothing');
});

await section('What is inside is checked', async () => {
  fresh();
  const a = makeWorld('Checked');
  const [entry] = await entriesOf([a]);
  const withSave = (change) => {
    const data = JSON.parse(entry.save);
    change(data);
    return resum({ ...copy(entry), save: JSON.stringify(data) });
  };
  const withMeta = (over) => resum({ ...copy(entry), meta: { ...entry.meta, ...over } });
  const refused = async (e) => {
    const r = await B.readBackup(forge([e]));
    return !r.ok || !r.worlds[0].ok;
  };
  ok(!await refused(entry), 'the untouched entry is taken');
  const bad = {
    'too few tiles': withSave(d => { d.world.rle[1] -= 1; }),
    'too many tiles': withSave(d => { d.world.rle.push(0, 5); }),
    'half a run': withSave(d => { d.world.rle.push(0); }),
    'a block nobody knows': withSave(d => { d.world.rle[0] = 9999; }),
    'a wall nobody knows': withSave(d => { d.world.walls = [77, 1024 * 128]; }),
    'a short surface': withSave(d => { d.world.surface.pop(); }),
    'a width that is no size': withSave(d => { d.world.w = 999; }),
    'another height': withSave(d => { d.world.h = 64; }),
    'chests as text': withSave(d => { d.world.meta.chests = 'x'; }),
    'a chest that is not a list': withSave(d => { d.world.meta.chests = { '1,1': 5 }; }),
    'an item nobody could have': withSave(d => { d.inv.bag[0] = { id: 9999, count: 1 }; }),
    'an item with markup': withSave(d => { d.inv.bag[0] = { id: '<img src=x>', count: 1 }; }),
    'animals as text': withSave(d => { d.ents.pets = 'x'; }),
    'no world': withSave(d => { d.world = null; }),
    'a number too big': resum({ ...copy(entry), save: entry.save.replace('"timeOfDay":0.4', '"timeOfDay":1e999') }),
    'save that is not JSON': resum({ ...copy(entry), save: 'nope' }),
    'an unknown difficulty': withMeta({ difficultyId: 'nightmare' }),
    'an unknown size': withMeta({ worldSizeId: 'huge' }),
    'a size that does not match the tiles': withMeta({ worldSizeId: 'standard', worldSize: 4096 }),
    'a seed that is not a number': withMeta({ seed: 'x' }),
    'a wrong checksum': { ...copy(entry), sum: '00000000' },
  };
  const got = [];
  for (const [what, e] of Object.entries(bad)) if (!await refused(e)) got.push(what);
  ok(got.length === 0, `${Object.keys(bad).length} kinds of damage refused ${got.join(', ')}`);
  ok(WS.WORLD_W === 1024, 'the width is put back');

  const items = creativeCatalog().filter(id => typeof id === 'string');
  ok(items.length > 20 && !await refused(withSave(d => {
    d.world.meta.chests = { '1,1': items.map(id => ({ id, count: 1 })).slice(0, 64), '2,1': items.slice(64).map(id => ({ id, count: 1 })) };
  })), `every item the game has is accepted (${items.length})`);
  ok(!await refused(withSave(d => {
    const ids = Object.keys(BLOCK_META).map(Number);
    d.world.rle = ids.flatMap(id => [id, 1]);
    for (let left = 1024 * 128 - ids.length; left > 0; left -= 65535) d.world.rle.push(0, Math.min(left, 65535));
  })), 'and every block');
  ok(!await refused(withSave(d => { delete d.world.surface; delete d.world.biome; delete d.world.meta; delete d.who; d.ents = null; d.inv = null; })),
    'an old save with less in it is accepted');

  const hostile = JSON.parse(entry.save);
  let text = JSON.stringify(hostile).replace('"meta":{', '"meta":{"__proto__":{"polluted":1},');
  text = text.replace('{"world":', '{"constructor":{"prototype":{"polluted":2}},"world":');
  const h = resum({ ...copy(entry), save: text, meta: { ...entry.meta, evil: 'x' } });
  h.meta = JSON.parse(JSON.stringify(h.meta).replace('{', '{"__proto__":{"polluted":3},'));
  const [w] = await open(forge([resum(h)]));
  ok(w.ok && !/__proto__|constructor|prototype/.test(w.save) && !({}).polluted, 'hostile keys are dropped');
  ok(!('evil' in w.meta) && !Object.keys(w.meta).includes('__proto__') && Object.getPrototypeOf(w.meta) === Object.prototype,
    'the list entry is built from known fields only');
  const [n] = await open(forge([withMeta({ name: '  <img src=x onerror=alert(1)>\u0000' + 'y'.repeat(90) })]));
  ok(n.meta.name.length <= 40 && !/[\u0000-\u001f]/.test(n.meta.name), 'a name is trimmed and cut (the screens show it as text)');

  const two = await B.readBackup(forge([entry, bad['too few tiles']]));
  ok(two.ok && two.worlds[0].ok && !two.worlds[1].ok && two.worlds[1].name === 'Checked', 'one bad world does not stop a good one');
});

await section('Many worlds in one file', async () => {
  fresh();
  const ids = [makeWorld('One'), makeWorld('Two', 'tour', 8), makeWorld('Three', 'tour', 9), makeWorld('Four', 'tour', 10)];
  store[keyOf(ids[2])] = '{half a sa';
  const made = await pack(ids);
  ok(made.ok && made.packed.join() === '0,1,3' && made.left.join() === 'Three', 'a world that cannot be read is left out and named');
  ok(store[keyOf(ids[2])] === '{half a sa', 'and left exactly as it was');
  const worlds = await open(made.text);
  const saves = [store[keyOf(ids[0])], store[keyOf(ids[1])], store[keyOf(ids[3])]];
  fresh();
  let writes = 0;
  failWrite = k => k.startsWith('blockbound-w-') && ++writes === 2;
  const got = worlds.map(w => B.bringIn(w));
  failWrite = null;
  ok(got[0].ok && !got[1].ok && got[2].ok && Save.library.worlds.length === 2, 'each stands alone');
  ok(store[keyOf(got[0].id)] === saves[0] && store[keyOf(got[2].id)] === saves[2], 'the ones that came in are exact');
  ok(B.fileName('My World', new Date(2026, 11, 23)) === `${GAME_NAME.toLowerCase()}-My-World-2026-12-23.txt`
    && B.fileName('../..\\<>:"|?*', new Date(2026, 0, 2)) === `${GAME_NAME.toLowerCase()}-World-2026-01-02.txt`, 'file names are safe');
  ok(!B.MARK.toLowerCase().includes(GAME_NAME.toLowerCase()), 'the mark does not carry the game’s name');
  const now = new Date(2026, 11, 23, 9).getTime();
  ok(B.backedUpWhen(undefined) === 'never' && B.backedUpWhen(now - 3600e3, now) === 'today'
    && B.backedUpWhen(new Date(2026, 11, 22, 23).getTime(), now) === 'yesterday'
    && B.backedUpWhen(new Date(2026, 11, 20, 23).getTime(), now) === '3 days ago', 'backed up: never, today, days ago');
});

await section('Characters', async () => {
  const look = { hair: 3 };
  /** A world where p1 ("Sam") played, then a second person ("Robin") did. */
  async function source() {
    fresh();
    C.renamePlayer(Save.library, 'p1', 'Sam');
    Save.saveLibrary();
    const id = makeWorld('Shared');
    const robin = C.addPlayer(Save.library, 'Robin', { name: 'Red', look });
    Save.saveLibrary();
    const d = JSON.parse(readWorldText(id));
    d.others = { p1: { player: d.player, inv: d.inv } };
    d.who = robin.id;
    d.player = { ...d.player, x: 40 };
    store[keyOf(id)] = JSON.stringify(d);
    C.addPlayer(Save.library, 'Stranger', { name: 'Look 1', look: null });
    Save.library.playerId = 'p1';
    const made = await pack([id]);
    return { made: made.text, robin: robin.id, id, save: readWorldText(id) };
  }
  const src = await source();
  const [w] = await open(src.made);
  ok(w.players.map(p => p.name).sort().join() === 'Robin,Sam', 'only people with a seat in the world are in the file');

  // Same device, after changes to the people.
  C.renamePlayer(Save.library, src.robin, 'Changed');
  Save.saveLibrary();
  let people = JSON.stringify(Save.library.players);
  let r = B.bringIn(w);
  ok(r.ok && JSON.stringify(Save.library.players) === people && r.added.length === 0 && readWorldText(r.id) === src.save,
    'same device: seats match by id and nobody is changed');

  // Another device with room.
  fresh();
  C.renamePlayer(Save.library, 'p1', 'Kit');
  r = B.bringIn(w);
  const names = Save.library.players.map(p => p.name).join();
  ok(r.ok && names === 'Kit,Robin' && r.added.join() === 'Robin' && Save.library.playerId === 'p1'
    && readWorldText(r.id) === src.save, 'another device: unknown people are added, others untouched');
  ok(Save.library.players[1].chars[0].look.hair === 3, 'with their looks');
  Save.loadWorldData(r.id);
  ok(Save.save.inv.bag[3].count === 7 && !Save.save.newHere, 'the person playing has their own bag');
  C.choosePlayer(Save.library, src.robin);
  Save.loadWorldData(r.id);
  ok(Save.save.player.x === 40, 'and so does the added one');

  // Another device with no room, and the person playing has no seat.
  fresh();
  for (let i = 0; i < 5; i++) C.addPlayer(Save.library, 'N' + i, { name: 'a', look: null });
  const mine = Save.library.playerId;
  r = B.bringIn(w);
  Save.loadWorldData(r.id);
  ok(r.ok && r.who === mine && !r.putAway.length && Save.save.player.x === 40 && !Save.save.newHere,
    'no room: the person playing takes the last player’s seat');
  ok(C.activePlayers(Save.library).length === 6 && JSON.parse(readWorldText(r.id)).others.p1, 'the limit holds and the other seat stays');

  // No room, but the person playing already has a seat: the other one is kept, put away.
  fresh();
  for (let i = 0; i < 5; i++) C.addPlayer(Save.library, 'N' + i, { name: 'a', look: null });
  Save.library.playerId = 'p1';
  r = B.bringIn(w);
  const put = C.playerById(Save.library, src.robin);
  ok(r.ok && !r.who && r.putAway.join() === 'Robin' && put && put.removed && C.activePlayers(Save.library).length === 6,
    'no room and a seat already: kept put away, nothing lost');
  C.removePlayer(Save.library, Save.library.players[5].id);
  ok(C.restorePlayer(Save.library, src.robin), 'and can be brought back');
  C.choosePlayer(Save.library, src.robin);
  Save.loadWorldData(r.id);
  ok(Save.save.player.x === 40, 'with their place');

  // Room for one, and two to add.
  const two = await source();
  const d2 = JSON.parse(two.save);
  d2.others.p_third = { player: { ...d2.player, x: 60 }, inv: d2.inv };
  const [e2] = JSON.parse(JSON.parse((await pack([two.id], { gzip: false })).text).data).worlds;
  const third = { id: 'p_third', name: 'Third', chars: [{ name: 'a', look: null }], chosen: 0 };
  const both = resum({ ...e2, players: [...e2.players, third], save: JSON.stringify(d2) });
  fresh();
  for (let i = 0; i < 4; i++) C.addPlayer(Save.library, 'N' + i, { name: 'a', look: null });
  Save.library.playerId = 'p1';
  r = B.bringIn((await open(forge([both])))[0]);
  ok(r.ok && r.added.length === 1 && r.putAway.length === 1 && C.activePlayers(Save.library).length === 6,
    'room for one: one is added, the other is kept put away');

  // No character info at all.
  const again = await source();
  const [e] = JSON.parse(JSON.parse((await pack([again.id], { gzip: false })).text).data).worlds;
  const bare = resum({ ...e, players: [] });
  fresh();
  const fresh2 = C.addPlayer(Save.library, 'New', { name: 'a', look: null });
  r = B.bringIn((await open(forge([bare])))[0]);
  Save.loadWorldData(r.id);
  ok(r.ok && r.who === fresh2.id && Save.save.player.x === 40, 'no character info: the bag goes to the person playing, not lost');
});

await section('A damaged device list is not made worse', async () => {
  fresh();
  const a = makeWorld('Keep');
  const [w] = await open((await pack([a])).text);
  const lib = store[LIB];
  Save.markBackedUp([a], 123);
  ok(JSON.parse(store[LIB]).worlds[0].backedUpAt === 123 && JSON.parse(lib).worlds[0].id === a, 'backing up only notes the date');
  ok(B.bringIn(w).ok && JSON.parse(store[LIB]).worlds[0].backedUpAt === 123, 'and it survives an import');
});

console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
