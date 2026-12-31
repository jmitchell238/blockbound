/**
 * Players, their saved looks, and their own things in each world.
 * Rules only: item totals are counted exactly.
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

globalThis.window = globalThis;
globalThis.Path2D ||= class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || (() => {}) }); } };
const store = {};
globalThis.localStorage = {
  getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
};
const wipe = () => { for (const k of Object.keys(store)) delete store[k]; };

const C = await load('js/save/characters.js');
const L = await load('js/interact/look.js');
const Save = await load('js/save/save.js');
const GC = await load('js/session/GameController.js');
const A = await load('js/systems/autosave.js');
const I = await load('js/inventory/inventory.js');
const { makeInput } = await load('js/input/input.js');
const { applyWorldSize } = await load('js/core/worldSize.js');
const { LIBRARY_KEY, SAVE_KEY, worldDataKey } = await load('js/core/constants.js');
const { applyStarterKit } = await load('js/core/difficulty.js');

/** Exact totals of everything a person holds or wears. */
const tally = (inv) => {
  const t = {};
  for (const list of [inv && inv.hotbar, inv && inv.bag, inv && inv.worn]) {
    for (const s of list || []) if (s) t[s.id] = (t[s.id] || 0) + s.count;
  }
  return JSON.stringify(Object.keys(t).sort().map(k => [k, t[k]]));
};
const kit = () => { const v = I.makeInventory(); applyStarterKit(v, 'normal'); return tally(v); };
const { readWorldText } = await load('js/save/worldStore.js');
const disk = (id) => JSON.parse(readWorldText(id));
const library = () => JSON.parse(store[LIBRARY_KEY]);
/** What player `pid` has on disk in world `id`. */
const record = (id, pid) => {
  const p = disk(id);
  return (p.who || C.FIRST) === pid ? { player: p.player, inv: p.inv } : (p.others || {})[pid] || null;
};

const input = makeInput();
let s = null;
/** Into a world as whoever is chosen, the way the menus do it. */
async function play(id) {
  GC.enterMenu();
  const meta = Save.getWorldMeta(id);
  applyWorldSize(meta.worldSize);
  if (meta.hasData) Save.loadWorldData(id); else Save.selectWorld(id);
  s = await GC.enterPlay(meta.hasData, {
    worldSizeId: meta.worldSizeId, difficultyId: meta.difficultyId, seed: meta.seed, input,
  });
  return s;
}
function leave() { GC.enterMenu(); s = null; }
async function newWorld(name, seed) {
  GC.enterMenu();
  const meta = Save.createWorldEntry({ name, seedInput: seed, worldSizeId: 'tour', difficultyId: 'normal' });
  s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: meta.seed, input });
  return meta.id;
}
const give = (id, n) => I.addItem(s.inv, id, n);
const lib = () => Save.library;
const become = (pid) => { GC.enterMenu(); C.choosePlayer(lib(), pid); Save.saveLibrary(); };

await section('Names and limits', () => {
  ok(C.cleanName('  Sam \n the   Great and more ', 'x') === 'Sam the Great', 'trimmed to 14, spaces tidied');
  ok(C.cleanName('', 'Player 2') === 'Player 2' && C.cleanName(null, 'Player 2') === 'Player 2', 'an empty name gets the default');
  ok([...C.cleanName('🙂'.repeat(30), 'x')].length === C.NAME_MAX, 'an emoji is never cut in half');
  const l = {};
  C.ensurePlayers(l);
  while (C.addPlayer(l, '', { look: L.GIRL })) { /* until full */ }
  ok(C.activePlayers(l).length === C.MAX_PLAYERS && C.MAX_PLAYERS === 6, 'six players at most');
  const p = C.currentPlayer(l);
  ok(p.chars.length === 3 && p.chars[0].name === 'Look 1' && !p.chars[1], 'a new player has one saved look of three');
  ok(!C.clearSlot(p, 0), 'the last look cannot be cleared');
  C.setChar(p, 2, { name: '', look: null });
  ok(p.chars[2].name === 'Look 3' && C.chooseSlot(p, 2) && !C.chooseSlot(p, 1), 'an empty slot cannot be worn');
  ok(C.clearSlot(p, 2) && p.chosen === 0, 'clearing the worn one wears another');
  for (const other of C.activePlayers(l).slice(1)) C.removePlayer(l, other.id);
  ok(!C.removePlayer(l, l.playerId) && C.activePlayers(l).length === 1, 'the last player cannot be removed');
  ok(C.removedPlayers(l).length === 5 && C.restorePlayer(l, C.removedPlayers(l)[0].id), 'removed players can be brought back');
});

