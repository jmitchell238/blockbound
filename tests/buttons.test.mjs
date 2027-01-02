/** Screen buttons: where they are at every size, and what taps on them do, in Chrome. */
import { SHOTS, touchDevice, open, until, frames, ok, section, finish } from './lib/gamePage.mjs';
import { leaveWorld } from './lib/leave.mjs';
import { openExtras } from './lib/extras.mjs';

/** Every screen button shown at once, against each other and everything drawn. */
function placement(page) {
  return page.evaluate(async () => {
    const C = await import('/js/core/constants.js');
    const H = await import('/js/render/hudLayout.js');
    const { W } = C;
    const Hh = C.H;
    const cv = document.getElementById('cv').getBoundingClientRect();
    const k = cv.width / W;
    const units = (r) => ({ x: (r.left - cv.left) / k, y: (r.top - cv.top) / k, w: r.width / k, h: r.height / k });
    const inside = !!window.__s().shrine;
    const buttons = [...document.querySelectorAll('#playChrome button')].map(el => {
      const was = el.classList.contains('hidden');
      el.classList.remove('hidden');
      const r = el.getBoundingClientRect();
      // The other place's buttons are not shown here at all, hidden or not.
      const never = getComputedStyle(el).display === 'none';
      if (was) el.classList.add('hidden');
      return never ? null : { id: el.id, px: Math.min(r.width, r.height), css: r, ...units(r) };
    }).filter(Boolean);
    const bad = [];
    const rects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const circle = (a, c) => Math.hypot(c.x - Math.max(a.x, Math.min(a.x + a.w, c.x)),
      c.y - Math.max(a.y, Math.min(a.y + a.h, c.y))) < c.r;
    const hud = H.hudLayout(W, Hh, 8);
    const boxes = inside ? {} : {
      hotbar: hud.tray,
      hearts: hud.bars.hp,
      hunger: hud.bars.hunger,
      coordinates: { x: H.chromeLayout(W, Hh).menu.x, y: H.chromeLayout(W, Hh).menu.y + H.chromeLayout(W, Hh).menu.h + 2, w: 130, h: 20 },
      // At its widest, as js/render/index.js draws it.
      toast: { x: W > Hh ? 116 : 8, y: H.toastTop(W, Hh), w: W - (W > Hh ? 232 : 16), h: 34 },
      minimap: { x: W - 104, y: 32, w: 96, h: 64 },
    };
    const circles = [];
    for (const flying of inside ? [] : [false, true]) {
      const hit = H.attackPad(flying);
      circles.push([flying ? 'HIT when flying' : 'HIT', W - hit.right, Hh - hit.up, hit.r]);
    }
    circles.push(['stick', H.STICK.x, Hh - H.STICK.up, H.STICK.r], ['JUMP', W - H.JUMP.right, Hh - H.JUMP.up, 50]);
    if (!inside) circles.push(['DOWN', W - H.DOWN_PAD.right, Hh - H.DOWN_PAD.up, H.DOWN_PAD.r]);
    if (inside) {
      // Neither a button nor a thumb on the start, the door, the staff or a sprout.
      const s = window.__s();
      const { cam } = s;
      const room = s.shrine.rooms[s.shrine.room];
      const ts = C.TILE * cam.zoom;
      const spots = [['start', room.start.x, room.start.y - 1, 1, 2], ['door', room.exit.x - 0.5, room.exit.y - 1, 2, 2],
        ...room.parts.map(p => [p.id, p.x, p.y - 0.5, 1, 1.5])];
      for (const [name, x, y, w, h] of spots) {
        const r = { x: (x - cam.x) * ts + W / 2, y: (y - cam.y) * ts + Hh / 2, w: w * ts, h: h * ts };
        if (r.x < 0 || r.y < 0 || r.x + r.w > W || r.y + r.h > Hh) bad.push(`${name} off screen`);
        for (const b of buttons) if (rects(r, b)) bad.push(`${b.id} on ${name}`);
        for (const [pad, cx, cy, cr] of circles) if (circle(r, { x: cx, y: cy, r: cr })) bad.push(`${pad} on ${name}`);
      }
    }
    for (let i = 0; i < buttons.length; i++) {
      const a = buttons[i];
      if (a.px < 44 - 0.5) bad.push(`${a.id} only ${a.px.toFixed(0)}px`);
      if (a.x < 0 || a.y < 0 || a.x + a.w > W + 0.5 || a.y + a.h > Hh + 0.5) bad.push(`${a.id} off screen`);
      for (const [name, r] of Object.entries(boxes)) if (rects(a, r)) bad.push(`${a.id} on ${name}`);
      for (const [name, x, y, r] of circles) {
        // Turn moves aside while he flies (tests/turn.test.mjs looks at that).
        if (a.id === 'btnTurn' && name === 'HIT when flying') continue;
        if (circle(a, { x, y, r })) bad.push(`${a.id} on ${name}`);
      }
      for (const b of buttons.slice(i + 1)) {
        const p = a.css;
        const q = b.css;
        const dx = Math.max(q.left - p.right, p.left - q.right);
        const dy = Math.max(q.top - p.bottom, p.top - q.bottom);
        if (Math.max(dx, dy) < 7.5) bad.push(`${a.id} crowds ${b.id}`);
      }
    }
    const size = Math.min(...buttons.map(b => b.px));
    return { bad: [...new Set(bad)], count: buttons.length, size, ids: buttons.map(b => b.id).sort().join(' ') };
  });
}

