/** The shrine groundwork: rooms become a world, and going in and out leaves no trace. */
import { load, ok, section, failures, disk, full, BLOCK, W, Save, GC, Inv, input, run, release } from './lib/arena.mjs';
import { leaveWorld } from './lib/leave.mjs';
import { openExtras } from './lib/extras.mjs';

const Size = await load('js/core/worldSize.js');
const { BLOCK_META } = await load('js/content/blocks.js');
const { SHRINES } = await load('js/shrine/shrines.js');
const { buildShrine } = await load('js/shrine/rooms.js');
const S = await load('js/shrine/session.js');
const { saveSession, saveOnLeave } = await load('js/systems/autosave.js');
const { creativeCatalog, DIFFICULTIES } = await load('js/core/difficulty.js');
const { RECIPES } = await load('js/content/recipes.js');
const { applyCheats } = await load('js/session/debugActions.js');
const { SWITCH_IDS } = await load('js/content/cheats.js');
const T = await load('js/session/debugTools.js');
const WC = await load('js/session/worldCopies.js');
const Copies = await load('js/save/copies.js');
const { DEBUG_OPTIONS } = await load('js/content/debug.js');
const { queueMine, queuePlace } = await load('js/systems/nav.js');
const { makeAnimal } = await load('js/entities/animals.js');
const { mount } = await load('js/entities/riding.js');

const kept = new Map();
Copies.setCopyStore({ get: async k => kept.get(k), set: async (k, v) => { kept.set(k, v); }, del: async k => { kept.delete(k); } });

const NEW = ['SHRINE_WALL', 'SHRINE_DOOR', 'SHRINE_VINE', 'ROOT', 'SHRINE_LEAVES', 'SHRINE_LOG', 'SHRINE_CRYSTAL', 'SHRINE_LIFT'].map(k => BLOCK[k]);
const DOOR_SAYS = 'Could not save your world, so the door stays shut';

/** A shrine made up for the builder: every letter the rooms may use. */
const madeUp = (n, wide) => ({
  name: 'Made up', tool: 'sun', physics: {}, light: 15, wall: 2,
  rooms: Array.from({ length: n }, (_, i) => ({
    id: 'r' + i, name: 'Room ' + i,
    art: ['#'.repeat(wide), '#' + '.'.repeat(wide - 2) + '#', '#' + '.'.repeat(wide - 4) + 'aE#',
      '#S' + '.'.repeat(wide - 6) + '%.E#', '###~' + '#'.repeat(wide - 4), '#'.repeat(wide)],
    key: { a: { type: 'sprout', id: 'a', grows: 'vine', dir: 'up', len: 2 } },
    parts: [{ type: 'sprout', id: 'b', x: 2, y: 3, grows: 'root', dir: 'right', len: 1 }],
  })),
});
const shrinesToTry = () => [...Object.values(SHRINES), madeUp(1, 12), madeUp(3, 30), madeUp(8, 30)];