await section('Damaged data never throws and never drops anyone', () => {
  for (const players of [undefined, null, 5, 'x', {}, [null, 7, { id: 3 }], [{ id: 'p_a', chars: 'no', chosen: 9 }]]) {
    const l = { players, playerId: 'gone' };
    C.ensurePlayers(l);
    ok(C.currentPlayer(l) && C.chosenChar(C.currentPlayer(l)), 'sound library from ' + JSON.stringify(players));
  }
  const rec = (n) => ({ player: { x: n }, inv: { n } });
  let seat = C.takeSeat({ ...rec(1), others: { p_b: rec(2), p_c: null, p_d: 'x' } }, C.FIRST);
  ok(seat.mine.inv.n === 1 && seat.others.p_b.inv.n === 2 && Object.keys(seat.others).length === 1, 'no owner named: the first player');
  seat = C.takeSeat({ ...rec(1), who: 'nobody', others: { p_b: rec(2) } }, C.FIRST, [C.FIRST, 'p_b']);
  ok(seat.mine.inv.n === 1, 'an unknown owner is the first player');
  seat = C.takeSeat({ ...rec(1), who: 'nobody', others: { [C.FIRST]: rec(3) } }, C.FIRST, [C.FIRST]);
  ok(seat.mine.inv.n === 3 && seat.others.nobody.inv.n === 1, 'but never over the first player\'s own things');
  seat = C.takeSeat({ ...rec(1), who: 'p_b', others: { p_b: rec(2) } }, 'p_c');
  ok(!seat.mine && Object.values(seat.others).map(r => r.inv.n).sort().join() === '1,2', 'two records under one name are both kept');
  for (const bad of [null, 7, [], { others: [1] }, { player: null, inv: null }]) {
    ok(C.takeSeat(bad, C.FIRST).mine === null, 'nothing to take from ' + JSON.stringify(bad));
  }
});

await section('Look records', () => {
  ok(L.cleanLook(L.BOY) === null, 'Boy is the plain hero: nothing saved');
  ok(L.cleanLook(L.GIRL).face === 1 && L.STYLE_NAMES.length >= 8 && L.SWATCHES.skin.length >= 6, 'Girl, hair styles and skin tones');
  let bad = 0;
  for (const [key, n] of Object.entries(L.CHOICES)) {
    for (let v = 1; v < n; v++) if (L.cleanLook({ [key]: v })[key] !== v) bad++;
    if (L.cleanLook({ [key]: n }) || L.cleanLook({ [key]: -1 }) || L.cleanLook({ [key]: 'x' })) bad++;
  }
  ok(!bad, 'every choice is kept and nothing else');
  let seed = 3;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  let same = true;
  for (let i = 0; i < 200; i++) {
    const look = L.surpriseLook(i % 2, rnd);
    if (JSON.stringify(L.cleanLook(look)) !== JSON.stringify(look)) same = false;
  }
  ok(same, 'every surprise is a sound record');
});

await section('Saves from before there were players', async () => {
  wipe();
  Save.loadSave();
  ok(C.activePlayers(lib()).length === 1 && C.currentPlayer(lib()).name === 'Player 1'
    && C.chosenChar(C.currentPlayer(lib())).look === null, 'nothing saved: Player 1, the hero as he is');

  const old = (look, n) => ({
    world: null, ents: null, timeOfDay: 0.3,
    player: { x: 1, y: 2, ...(look ? { look } : {}) },
    inv: { hotbar: [{ id: 'apple', count: n }], bag: [], selected: 0, tool: 'hand' },
  });
  wipe();
  const worlds = [['a', 10, { shirt: 1 }], ['b', 30, null], ['c', 20, { shirt: 2, hat: 1 }]];
  store[LIBRARY_KEY] = JSON.stringify({ worlds: worlds.map(([id, lastPlayed]) => ({ id, lastPlayed, name: id, hasData: true })) });
  for (const [id, , look] of worlds) store[worldDataKey(id)] = JSON.stringify(old(look, 5));
  Save.loadSave();
  const p = C.currentPlayer(lib());
  ok(p.id === C.FIRST && p.chars[0].look.shirt === 2 && p.chars[0].look.hat === 1,
    'the look of the most recently played world that has one');
  ok(worlds.every(([id]) => store[worldDataKey(id)] === JSON.stringify(old(worlds.find(w => w[0] === id)[2], 5))),
    'no world is rewritten by the update');
  ok(worlds.every(([id]) => { Save.loadWorldData(id); return Save.save.inv.hotbar[0].count === 5 && !Save.save.newHere; }),
    'every world\'s things belong to Player 1');

  wipe();
  store[SAVE_KEY] = JSON.stringify({ hasWorld: true, world: { seed: 4 }, player: { x: 3, y: 4 }, inv: old(null, 9).inv });
  Save.loadSave();
  Save.loadWorldData(lib().worlds[0].id);
  ok(Save.save.inv.hotbar[0].count === 9 && Save.save.player.x === 3, 'the single-save format still arrives whole');
});

