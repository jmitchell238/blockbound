/** Squeezed worlds: the text comes back exactly, damage is caught, and this release only reads them. */
import { load, ok, section, finish, disk, full, Save, GC, input, run } from './lib/arena.mjs';

const { squeeze, unsqueeze, isSqueezed } = await load('js/save/squeeze.js');
const Store = await load('js/save/worldStore.js');
const B = await load('js/save/backup.js');
const A = await load('js/systems/autosave.js');
const { bringNewThings } = await load('js/session/newThings.js');
const { ADDITIONS, missingAdditions } = await load('js/world/additions.js');
const { applyWorldSize } = await load('js/core/worldSize.js');

/** The same "random" numbers every run. */
let seed = 1;
const rand = (n) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor(seed / 4294967296 * n);
};
const throws = (fn) => { try { fn(); } catch (_) { return true; } return false; };
const trips = (text) => {
  const z = squeeze(text);
  return isSqueezed(z) && unsqueeze(z) === text;
};
const key = (id) => 'blockbound-w-' + id;

async function play(id) {
  const meta = Save.getWorldMeta(id);
  Save.loadWorldData(id);
  applyWorldSize(meta.worldSize);
  return GC.enterPlay(true, { worldSizeId: meta.worldSizeId, difficultyId: meta.difficultyId, input });
}

const meta = Save.createWorldEntry({ name: 'Old friend', worldSizeId: 'standard', difficultyId: 'normal' });
// A world from before squeezing: it has no `packed`, so it is written plain.
delete meta.packed;
let s = await GC.enterPlay(false, { worldSizeId: 'standard', difficultyId: 'normal', seed: 7, input });
run(s, 1);
A.saveSession(s);
const real = disk[key(meta.id)];

await section('Text goes in and comes out exactly the same', () => {
  ok(trips(''), 'empty text');
  ok(trips('a'), 'one letter');
  ok(trips('Zoë’s café 🌳🏠 – naïve façade 中文'), 'emoji and accents');
  ok(trips('﻿{"a":"starts with a byte order mark"}'), 'a byte order mark is kept');
  ok(trips('{"sign":"' + '🌳é'.repeat(5000) + '"}'), 'repeated emoji');
  let noise = '';
  for (let i = 0; i < 200000; i++) noise += String.fromCharCode(32 + rand(0xd000));
  ok(trips(noise), 'text that does not repeat');
  ok(trips('a'.repeat(1000000)), 'one very long run');
  ok(trips('x'.repeat(70000) + noise.slice(0, 70000) + 'x'.repeat(70000)), 'runs past the window');
  let short = true;
  for (let n = 0; n < 700; n++) short = short && trips('ab'.repeat(n).slice(0, n)) && trips(noise.slice(0, n));
  ok(short, 'every length up to 700');
  ok(real.length > 100000 && trips(real), `a real Standard world (${real.length} to ${squeeze(real).length})`);
  const z = squeeze(real);
  ok(z.length < real.length / 2, 'and it takes less than half the room');
  ok(![...z].some(c => c.charCodeAt(0) < 32 || (c.charCodeAt(0) >= 0xd800 && c.charCodeAt(0) <= 0xdfff)),
    'with no control characters or surrogates');
  ok(!isSqueezed(real), 'a plain save is not taken for a squeezed one');
});

await section('Cut short, changed or made-up text throws quickly', () => {
  const z = squeeze(real);
  const header = z.indexOf('.', z.indexOf('.', z.indexOf('.', 3) + 1) + 1) + 1;
  const started = Date.now();
  const cuts = [0, 1, 2, 3, 4, 8, header - 1, header, header + 1, z.length >> 2, z.length >> 1, z.length - 2, z.length - 1];
  ok(cuts.every(n => throws(() => unsqueeze(z.slice(0, n)))), 'cut at several lengths');
  ok(throws(() => unsqueeze(z + ' ')), 'something added at the end');
  let safe = 0;
  const TRIES = 250;
  for (let t = 0; t < TRIES; t++) {
    // The first changes are aimed at the header, which is short.
    const at = t < 50 ? rand(header) : rand(z.length);
    let code = t % 2 ? rand(65536) : 32 + rand(32768);
    if (code === z.charCodeAt(at)) code ^= 1;
    const bad = z.slice(0, at) + String.fromCharCode(code) + z.slice(at + 1);
    try {
      if (unsqueeze(bad) === real) safe++;
    } catch (_) { safe++; }
  }
  ok(safe === TRIES, `${TRIES} single changes: each threw or gave the exact text (${safe})`);
  const made = [
    'Z1.', 'Z1....', 'Z1.5.5.00000000.', 'Z1.99999999.3.00000000.  ', 'Z1.60000001.1.00000000. ',
    'Z1.5.99999999.00000000.abc', 'Z1.-1.1.00000000. ', 'Z1.01.2.00000000.    ', 'Z2.0.1.00000000.  ',
    '{"world":1}', '',
  ];
  ok(made.every(m => throws(() => unsqueeze(m))), 'made-up text');
  ok([null, undefined, 5, {}].every(m => throws(() => unsqueeze(m)) && !isSqueezed(m)), 'things that are not text');
  const ms = Date.now() - started;
  ok(ms < 5000, `all of it took ${ms} ms`);
});

