/**
 * Animals and things played with as a child does it, by tapping the world and
 * the buttons in a real Chrome, checking what came of it each time.
 */
import { section, finish } from './lib/gamePage.mjs';
import { start, setup, arena, ok } from './lib/play.mjs';
import { leaveWorld } from './lib/leave.mjs';

const t = await start();
const { page, step, tapTile, tapSlot, press, button, run, clean } = t;

const get = (fn, arg) => page.evaluate(fn, arg);
const toast = () => get(() => window.__s().ui.toast);
const count = (id) => get((id) => window.__m.inv.countItem(window.__s().inv, id), id);
const give = (slot, id, n) => get(([slot, id, n]) => window.__give(slot, id, n), [slot, id, n]);
/** A still animal `dx` along; `name` is how the test finds it again. */
const animal = (name, kind, dx, extra) => get(([name, kind, dx, extra]) => {
  const s = window.__s();
  const a = window.__m.animals.makeAnimal(kind, window.__at.x + dx + 0.5, window.__at.floor);
  Object.assign(a, { timer: 1e9, state: 'idle', need: 2, mark: name }, extra);
  s.ents.animals.push(a);
  (window.__pets ||= {})[name] = a;
  window.__run(2);
}, [name, kind, dx, extra || {}]);
const pet = (name) => get((name) => {
  const a = window.__s().ents.animals.find(a => a === window.__pets[name]);
  return a && { x: a.x - window.__at.x, tame: !!a.tame, fed: a.fed, hp: a.hp, name: a.name || '', ridden: !!a.ridden };
}, name);
const tapPet = async (name, n) => {
  const a = await pet(name);
  await tapTile(Math.floor(a.x), 1, n);
};
/** The animal's eating is over, and so is the message. */
const settle = () => step(70);
const notes = () => get(async () => {
  if (!window.__sounds) {
    window.__sounds = [];
    (await import('/js/audio/audio.js')).watchSounds((name) => window.__sounds.push(name));
  }
  return window.__sounds.splice(0);
});

await arena(page);

await section('a sheep, near and then far', async () => {
  await animal('sheep', 'sheep', 2);
  await tapPet('sheep');
  ok(/Hold some Wheat/.test(await toast()) && !(await pet('sheep')).fed && (await pet('sheep')).hp === 8,
    'an empty hand is told what it likes, and does not hurt it');
  await give(0, await get(() => window.__m.B.STONE), 5);
  await tapPet('sheep');
  ok((await pet('sheep')).hp === 8 && (await pet('sheep')).fed === 0, 'a block in hand leaves it alone too');

  await arena(page);
  await animal('sheep', 'sheep', 2);
  await give(0, 'wheat', 4);
  await tapPet('sheep');
  ok((await pet('sheep')).fed === 1 && await count('wheat') === 3, 'fed once from close by: one wheat gone');
  await settle();

  await arena(page);
  await animal('sheep', 'sheep', 9, { fed: 1 });
  await give(0, 'wheat', 3);
  await tapPet('sheep');
  const away = await get(() => window.__s().player.x - window.__at.x);
  ok(away < 3 && !(await pet('sheep')).tame, 'tapped far off, he has not reached it yet');
  ok(await run(() => window.__pets.sheep.tame, 600), 'he walks over and it is tame');
  const near = await get(() => window.__pets.sheep.x - window.__s().player.x);
  ok(Math.abs(near) < 3 && await count('wheat') === 2, 'he is beside it, and it cost one wheat');
  await settle();

  await tapSlot(1);
  await tapPet('sheep');
  ok(await count('wool') === 2, 'an empty hand takes its wool: two in the bag');
  await settle();
  await tapPet('sheep');
  ok(await count('wool') === 2 && /growing back/.test(await toast()), 'and no more until it grows back');
  await clean('sheep');
});

await section('a cow and a chicken', async () => {
  await arena(page);
  await animal('cow', 'cow', 2, { need: 1 });
  await give(0, 'wheat', 2);
  await tapPet('cow');
  ok((await pet('cow')).tame, 'the cow is tame');
  await settle();
  await give(1, 'bucket', 1);
  await tapSlot(1);
  await tapPet('cow');
  ok(await count('bucket_milk') === 1 && await count('bucket') === 0, 'the bucket comes back full of milk');

  await arena(page);
  await animal('hen', 'chicken', -2, { need: 1 });
  await give(0, 'seed_wheat', 2);
  await tapPet('hen');
  ok((await pet('hen')).tame, 'the chicken is tame');
  await settle();
  await tapSlot(1);
  await tapPet('hen');
  ok(await count('egg') === 1, 'its egg is in the bag');
  await clean('cow and chicken');
});

