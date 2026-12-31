/**
 * Old Bramble: a fair fight a child can win, a creature that harms nothing but
 * the one who fights it, and a Forest Heart that cannot go missing.
 */
import { load, ok, section, finish, disk, BLOCK, W, Save, GC, input, world, arena } from './lib/arena.mjs';

const B = await load('js/entities/bramble.js');
const F = await load('js/entities/brambleFight.js');
const K = await load('js/interact/keepsakes.js');
const H = await load('js/render/hudLayout.js');
const M = await load('js/render/menuLayout.js');
const Back = await load('js/save/backup.js');
const T = await load('js/session/debugTools.js');
const { serializeMeta, deserializeMeta } = await load('js/interact/meta.js');
const { handleKey } = await load('js/input/input.js');
const { standSpot } = await load('js/session/debugActions.js');
const { seededRng } = await load('js/render/tiles.js');
const Copies = await load('js/save/copies.js');
const kept = new Map();
Copies.setCopyStore({ get: async k => kept.get(k), set: async (k, v) => { kept.set(k, v); }, del: async k => { kept.delete(k); } });

const DT = 1 / 30;
const s = await world('normal', 'Bramble');
const P = () => s.player;
const wrap = W.wrapDeltaX;

const key = (k, down) => handleKey(input, { key: k, preventDefault() {} }, down);
function letGo() {
  for (const k of ['a', 'd', 'x']) key(k, false);
  Object.assign(input, { stickX: 0, _touchJump: false, _touchAttack: false, attackPressed: false, tapPlace: null, kidsQueue: [], moveTarget: null });
}

/** Each charge passes under him, so it goes on getting stuck. */
const dodging = (b, state) => () => {
  P().hp = P().maxHp;
  if (b.state === 'charge' && Math.abs(wrap(P().x, b.x)) < 3) Object.assign(P(), { y: b.y - 1.5, vy: 0, fallDist: 0 });
  return b.state === state;
};
/** A flat arena with a stone sword in hand and Old Bramble just woken. */
function setUp(difficulty = 'normal', mode = 'classic', { armor = false, sword = 'stone_sword' } = {}) {
  letGo();
  s.difficultyId = difficulty;
  Save.setControlMode(mode);
  F.dismiss(s);
  const at = arena(s);
  s.inv.hotbar.fill(null);
  s.inv.bag.fill(null);
  s.inv.worn.fill(null);
  s.inv.hotbar[0] = { id: sword, count: 1 };
  if (armor) ['hat', 'chest', 'legs', 'boots'].forEach((_, i) => { s.inv.worn[i] = { id: 'iron_' + ['helmet', 'chestplate', 'leggings', 'boots'][i], count: 1 }; });
  s.inv.selected = 0;
  s.ents.animals.length = 0;
  s.folk.length = 0;
  P().facing = 1;
  GC.gameUpdate(DT);
  const r = F.wakeBramble(s, seededRng(5));
  if (!r.ok) throw new Error(r.why);
  return { ...at, b: s.bramble.b };
}
const frame = () => {
  s.ents.hostiles.length = 0;
  s.timeOfDay = 0.5;
  GC.gameUpdate(DT);
};
const until = (test, secs) => {
  for (let t = 0; t < secs; t += DT) {
    if (test()) return true;
    frame();
  }
  return test();
};

/**
 * Plays as someone who has understood it: waits at a distance, jumps the charge,
 * walks to the knot, steps off the acorn rings. `every` is how often he swings.
 */
