/** Screen buttons: where they are at every size, and what taps on them do, in Chrome. */
import { SHOTS, touchDevice, open, until, frames, ok, section, finish } from './lib/gamePage.mjs';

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
    const buttons = [...document.querySelectorAll('#playChrome button')].map(el => {
      const was = el.classList.contains('hidden');
      el.classList.remove('hidden');
      const r = el.getBoundingClientRect();
      if (was) el.classList.add('hidden');
      return { id: el.id, px: Math.min(r.width, r.height), css: r, ...units(r) };
    });
    const bad = [];
    const rects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const circle = (a, c) => Math.hypot(c.x - Math.max(a.x, Math.min(a.x + a.w, c.x)),
      c.y - Math.max(a.y, Math.min(a.y + a.h, c.y))) < c.r;
    const hud = H.hudLayout(W, Hh, 8);
    const boxes = {
      hotbar: hud.tray,
      hearts: hud.bars.hp,
      hunger: hud.bars.hunger,
      minimap: { x: W - 104, y: 32, w: 96, h: 64 },
    };
    const circles = [];
    for (const flying of [false, true]) {
      const hit = H.attackPad(flying);
      circles.push(['HIT', W - hit.right, Hh - hit.up, hit.r]);
    }
    circles.push(['stick', H.STICK.x, Hh - H.STICK.up, H.STICK.r], ['JUMP', W - H.JUMP.right, Hh - H.JUMP.up, 50],
      ['DOWN', W - H.DOWN_PAD.right, Hh - H.DOWN_PAD.up, H.DOWN_PAD.r]);
    for (let i = 0; i < buttons.length; i++) {
      const a = buttons[i];
      if (a.px < 44 - 0.5) bad.push(`${a.id} only ${a.px.toFixed(0)}px`);
      if (a.x < 0 || a.y < 0 || a.x + a.w > W + 0.5 || a.y + a.h > Hh + 0.5) bad.push(`${a.id} off screen`);
      for (const [name, r] of Object.entries(boxes)) if (rects(a, r)) bad.push(`${a.id} on ${name}`);
      for (const [name, x, y, r] of circles) if (circle(a, { x, y, r })) bad.push(`${a.id} on ${name}`);
      for (const b of buttons.slice(i + 1)) {
        const p = a.css;
        const q = b.css;
        const dx = Math.max(q.left - p.right, p.left - q.right);
        const dy = Math.max(q.top - p.bottom, p.top - q.bottom);
        if (Math.max(dx, dy) < 7.5) bad.push(`${a.id} crowds ${b.id}`);
      }
    }
    return { bad: [...new Set(bad)], count: buttons.length, size: buttons.find(b => b.id === 'btnBag').px };
  });
}

await section('Buttons at every size (creative, with cheats)', async () => {
  for (const [w, h] of [[640, 400], [844, 390], [1180, 820], [1280, 800], [1920, 1080], [390, 600], [390, 844], [820, 1180]]) {
    const { context, page, errors } = await open(touchDevice(w, h), { creative: true });
    await frames(page);
    const r = await placement(page);
    ok(r.count === 10 && r.bad.length === 0 && !errors.length,
      `${w}x${h}: ${r.count} buttons, ${r.size.toFixed(0)}px, clear (${r.bad.slice(0, 5).join(', ') || 'none'}${errors.join('|')})`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/creative-${w}x${h}.png` });
    await context.close();
  }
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
  await go('#cheatBtndaytime');
  await until(page, (t) => Math.abs(window.__s().timeOfDay - t) > 0.05, time);
  ok(await page.locator('#cheatBtndaytime .pic').count() === 1, 'the time button works and keeps a picture');
  await go('#cheatBtnbuild');
  ok(await page.isVisible('#prefabsPanel'), 'Build opens the builds list');
  await go('#btnClosePrefabs');
  await page.waitForTimeout(400);
  await go('#btnMenu');
  await page.waitForSelector('#screenWorlds:not(.hidden)');
  ok(errors.length === 0, `Menu leaves to the world list (${errors.join(' | ') || 'no errors'})`);
  await context.close();
});

await finish('buttons');
