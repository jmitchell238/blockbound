/** The Forest Stone in the real game: taps, keys, the little window, the way in and out. */
import { start, ok } from './lib/play.mjs';
import { finish, SHOTS } from './lib/gamePage.mjs';

for (const [width, height] of [[390, 600], [640, 400], [1180, 820]]) {
  console.log(`\n${width}x${height}`);
  const g = await start({ width, height });
  const { page, step, tap, run, clean, changed } = g;
  await page.waitForFunction(() => window.__held() > 0, null, { polling: 20 });
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}x${height}.png` }); };
  const get = (fn, arg) => page.evaluate(fn, arg);
  /** Stand him `dx` from the stone's left edge, at noon, with nothing hunting him. */
  const beside = async (dx = -2, time = 0.5) => {
    await get(async ([dx, time]) => {
      const F = await import('/js/interact/forestStone.js');
      const s = window.__s();
      const at = F.stoneSpot(s.world);
      window.__stone = at;
      s.ents.hostiles = [];
      s.timeOfDay = time;
      Object.assign(s.player, { x: at.x + dx + 0.5, y: at.y + 3, vx: 0, vy: 0, fallDist: 0 });
      s.input.kidsQueue = [];
      s.input.moveTarget = null;
      s.input.camUserPanned = false;
      s.ui.toastT = 0;
      s.world.meta.guide = null;
      (await import('/js/session/GameController.js')).snapCameraToPlayer(s);
    }, [dx, time]);
    await step(120);
  };
  const stoneAt = (dx = 1.5, dy = 1.5) => get(([dx, dy]) => window.__client(window.__stone.x + dx, window.__stone.y + dy, true), [dx, dy]);
  const open = () => page.isVisible('#shrinePanel');
  const state = () => get(() => {
    const s = window.__s();
    return { paused: !!s.paused, inside: !!s.shrine, x: s.player.x, y: s.player.y, toast: s.ui.toast };
  });
  const words = () => page.textContent('#shrineDoorWords');
  /** Every button of the window: on screen and big. */
  const fits = () => get(([W, H]) => [...document.querySelectorAll('#shrinePanel button:not(.hidden)')].every((b) => {
    const r = b.getBoundingClientRect();
    return r.height >= 33.5 && r.left >= 0 && r.right <= W && r.top >= 0 && r.bottom <= H && b.scrollWidth <= b.clientWidth + 1;
  }), [width, height]);
  const press = async (id) => { await page.tap('#' + id); await step(4); };

  await beside(-2);
  ok(!!(await get(() => window.__stone)), 'this world has a stone');
  const box = await get(() => {
    const a = window.__client(window.__stone.x, window.__stone.y, true);
    const b = window.__client(window.__stone.x + 3, window.__stone.y + 3, true);
    const r = document.getElementById('cv').getBoundingClientRect();
    const k = window.__m.C.W / r.width;
    return { x: (a.x - r.left) * k, y: (a.y - r.top) * k, w: (b.x - a.x) * k, h: (b.y - a.y) * k };
  });
  const drawn = await changed(box, () => { window.__rec = window.__s().world.meta.added; window.__s().world.meta.added = {}; },
    () => { window.__s().world.meta.added = window.__rec; });
  ok(drawn > box.w * box.h * 0.35, `the stone is drawn (${drawn} points)`);
  await shot('asleep');

  await tap(await stoneAt(), 6);
  ok(await open() && /Old Bramble sleeps here/.test(await words()) && await fits(), 'a tap on it asks');
  await shot('window-asleep');
  await press('btnShrineAgain');
  let now = await state();
  ok(!(await open()) && !now.paused && !(await get(() => window.__s().bramble)), 'Not yet: closed, nothing woken');

  for (const key of ['f', 'Escape', 'p']) {
    if (key !== 'f') {
      await page.keyboard.press(key);
      await step(4);
      now = await state();
      ok(!(await open()) && !now.paused && await page.isHidden('#pausePanel'), `${key} closes it without pausing`);
    }
    if (key !== 'p') {
      await page.keyboard.press('f');
      await step(4);
      ok(await open(), 'F opens it');
    }
  }
  await step(4);
  await press('btnShrineNotNow').catch(() => {});

  // The keys have hidden the touch buttons: a finger on the world brings them back.
  await beside(-1);
  await tap(await stoneAt(-4, 0), 4);
  await beside(1);
  ok(await page.textContent('#btnTouchAct') !== null && await page.isVisible('#btnTouchAct'), 'the big button is there');
  await step(30);
  await press('btnTouchAct');
  ok(await open(), 'and touches the stone');
  ok(await page.isHidden('#btnMenu'), 'the buttons stand aside for the window');
  await press('btnShrineNotNow');
  ok(!(await open()) && await page.isVisible('#btnMenu'), 'Close puts them back');

  // A walk over by tap, from further off.
  await beside(-4);
  await tap(await stoneAt(1.5, 2.5), 2);
  ok(await run(() => !document.getElementById('shrinePanel').classList.contains('hidden'), 500), 'a tap from afar walks him there');

  await press('btnShrineGoOn');
  await page.waitForFunction(() => !!window.__s().bramble, null, { polling: 50 });
  await step(20);
  ok(await get(() => Math.abs(window.__m.W.wrapDeltaX(window.__s().bramble.b.x, window.__stone.x + 1.5)) <= 12), 'Wake him: he is beside the stone');
  await shot('bramble');
  await get(() => { window.__s().player.invuln = 99; });
  await beside(1);
  await get(() => { window.__s().bramble.b.state = 'wander'; window.__s().bramble.b.rest = 99; });
  await tap(await stoneAt(1.5, 0.5), 2);
  now = await state();
  ok(!(await open()) && !now.inside, `while he is up nothing opens (${now.toast})`);

  // Won by a hand on the fight: stuck, one blow left, and struck.
  ok(await get(() => {
    const s = window.__s();
    const b = s.bramble.b;
    Object.assign(s.player, { x: b.x - 2.2, y: b.y, vx: 0, vy: 0, attackCd: 0 });
    Object.assign(b, { state: 'stuck', t: 0, hp: 1 });
    return s.bramble.struck();
  }), 'beaten');
  await run(() => !window.__s().bramble, 400);

  await beside(-2);
  await shot('portal');
  await beside(1);
  const stood = await state();
  await tap(await stoneAt(1.5, 0.5), 8);
  ok((await state()).inside, 'the portal leads into the shrine');
  await step(30);
  await press('btnLeaveShrine');
  now = await state();
  ok(!now.inside && Math.abs(now.x - stood.x) < 0.01 && Math.abs(now.y - stood.y) < 0.01, 'and Leave puts him back by the stone');

  await step(30);
  await tap(await stoneAt(1.5, 0.5), 8);
  const door = await get(() => {
    const s = window.__s();
    s.shrine.goto(7);
    s.shrine.solve();
    return s.shrine.rooms[7].exit.x > s.player.x ? 'd' : 'a';
  });
  // Walked through it with a key, and the scene plays itself out.
  await page.keyboard.down(door);
  await run(() => !window.__s().shrine || !!window.__s().shrine.ending, 600);
  await page.keyboard.up(door);
  ok(await run(() => !window.__s().shrine, 900), 'through the last door and home');
  ok(await get(() => window.__s().world.meta.milestones.keep_forest_heart === 'lit' && window.__s().ui.toast === 'The Forest Heart shines!'), 'the heart is lit, and it says so');
  await get(() => { window.__s().world.meta.shrines.forest.best = 754.3; });
  await beside(-2);
  await tap(await stoneAt(-4, 0), 4);
  await shot('done');
  await beside(1);
  await tap(await stoneAt(1.5, 0.5), 8);
  ok(await open() && await words() === 'Best time: 12:34' && await page.textContent('#btnShrineGoOn') === 'Play again' && await fits(), 'Play again, with the best time');
  await shot('window-done');
  await press('btnShrineGoOn');
  ok((await state()).inside, 'which goes in');
  await step(30);
  await press('btnLeaveShrine');

  // Night: the beam, above the stone and nowhere else.
  await beside(-4, 0);
  const sky = await get(() => {
    const p = window.__client(window.__stone.x + 1.5, window.__stone.y, true);
    const r = document.getElementById('cv').getBoundingClientRect();
    const k = window.__m.C.W / r.width;
    return { x: (p.x - r.left) * k - 6, y: 0, w: 12, h: Math.max(8, (p.y - r.top) * k - 8) };
  });
  const lit = await changed(sky, () => { window.__rec = window.__s().world.meta.added; window.__s().world.meta.added = {}; },
    () => { window.__s().world.meta.added = window.__rec; });
  ok(lit > sky.h * 4, `at night a beam stands over it, to the top (${lit} points)`);
  await shot('beam');

  await beside(-2);
  ok(await get(() => window.__s().world.meta.milestones.keep_forest_stone_found === 1), 'found');
  await shot('smallmap');
  await page.keyboard.press('m');
  await step(10);
  ok(await get(() => !!window.__s().ui.mapOpen), 'the big map');
  await shot('bigmap');
  await page.keyboard.press('m');
  await step(4);
  await clean('the whole way');
  await g.context.close();
}
// Creative may pass the fight by.
{
  console.log('\nCreative');
  const g = await start({ width: 640, height: 400, creative: true });
  const { page, step, tap } = g;
  await page.waitForFunction(() => window.__held() > 0, null, { polling: 20 });
  await page.evaluate(async () => {
    const F = await import('/js/interact/forestStone.js');
    const s = window.__s();
    const at = F.stoneSpot(s.world);
    window.__stone = at;
    s.world.meta.guide = null;
    Object.assign(s.player, { x: at.x - 0.5, y: at.y + 3, vx: 0, vy: 0, flying: false });
    (await import('/js/session/GameController.js')).snapCameraToPlayer(s);
  });
  await step(90);
  await tap(await page.evaluate(() => window.__client(window.__stone.x + 1.5, window.__stone.y + 1.5, true)), 6);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/window-creative-640x400.png` });
  ok(await page.textContent('#btnShrineSkip') === 'Skip the fight' && await page.isVisible('#btnShrineSkip'), 'Creative has Skip the fight');
  await page.tap('#btnShrineSkip');
  await step(4);
  ok(await page.evaluate(() => window.__s().world.meta.milestones.keep_forest_heart === 'dim' && !window.__s().bramble), 'which gives the Forest Heart');
  await g.clean('Creative');
  await g.context.close();
}
finish('forest stone play');