function fight(difficulty, mode) {
  const { b, x } = setUp(difficulty, mode);
  const kids = mode === 'kids';
  const every = kids ? 0.7 : 0.45;
  const move = (dir) => {
    if (kids) input.stickX = dir;
    else { key('a', dir < 0); key('d', dir > 0); }
  };
  let t = 0;
  let swing = 0;
  let jump = 0;
  let low = P().maxHp;
  let fell = false;
  let hits = 0;
  let lastHp = P().hp;
  for (; t < 400 && s.bramble && b.state !== 'beaten'; t += DT) {
    const dx = wrap(P().x, b.x);
    const toward = Math.sign(dx) || 1;
    let dir = 0;
    swing -= DT;
    jump -= DT;
    const ring = b.acorns.find(a => Math.abs(wrap(P().x, a.tx)) < 1.2);
    if (b.state === 'stuck') {
      if (Math.abs(dx) > 2.4) dir = toward;
      else if (swing <= 0) {
        swing = every;
        if (kids) input.tapPlace = { tx: Math.floor(b.x), ty: Math.floor(b.y - 1.5) };
        else key('x', true);
      }
    } else if (b.state === 'charge' && b.dir === -toward && Math.abs(dx) - 1.4 < 1.3) {
      if (jump <= 0) jump = 0.3;
    } else if (ring) {
      const away = Math.sign(wrap(ring.tx, P().x)) || 1;
      dir = Math.abs(P().x + away * 2 - x) < 14 ? away : -away;
    } else if (b.state === 'wander') {
      // Room to see it coming, and not wandering off the floor.
      if (Math.abs(dx) < 3.5) dir = Math.abs(P().x - toward * 2 - x) < 12 ? -toward : 0;
      else if (Math.abs(dx) > 6) dir = toward;
    }
    move(dir);
    input._touchJump = jump > 0;
    frame();
    key('x', false);
    if (P().hp < lastHp - 1) hits++;
    low = Math.min(low, P().hp);
    // A fall puts him back at his bed, whole: the fight would be asleep again.
    if (b.state === 'asleep') fell = true;
    lastHp = P().hp;
  }
  letGo();
  return { won: b.state === 'beaten', secs: t, low, hits, fell, b };
}

await section('A simple player beats it with a stone sword', async () => {
  for (const mode of ['classic', 'kids']) {
    for (const difficulty of ['easy', 'normal', 'hard']) {
      s.world.meta.milestones = Object.create(null);
      const r = fight(difficulty, mode);
      const name = `${difficulty}, ${mode}`;
      ok(r.won && !r.fell, `${name}: beaten in ${r.secs.toFixed(0)} s, hit ${r.hits} times, lowest ${r.low.toFixed(0)} of ${P().maxHp}`);
      ok(r.secs > 35 && r.secs < 180, `${name}: not over at once, and not for ever`);
      if (difficulty === 'normal') ok(r.secs >= 55 && r.secs <= 130, `${name}: about one to two minutes`);
      ok(r.low > P().maxHp * 0.3, `${name}: playing right he is never near falling`);
      ok(K.forestHeart(s.world.meta) === 'dim', `${name}: and has the dim Forest Heart`);
      ok(until(() => !s.bramble && !s.ui.boss, B.BEATEN_SECS + 1), `${name}: and it is gone`);
    }
  }
  s.difficultyId = 'normal';
});

await section('The pace of each difficulty', async () => {
  for (const mode of ['classic', 'kids']) {
    for (const id of ['easy', 'normal', 'hard']) {
      const p = B.profileFor(id, mode);
      ok(p.windup >= 0.9 && p.charge <= 30 && p.acorn >= 5 && p.acorn <= 10,
        `${id}, ${mode}: winds up ${p.windup} s, charge ${p.charge / 10} hearts, acorn ${p.acorn / 10}, stuck ${p.stuck} s`);
    }
  }
  const n = B.profileFor('normal', 'classic');
  for (const soft of [B.profileFor('easy', 'classic'), B.profileFor('normal', 'kids'), B.profileFor('hard', 'kids')]) {
    ok(soft.windup > n.windup && soft.speed < n.speed && soft.stuck > n.stuck && soft.charge < n.charge,
      'Easy and Kids controls are slower, softer, and longer stuck');
  }
  ok(Math.abs(n.stuck - 3) < 0.5, 'stuck about 3 s on Normal');
});