await section('a donkey to ride', async () => {
  await arena(page);
  await animal('donkey', 'donkey', 2, { need: 1 });
  await give(0, 'carrot', 2);
  await tapPet('donkey');
  ok((await pet('donkey')).tame && await count('carrot') === 1, 'one carrot makes a friend');
  await settle();
  await tapPet('donkey');
  ok((await pet('donkey')).ridden && await get(() => !!window.__s().player.ride), 'tapped again, he is in the saddle');
  await step(30);
  const word = await page.textContent('#btnTouchAct .lbl');
  ok(word === 'Get off', `the button says Get off (${word})`);
  await button('#btnTouchAct', 30);
  ok(!(await pet('donkey')).ridden && await get(() => !window.__s().player.ride && window.__s().player.onGround),
    'the button puts him on his feet beside it');

  await arena(page);
  await animal('donkey', 'donkey', 9, { tame: true });
  await tapPet('donkey');
  ok(await run(() => !!window.__s().player.ride, 600), 'a friend tapped far off is walked to and ridden');
  await button('#btnTouchAct', 30);
  await clean('donkey');
});

await section('a red panda gets a name', async () => {
  await arena(page);
  await animal('panda', 'redpanda', 2, { need: 1 });
  const bamboo = await get(() => window.__m.B.BAMBOO);
  await give(0, bamboo, 2);
  await tapPet('panda');
  const p = await pet('panda');
  ok(p.tame && await get((n) => window.__m.animals.PANDA_NAMES.includes(n), p.name), `tame, and named ${p.name}`);
  ok((await toast()).startsWith(p.name), 'the message says its name');
  await settle();
  await tapSlot(1);
  await tapPet('panda');
  ok(/gentle pat/.test(await toast()), 'and it can be petted');
  await clean('red panda');
});

// ------------------------------------------------------------------ things

await section('the grappling hook', async () => {
  await arena(page);
  await get(() => window.__set(4, 6, window.__m.B.STONE));
  await give(0, 'grapple_hook', 1);
  await tapTile(4, 6, 3);
  ok(await get(() => !!window.__s().player.grapple), 'tapping a high block throws it');
  ok(await run(() => !window.__s().player.grapple, 300), 'the pull ends');
  const at = await get(() => ({ up: window.__at.floor - window.__s().player.y, along: window.__s().player.x - window.__at.x }));
  ok(at.up > 3 && at.along > 2, `he is pulled up to it (${at.along.toFixed(1)} along, ${at.up.toFixed(1)} up)`);

  await arena(page);
  await get(() => window.__set(3, 4, window.__m.B.STONE));
  await give(0, 'grapple_hook', 1);
  await step(10);
  ok(await page.textContent('#btnTouchAct .lbl') === 'Hook', 'facing a high block the button says Hook');
  await button('#btnTouchAct', 3);
  ok(await run(() => window.__at.floor - window.__s().player.y > 1, 300), 'and pressing it pulls him');
  await clean('grappling hook');
});

await section('a firework', async () => {
  await arena(page);
  await give(0, 'firework', 3);
  await step(5);
  await notes();
  await button('#btnTouchAct', 3);
  ok(await count('firework') === 2 && await get(() => window.__s().ui.fireworks.length === 1), 'Launch sends one up and uses it');
  let heard = await notes();
  ok(heard.includes('whistle'), 'with a whistle');
  ok(await run(() => window.__sounds.includes('bang'), 200), 'and a bang when it bursts');
  await notes();
  ok(await run(() => !window.__s().ui.fireworks.length, 300), 'then the sky is clear again');
  await tapTile(0, 1, 3);
  ok(await get(() => window.__s().ui.fireworks.length === 1) && await count('firework') === 1, 'tapping himself sets one off too');

  await run(() => !window.__s().ui.fireworks.length, 300);
  await get(() => window.__set(0, 4, window.__m.B.STONE));
  await button('#btnTouchAct', 3);
  ok(await count('firework') === 1 && /outside/.test(await toast()), 'under a roof nothing is used');
  await clean('firework');
});