await section('Each player has their own things and place in each world', async () => {
  wipe();
  Save.loadSave();
  const one = await newWorld('One', 'alpha');
  give('gold_ingot', 7);
  s.inv.worn[0] = { id: 'iron_helmet', count: 1, durability: 90 };
  Object.assign(s.player, { hp: 61, hunger: 42, energy: 33, maxHp: 120, spawnX: s.player.x + 2, spawnY: s.player.y });
  s.player.x += 6;
  leave();
  const a = record(one, C.FIRST);
  const two = await newWorld('Two', 'beta');
  ok(tally(s.inv) === kit(), 'a new world starts with the usual kit: nothing crosses worlds');
  give('gem', 3);
  leave();
  const a2 = record(two, C.FIRST);

  const kid = C.addPlayer(lib(), 'Robin', { look: L.GIRL });
  Save.saveLibrary();
  await play(one);
  ok(tally(s.inv) === kit() && s.player.hp === 100 && s.player.hunger === 100 && s.player.spawnX === null,
    'someone new to a world starts with the kit, full and with no bed');
  ok(Math.abs(s.player.x - a.player.x) > 3 && s.player.look.face === 1, 'at the world\'s start, in their own look');
  give('gem', 11);
  s.player.hp = 77;
  s.player.x += 2;
  leave();
  const b = record(one, kid.id);
  ok(disk(one).who === kid.id && tally(disk(one).inv) === tally(b.inv), 'player and inv are whoever played last');
  ok(JSON.stringify(record(one, C.FIRST)) === JSON.stringify(a), 'the first player\'s record is untouched');
  ok(Save.getWorldMeta(one).lastBy === kid.id, 'the world card can say who played last');

  for (let round = 0; round < 3; round++) {
    become(C.FIRST);
    await play(one);
    const p = s.player;
    ok(tally(s.inv) === tally(a.inv) && p.hp === 61 && p.maxHp === 120 && p.x === a.player.x && p.spawnX === a.player.spawnX,
      `round ${round}: the first player is as they left`);
    ok(Math.abs(p.hunger - 42) < 1 && s.inv.worn[0].durability === 90, 'hunger and worn things too');
    leave();
    await play(two);
    ok(tally(s.inv) === tally(a2.inv), 'their second world too');
    leave();
    become(kid.id);
    await play(one);
    ok(tally(s.inv) === tally(b.inv) && s.player.hp === 77 && s.player.x === b.player.x, 'and the other player');
    leave();
  }

  // Removing and bringing back keeps their things.
  C.removePlayer(lib(), kid.id);
  Save.saveLibrary();
  await play(one);
  give('apple', 1);
  leave();
  ok(tally(record(one, kid.id).inv) === tally(b.inv), 'a removed player\'s things stay in the world');
  C.restorePlayer(lib(), kid.id);
  become(kid.id);
  await play(one);
  ok(tally(s.inv) === tally(b.inv), 'and are theirs again when brought back');
  leave();
});

await section('Changing looks changes nothing but the look', async () => {
  const id = lib().worlds[0].id;
  await play(id);
  give('gem', 4);
  A.saveSession(s);
  const before = disk(id);
  const me = C.currentPlayer(lib());
  C.setChar(me, 1, { name: 'Sunday', look: { style: 6, hair: 3 } });
  C.chooseSlot(me, 1);
  s.player.look = C.chosenLook(lib());
  A.saveSession(s);
  const after = disk(id);
  ok(after.player.look.style === 6, 'the new look is worn at once');
  const bare = (p) => JSON.stringify([{ ...p.player, look: 0 }, p.inv, p.who, p.others]);
  ok(bare(before) === bare(after), 'bag, place, hearts and everyone else are the same');
  leave();
  for (const w of lib().worlds) {
    await play(w.id);
    ok(s.player.look && s.player.look.style === 6, 'the same look in ' + w.name);
    leave();
  }
});

await section('Leaving abruptly', async () => {
  const id = lib().worlds.find(w => w.name === 'Two').id;
  const [first, kid] = C.activePlayers(lib());
  become(kid.id);
  const mine = record(id, first.id);
  await play(id);
  const doc = Object.assign(new EventTarget(), { visibilityState: 'hidden' });
  A.saveOnLeave(doc, new EventTarget(), () => GC.getSession());
  give('gold_ingot', 2);
  const held = tally(s.inv);
  doc.dispatchEvent(new Event('visibilitychange'));
  ok(tally(record(id, kid.id).inv) === held, 'the player in the world is saved');
  ok(JSON.stringify(record(id, first.id)) === JSON.stringify(mine), 'and nobody else is touched');
  // The page dies here: no menu, no second save.
  Save.loadSave();
  ok(lib().playerId === kid.id, 'the same player is still chosen after a reload');
  Save.loadWorldData(id);
  ok(tally(Save.save.inv) === held, 'with everything they had');
  s = null;
});

await section('A donkey stays with its rider', async () => {
  const id = lib().worlds.find(w => w.name === 'Two').id;
  const [first, kid] = C.activePlayers(lib());
  become(first.id);
  await play(id);
  s.ents.animals = [{ kind: 'donkey', x: s.player.x, y: s.player.y, homeX: s.player.x, ridden: true, tame: true }];
  s.player.ride = s.ents.animals[0];
  leave();
  become(kid.id);
  await play(id);
  ok(!s.player.ride, 'the next player does not arrive on it');
  leave();
});

await section('Room on the device', () => {
  const full = I.makeInventory();
  for (const arr of [full.hotbar, full.bag]) arr.fill({ id: 'wooden_something', count: 99, durability: 1234, fav: true });
  const rec = { player: { x: 1234.5678, y: 123.4567, hp: 100, energy: 100, hunger: 100, spawnX: 1234.5, spawnY: 99 }, inv: I.serializeInv(full) };
  const bytes = JSON.stringify(rec).length;
  ok(bytes < 4000, `a player with a full bag adds ${bytes} characters to a world`);
});

/** Looks as earlier versions saved them: one extra, numbered colors. */
const OLD_SAVES = [
  { extra: 1 }, { extra: 2, accent: 3 }, { face: 1, style: 4, top: 4, shirt: 5, boots: 6, extra: 1 },
  { style: 5, top: 9, bottom: 4, hat: 5, extra: 10, hair: 20 }, { face: 1, style: 0, extra: 11, hideArmour: true },
];

await section('Old looks load with everything still on', () => {
  for (const old of OLD_SAVES) {
    const got = L.cleanLook(old);
    const kept = Object.entries(old).every(([k, v]) => (k === 'extra' ? got[L.PLACE_OF[v]] === v : (got[k] || 0) === v));
    ok(kept && got.extra === undefined, 'kept: ' + JSON.stringify(old));
    ok(JSON.stringify(L.cleanLook(got)) === JSON.stringify(got), 'and loads the same a second time');
  }
});