await section('Standing still', async () => {
  for (const [difficulty, armor] of [['normal', false], ['normal', true], ['hard', false], ['easy', false]]) {
    const { b } = setUp(difficulty, 'classic', { armor });
    const p = B.profileFor(difficulty, 'classic');
    const hits = [];
    let windups = 0;
    let was = b.state;
    let began = 0;
    let shortest = 99;
    let hp = P().hp;
    for (let t = 0; t < 40; t += DT) {
      // Kept from falling: it is the pace that is counted.
      P().hp = Math.max(P().hp, 70);
      hp = P().hp;
      frame();
      if (b.state !== was) {
        if (b.state === 'windup') { windups++; began = t; }
        if (b.state === 'charge') shortest = Math.min(shortest, t - began);
        was = b.state;
      }
      if (hp - P().hp > 1) hits.push({ t, dmg: hp - P().hp });
    }
    const gaps = hits.slice(1).map((h, i) => h.t - hits[i].t);
    const name = `${difficulty}${armor ? ' in iron' : ''}`;
    ok(hits.length >= 3, `${name}: it costs hearts (${hits.length} hits in 40 s)`);
    ok(Math.max(...hits.map(h => h.dmg)) <= (armor ? p.charge * 0.75 : p.charge) + 0.2,
      `${name}: never more than ${(Math.max(...hits.map(h => h.dmg)) / 10).toFixed(1)} hearts at once`);
    ok(gaps.every(g => g >= B.HURT_GAP - DT), `${name}: never two within ${B.HURT_GAP} s (closest ${Math.min(...gaps).toFixed(1)} s)`);
    ok(shortest >= p.windup - DT, `${name}: every charge is warned ${shortest.toFixed(2)} s ahead`);
    ok(hits.length <= windups + b.turns, `${name}: no more than one hit a charge`);
  }
});

await section('Getting out of its way', async () => {
  let { b, floor } = setUp();
  until(() => b.state === 'charge', 20);
  let hp = P().hp;
  until(() => {
    if (b.state === 'charge' && Math.abs(wrap(P().x, b.x)) < 2.8) input._touchJump = true;
    return b.state === 'stuck';
  }, 5);
  input._touchJump = false;
  ok(b.state === 'stuck' && P().hp >= hp, 'jumped, it goes under him and gets stuck');

  ({ b, floor } = setUp());
  // One block to stand on.
  const px = Math.floor(P().x);
  for (let dx = -3; dx <= 0; dx++) W.setTile(s.world, px + dx, floor - 1, BLOCK.STONE);
  P().y = floor - 1;
  hp = P().hp;
  ok(until(() => b.state === 'charge', 20), 'it charges at him up the step');
  ok(until(() => b.state === 'stuck', 6) && P().hp >= hp, 'a step up stops it, and he is not touched');
  ok(b.y === floor, 'it does not climb the step in a charge');

  ({ b } = setUp());
  until(() => b.state === 'charge', 20);
  const { dir } = b;
  P().x = b.x - dir * 3;
  const xs = [];
  until(() => { xs.push(b.x); return b.state !== 'charge'; }, 5);
  ok(xs.every((x, i) => !i || wrap(xs[i - 1], x) * dir >= 0), 'a charge goes one way and never turns');
});

await section('The knot takes it, the rest hardly', async () => {
  const { b } = setUp();
  until(() => b.state === 'wander', 5);
  P().x = b.x - 2;
  P().attackCd = 0;
  let hp = b.hp;
  GC.doPlayerAttack(s);
  const glance = hp - b.hp;
  until(dodging(b, 'stuck'), 30);
  P().x = b.x - b.dir * 2;
  P().y = b.y;
  P().attackCd = 0;
  P().facing = -1;
  hp = b.hp;
  const wear = s.inv.hotbar[0].durability ?? 180;
  GC.doPlayerAttack(s);
  const full = hp - b.hp;
  ok(glance > 0 && full >= glance * 3, `stuck ${full}, otherwise ${glance}`);
  ok(s.inv.hotbar[0].durability === wear - 1, 'and the sword wears by that one hit');
  P().x = b.x + 9;
  P().attackCd = 0;
  hp = b.hp;
  GC.doPlayerAttack(s);
  ok(b.hp === hp, 'out of reach, nothing');
  P().x = b.x - 4;
  GC.gameUpdate(0.001);
  P().attackCd = 0;
  input.tapPlace = { tx: Math.floor(b.x), ty: Math.floor(b.y - 2) };
  Save.setControlMode('kids');
  b.state = 'stuck';
  b.t = 0;
  hp = b.hp;
  ok(until(() => b.hp < hp, 2), 'in kids controls a tap on it walks the last bit and swings');
  Save.setControlMode('classic');
});