await section('a Heart Crystal', async () => {
  await arena(page);
  await give(0, 'heart_crystal', 2);
  const before = await get(() => window.__s().player.maxHp);
  await step(5);
  await button('#btnTouchAct');
  const after = await get(() => window.__s().player.maxHp);
  ok(after > before && await count('heart_crystal') === 1, `Use gives one more heart (${before} to ${after})`);
  await tapTile(0, 1);
  ok(await get((a) => window.__s().player.maxHp > a, after) && await count('heart_crystal') === 0, 'and tapping himself does too');
  await clean('heart crystal');
});

await section('making a bench better', async () => {
  await arena(page);
  await get(() => {
    const s = window.__s();
    const { B, inv } = window.__m;
    window.__set(2, 1, B.WORKBENCH);
    for (const [id, n] of [[B.STONE, 20], ['copper_ingot', 6], ['iron_ingot', 8], ['gold_ingot', 6]]) inv.addItem(s.inv, id, n);
  });
  for (const [id, to, stone] of [['bench_up2', 'BENCH2', 8], ['bench_up3', 'BENCH3', 8]]) {
    await button('#btnCraft', 3);
    await press('craftHit', { kind: 'upgrade', id });
    await press('craftHit', { kind: 'doUpgrade' });
    ok(await get((to) => window.__tile(2, 1) === window.__m.B[to], to), `the bench on the ground is now ${to}`);
    ok(await count(await get(() => window.__m.B.STONE)) === stone, `${to}: it was paid for`);
    await press('craftHit', { kind: 'close' });
  }
  ok(await count('copper_ingot') === 2 && await count('iron_ingot') === 2 && await count('gold_ingot') === 2, 'ingots paid too');
  await clean('bench');
});

/** A pool three deep, from two along. */
const pool = () => get(() => {
  for (let dx = 2; dx <= 10; dx++) for (let up = -2; up <= 0; up++) window.__set(dx, up, window.__m.B.WATER);
  window.__run(30);
});

await section('a boat', async () => {
  await arena(page);
  await pool();
  await give(0, 'boat', 1);
  // Past the news of the new recipe.
  await step(60);
  // Two blocks of ground between him and the pool: too far.
  await get(() => { window.__s().player.x = window.__at.x - 0.5; window.__run(5); });
  await tapTile(-1, 1, 5);
  ok(await get(() => !window.__s().player.inBoat) && /Get next to water/.test(await toast()), 'away from water he is told to get next to it');
  await get(() => { Object.assign(window.__s().player, { x: window.__at.x + 3.5, y: window.__at.floor + 0.6 }); window.__run(5); });
  await tapTile(4, 0, 30);
  ok(await get(() => window.__s().player.inBoat) && await count('boat') === 0, 'in the water, a tap with it gets him aboard');
  ok(await page.textContent('#btnTouchAct .lbl') === 'Leave', 'the button says Leave');
  await button('#btnTouchAct', 30);
  ok(await get(() => !window.__s().player.inBoat) && await count('boat') === 1, 'Leave gets him out with the boat in his bag');
  await clean('boat');
});

await section('the fishing rod, cast to catch', async () => {
  await arena(page);
  await pool();
  await give(0, 'fishing_rod', 1);
  await tapTile(4, 0, 30);
  ok(await get(() => !!window.__s().fishing), 'a tap on the water casts');
  await step(20);
  await tapTile(4, 0);
  ok(await get(() => !window.__s().fishing) && /Not yet/.test(await toast()), 'pulling too soon brings up nothing');
  await button('#btnTouchAct');
  ok(await get(() => !!window.__s().fishing), 'the button casts too');
  ok(await run(() => window.__s().fishing && window.__s().fishing.state === 'bite', 600), 'the float dips');
  await step(2);
  ok(await page.textContent('#btnTouchAct .lbl') === 'Pull!', 'the button says Pull!');
  await get(() => { Math.random = () => 0.5; });
  await button('#btnTouchAct');
  await get(() => { Math.random = window.__random; });
  ok(await count('fish') === 1 && /Silver Fish/.test(await toast()), 'a silver fish is in the bag');
  await clean('fishing');
});