await section('Several extras, one in each place', () => {
  const look = L.cleanLook({ face: 1, xface: 2, xhair: 1, xneck: 8, xback: 10, chair: 3, cface: '#112233' });
  ok(look.xface === 2 && look.xhair === 1 && look.xneck === 8 && look.xback === 10, 'glasses and a bow and more at once');
  ok(look.chair === 3 && look.cface === '#112233', 'each with its own color');
  ok(L.cleanLook({ xface: 1 }) === null && L.cleanLook({ xhair: 2 }) === null, 'nothing is worn in the wrong place');
  ok(L.EXTRA_NAMES.every((_, v) => !v || L.PLACES.some(p => p.key === L.PLACE_OF[v])), 'every extra has a place');
});

await section('Any color', () => {
  const c = L.cleanLook({ hair: '#A0B1C2', shirt: '#000000', hatColour: '#ffffff', eyes: '#123456' });
  ok(c.hair === '#a0b1c2' && c.shirt === '#000000' && c.hatColour === '#ffffff' && c.eyes === '#123456', 'saved as #rrggbb');
  for (const bad of ['#fff', 'red', '#12345g', '#1234567', 'url(x)', {}, null]) {
    ok(L.cleanLook({ hair: bad }) === null, 'refused ' + JSON.stringify(bad));
  }
  ok(L.cleanLook({ skin: '#00ff00' }) === null, 'skin keeps its boxes');
  ok(L.cleanLook({ hair: L.SWATCHES.hair[3] }).hair === 3 && L.cleanLook({ hair: L.SWATCHES.hair[0] }) === null,
    'a box color is saved as its box');
  ok(L.colorOf({ hair: '#a0b1c2' }, 'hair') === '#a0b1c2' && L.colorOf({ hair: 2 }, 'hair') === L.SWATCHES.hair[2]
    && L.colorOf(null, 'hair') === L.SWATCHES.hair[0], 'and read back either way');
  for (const hex of ['#000000', '#ffffff', '#808080', '#3a7fc0', '#f5127f']) {
    ok(L.hsvToHex(L.hexToHsv(hex)) === hex, 'the picker holds ' + hex);
  }
});

/** Things only one of the two is ever offered. */
const GIRLS_ONLY = {
  style: ['Long curls', 'Long', 'Ponytail', 'Braids', 'Bun', 'Bob', 'Pigtails', 'Side braid', 'Half up', 'Space buns', 'Short curls'],
  top: ['Dress', 'Party dress', 'Sundress', 'Dot dress', 'Flower dress', 'Princess', 'Pinafore', 'Cozy dress', 'Puff blouse',
    'Frill blouse', 'Heart tee'],
  bottom: ['Skirt', 'Pleated skirt', 'Tutu', 'Long skirt', 'Leggings', 'Skirt & leggings'],
  shoe: ['Flats'],
  hat: ['Sun hat', 'Flower crown'],
  extra: ['Bow', 'Flower', 'Headband', 'Hair clips', 'Tiara', 'Cat ears', 'Necklace', 'Wings'],
};
const BOYS_ONLY = { style: ['Messy', 'Neat', 'Curly', 'Buzz', 'Spiky', 'Side sweep', 'Shaggy', 'Mohawk', 'Afro'], extra: ['Tie', 'Bow tie'] };
const NAMES = { style: L.STYLE_NAMES, top: L.TOP_NAMES, bottom: L.BOTTOM_NAMES, shoe: L.SHOE_NAMES, hat: L.HAT_NAMES, extra: L.EXTRA_NAMES };
/** Everything a look has on, as [kind, name]. */
const wearing = (look) => [
  ...['style', 'top', 'bottom', 'shoe', 'hat'].map(k => [k, NAMES[k][(look && look[k]) || 0]]),
  ...L.PLACES.filter(p => look && look[p.key]).map(p => ['extra', L.EXTRA_NAMES[look[p.key]]]),
];
const fits = (look, face) => wearing(look).every(([k, n]) => !((face ? BOYS_ONLY : GIRLS_ONLY)[k] || []).includes(n));

await section('Boys and girls are offered their own things', () => {
  ok(BOYS_ONLY.style.length >= 9 && GIRLS_ONLY.style.length >= 10, 'at least five new hair styles each');
  for (const face of [0, 1]) {
    const no = face ? BOYS_ONLY : GIRLS_ONLY;
    const offered = Object.keys(NAMES).flatMap(k => L.offered(k, face).map(v => [k, NAMES[k][v]]));
    ok(offered.length > 25 && offered.every(([k, n]) => n && !(no[k] || []).includes(n)), (face ? 'girl' : 'boy') + ' lists');
  }
  for (const [k, names] of Object.entries(NAMES)) {
    const all = new Set([...L.offered(k, 0), ...L.offered(k, 1)]);
    ok(names.every((_, v) => (k === 'extra' && !v) || all.has(v)), 'every ' + k + ' is offered to somebody');
  }
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const wrong = [];
  let several = 0;
  for (let i = 0; i < 600; i++) {
    const look = L.surpriseLook(i % 2, rnd);
    if (!fits(look, i % 2) || !!(look && look.face) !== !!(i % 2)) wrong.push(look);
    if (L.PLACES.filter(p => look[p.key]).length > 1) several++;
  }
  ok(!wrong.length, '600 surprises obey the lists ' + JSON.stringify(wrong[0] || ''));
  ok(several > 30, 'some surprises wear several extras');
});