await section('Buttons at every size (creative, with cheats)', async () => {
  for (const [w, h] of [[640, 400], [844, 390], [1180, 820], [1280, 800], [1920, 1080], [390, 600], [390, 844], [820, 1180]]) {
    const { context, page, errors, go } = await open(touchDevice(w, h), { creative: true });
    await openExtras(page, go);
    // The button just pressed settles back up.
    await page.waitForTimeout(400);
    await frames(page);
    const r = await placement(page);
    ok(r.count === 13 && r.bad.length === 0 && !errors.length,
      `${w}x${h}: ${r.count} buttons, ${r.size.toFixed(0)}px, clear (${r.bad.slice(0, 5).join(', ') || 'none'}${errors.join('|')})`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/creative-${w}x${h}.png` });
    await context.close();
  }
});

await section('Buttons in a shrine at every size', async () => {
  for (const [w, h] of [[640, 400], [844, 390], [1180, 820], [1280, 800], [1920, 1080], [390, 600], [390, 844], [820, 1180]]) {
    const { context, page, errors, go } = await open(touchDevice(w, h), { creative: true });
    // In by the debug menu, which is also what puts its button on the screen.
    await page.evaluate(async () => (await import('/js/save/save.js')).setDebugEnabled(true));
    await page.keyboard.press('F3');
    await go('#debugTabs [data-tab="shrines"]');
    await go('[data-opt="enterShrine"]');
    await until(page, () => window.__s().shrine?.draw);
    const bad = [];
    let got;
    for (let i = 0; i < 8; i++) {
      await page.evaluate((i) => window.__s().shrine.goto(i), i);
      await openExtras(page, go);
      await page.waitForTimeout(150);
      await frames(page);
      await frames(page);
      got = await placement(page);
      bad.push(...got.bad.map(b => `room ${i + 1}: ${b}`));
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/shrine${i + 1}-${w}x${h}.png` });
    }
    ok(got.ids === 'btnDebugMenu btnExtras btnLeaveShrine btnMenu btnResetRoom btnShrineHelp' && !bad.length && got.size >= 43.5 && !errors.length,
      `${w}x${h}: ${got.count} buttons, ${got.size.toFixed(0)}px, clear (${bad.slice(0, 5).join(', ') || 'none'}${errors.join('|')})`);
    await context.close();
  }
});

await section('Reset and Leave in a shrine', async () => {
  const { context, page, errors, go } = await open(touchDevice(390, 600));
  await page.evaluate(async () => (await import('/js/shrine/session.js')).enterShrine('forest', 1));
  await until(page, () => window.__s().shrine?.draw && window.__s().player.onGround);
  const x = await page.evaluate(() => { const s = window.__s(); const at = s.player.x; s.player.x += 2; return at; });
  await go('#btnResetRoom');
  await until(page, (x) => Math.abs(window.__s().player.x - x) < 0.01, x);
  ok(true, 'Reset puts him back at the start');
  // A tap on the bridge sprout, on the real screen.
  const at = () => page.evaluate(async () => {
    const C = await import('/js/core/constants.js');
    const s = window.__s();
    const r = document.getElementById('cv').getBoundingClientRect();
    const p = s.shrine.engine.sprouts.find(q => q.id === 'bridge');
    const ts = C.TILE * s.cam.zoom;
    return {
      x: r.left + ((p.x + 0.5 - s.cam.x) * ts + C.W / 2) * r.width / C.W,
      y: r.top + ((p.y + 0.2 - s.cam.y) * ts + C.H / 2) * r.height / C.H,
    };
  });
  const spot = await at();
  const stood = await page.evaluate(() => window.__s().player.x);
  await page.touchscreen.tap(spot.x, spot.y);
  await until(page, () => window.__s().shrine.engine.grown.bridge === 9);
  ok(await page.evaluate((x) => { const s = window.__s(); return !(s.input.kidsQueue || []).length && Math.abs(s.player.x - x) < 0.01; }, stood),
    'a finger on the sprout grows the bridge and walks nowhere');
  await page.waitForTimeout(400);
  await go('#btnLeaveShrine');
  await until(page, () => !window.__s().shrine);
  ok(!errors.length, 'Leave goes home (' + (errors.join(' | ') || 'no errors') + ')');
  await context.close();
});