/** Hills, steps, walls, pits, ponds and lava either side of `x`. */
function rough(rng, x, floor) {
  let h = 0;
  for (let dx = -30; dx <= 30; dx++) {
    const r = rng();
    if (Math.abs(dx) > 3) h = Math.max(-4, Math.min(3, h + (r < 0.18 ? 1 : r < 0.36 ? -1 : 0)));
    const top = floor + h;
    for (let y = floor - 14; y < floor + 8; y++) W.setTile(s.world, x + dx, y, y >= top ? BLOCK.STONE : BLOCK.AIR);
    if (Math.abs(dx) < 4) continue;
    const k = rng();
    if (k < 0.04) for (let y = top; y < top + 5; y++) W.setTile(s.world, x + dx, y, BLOCK.AIR);
    else if (k < 0.07) W.setTile(s.world, x + dx, top, BLOCK.WATER);
    else if (k < 0.1) W.setTile(s.world, x + dx, top, BLOCK.LAVA);
    else if (k < 0.13) for (let y = top - 3; y < top; y++) W.setTile(s.world, x + dx, y, BLOCK.STONE);
    else if (k < 0.17) W.setTile(s.world, x + dx, top - 1, rng() < 0.5 ? BLOCK.FENCE : BLOCK.CHEST);
    else if (k < 0.2) W.setTile(s.world, x + dx, top - 3 - Math.floor(rng() * 3), BLOCK.PLANKS);
    else if (k < 0.24) W.setTile(s.world, x + dx, top - 1, BLOCK.LEAVES);
  }
}

await section('Long fights over rough ground', async () => {
  const floor = 30;
  const x = Math.floor(P().x);
  let frames = 0;
  let charges = 0;
  const bad = { tiles: 0, home: 0, inside: 0, wet: 0 };
  for (let seed = 1; seed <= 12; seed++) {
    const rng = seededRng(seed);
    rough(rng, x, floor);
    const home = B.spotNear(s.world, x + 0.5, floor, 12, 5);
    if (!home) continue;
    const before = Buffer.from(s.world.tiles.buffer).toString('base64');
    const b = B.makeBramble(home, 1e9);
    const player = { x: home.x, y: floor, w: 0.55, h: 1.55 };
    const env = { world: s.world, player, profile: B.PROFILES[['easy', 'normal', 'hard'][seed % 3]], canHurt: true, rng };
    b.hp = seed % 2 ? b.maxHp : b.maxHp / 3;
    let next = 0;
    for (let t = 0; t < 90; t += DT, frames++) {
      if ((next -= DT) <= 0) {
        next = 1 + rng() * 3;
        player.x = home.x + (rng() - 0.5) * 22;
        player.y = floor - 3 + rng() * 6;
      }
      for (const e of B.stepBramble(b, env, DT)) if (e.type === 'charge') charges++;
      if (b.state === 'gone') break;
      if (b.state === 'asleep') { B.wake(b); continue; }
      if (Math.abs(wrap(b.home.x, b.x)) > B.HOME_RADIUS + 0.01) bad.home++;
      for (let y = Math.floor(b.y - B.BODY.h + 0.05); y <= Math.floor(b.y - 0.05); y++) {
        for (const at of [b.x - 0.35, b.x, b.x + 0.35]) {
          const id = W.getTile(s.world, Math.floor(at), y);
          if (W.isSolid(s.world, Math.floor(at), y) && !(y === Math.floor(b.y - 0.05) && id !== BLOCK.STONE)
            && id !== BLOCK.CHEST) bad.inside++;
        }
      }
      const under = W.getTile(s.world, Math.floor(b.x), Math.floor(b.y + 0.001));
      const at = W.getTile(s.world, Math.floor(b.x), Math.floor(b.y - 0.5));
      const lower = W.getTile(s.world, Math.floor(b.x), Math.floor(b.y + 1.001));
      // Its middle may hang over a single step down, never over more.
      const drop = under === BLOCK.AIR && lower === BLOCK.AIR;
      if ([BLOCK.WATER, BLOCK.LAVA].includes(under) || [BLOCK.WATER, BLOCK.LAVA].includes(at) || drop) bad.wet++;
    }
    if (Buffer.from(s.world.tiles.buffer).toString('base64') !== before) bad.tiles++;
  }
  ok(frames > 20000 && charges > 60, `${Math.round(frames * DT / 60)} minutes of it, ${charges} charges`);
  ok(!bad.tiles, 'it never changed a tile');
  ok(!bad.home, 'it never left its place');
  ok(!bad.inside, 'it was never inside a block ' + bad.inside);
  ok(!bad.wet, 'never in water or lava, never over a drop ' + bad.wet);
});