await section('Switching Boy and Girl and back', () => {
  const memo = {};
  const boy = L.cleanLook({ style: 2, shirt: 3, top: 2, xface: 2, hat: 1 });
  const girl = L.switchFace(boy, 1, memo);
  ok(girl.face === 1 && fits(girl, 1) && girl.shirt === 3 && girl.top === 2 && girl.xface === 2 && girl.hat === 1,
    'only what is not on her list changes');
  const more = L.cleanLook({ ...girl, style: 6, top: 9, xhair: 1 });
  const back = L.switchFace(more, 0, memo);
  ok(fits(back, 0) && back.style === 2 && back.top === 2 && !back.xhair, 'and his own comes back');
  const again = L.switchFace(back, 1, memo);
  ok(again.style === 6 && again.top === 9 && again.xhair === 1, 'and hers');
  ok(JSON.stringify(L.switchFace(null, 1, {})) === JSON.stringify(L.cleanLook(L.GIRL)), 'the plain hero turns into the plain girl');
  const bare = {};
  ok(L.switchFace(L.switchFace(boy, 1, bare), 0, bare).style === 2, 'there and straight back');
});

/** What each list began with: a saved number must go on meaning the same thing. */
const PREFIX = {
  STYLE_NAMES: ['Messy', 'Neat', 'Curly', 'Long curls', 'Long', 'Ponytail', 'Braids', 'Bun', 'Buzz'],
  TOP_NAMES: ['Shirt', 'T-shirt', 'Hoodie', 'Stripes', 'Dress', 'Party dress', 'Sundress', 'Dot dress', 'Flower dress',
    'Princess', 'Pinafore', 'Cozy dress', 'Cardigan', 'Puff blouse', 'Frill blouse', 'Heart tee', 'Star tee', 'Sweater',
    'Denim jacket'],
  BOTTOM_NAMES: ['Trousers', 'Shorts', 'Skirt', 'Pleated skirt', 'Tutu', 'Long skirt', 'Leggings', 'Overalls',
    'Skirt & leggings'],
  SHOE_NAMES: ['Boots', 'Flats', 'Sneakers', 'Sandals', 'Rain boots'],
  HATS: ['none', 'cap', 'straw', 'beanie', 'crown', 'sun', 'beret', 'wreath'],
  EXTRA_NAMES: ['Nothing', 'Bow', 'Glasses', 'Flower', 'Headband', 'Hair clips', 'Tiara', 'Cat ears', 'Necklace', 'Scarf',
    'Wings', 'Backpack'],
};
const HAIR_PREFIX = ['#80462a', '#2f2a30', '#e0b04a', '#c8561f', '#4a2c1c', '#9a9aa2', '#d9669a', '#3f74c0',
  '#b5773c', '#a88f58', '#f7e29c', '#ee9a5c', '#8e2b20', '#eef0f4', '#f5127f', '#ffb3cf', '#8434c4', '#bda2ee',
  '#7fd0f5', '#14a39a', '#55b83a'];

await section('Old saved numbers keep their meaning, and every choice has a name', async () => {
  const { heroGear } = await load('js/render/hero/gear.js');
  const starts = (list, want) => want.every((v, i) => list[i] === v);
  for (const [name, want] of Object.entries(PREFIX)) ok(starts(L[name], want), `${name} begins as before`);
  ok(starts(L.SWATCHES.hair, HAIR_PREFIX), 'hair colors begin as before');
  ok(L.HAT_NAMES.length === L.HATS.length && L.HAT_NAMES.every(Boolean), 'every hat has a name');
  ok([...L.SWATCH_ORDER.hair].sort((a, b) => a - b).join() === L.SWATCHES.hair.map((_, i) => i).join(),
    'every hair color is shown once');
  ok([...L.TOPS, ...L.DRESSES].sort((a, b) => a - b).join() === L.TOP_NAMES.map((_, i) => i).join(),
    'every top is either a top or a dress');
  ok(L.cleanLook({ shoe: 0 }) === null && heroGear({ shoe: 2 }, null).shoe === 2, 'no shoe choice is today\'s boots');
  ok(L.DRESSES.every(top => heroGear({ top, bottom: 7 }, null).skirt && !heroGear({ top, bottom: 7 }, null).overalls),
    'every dress has its skirt and hides the bottoms');
  ok(L.SKIRTS.every(bottom => heroGear({ bottom }, null).skirt) && !heroGear({ bottom: 6 }, null).skirt
    && heroGear({ bottom: 6 }, null).tights && heroGear({ bottom: 7 }, null).overalls, 'skirts, leggings and overalls');
  ok(heroGear({ shoe: 2 }, [null, null, null, { id: 'iron_boots', count: 1, durability: 50 }]).shoe === 0,
    'armored boots go on in place of any shoes');
});

await section('Villagers keep their clothes', async () => {
  const { ROBE } = await load('js/render/hero/outfit.js');
  const F = await load('js/render/folkDraw.js');
  const { EAST_LOOKS } = await load('js/content/eastFolk.js');
  const { VILLAGERS } = await load('js/content/villagers.js');
  ok(typeof ROBE !== 'number' && EAST_LOOKS.every((_, i) => {
    const g = F.eastGear('farmer', i);
    return g.top === ROBE && g.skirt === 'dress' && !g.tights && !g.shoe && !g.sleeve;
  }), 'the robe is not one of the numbered tops');
  ok(VILLAGERS.every(v => {
    const g = F.villagerGear(v.kind);
    return g.top === 0 && !g.skirt && !g.shoe;
  }), 'the others are in shirts as before');
});

