/** Old Bramble in the real game: fingers on the screen, and what is drawn. */
import { start, arena, setup, ok } from './lib/play.mjs';
import { hook, until, finish, SHOTS } from './lib/gamePage.mjs';

for (const [width, height] of [[844, 390], [390, 600]]) {
  console.log(`\n${width}x${height}`);
  const g = await start({ width, height });
  const { page, step, tap, tapStage, run, clean, changed } = g;
  // The game's frames are in hand only once the browser has offered one.
  await page.waitForFunction(() => window.__held() > 0, null, { polling: 20 });
  await arena(page);
  const wake = () => page.evaluate(async () => {
    const F = await import('/js/entities/brambleFight.js');
    const s = window.__s();
    s.inv.hotbar[0] = { id: 'stone_sword', count: 1 };
    s.player.facing = 1;
    return F.wakeBramble(s, () => 0.5);
  });
  const boss = (fn) => page.evaluate(`(() => { const s = window.__s(), b = s.bramble && s.bramble.b; return (${fn})(s, b); })()`);
  const state = (name, max = 900) => run((n) => window.__s().bramble.b.state === n, max, name);
  const near = (b) => ({ x: b.x, y: b.y });
  ok((await wake()).ok, 'woken');
  ok(await state('wander'), 'it gets up');

  const box = await boss((s, b) => {
    const ts = window.__m.C.TILE * (s.cam.zoom || 1);
    const x = window.__m.C.W / 2 + window.__m.W.wrapDeltaX(s.cam.x, b.x) * ts;
    const y = window.__m.C.H / 2 + (b.y - s.cam.y) * ts;
    return { x: x - ts, y: y - ts * 2.5, w: ts * 2, h: ts * 2, onScreen: x > 0 && x < window.__m.C.W };
  });
  ok(box.onScreen, 'it stands where he can see it');
  const drawn = await changed(box, () => { window.__kept = window.__s().ui.boss; window.__s().ui.boss = null; },
    () => { window.__s().ui.boss = window.__kept; });
  ok(drawn > box.w * box.h * 0.4, `and is drawn there (${drawn} points)`);
  const bar = await page.evaluate(async () => (await import('/js/render/hudLayout.js')).bossBarRect(window.__m.C.W, window.__m.C.H));
  const lost = await changed(bar, () => { window.__s().bramble.b.hp = 1; }, () => { const b = window.__s().bramble.b; b.hp = b.maxHp; });
  ok(lost > bar.w * 4, `its health shows at the top (${lost} points)`);

  ok(await state('windup'), 'it winds up');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/bramble-windup-${width}.png` });
  // The JUMP pad as it comes.
  ok(await run(() => {
    const s = window.__s();
    const b = s.bramble.b;
    return b.state === 'charge' && Math.abs(window.__m.W.wrapDeltaX(s.player.x, b.x)) < 2.9;
  }, 600), 'it charges');
  const jump = await page.evaluate(async () => {
    const { JUMP } = await import('/js/render/hudLayout.js');
    return window.__client(window.__m.C.W - JUMP.right, window.__m.C.H - JUMP.up, false);
  });
  const hp = await boss(s => s.player.hp);
  // A finger rests on the pad for a moment.
  const finger = await g.context.newCDPSession(page);
  await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [jump] });
  await step(8);
  await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  ok(await state('stuck'), 'jumped over, it gets stuck');
  ok(await boss(s => s.player.hp) === hp, 'and he was not touched');

  // Beside the knot, then the HIT button.
  await boss((s, b) => Object.assign(s.player, { x: b.x - b.dir * 2.2, y: b.y, vx: 0, vy: 0, fallDist: 0, attackCd: 0 }));
  await step(5);
  const hit = await page.evaluate(async () => {
    const { attackPad } = await import('/js/render/hudLayout.js');
    const pad = attackPad(false);
    return window.__client(window.__m.C.W - pad.right, window.__m.C.H - pad.up, false);
  });
  let was = await boss((s, b) => b.hp);
  await tap(hit, 4);
  const first = was - await boss((s, b) => b.hp);
  ok(first >= 10, `the HIT button strikes the knot (${first})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/bramble-stuck-${width}.png` });

  await step(30);
  await boss((s) => { s.player.attackCd = 0; });
  was = await boss((s, b) => b.hp);
  const at = near(await boss((s, b) => ({ x: b.x, y: b.y })));
  await tap(await page.evaluate(([x, y]) => window.__client(x, y - 1.6, true), [at.x, at.y]), 4);
  ok(await run((w) => window.__s().bramble.b.hp < w, 120, was), 'and so does a tap on it');

  await boss((s, b) => Object.assign(b, { state: 'stuck', t: 0, hp: 1 }));
  await boss((s, b) => Object.assign(s.player, { x: b.x - 2.2, y: b.y, vx: 0, vy: 0, attackCd: 0 }));
  await step(30);
  await tap(hit, 4);
  ok(await boss((s, b) => b.state) === 'beaten', 'the last blow');
  ok(await run(() => !window.__s().bramble, 300), 'it falls apart and is gone');

  // The bag: the heart is there, and says what it is.
  await g.button('#btnBag', 4);
  const chip = await page.evaluate(() => window.__s().ui.bagHit.find(h => h.kind === 'keepsake'));
  ok(chip && chip.w >= 34, 'the Forest Heart is in the backpack');
  const info = await page.evaluate(async () => (await import('/js/render/menuLayout.js')).bagLayout(window.__m.C.W, window.__m.C.H).info);
  const words = await changed(info, () => { window.__s().ui.keepLook = true; }, () => { window.__s().ui.keepLook = false; });
  ok(words > 200, 'with words of its own');
  await tapStage(chip.x + chip.w / 2, chip.y + chip.h / 2, 3);
  ok(await page.evaluate(() => window.__s().ui.keepLook === true && !window.__s().ui.invPick), 'a tap on it looks at it, and picks nothing up');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/bramble-bag-${width}.png` });
  await page.evaluate(() => { window.__s().ui.bagOpen = false; });

  await wake();
  await step(10);
  await clean('the fight');
  await page.evaluate(async () => {
    const s = window.__s();
    (await import('/js/save/save.js')).persistSession(s.world, s.player, s.inv, s.timeOfDay, s.stats, s.ents, s.difficultyId);
  });
  await page.reload();
  await hook(page);
  await page.tap('#btnSingleplayer');
  await page.tap('.world-card:not(.create-card-tile)');
  if (await page.isVisible('#btnPlayWorld')) await page.tap('#btnPlayWorld');
  await until(page, () => window.__s());
  await setup(page);
  ok(await page.evaluate(() => !window.__s().bramble), 'after a reload it is gone');
  ok(await page.evaluate(async () => (await import('/js/interact/keepsakes.js')).forestHeart(window.__s().world.meta) === 'dim'),
    'and the Forest Heart is not');
  await clean('after the reload');
  await g.context.close();
}
finish('Old Bramble play');