await section('A squeezed world opens, plays, and is saved plain', async () => {
  Store.writeWorldText(meta.id, real, { squeezed: true });
  ok(isSqueezed(disk[key(meta.id)]), 'stored squeezed');
  ok(Store.readWorldText(meta.id) === real && Store.readRawWorld(meta.id) === disk[key(meta.id)], 'read back plain, or as stored');
  s = await play(meta.id);
  ok(!Save.save.loadError && Save.save.world && s.world.w === meta.worldSize, 'opens the usual way');
  run(s, 2);
  const now = Save.sessionSaveText(s.world, s.player, s.inv, s.timeOfDay, s.ents);
  ok(A.saveSession(s), 'saves');
  ok(disk[key(meta.id)] === now && now.startsWith('{'), 'as plain text');
  ok(!(key(meta.id) + '.corrupt' in disk), 'nothing was set aside');
});

await section('A world made before this stays in the old form', async () => {
  disk[key(meta.id)] = real;
  s = await play(meta.id);
  ok(disk[key(meta.id)] === real, 'opening it changes nothing');
  run(s, 13);
  A.saveSession(s);
  const now = Save.sessionSaveText(s.world, s.player, s.inv, s.timeOfDay, s.ents);
  ok(disk[key(meta.id)] === now && now.startsWith('{"world":'), 'byte for byte the old form after playing and saving');
});

await section('A backup holds the same plain text either way', async () => {
  const file = () => B.packBackup([{ id: meta.id, ...Save.worldForBackup(meta.id) }], Save.library.players, { gzip: false, now: 1 });
  const plain = disk[key(meta.id)];
  const a = await file();
  Store.writeWorldText(meta.id, plain, { squeezed: true });
  ok(Save.worldForBackup(meta.id).save === plain, 'the plain text is what is backed up');
  const b = await file();
  ok(a.ok && b.ok && a.text === b.text, 'the file is the same');
});

await section('A damaged squeezed world is set aside and harms nothing else', async () => {
  const other = Save.createWorldEntry({ name: 'Healthy', worldSizeId: 'tour', difficultyId: 'normal' });
  s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 3, input });
  A.saveSession(s);
  const bad = squeeze(real).slice(0, 5000);
  disk[key(meta.id)] = bad;
  ok(throws(() => Store.readWorldText(meta.id)), 'reading it throws');
  ok(Save.listWorlds().length === 2, 'the world list is fine');
  const made = await B.packBackup([meta.id, other.id].map(id => ({ id, ...Save.worldForBackup(id) })), Save.library.players);
  ok(made.ok && made.packed.length === 1 && made.left[0] === 'Old friend', 'a backup takes the others and names it');
  Save.selectWorld(meta.id);
  const before = { ...s.world, meta: { ...s.world.meta, added: {} } };
  ok(missingAdditions(before.meta, ADDITIONS).length && await bringNewThings(before, ADDITIONS) === before,
    'looking for new things leaves the world as it was');
  ok(disk[key(meta.id)] === bad, 'none of that wrote over it');
  ok(Save.loadWorldData(meta.id) === false && Save.save.loadError === true, 'opening it says it could not be read');
  ok(disk[key(meta.id) + '.corrupt'] === bad, 'and the stored text is kept aside');
  disk[key(meta.id)] = bad.slice(0, 100);
  Save.loadWorldData(meta.id);
  ok(disk[key(meta.id) + '.corrupt'] === bad && disk[key(meta.id) + '.corrupt2'] === bad.slice(0, 100),
    'later damage is kept beside it, not over it');
  ok(Save.save.mustNotOpen === false, 'with a copy kept, a fresh world may start');
  Save.loadWorldData(meta.id);
  ok(!(key(meta.id) + '.corrupt3' in disk), 'the same text is kept once only');
  disk[key(meta.id)] = '{"world":';
  full.saves = true;
  ok(!Save.loadWorldData(meta.id) && Save.save.mustNotOpen === true, 'with no room for a copy, it must not be opened');
  full.saves = false;
  ok(disk[key(meta.id)] === '{"world":', 'and it is left as it is');
  disk[key(meta.id) + '.corrupt3'] = 'x';
  Save.loadWorldData(meta.id);
  ok(Save.save.mustNotOpen === true, 'nor when every place for a copy is taken');
  Save.loadWorldData(other.id);
  ok(Save.save.mustNotOpen === false && !!Save.save.world, 'other worlds open as ever');
});

await section('Writing', () => {
  Store.writeWorldText('t', real);
  ok(disk[key('t')] === real, 'plain unless asked');
  const lone = '{"a":"' + String.fromCharCode(0xd800) + '"}';
  Store.writeWorldText('t', lone, { squeezed: true });
  ok(disk[key('t')] === lone, 'text that would not come back the same is written plain');
  full.saves = true;
  ok(throws(() => Store.writeWorldText('t', real, { squeezed: true })) && disk[key('t')] === lone,
    'storage full throws and keeps what was there');
  full.saves = false;
  Store.removeWorldText('t');
  ok(Store.readWorldText('t') === null && Store.readRawWorld('t') === null, 'removed');
});

finish('squeeze');