await section('Every choice draws in every pose with every armor', async () => {
  const { drawHero } = await load('js/render/hero/draw.js');
  const { heroGear } = await load('js/render/hero/gear.js');
  const ctx = new Proxy({ globalAlpha: 1 }, {
    get: (t, k) => k in t ? t[k] : k === 'getTransform' ? () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) : () => {},
    set: (t, k, v) => { t[k] = v; return true; },
  });
  const piece = (id) => ({ id, count: 1, durability: 50 });
  const armor = [null, ...['copper', 'iron', 'gold'].map(m => ['helmet', 'chestplate', 'leggings', 'boots'].map(p => piece(m + '_' + p))),
    [piece('glow_helmet'), null, null, piece('cloud_boots')]];
  const poses = [{}, { vx: 4 }, { vx: 8 }, { onGround: false, vy: -9 }, { onGround: false, vy: 14 }, { climbing: true, onGround: false },
    { swimming: 2, onGround: false, vx: 3 }, { swimming: 1, onGround: false }, { attackT: 0.1 }, { ride: { anim: 1, moving: true } },
    { inBoat: true }, { crouching: true }, { invuln: 0.5 }, { flying: true, onGround: false, vx: 6 }, { facing: -1 }];
  const looks = [L.BOY, L.GIRL];
  for (const top of L.DRESSES) looks.push({ ...L.GIRL, top, xback: 11, hat: 7, shoe: 4 });
  for (const [key, n] of Object.entries(L.CHOICES)) for (let v = 1; v < n; v++) looks.push({ ...L.GIRL, [key]: v }, { [key]: v });
  for (const p of L.PLACES) for (const v of p.items) for (const hat of [0, 1, 4]) looks.push({ ...L.GIRL, [p.key]: v, hat });
  looks.push({ hair: '#000000', shirt: '#ffffff', xface: 13, xhair: 14, xneck: 16, xback: 18, xwrist: 19, cback: '#123456' });
  let drawn = 0;
  const broke = [];
  for (const look of looks) {
    for (const worn of armor) {
      const gear = heroGear(look, worn);
      for (const pose of poses) {
        const p = { x: 0, y: 0, vx: 0, vy: 0, w: 0.6, h: 1.55, facing: 1, onGround: true, ...pose };
        try {
          drawHero(ctx, p, { x: 0, y: 0, h: 60, gear, aim: pose.vx ? null : -1.3 });
          drawn++;
        } catch (e) { broke.push(JSON.stringify([look, pose]) + ' ' + e.message); }
      }
    }
  }
  ok(!broke.length && drawn > 5000, `${drawn} drawings` + (broke.length ? ': ' + broke[0] : ''));
  ok(heroGear({ style: 1 }, null).bare === false && heroGear({ bottom: 2 }, armor[1]).bare === false
    && heroGear({ bottom: 2 }, armor[1]).skirt === 'skirt', 'leg armor covers bare legs and the skirt stays on top');
});

await section('What the new things cost to draw, and names that fit a tile', async () => {
  const { paintHero } = await load('js/render/hero/draw.js');
  const { samplePose, solve } = await load('js/render/hero/pose.js');
  const { heroGear } = await load('js/render/hero/gear.js');
  let calls = 0;
  const fake = () => new Proxy({ globalAlpha: 1 }, {
    get: (t, k) => (k in t ? t[k] : k === 'getTransform' ? () => ({ a: 96, b: 0, c: 0, d: 96, e: 0, f: 0 })
      : ['fill', 'stroke', 'drawImage', 'fillRect'].includes(k) ? () => { calls++; }
        : () => ({ addColorStop() {} })),
    set: (t, k, v) => { t[k] = v; return true; },
  });
  const had = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class { getContext() { return fake(); } };
  const J = solve(samplePose('walk', 0.3));
  /** Calls in one frame once the head pictures are made. */
  const cost = (look) => {
    const gear = heroGear(look, null);
    paintHero(fake(), J, { gear });
    calls = 0;
    paintHero(fake(), J, { gear });
    return calls;
  };
  const bare = { face: 1, style: 4 };
  const base = cost(bare);
  const dear = [];
  for (const p of L.PLACES) {
    // Face and head things are kept pictures: one blit, however fine they are.
    const most = p.key === 'xface' || p.key === 'xhair' ? 1 : 32;
    for (const v of p.items) if (cost({ ...bare, [p.key]: v }) - base > most) dear.push(L.EXTRA_NAMES[v]);
  }
  ok(!dear.length, 'no extra is dear to draw ' + dear);
  const all = cost({ ...bare, xface: 13, xhair: 6, xneck: 8, xback: 10, xwrist: 19 }) - base;
  ok(all <= 70, `one of everything adds ${all} calls to ${base}`);
  const slow = L.STYLE_NAMES.map((_, style) => cost({ style })).filter(n => n > base * 1.4);
  ok(!slow.length, 'no hair style costs much more than another ' + slow);
  globalThis.OffscreenCanvas = had;
  const long = [...L.STYLE_NAMES, ...L.EXTRA_NAMES, ...L.PLACES.map(p => p.label)].filter(n => n.length > 12);
  ok(!long.length, 'every new name is short enough for a tile ' + long);
});