await section('Built on, dug under', async () => {
  const { b, floor } = setUp();
  until(() => b.state === 'wander', 5);
  const home = { ...b.home };
  b.x = home.x - 6;
  for (let y = floor - 3; y < floor; y++) W.setTile(s.world, Math.floor(b.x), y, BLOCK.STONE);
  frame();
  ok(Math.abs(wrap(home.x, b.x)) < 1, 'built into, it goes home');
  b.x = home.x - 8;
  for (let dx = -2; dx <= 2; dx++) for (let y = floor; y < floor + 4; y++) W.setTile(s.world, Math.floor(b.x) + dx, y, BLOCK.AIR);
  frame();
  ok(Math.abs(wrap(home.x, b.x)) < 1 && b.y === floor, 'the ground dug away, it goes home rather than fall');
});

await section('He falls, or walks away', async () => {
  let { b } = setUp();
  until(dodging(b, 'stuck'), 30);
  P().x = b.x - 2;
  P().attackCd = 0;
  GC.doPlayerAttack(s);
  ok(b.hp < b.maxHp, 'hurt a little');
  P().hp = -5;
  frame();
  ok(b.state === 'asleep' && b.hp === b.maxHp && b.x === b.home.x && P().hp === P().maxHp, 'he falls: it is home, asleep and whole');
  ok(!s.bramble.fighting, 'and no bar is up');
  P().x = b.x - 3;
  until(() => false, 8);
  ok(b.state === 'asleep', 'it sleeps on, however near he comes');
  GC.doPlayerAttack(s);
  ok(b.hp === b.maxHp && !s.bramble.tapped(Math.floor(b.x), Math.floor(b.y - 1)), 'and a sleeping one is not hit');

  ({ b } = setUp());
  until(() => b.state === 'wander', 5);
  b.hp -= 100;
  P().x = b.home.x + 21;
  P().y = b.home.y;
  const away = () => { P().x = b.home.x + 21; return b.state === 'asleep'; };
  ok(!until(away, 2), 'a step too far for a moment is nothing');
  ok(until(away, 4) && b.hp === b.maxHp, 'gone for longer, it sleeps, healed');
  ({ b } = setUp());
  P().x = b.home.x + 60;
  frame();
  ok(b.state === 'asleep', 'and at once when he is far off');
});