await section('armor, lamps and a sign', async () => {
  await arena(page);
  await give(0, 'diamond_helmet', 1);
  await tapTile(0, 1, 5);
  ok(await get(() => window.__s().inv.worn.some(w => w && w.id === 'diamond_helmet')), 'tapping himself with a helmet puts it on');

  const ids = await get(() => ({ torch: window.__m.B.TORCH, lantern: window.__m.B.LANTERN }));
  await give(0, ids.torch, 2);
  await tapTile(2, 1, 5);
  ok(await get(() => window.__tile(2, 1) === window.__m.B.TORCH), 'a torch goes down beside him');
  await get(() => { window.__set(9, 1, window.__m.B.AIR); window.__set(-2, 3, window.__m.B.STONE); });
  await give(1, ids.lantern, 3);
  await tapSlot(1);
  await tapTile(-2, 2, 5);
  ok(await get(() => window.__tile(-2, 2) === window.__m.B.LANTERN), 'a lantern hangs under a block');
  await tapTile(9, 1, 5);
  ok(await run(() => window.__tile(9, 1) === window.__m.B.LANTERN, 600), 'and one tapped far off is walked to and put down');
  await clean('armor and lamps');
});

await section('a trampoline', async () => {
  await arena(page);
  await get(() => {
    window.__set(0, 0, window.__m.B.TRAMPOLINE);
    window.__s().player.y -= 4;
  });
  await notes();
  ok(await run(() => window.__s().player.vy < -3, 200), 'landing on it throws him up');
  const heard = await notes();
  ok(heard.includes('bounce'), 'with a boing');
  await clean('trampoline');
});

await section('what was done is still there next time', async () => {
  await arena(page);
  await animal('friend', 'redpanda', 3, { tame: true, name: 'Mochi' });
  await animal('woolly', 'sheep', -3, { tame: true });
  await give(2, 'wool', 7);
  await leaveWorld(s => button(s, 3));
  ok(await page.isVisible('#screenWorlds') && await get(() => !window.__s()), 'the menu button saves and goes to the world list');
  await page.reload();
  await page.evaluate(async () => {
    const m = await import('/js/session/index.js');
    window.__s = () => m.getSession();
  });
  await page.tap('#btnSingleplayer');
  await page.tap('.world-card:not(.create-card-tile)');
  await page.tap('#btnPlayWorld');
  await page.waitForFunction(() => !!window.__s(), null, { polling: 30 });
  await setup(page);
  const got = await get(() => {
    const s = window.__s();
    return {
      panda: s.ents.animals.find(a => a.kind === 'redpanda' && a.tame)?.name,
      sheep: s.ents.animals.some(a => a.kind === 'sheep' && a.tame),
      wool: window.__m.inv.countItem(s.inv, 'wool'),
    };
  });
  ok(got.panda === 'Mochi' && got.sheep && got.wool === 7, `friends, the name and the wool came back (${JSON.stringify(got)})`);
  await clean('saved and loaded');
});

// ------------------------------------------------------------------ Creative

const c = await start({ creative: true });
await section('Creative: throwing a picked thing away', async () => {
  await arena(c.page);
  await c.page.evaluate(() => {
    const s = window.__s();
    window.__give(2, window.__m.B.STONE, 5);
    s.ui.creativeOpen = false;
  });
  await c.button('#btnCreative', 5);
  const slot = await c.page.evaluate(() => {
    const h = window.__s().ui.creativeHit.find(h => h.from === 'hotbar' && h.i === 2);
    return h && { x: h.x + h.w / 2, y: h.y + h.h / 2 };
  });
  await c.tapStage(slot.x, slot.y, 3);
  ok(await c.page.evaluate(() => window.__s().ui.invPick?.i === 2), 'tapping a thing in his hotbar picks it up');
  // Anywhere on the window with nothing on it.
  const bare = await c.page.evaluate(() => {
    const hits = window.__s().ui.creativeHit;
    const win = hits.find(h => h.kind === 'void');
    const inside = (h, x, y) => x >= h.x - 4 && x <= h.x + h.w + 4 && y >= h.y - 4 && y <= h.y + h.h + 4;
    for (let y = win.y + 6; y < win.y + win.h - 6; y += 6) {
      for (let x = win.x + 6; x < win.x + win.w - 6; x += 6) if (!hits.some(h => h !== win && inside(h, x, y))) return { x, y };
    }
    return null;
  });
  await c.tapStage(bare.x, bare.y, 3);
  ok(await c.page.evaluate(() => !window.__s().inv.hotbar[2]), 'a tap on an empty part of the window throws it away');
  await c.clean('creative');
});

finish('play');