await section('The second color shows when something uses it, and Undo holds', async () => {
  wipe();
  const { makeWardrobe } = await load('js/ui/charactersScreen.js');
  Save.loadSave();
  const oldDocument = globalThis.document, oldListen = globalThis.addEventListener;
  globalThis.document = { createElement: fakeElement };
  globalThis.addEventListener = () => {};
  const card = fakeElement('div'), dialog = fakeElement('div'), screen = fakeElement('div');
  dialog.classList.add('hidden');
  screen.querySelector = (sel) => (sel === '.ward-card' ? card : dialog);
  const wardrobe = makeWardrobe({ root: screen, onChange: () => {} });
  wardrobe.open({ done: () => {} });
  card.all('ward-change')[0].fire('click');
  // A girl is offered every top and every bottom.
  card.all('ward-girl')[0].fire('click');
  const tab = (id) => card.all('ward-tab').find(b => b.dataset.tab === id).fire('click');
  const tile = (key, v) => [...card.all('ward-option'), ...card.all('ward-colour')]
    .find(b => b.dataset.key === key && +b.dataset.v === v);
  const second = () => card.all('ward-colour').some(b => b.dataset.key === 'accent');
  const tried = [
    ['top', 'top', L.TOP_NAMES, (v) => L.accentUses({ top: v }).top],
    ['bottom', 'bottom', L.BOTTOM_NAMES, (v) => v === 4 || v === 8],
  ];
  for (const [id, key, names, uses] of tried) {
    tab(id);
    const wrong = [];
    names.forEach((name, v) => {
      tile(key, v).fire('click');
      if (second() !== uses(v)) wrong.push(name);
    });
    ok(!wrong.length, `${id}: second color shows just when used ${wrong}`);
    tile(key, 0).fire('click');
  }
  // Each place has its own color row, only while something is worn there.
  card.all('ward-boy')[0].fire('click');
  tab('extra');
  const dyes = () => [...new Set(card.all('ward-colour').map(b => b.dataset.key))].join();
  ok(dyes() === '', 'no extra, no color boxes');
  tile('xface', 2).fire('click');
  ok(dyes() === 'cface', 'glasses get their color boxes');
  tile('xneck', 9).fire('click');
  ok(dyes() === 'cface,cneck', 'a scarf as well, and the glasses stay on');
  tile('xface', 2).fire('click');
  ok(dyes() === 'cneck' && !C.chosenChar(C.currentPlayer(lib())).look.xface, 'tapped again, they come off');
  tile('xneck', 9).fire('click');

  // A new hair color and a new shoe, then back.
  tab('hair');
  const before = JSON.stringify(C.currentPlayer(lib()).chars);
  tile('hair', 20).fire('click');
  tab('shoes');
  tile('shoe', 3).fire('click');
  const now = C.chosenChar(C.currentPlayer(lib())).look;
  ok(now.hair === 20 && now.shoe === 3, 'the new choices are saved');
  card.all('ward-undo')[0].fire('click');
  card.all('ward-undo')[0].fire('click');
  ok(JSON.stringify(C.currentPlayer(lib()).chars) === before, 'and Undo takes them back');
  wardrobe.close();
  globalThis.document = oldDocument;
  globalThis.addEventListener = oldListen;
});

/** Just enough of a page for the wardrobe to build itself and be tapped. */
function fakeElement(tag) {
  const heard = {};
  const e = {
    tag, className: '', text: '', kids: [], dataset: {}, style: {}, attrs: {}, disabled: false, value: '', scrollTop: 0,
    append(...k) { e.kids.push(...k); },
    set textContent(v) { e.text = String(v); e.kids = []; },
    get textContent() { return e.text; },
    addEventListener(type, fn) { heard[type] = fn; },
    fire(type, ev) { if (heard[type]) heard[type]({ stopPropagation() {}, preventDefault() {}, key: '', ...ev }); },
    setAttribute(k, v) { e.attrs[k] = v; },
    focus() {}, select() {}, blur() {},
    classList: {
      add: (c) => { if (!e.has(c)) e.className += ' ' + c; },
      remove: (c) => { e.className = e.className.split(' ').filter(x => x !== c).join(' '); },
      toggle: (c, on) => (on ? e.classList.add(c) : e.classList.remove(c)),
      contains: (c) => e.has(c),
    },
    has: (c) => e.className.split(' ').includes(c),
    all: (c) => e.kids.filter(k => k && k.has).flatMap(k => [...(k.has(c) ? [k] : []), ...k.all(c)]),
    querySelector: (sel) => e.all(sel.split(/[ .]/)[1])[0] || null,
  };
  return e;
}