/** Every cell reached from `from` through open cells, or null if it gets out of the room. */
function flood(world, room, from, doorOpen) {
  const open = (t) => !BLOCK_META[t].solid || (doorOpen && t === BLOCK.SHRINE_DOOR);
  const seen = new Set();
  const todo = [[from.x, from.y]];
  while (todo.length) {
    const [x, y] = todo.pop();
    const key = x + ',' + y;
    if (seen.has(key) || !open(W.getTile(world, x, y))) continue;
    if (x < room.x0 || y < room.y0 || x >= room.x0 + room.w || y >= room.y0 + room.h) return null;
    seen.add(key);
    todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return seen;
}

// ── Task 1: rooms become a world ────────────────────────────────────────────

await section('Every room is closed until its exit opens', () => {
  for (const shrine of shrinesToTry()) {
    const { world, rooms } = buildShrine(shrine);
    ok(rooms.length === shrine.rooms.length && (world.w === 256 || world.w === 512) && Size.getWorldW() === world.w,
      `${shrine.name}: ${rooms.length} rooms in a world ${world.w} wide`);
    for (const room of rooms) {
      const inside = flood(world, room, room.start, false);
      const all = flood(world, room, room.start, true);
      ok(inside && all && inside.has(room.start.x + ',' + room.start.y) && !inside.has(room.exit.x + ',' + room.exit.y)
        && all.has(room.exit.x + ',' + room.exit.y) && all.has(room.exit.x + ',' + (room.exit.y - 1)),
      `${room.id}: closed, and the two high exit is reached once open`);
      ok(W.getTile(world, room.exit.x, room.exit.y) === BLOCK.SHRINE_DOOR
        && W.getTile(world, room.exit.x, room.exit.y - 1) === BLOCK.SHRINE_DOOR
        && BLOCK_META[W.getTile(world, room.start.x, room.start.y + 1)].solid, `${room.id}: a shut door, and floor under the start`);
      ok([...all].every(k => { const [x, y] = k.split(',').map(Number); return W.getWall(world, x, y) === shrine.wall; }),
        `${room.id}: back walls behind every open cell`);
    }
    ok(world.bright === true && world.light.every(v => v === 15) && world.meta, `${shrine.name}: lit all over`);
  }
});

await section('All art rows are one width', () => {
  for (const shrine of Object.values(SHRINES)) {
    for (const r of shrine.rooms) ok(r.art.every(row => row.length === r.art[0].length), `${r.id}: ${r.art[0].length} wide`);
  }
  const bad = madeUp(1, 12);
  bad.rooms[0].art[1] += '#';
  let threw = false;
  try { buildShrine(bad); } catch (_) { threw = true; }
  ok(threw, 'a ragged room is refused');
});

await section('Every part sits on an open cell', () => {
  let parts = 0;
  for (const shrine of shrinesToTry()) {
    const { world, rooms } = buildShrine(shrine);
    for (const room of rooms) {
      for (const p of room.parts) {
        parts++;
        const inRoom = p.x >= room.x0 && p.x < room.x0 + room.w && p.y >= room.y0 && p.y < room.y0 + room.h;
        if (!inRoom || W.getTile(world, p.x, p.y) !== BLOCK.AIR) ok(false, `${room.id}: part ${p.id} at ${p.x},${p.y}`);
      }
    }
  }
  const { rooms } = buildShrine(madeUp(1, 12));
  const [a, b] = ['a', 'b'].map(id => rooms[0].parts.find(p => p.id === id));
  ok(parts > 0 && a.x === rooms[0].x0 + 9 && a.y === rooms[0].y0 + 2 && a.len === 2
    && b.x === rooms[0].x0 + 2 && b.y === rooms[0].y0 + 3, `${parts} parts placed, from letters and from the list`);
});

await section('No two rooms closer than 12 columns', () => {
  for (const shrine of shrinesToTry()) {
    const { world, rooms } = buildShrine(shrine);
    const gaps = rooms.slice(1).map((r, i) => r.x0 - (rooms[i].x0 + rooms[i].w));
    gaps.push(rooms[0].x0 + world.w - (rooms.at(-1).x0 + rooms.at(-1).w));
    ok(gaps.every(g => g >= 12), `${shrine.name} (${rooms.length}): gaps ${gaps.join(' ')}`);
  }
});

await section('Solid rock across the world\'s seam', () => {
  for (const shrine of shrinesToTry()) {
    const { world } = buildShrine(shrine);
    let holes = 0;
    for (let y = 0; y < world.h; y++) {
      for (let x = -6; x < 6; x++) if (W.getTile(world, x, y) !== BLOCK.SHRINE_WALL) holes++;
    }
    ok(holes === 0, `${shrine.name}: 12 columns of rock over the seam`);
  }
});

await section('Saves of size 256 are refused by deserializeWorld', () => {
  for (const shrine of [SHRINES.forest, madeUp(8, 30)]) {
    const { world } = buildShrine(shrine);
    ok(W.deserializeWorld(JSON.parse(JSON.stringify(W.serializeWorld(world)))) === null, `${world.w} wide is not opened`);
  }
  for (const w of [256, 512]) {
    ok(Size.applyWorldSize(w) === 4096, `${w} is still refused without the shrine option`);
    ok(Size.applyWorldSize(w, { shrine: true }) === w, `and taken with it`);
  }
  for (const p of Size.WORLD_SIZE_PRESETS) ok(Size.applyWorldSize(p.w, { shrine: true }) === p.w && Size.applyWorldSize(p.w) === p.w, `${p.w} as before`);
});

await section('Shrine blocks are in no list and cannot be dug', () => {
  const lists = [...creativeCatalog(), ...T.allItems(), ...RECIPES.flatMap(r => [r.out[0], ...r.in.map(i => i[0])])];
  ok(NEW.every(id => Number.isInteger(id) && id > 195) && new Set(NEW).size === NEW.length, 'new ids after the old ones');
  ok(NEW.every(id => !lists.includes(id)), 'not in creative, give or craft');
  ok(NEW.every(id => BLOCK_META[id].mine === 99 && BLOCK_META[id].drops === null), 'mine 99, no drops');
  ok(BLOCK_META[BLOCK.SHRINE_VINE].climb && BLOCK_META[BLOCK.ROOT].solid && BLOCK_META[BLOCK.SHRINE_LEAVES].solid
    && BLOCK_META[BLOCK.SHRINE_WALL].solid && BLOCK_META[BLOCK.SHRINE_DOOR].solid && BLOCK_META[BLOCK.SHRINE_LOG].solid
    && BLOCK_META[BLOCK.SHRINE_CRYSTAL].solid, 'vine climbs, the rest are solid');
});

// ── Task 2: in and out without a trace ──────────────────────────────────────

let counter = 0;
async function makeWorld(difficultyId, sizeId) {
  Save.createWorldEntry({ name: 'W' + counter++, worldSizeId: sizeId, difficultyId });
  release();
  const s = await GC.enterPlay(false, { worldSizeId: sizeId, difficultyId, seed: 7, input });
  return s;
}
const setMode = (mode) => { Save.setControlMode(mode); };
const { readWorldText } = await load('js/save/worldStore.js');
const payload = () => readWorldText(Save.activeWorldId);
/** What saving now would write, less the shrine record. */
const saveText = (s) => {
  const o = JSON.parse(Save.sessionSaveText(s.world, s.player, s.inv, s.timeOfDay, s.ents));
  delete o.world.meta.shrines;
  return JSON.stringify(o);
};
const state = (s) => ({
  text: saveText(s), hp: s.player.hp, hunger: s.player.hunger, energy: s.player.energy, clock: s.world.meta.clock,
  time: s.timeOfDay, x: s.player.x, y: s.player.y, width: Size.getWorldW(), look: JSON.stringify(s.player.look),
  tiles: Buffer.from(s.world.tiles).toString('base64'), craft: JSON.stringify(s.craftQ?.jobs ?? null),
});
const same = (a, b) => Object.keys(a).filter(k => a[k] !== b[k]);

/** Play a while: animals, crops, a chest, armor on, jobs queued, and on a donkey. */
function liveIn(s, mode) {
  setMode(mode);
  run(s, 1, { wild: true });
  const x = Math.floor(s.player.x);
  const y = Math.floor(s.player.y);
  W.setTile(s.world, x + 2, y - 1, BLOCK.CHEST);
  s.world.meta.chests[W.wrapX(x + 2) + ',' + (y - 1)] = [{ id: 'bread', count: 3 }, ...Array(15).fill(null)];
  s.world.meta.crops[W.wrapX(x + 3) + ',' + (y - 1)] = [5, 0, 0];
  W.setTile(s.world, x + 3, y - 1, BLOCK.CARROT_CROP);
  s.inv.hotbar[0] = { id: 'stone_pick', count: 1, durability: 77 };
  s.inv.bag[5] = { id: BLOCK.DIRT, count: 42 };
  s.inv.worn[0] = { id: 'iron_helmet', count: 1, durability: 30 };
  s.player.hp = Math.min(s.player.hp, 70);
  s.ents.animals.push(makeAnimal('sheep', s.player.x + 2, s.player.y));
  const donkey = makeAnimal('donkey', s.player.x, s.player.y);
  donkey.tame = donkey.saddled = true;
  s.ents.animals.push(donkey);
  run(s, 1);
  mount(s.world, s.player, donkey);
  queueMine(input, s.world, x - 3, y + 1);
  queuePlace(input, x - 2, y - 2, BLOCK.DIRT);
  Inv.addItem(s.inv, BLOCK.WOOD, 20);
}

/** Walk, jump and tap about inside, in real frames. */
function moveAbout(s, secs = 2) {
  const room = s.shrine.rooms[s.shrine.room];
  for (let t = 0; t < secs; t += 0.05) {
    const k = Math.floor(t * 4) % 4;
    Object.assign(input, { stickX: k < 2 ? 1 : k === 3 ? -1 : 0, _touchJump: k === 1, jumpPressed: k === 1 });
    if (k === 2) input.tapPlace = { tx: room.start.x + 3, ty: room.start.y };
    GC.gameUpdate(0.05);
  }
  input._touchJump = false;
  release();
}

await section('A visit leaves the world as it was', async () => {
  for (const [sizeId, width] of [['tour', 1024], ['vast', 8192]]) {
    for (const difficultyId of ['normal', 'easy', 'creative']) {
      const s = await makeWorld(difficultyId, sizeId);
      const mode = difficultyId === 'easy' ? 'classic' : 'kids';
      liveIn(s, mode);
      const before = state(s);
      const animals = s.ents.animals.length;
      const r = S.enterShrine('forest');
      const inside = GC.getSession();
      ok(r.ok && S.inShrine() && inside !== s && inside.noSave === true && inside.shrine.id === 'forest'
        && inside.shrine.room === 0 && inside.shrine.outside === s && Size.getWorldW() === inside.world.w,
      `${difficultyId} ${width} ${mode}: in`);
      moveAbout(inside);
      S.leaveShrine();
      const now = GC.getSession();
      const diff = same(before, state(now));
      ok(now === s && !S.inShrine() && Size.getWorldW() === width && !diff.length && now.ents.animals.length === animals
        && now.player.ride, `${difficultyId} ${width} ${mode}: out, nothing changed ${diff.join(' ')}`);
      // The save written on the way in is the world as it was too.
      ok(JSON.parse(payload()).world.w === width, 'and the save on disk is the outside world');
      // And it goes on as before.
      run(now, 0.5);
      ok(now.world.meta.clock > before.clock && saveSession(now), 'the clock runs again and it saves');

      input.kidsQueue = [];
      const start = state(now);
      let bad = [];
      for (let i = 0; i < 20; i++) {
        S.enterShrine('forest', i % SHRINES.forest.rooms.length);
        moveAbout(GC.getSession(), 0.4);
        S.leaveShrine();
        bad = bad.concat(same(start, state(GC.getSession())));
      }
      ok(!bad.length && GC.getSession() === s && Size.getWorldW() === width, `twenty times in a row ${[...new Set(bad)].join(' ')}`);
    }
  }
});

await section('Storage full on entry: the door stays shut', async () => {
  for (const id of Object.keys(DIFFICULTIES)) {
    const s = await makeWorld(id, 'tour');
    run(s, 0.3);
    const disk0 = payload();
    full.saves = true;
    const r = S.enterShrine('forest');
    full.saves = false;
    ok(!r.ok && r.why === DOOR_SAYS && s.ui.toast === DOOR_SAYS && s.ui.toastT > 0, `${id}: "${r.why}"`);
    ok(GC.getSession() === s && !S.inShrine() && Size.getWorldW() === 1024 && payload() === disk0, 'still playing outside');
  }
  ok(!S.enterShrine('nowhere').ok && !S.enterShrine('forest', 99).ok && !S.inShrine(), 'no such shrine or room: not entered');
});

await section('Nothing done inside writes a shrine; opening afterward puts you outside', async () => {
  const s = await makeWorld('normal', 'tour');
  setMode('classic');
  run(s, 1);
  const at = { x: s.player.x, y: s.player.y };
  S.enterShrine('forest');
  const inside = GC.getSession();
  moveAbout(inside);
  const disk0 = payload();
  const lib0 = disk['blockbound-library-v1'];
  ok(saveSession(inside) === false, 'saveSession refuses');
  const listen = {};
  const doc = { visibilityState: 'hidden', addEventListener: (k, f) => { listen[k] = f; } };
  saveOnLeave(doc, { addEventListener: (k, f) => { listen[k] = f; } }, () => GC.getSession());
  listen.visibilitychange();
  listen.pagehide();
  input.pauseToggle = true;
  GC.gameUpdate(0.05);
  ok(inside.paused, 'pause works');
  input.pauseToggle = true;
  GC.gameUpdate(0.05);
  ok(!inside.paused && (await WC.makeCopy(inside, '1')).ok === false && (await WC.restoreCopy(inside, '1')).ok === false, 'no copies of a shrine');
  for (const o of DEBUG_OPTIONS.filter(q => !['items', 'gotoXY', 'saves', 'enterShrine'].includes(q.id))) await T.runDebug(inside, o.id, true);
  inside.dbg = null;
  ok(GC.getSession() === inside && payload() === disk0 && kept.size === 0, 'the save on disk is untouched');
  ok(disk['blockbound-library-v1'] === lib0, 'and so is the world list');

  // The page closes here. Opening the world again starts from the disk.
  GC.swapSession(null);
  Save.loadWorldData(Save.activeWorldId);
  Size.applyWorldSize(1024);
  const again = await GC.enterPlay(true, { worldSizeId: 'tour', difficultyId: 'normal', input });
  ok(!S.inShrine() && again.world.w === 1024 && Math.abs(again.player.x - at.x) < 0.01 && Math.abs(again.player.y - at.y) <= 1,
    'outside, where you stood');

  // Leaving for the menu from inside.
  S.enterShrine('forest');
  GC.enterMenu();
  ok(GC.getSession() === null && Size.getWorldW() === 1024 && JSON.parse(payload()).world.w === 1024, 'to the menu: the real world is saved');
});

await section('Inside: empty hands, nothing drains, no cheat, no dig or build', async () => {
  for (const id of Object.keys(DIFFICULTIES)) {
    for (const mode of ['kids', 'classic']) {
      const s = await makeWorld(id, 'tour');
      setMode(mode);
      s.inv.bag[0] = { id: BLOCK.DIRT, count: 9 };
      s.inv.worn[0] = { id: 'iron_helmet', count: 1, durability: 30 };
      s.player.hp = 55;
      s.player.hunger = 33;
      s.player.look = { ...(s.player.look || {}), shirt: 3 };
      S.enterShrine('forest');
      const inside = GC.getSession();
      const p = inside.player;
      ok(inside.inv !== s.inv && [...inside.inv.hotbar, ...inside.inv.bag, ...inside.inv.worn].every(v => !v), `${id} ${mode}: bag and armor empty`);
      ok(JSON.stringify(p.look) === JSON.stringify(s.player.look), 'the same look');
      const hunger = p.hunger;
      const hp = p.hp;
      const tiles = Buffer.from(inside.world.tiles).toString('base64');

      Save.setCheatsEnabled(true);
      for (const c of SWITCH_IDS) Save.setCheat(c, true);
      applyCheats(inside, false);
      const room = inside.shrine.rooms[0];
      for (let i = 0; i < 100; i++) {
        const tx = room.start.x + (i % 3) - 1;
        const ty = room.start.y + 1 - (i % 2);
        Object.assign(input, {
          mineTx: tx, mineTy: ty, holdMining: true, placeTx: tx, placeTy: ty, tapPlace: { tx, ty },
          usePressed: true, attackPressed: true, eatPressed: true, dropOne: true, craftToggle: true, bagToggle: true,
          creativeToggle: true, flyToggle: true, mapToggle: true,
        });
        GC.gameUpdate(0.05);
      }
      release();
      run(inside, 30);
      ok(p.hunger === hunger && p.hp === hp && hunger === 33 && hp === 55, 'hunger and health do not move');
      ok(!p.flying && !p.canFly && !p.highJump && !p.fastDig && !(p.runBoost > 1) && inside.world.bright === true, 'no cheat does anything');
      ok(Buffer.from(inside.world.tiles).toString('base64') === tiles && inside.ents.drops.length === 0, 'dig and place do nothing');
      const u = inside.ui;
      ok(!u.bagOpen && !u.craftOpen && !u.creativeOpen && !u.mapOpen && !(input.kidsQueue || []).some(a => a.kind === 'mine' || a.kind === 'place'),
        'no window opens and no job is queued');
      for (const c of SWITCH_IDS) Save.setCheat(c, false);
      Save.setCheatsEnabled(false);
      S.leaveShrine();
      ok(s.inv.bag[0].count === 9 && s.inv.worn[0].durability === 30 && s.player.hp === 55, 'all there afterward');
    }
  }
});

await section('Moving about, and a pit sends you back', async () => {
  await makeWorld('normal', 'tour');
  setMode('classic');
  S.enterShrine('forest', 1);
  const inside = GC.getSession();
  const room = inside.shrine.rooms[1];
  const p = inside.player;
  run(inside, 0.5);
  ok(p.onGround && Math.floor(p.x) === room.start.x && Math.floor(p.y - 0.5) === room.start.y, 'standing at the start of room 2');
  let fell = false;
  let far = 0;
  input.stickX = 0.8;
  for (let i = 0; i < 200 && !fell; i++) {
    const x = p.x;
    GC.gameUpdate(0.05);
    far = Math.max(far, p.x - room.start.x);
    fell = p.x < x - 2;
  }
  release();
  ok(room.pits.length > 0 && fell && far > 3 && Math.floor(p.x) === room.start.x, `walked ${far.toFixed(1)}, fell, and is back at the start`);
  setMode('kids');
  // Two along: a third would be beside the bridge's sprout, and so the staff.
  input.tapPlace = { tx: room.start.x + 2, ty: room.start.y };
  run(inside, 2);
  ok(Math.floor(p.x) === room.start.x + 2, 'Kids: a tap walks there');
  const cam = inside.cam;
  ok(cam.x > room.x0 - 2 && cam.x < room.x0 + room.w + 2 && cam.y > room.y0 - 8 && cam.y < room.y0 + room.h + 12, 'the view stays on the room');
  S.leaveShrine();
});

// ── Progress: how far he has got, kept in the world outside ─────────────────

/** Walk out through the door of the room he is in. */
function through(s) {
  const { room, engine } = s.shrine;
  s.shrine.solve();
  run(s, 0.1);
  const inward = s.shrine.rooms[room].exit.x < s.shrine.rooms[room].x0 + s.shrine.rooms[room].w / 2 ? 1 : -1;
  input.stickX = -inward * 0.6;
  for (let i = 0; i < 60 && s.shrine.room === room; i++) GC.gameUpdate(0.05);
  release();
  return engine.open && s.shrine.room === room + 1;
}
const onDisk = () => JSON.parse(payload()).world.meta.shrines;

await section('Reaching a room is saved; nothing else outside changes', async () => {
  for (const sizeId of ['tour', 'vast']) {
    const s = await makeWorld('normal', sizeId);
    setMode('classic');
    liveIn(s, 'classic');
    const before = state(s);
    ok(!('shrines' in JSON.parse(Save.sessionSaveText(s.world, s.player, s.inv, s.timeOfDay, s.ents)).world.meta),
      'left out of a world that has been nowhere');
    S.enterShrine('forest');
    let inside = GC.getSession();
    moveAbout(inside, 0.5);
    S.leaveShrine();
    ok(!s.world.meta.shrines && onDisk() === undefined, 'room 1 alone is nothing to keep');

    S.enterShrine('forest');
    inside = GC.getSession();
    const width = inside.world.w;
    ok(through(inside) && Size.getWorldW() === width, 'through to room 2, still at the shrine\'s width');
    ok(JSON.stringify(onDisk()) === '{"forest":{"room":1}}' && JSON.parse(payload()).world.w === s.world.w,
      'the disk has it, with the outside world: ' + JSON.stringify(onDisk()));
    S.leaveShrine();
    const diff = same(before, state(s));
    ok(!diff.length && Size.getWorldW() === s.world.w, 'the rest of the world is as it was ' + diff.join(' '));

    S.enterShrine('forest');
    inside = GC.getSession();
    ok(inside.shrine.room === 1 && inside.shrine.engine.staff, 'asked for no room: on from room 2');
    ok(through(inside) && inside.shrine.room === 2 && onDisk().forest.room === 2, 'and room 3 is kept');
    S.leaveShrine();
    S.enterShrine('forest', 0);
    through(GC.getSession());
    ok(onDisk().forest.room === 2, 'going back over room 1 loses nothing');
    S.leaveShrine();

    // The page closes; the world is opened again.
    GC.swapSession(null);
    Save.loadWorldData(Save.activeWorldId);
    const again = await GC.enterPlay(true, { worldSizeId: sizeId, difficultyId: 'normal', input });
    ok(again.world.meta.shrines?.forest.room === 2, 'still there after opening again');
  }
});

await section('A save that fails does not stop play, and is said once', async () => {
  const s = await makeWorld('normal', 'tour');
  setMode('classic');
  S.enterShrine('forest');
  const inside = GC.getSession();
  const width = inside.world.w;
  full.saves = true;
  through(inside);
  ok(inside.shrine.room === 1 && /Could not save your progress/.test(inside.ui.toast) && Size.getWorldW() === width, 'said: ' + inside.ui.toast);
  inside.ui.toast = '';
  through(inside);
  full.saves = false;
  ok(inside.shrine.room === 2 && inside.ui.toast === '', 'not said again, and he plays on');
  run(inside, 0.5);
  ok(inside.player.onGround, 'standing in room 3');
  S.leaveShrine();
  ok(Size.getWorldW() === 1024 && saveSession(s) && onDisk().forest.room === 2, 'the next save has it');

  // Even a save that throws puts the shrine's width back.
  S.enterShrine('forest', 0);
  const r = GC.getSession();
  Object.defineProperty(s.world, 'meta', { value: s.world.meta, writable: true, configurable: true });
  delete s.world.meta.shrines;
  const tiles = s.world.tiles;
  Object.defineProperty(s.world, 'tiles', { get: () => { throw new Error('boom'); }, configurable: true });
  through(r);
  Object.defineProperty(s.world, 'tiles', { value: tiles, writable: true, configurable: true });
  ok(r.shrine.room === 1 && Size.getWorldW() === r.world.w, 'and even if saving throws');
  S.leaveShrine();
});

await section('Debug: any room, and solve this one', async () => {
  const s = await makeWorld('normal', 'tour');
  setMode('classic');
  ok((await T.runDebug(s, 'solveRoom', true)).msg === 'Only in a shrine' && !S.inShrine(), 'nothing to solve outside');
  await T.runDebug(s, 'shrineRoom2', true);
  const inside = GC.getSession();
  ok(inside.shrine?.room === 1, 'in at room 2');
  for (const i of [2, 0, 3, 4, 5, 6, 7, 1]) {
    await T.runDebug(inside, 'shrineRoom' + (i + 1), true);
    ok(inside.shrine.room === i, 'to room ' + (i + 1));
    await T.runDebug(inside, 'solveRoom', true);
    run(inside, 0.2);
    const { engine, rooms } = inside.shrine;
    ok(engine.lit.join() === rooms[i].solved.join() && engine.doors.every(d => d.open)
      && engine.open, 'solved, and beside the door');
  }
  ok(!s.world.meta.shrines, 'jumping about records nothing');
  S.leaveShrine();
});

await section('Only a known shape is read back', () => {
  const read = (shrines) => W.serializeWorld(W.deserializeWorld({ ...JSON.parse(payload()).world, meta: { shrines } })).meta.shrines;
  const good = { forest: { room: 2, done: 1, best: 812.5 } };
  ok(JSON.stringify(read(good)) === JSON.stringify(good), 'a good record is kept whole');
  for (const bad of [undefined, null, 7, 'x', [], {}, { forest: null }, { forest: {} }, { forest: { room: -1 } }, { forest: { room: 1.5 } },
    { forest: { room: 1e9 } }, { forest: { room: '2' } }, { __x: { room: 1 } }]) {
    ok(read(bad) === undefined, 'dropped: ' + JSON.stringify(bad));
  }
  ok(JSON.stringify(read({ forest: { room: 1, done: 'yes', best: -4, extra: { a: 1 } } })) === '{"forest":{"room":1,"done":1}}', 'extras and nonsense go');
});

// ── Review focus 1: Menu, closing or sleeping while inside ──────────────────

await section('Review focus 1: the page sleeps while inside', async () => {
  const s = await makeWorld('normal', 'tour');
  run(s, 1);
  const before = state(s);
  S.enterShrine('forest');
  moveAbout(GC.getSession());
  const listen = {};
  const doc = { visibilityState: 'hidden', addEventListener: (k, f) => { listen[k] = f; } };
  saveOnLeave(doc, { addEventListener: (k, f) => { listen[k] = f; } }, () => GC.getSession());
  listen.visibilitychange();
  doc.visibilityState = 'visible';
  listen.visibilitychange();
  ok(S.inShrine(), 'awake again, still inside');
  run(GC.getSession(), 14);
  const stored = JSON.parse(payload());
  ok(stored.world.w === 1024 && Math.abs(stored.player.x - before.x) < 0.01, 'long after, the disk still has the world outside');
  S.leaveShrine();
  ok(!same(before, state(GC.getSession())).length, 'and nothing is lost');
});

// ── Review focus 4: in the middle of things ─────────────────────────────────

await section('Review focus 4: riding, boat, rope, window, held item, very wide world', async () => {
  const s = await makeWorld('normal', 'epic');
  ok(s.world.w === 16384, 'the widest world');
  setMode('kids');
  run(s, 0.5);
  const cases = {
    riding: () => { const d = makeAnimal('donkey', s.player.x, s.player.y); d.tame = d.saddled = true; s.ents.animals.push(d); mount(s.world, s.player, d); },
    boat: () => { s.player.inBoat = true; },
    rope: () => { s.player.grapple = { hx: s.player.x, hy: s.player.y - 6, t: 0 }; },
    fishing: () => { s.fishing = s.ui.fishing = { t: 1, x: 0, y: 0 }; },
    window: () => { s.ui.bagOpen = true; s.ui.chestOpen = null; s.ui.creativeOpen = true; s.ui.mapOpen = {}; },
    'held item': () => { s.inv.bag[0] = { id: BLOCK.DIRT, count: 7 }; s.ui.bagOpen = true; s.ui.invPick = { from: 'bag', i: 0, id: BLOCK.DIRT, n: 7 }; s.ui.invDrag = { from: 'bag', i: 0 }; },
    'pending build': () => { s.ui.pendingPrefab = 'small-fort'; },
    travel: () => { s.ui.travel = { t: 0, dur: 1, to: { x: 5, y: 5 }, moved: false }; },
    fireworks: () => { s.ui.fireworks = []; },
    paused: () => { s.paused = true; },
  };
  for (const [name, start] of Object.entries(cases)) {
    Object.assign(s.player, { ride: null, inBoat: false, grapple: null });
    start();
    const ride = s.player.ride;
    const rope = s.player.grapple;
    const before = state(s);
    const r = S.enterShrine('forest');
    const inside = GC.getSession();
    moveAbout(inside, 0.5);
    const p = inside.player;
    const clean = !p.ride && !p.inBoat && !p.grapple && !inside.fishing && !inside.ui.bagOpen;
    S.leaveShrine();
    const u = s.ui;
    const diff = same(before, state(s));
    ok(r.ok && clean && !diff.length && s.player.ride === ride && s.player.grapple === rope && Size.getWorldW() === 16384,
      `${name}: in and out, all as it was ${diff.join(' ')}`);
    ok(!s.paused && !u.bagOpen && !u.creativeOpen && !u.mapOpen && !u.invPick && !u.invDrag && !u.travel && !u.pendingPrefab
      && !u.fireworks && !s.fishing && !u.fishing && !(input.kidsQueue || []).length && !input.moveTarget, `${name}: nothing left hanging`);
  }
});

// ── The real page: the Menu button, Leave, the debug entry, the cheats ──────

const P = await import('./lib/gamePage.mjs');
const SHAPES = [[P.touchDevice(390, 600), 'phone'], [{ viewport: { width: 640, height: 400 } }, 'mouse']];
for (const [shape, name] of SHAPES) {
  await P.section(`In the real game (${name})`, async () => {
    const { context, page, errors, go } = await P.open(shape);
    await page.evaluate(async () => {
      const Sv = await import('/js/save/save.js');
      Sv.setDebugEnabled(true);
      Sv.setCheatsEnabled(true);
    });
    const onDisk = () => page.evaluate(async () => {
      const Sv = await import('/js/save/save.js');
      const { readWorldText } = await import('/js/save/worldStore.js');
      return JSON.parse(readWorldText(Sv.activeWorldId)).world.w;
    });
    const enter = async () => {
      await page.keyboard.press('F3');
      await go('#debugTabs [data-tab="shrines"]');
      await go('[data-opt="enterShrine"]');
      await P.until(page, () => window.__s()?.shrine);
      await P.frames(page);
    };
    const shown = () => page.evaluate(() => [...document.querySelectorAll('#playChrome button')]
      .filter(b => getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().width)
      .map(b => { const r = b.getBoundingClientRect(); return { id: b.id, w: r.width, h: r.height, x: r.x, y: r.y }; }));
    const shot = async (what) => { if (P.SHOTS) await page.screenshot({ path: `${P.SHOTS}/${what}-${shape.viewport.width}x${shape.viewport.height}.png` }); };

    await enter();
    await P.until(page, () => window.__s().player.onGround);
    await shot('inside');
    let buttons = await shown();
    const ids = buttons.map(b => b.id).sort().join(' ');
    P.ok(ids === 'btnExtras btnLeaveShrine btnMenu btnResetRoom', `buttons inside, Debug put away: ${ids}`);
    P.ok(buttons.every(b => b.w >= 44 && b.h >= 44), 'all at least 44 px');
    P.ok(buttons.every(a => buttons.every(b => a === b || a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y)), 'none on another');
    await go('#btnLeaveShrine');
    await P.until(page, () => !window.__s().shrine);
    await P.frames(page);
    await shot('outside');
    buttons = await shown();
    P.ok(!buttons.some(b => b.id === 'btnLeaveShrine') && buttons.some(b => b.id === 'btnBag') && buttons.some(b => b.id === 'btnExtras') && !buttons.some(b => b.id === 'cheatBtnmenu'),
      'Leave: outside, with the usual buttons');

    await enter();
    await page.evaluate(async () => (await import('/js/ui/cheatPanel.js')).runCheat('give'));
    P.ok(await page.evaluate(() => !window.__s().ui.creativeOpen && !!window.__s().shrine), 'a cheat button does nothing inside');
    await leaveWorld(go);
    await page.waitForSelector('#btnPlayWorld', { state: 'visible' });
    P.ok(await page.evaluate(() => !window.__s()?.shrine) && await onDisk() === 1024, 'Menu: out first, and the real world saved');
    await go('#btnPlayWorld');
    await P.until(page, () => window.__s() && !window.__s().shrine && window.__s().world.w === 1024);

    await enter();
    await page.reload();
    await P.hook(page);
    P.ok(await onDisk() === 1024, 'closing the page inside: the disk has the real world');
    P.ok(!errors.length, 'no errors: ' + errors.join(' | '));
    await context.close();
  });
}
// The browser's counter ends the file, so it must hear of the failures above.
P.ok(!failures(), `no failures above (${failures()})`);
await P.finish('shrine');