await section('Peaceful to everyone else', async () => {
  const { b } = setUp();
  T.spawnKind(s, 'spawn_sheep', 2);
  T.spawnKind(s, 'spawn_redpanda', 1);
  s.ents.animals[0].tame = true;
  s.ents.animals.forEach((a, i) => { a.x = b.x - i * 0.5; });
  s.ents.critters.push({ kind: 'rabbit', x: b.x, y: b.y, vx: 1, hp: 8, w: 0.55, h: 0.55, facing: 1, anim: 0, hop: 0 });
  const theirs = [...s.ents.animals, ...s.ents.critters];
  const picture = () => theirs.map(a => (s.ents.animals.includes(a) || s.ents.critters.includes(a) ? a.hp : 'gone')).join();
  const before = picture();
  for (let t = 0; t < 20; t += DT) { P().hp = P().maxHp; frame(); }
  ok(theirs.length === 4 && picture() === before, 'no animal or pet is hurt');
  ok(!s.ents.hostiles.includes(b) && !s.ents.animals.includes(b), 'and it is none of the ordinary creatures');
});

await section('Creative', async () => {
  const { b } = setUp('creative');
  let low = P().maxHp;
  for (let t = 0; t < 25; t += DT) { frame(); low = Math.min(low, P().hp); }
  ok(low === P().maxHp, 'he is not hurt');
  b.state = 'stuck';
  b.t = 0;
  b.hp = 1;
  P().x = b.x - 2;
  P().y = b.y;
  P().attackCd = 0;
  s.world.meta.milestones = Object.create(null);
  GC.doPlayerAttack(s);
  ok(b.state === 'beaten' && K.forestHeart(s.world.meta) === 'dim', 'but can beat it, and gets the heart');
  s.difficultyId = 'normal';
});

await section('The Forest Heart', async () => {
  F.dismiss(s);
  arena(s);
  s.difficultyId = 'normal';
  const meta = s.world.meta;
  meta.milestones = Object.create(null);
  ok(K.forestHeart(meta) === null && !K.lightForestHeart(meta), 'none to begin with, and nothing to light');
  s.inv.hotbar.fill({ id: BLOCK.DIRT, count: 99 });
  s.inv.bag.fill({ id: BLOCK.STONE, count: 99 });
  const bag = JSON.stringify([s.inv.hotbar, s.inv.bag]);
  ok(K.giveForestHeart(meta) && K.forestHeart(meta) === 'dim', 'given with the bag full');
  ok(!K.giveForestHeart(meta), 'never twice');
  ok(JSON.stringify([s.inv.hotbar, s.inv.bag]) === bag, 'it takes no slot: nothing to drop, sell, store or craft with');
  const { RECIPES } = await load('js/content/recipes.js');
  const { creativeCatalog } = await load('js/core/difficulty.js');
  ok(!RECIPES.some(r => [r.out, ...r.in].some(([id]) => String(id).includes('forest'))) && !creativeCatalog().some(id => String(id).includes('forest_heart')),
    'and is in no recipe or list of items');
  P().hp = -5;
  frame();
  ok(K.forestHeart(meta) === 'dim', 'kept through a fall');
  await T.runDebug(s, 'awardsNone');
  ok(K.forestHeart(s.world.meta) === 'dim', 'and through locking the milestones');

  GC.gameUpdate(0.001);
  Save.persistSession(s.world, s.player, s.inv, s.timeOfDay, s.stats, s.ents, s.difficultyId);
  const id = Save.activeWorldId;
  const { readWorldText } = await load('js/save/worldStore.js');
  const text = readWorldText(id);
  ok(!/bramble/i.test(text), 'the save holds nothing of Old Bramble');
  const made = await Back.packBackup([{ id, meta: Save.getWorldMeta(id), save: text }], Save.library.players);
  const read = await Back.readBackup(made.text);
  const inNew = Back.bringIn(read.worlds[0]);
  const back = JSON.parse(readWorldText(inNew.id)).world.meta;
  ok(K.forestHeart(deserializeMeta(back)) === 'dim', 'it survives a backup and import');
  ok(K.forestHeart(deserializeMeta(serializeMeta(deserializeMeta(back)))) === 'dim', 'and another save and load');
  ok(back.milestones[K.FOREST_HEART] === 'dim', 'kept where older versions of the game copy everything');

  const old = JSON.parse(JSON.stringify(serializeMeta(s.world.meta)));
  delete old.milestones[K.FOREST_HEART];
  ok(K.forestHeart(deserializeMeta(old)) === null && K.forestHeart(deserializeMeta({})) === null && K.forestHeart(deserializeMeta(null)) === null,
    'old saves load, without one');
  ok(K.lightForestHeart(s.world.meta) && K.forestHeart(deserializeMeta(serializeMeta(s.world.meta))) === 'lit', 'the shrine can light it, and it stays lit');
});