await section('The editor offers each their own, and any color', async () => {
  wipe();
  Save.loadSave();
  globalThis.document = { createElement: fakeElement };
  globalThis.addEventListener ||= () => {};
  const { makeWardrobe } = await load('js/ui/charactersScreen.js');
  const card = fakeElement('div'), dialog = fakeElement('div'), screen = fakeElement('div');
  dialog.classList.add('hidden');
  screen.querySelector = (sel) => (sel === '.ward-card' ? card : dialog);
  const wardrobe = makeWardrobe({ root: screen, onChange: () => {} });
  const worn = () => C.chosenChar(C.currentPlayer(library())).look;
  const tap = (cls) => card.all(cls)[0].fire('click');
  const tab = (id) => card.all('ward-tab').find(b => b.dataset.tab === id).fire('click');
  const tiles = (key) => card.all('ward-option').filter(b => b.dataset.key === key).map(b => +b.dataset.v);
  const same = (a, b) => [...a].sort((x, y) => x - y).join() === [...b].sort((x, y) => x - y).join();
  wardrobe.open({ done: () => {} });
  tap('ward-change');
  for (const [face, button] of [[0, 'ward-boy'], [1, 'ward-girl']]) {
    tap(button);
    tab('hair');
    ok(same(tiles('style'), L.offered('style', face)), button + ': only their hair');
    tab('top');
    ok(same(tiles('top'), L.offered('top', face)), button + ': only their tops');
    tab('bottom');
    ok(same(tiles('bottom'), L.offered('bottom', face)), button + ': only their legs');
    tab('extra');
    ok(same(L.PLACES.flatMap(p => tiles(p.key)), L.offered('extra', face)), button + ': only their extras');
  }
  // Something already worn from the other list stays in sight.
  C.setChar(C.currentPlayer(lib()), 0, { name: 'Mine', look: { xhair: 1, style: 4 } });
  Save.saveLibrary();
  wardrobe.close();
  wardrobe.open({ done: () => {} });
  tap('ward-change');
  tab('extra');
  ok(tiles('xhair').includes(1) && worn().xhair === 1 && worn().style === 4, 'an old look keeps what it wears');
  tab('hair');
  ok(tiles('style').includes(4) && !tiles('style').includes(5), 'and shows it, but offers no more of the kind');

  tab('hair');
  const any = () => card.all('ward-any')[0];
  const before = JSON.stringify(worn());
  any().fire('click');
  ok(dialog.all('ward-picker').length === 1, 'Pick any color opens the picker');
  dialog.all('ward-pickback')[0].fire('click');
  ok(JSON.stringify(worn()) === before && dialog.has('hidden'), 'Back changes nothing');
  any().fire('click');
  dialog.all('ward-sv')[0].fire('keydown', { key: 'ArrowRight' });
  dialog.all('ward-hue')[0].fire('keydown', { key: 'ArrowUp' });
  dialog.all('ward-pickdone')[0].fire('click');
  ok(/^#[0-9a-f]{6}$/.test(worn().hair) && any().has('chosen'), 'Done wears it: ' + worn().hair);
  tap('ward-undo');
  ok(JSON.stringify(worn()) === before, 'and Undo takes it off');
  for (const [id, key] of [['eyes', 'eyes'], ['top', 'shirt'], ['bottom', 'trousers'], ['shoes', 'boots']]) {
    tab(id);
    ok(any() && any().dataset.key === key, id + ' offers any color too');
  }
  tab('skin');
  ok(!any(), 'skin keeps its boxes');
  wardrobe.close();
});

await section('Undo in the look editor', async () => {
  wipe();
  Save.loadSave();
  globalThis.document = { createElement: fakeElement };
  globalThis.addEventListener ||= () => {};
  const { makeWardrobe } = await load('js/ui/charactersScreen.js');
  const card = fakeElement('div'), dialog = fakeElement('div'), screen = fakeElement('div');
  screen.querySelector = (sel) => (sel === '.ward-card' ? card : dialog);
  const wardrobe = makeWardrobe({ root: screen, onChange: () => {} });
  const find = (cls) => card.all(cls)[0];
  const tap = (cls) => { const b = find(cls); if (!b.disabled) b.fire('click'); };
  const stored = (slot = 0) => JSON.stringify(library().players[0].chars[slot].look);
  const can = () => !find('ward-undo').disabled;
  const custom = L.cleanLook({ style: 3, hair: 2, shirt: 4, hat: 1, hideArmour: true });
  const reset = () => { C.setChar(C.currentPlayer(lib()), 0, { name: 'Mine', look: custom }); Save.saveLibrary(); };

  for (const inPlay of [false, true]) {
    const where = inPlay ? 'over the game' : 'from the title';
    const open = () => { wardrobe.close(); wardrobe.open({ done: () => {}, inPlay }); if (!inPlay) tap('ward-change'); };
    reset();
    open();
    ok(find('ward-undo') && !can(), `${where}: nothing to undo at the start`);
    tap('ward-girl');
    ok(stored() !== JSON.stringify(custom) && can(), `${where}: Girl replaces the look, and Undo is ready`);
    tap('ward-undo');
    ok(stored() === JSON.stringify(custom) && !can(), `${where}: one Undo gives exactly the custom look, saved too`);

    const seen = [stored()];
    for (const b of ['ward-girl', 'ward-boy', 'ward-surprise']) { tap(b); seen.push(stored()); }
    tap('ward-girl');
    tap('ward-girl');
    seen.push(stored());
    let same = true;
    for (let i = seen.length - 2; i >= 0; i--) {
      tap('ward-undo');
      if (stored() !== seen[i]) same = false;
    }
    ok(same && !can(), `${where}: several undos step back one change at a time, and a repeat tap is not a step`);

    for (let i = 0; i < 60; i++) tap(i % 2 ? 'ward-boy' : 'ward-girl');
    let steps = 0;
    while (can() && steps < 100) { tap('ward-undo'); steps++; }
    ok(steps === 50, `${where}: the last 50 changes are kept`);
  }

  reset();
  wardrobe.close();
  wardrobe.open({ done: () => {} });
  tap('ward-change');
  tap('ward-girl');
  find('ward-input').value = 'Sunday';
  find('ward-input').fire('input');
  tap('ward-undo');
  ok(library().players[0].chars[0].name === 'Sunday' && stored() === JSON.stringify(custom), 'Undo leaves the name alone');

  tap('ward-girl');
  card.all('ward-chip')[1].fire('click');
  ok(!can(), 'another look slot starts a fresh history');
  tap('ward-girl');
  ok(can(), 'a new look can be undone too');
  tap('ward-undo');
  tap('ward-done');
  ok(library().players[0].chars[1].look === null, 'and Done saves what Undo went back to');
  wardrobe.close();
});

console.log(failed ? `\n${failed} FAILED` : '\nAll character tests passed');
process.exit(failed ? 1 : 0);