await section('Extras puts the cheat and debug buttons away', async () => {
  for (const [w, h] of [[390, 844], [1180, 820], [844, 390]]) {
    const { context, page, errors, go } = await open(touchDevice(w, h), { creative: true, debug: true });
    const out = () => page.locator('#cheatsChrome button:visible').count();
    const shot = (what) => (SHOTS ? page.screenshot({ path: `${SHOTS}/extras-${what}-${w}x${h}.png` }) : null);
    const press = async () => { await page.waitForTimeout(400); await go('#btnExtras'); await frames(page); };
    await frames(page);
    ok(await out() === 0 && await page.isVisible('#btnExtras'), `${w}x${h}: Extras shows and the five do not`);
    await shot('shut');
    // What is under a finger where each button shows when out.
    await press();
    const spots = await page.$$eval('#cheatsChrome button', all => all.map(e => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }));
    ok(await out() === 5, `${w}x${h}: a press brings out five`);
    await shot('open');
    await press();
    ok(await out() === 0, `${w}x${h}: a second press puts them away`);
    const under = await page.evaluate((spots) => spots.map(([x, y]) => document.elementFromPoint(x, y)?.id), spots);
    ok(under.every(id => id === 'cv'), `${w}x${h}: where they were, a tap reaches the world (${under})`);

    // Nothing a finger does on the buttons reaches the world.
    await page.evaluate(() => {
      window.__reached = 0;
      for (const type of ['pointerdown', 'pointerup']) document.getElementById('cv').addEventListener(type, () => window.__reached++);
    });
    await press();
    await go('#cheatBtnheal');
    await frames(page);
    ok(await out() === 5, `${w}x${h}: they stay out after Heal`);
    await page.waitForTimeout(400);
    await go('#cheatBtndaytime');
    await frames(page);
    ok(await out() === 5 && await page.evaluate(() => window.__reached === 0 && !window.__s().input.kidsQueue?.length),
      `${w}x${h}: and after the clock, with nothing reaching the world`);
    for (const [button, close] of [['#cheatBtnmenu', '#btnCheatPanelBack'], ['#btnDebugMenu', '#btnDebugClose'], ['#btnBag', null]]) {
      await openExtras(page, go);
      await page.waitForTimeout(400);
      await go(button);
      await frames(page);
      if (close) await go(close);
      else await page.evaluate(() => { window.__s().ui.bagOpen = false; });
      await frames(page);
      ok(await out() === 0 && await page.isVisible('#btnExtras'), `${w}x${h}: ${button} opens a window, which puts them away`);
    }
    ok(!errors.length, `${w}x${h}: no errors ${errors.join(' | ')}`);
    await context.close();
  }
  const { context, page } = await open(touchDevice(390, 844));
  await frames(page);
  ok(await page.isHidden('#btnExtras'), 'with cheats and debug off there is no Extras');
  await context.close();
});

await section('Taps on the buttons', async () => {
  const { context, page, errors, go } = await open(touchDevice(390, 844), { creative: true });
  await go('#btnBag');
  await until(page, () => window.__s().ui.bagOpen);
  ok(true, 'Bag opens the backpack');
  const badges = () => page.locator('.play-chrome .key:visible').count();
  ok(await badges() === 0, 'no key letters while using touch');
  const closeWindow = () => page.evaluate(() => { const u = window.__s().ui; u.bagOpen = u.craftOpen = u.creativeOpen = false; });
  await closeWindow();
  await page.waitForTimeout(400);
  await go('#btnCraft');
  await until(page, () => window.__s().ui.craftOpen);
  ok(true, 'Craft opens crafting');
  await closeWindow();
  await page.waitForTimeout(400);
  await go('#btnCreative');
  await until(page, () => window.__s().ui.creativeOpen);
  ok(true, 'Blocks opens the creative catalogue');
  await closeWindow();
  await page.waitForTimeout(400);
  await go('#btnFly');
  await until(page, () => window.__s().player.flying);
  await frames(page);
  ok((await page.textContent('#btnFly')).includes('Flying') && await page.locator('#btnFly .pic').count() === 1,
    'Fly flies and keeps its picture');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/flying-390x844.png` });
  const time = await page.evaluate(() => window.__s().timeOfDay);
  await openExtras(page, go);
  await go('#cheatBtndaytime');
  await until(page, (t) => Math.abs(window.__s().timeOfDay - t) > 0.05, time);
  ok(await page.locator('#cheatBtndaytime .pic').count() === 1, 'the time button works and keeps a picture');
  await go('#cheatBtnbuild');
  ok(await page.isVisible('#prefabsPanel'), 'Build opens the builds list');
  await go('#btnClosePrefabs');
  await page.waitForTimeout(400);
  await leaveWorld(go);
  await page.waitForSelector('#screenWorlds:not(.hidden)');
  ok(errors.length === 0, `Menu leaves to the world list (${errors.join(' | ') || 'no errors'})`);
  await context.close();
});

await finish('buttons');