await section('A reload', async () => {
  setUp();
  Save.persistSession(s.world, s.player, s.inv, s.timeOfDay, s.stats, s.ents, s.difficultyId);
  const t = await GC.enterPlay(true, { worldSizeId: 'tour', difficultyId: 'normal', input });
  ok(t !== s && !t.bramble && !t.ui.boss, 'it is gone');
  GC.swapSession(s);
});

await section('The debug menu', async () => {
  setUp();
  F.dismiss(s);
  const { getOption } = await load('js/content/debug.js');
  ok(['brambleWake', 'brambleAway', 'forestHeart'].every(id => getOption(id) && !getOption(id).look), 'all three wait for the safety copy');
  s.autoCopy = null;
  let r = await T.runDebug(s, 'brambleWake');
  ok(r.ok && s.bramble && kept.size > 0, `wakes it, after the safety copy: "${r.msg}"`);
  r = await T.runDebug(s, 'brambleAway');
  ok(r.ok && !s.bramble && !s.ui.boss, `sends it away: "${r.msg}"`);
  s.world.meta.milestones = Object.create(null);
  await T.runDebug(s, 'forestHeart');
  ok(K.forestHeart(s.world.meta) === 'dim', 'gives the heart');
  await T.runDebug(s, 'forestHeart');
  ok(K.forestHeart(s.world.meta) === null, 'and takes it');
  await T.runDebug(s, 'brambleWake');
  await T.runDebug(s, 'removeAll');
  ok(!s.bramble, 'Remove them all takes it too');
  // Nowhere to stand: in the middle of rock.
  const at = standSpot(s.world, P().x, P().y) || P();
  for (let dx = -20; dx <= 20; dx++) for (let y = Math.floor(at.y) - 12; y < Math.floor(at.y) + 12; y++) W.setTile(s.world, Math.floor(at.x) + dx, y, BLOCK.STONE);
  r = await T.runDebug(s, 'brambleWake');
  ok(!s.bramble && /No room/.test(r.msg), `with no room it says so: "${r.msg}"`);
});

await section('The bar and the bag fit every screen', async () => {
  const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const inside = (a, W_, H_) => a.x >= 0 && a.y >= 0 && a.x + a.w <= W_ && a.y + a.h <= H_;
  for (const [w, h] of [[390, 600], [640, 400], [844, 390], [1100, 400], [640, 440], [390, 844]]) {
    let fine = true;
    for (let cheats = 0; cheats <= 7; cheats++) {
      const bar = H.bossBarRect(w, h, { cheats });
      const c = H.chromeLayout(w, h, { cheats });
      const mini = { x: w - 112, y: 0, w: 112, h: 96 };
      const buttons = [c.menu, c.bag, c.craft, c.blocks, c.fly, c.act, c.turn, ...c.cheats, c.undo];
      if (!inside(bar, w, h) || bar.w < 150 || over(bar, mini) || buttons.some(b => over(bar, b))) fine = false;
    }
    ok(fine, `${w}x${h}: the health bar is on the screen and clear of every button`);
    for (const tabs of [2, 3]) {
      const f = M.menuFrame(w, h, tabs, true);
      ok(!f.tabs.some(t => over(t, f.keepsake)) && !over(f.close, f.keepsake) && f.keepsake.w >= 34 && f.tabs.every(t => t.w >= 70),
        `${w}x${h}, ${tabs} tabs: the Forest Heart has a place of its own`);
    }
  }
});

finish('Old Bramble');
