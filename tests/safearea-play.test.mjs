/**
 * In a real browser with a pretend status bar and home bar (bb-rm2): the screen
 * buttons, the small map, the big map's buttons and the menus all stay clear.
 * SHOTS=<folder> also saves pictures.
 */
import { open, touchDevice, section, finish, ok, until, SHOTS, frames } from './lib/gamePage.mjs';
import { openExtras } from './lib/extras.mjs';

const CASES = [
  ['portrait', 390, 844, { top: 59, right: 0, bottom: 34, left: 0 }],
  ['landscape', 844, 390, { top: 0, right: 47, bottom: 21, left: 47 }],
];

const shot = (page, name) => (SHOTS ? page.screenshot({ path: `${SHOTS}/${name}.png` }) : null);

/** Pretend insets: the probe the game reads, and the notch itself drawn on top. */
async function notch(page, inset) {
  await page.evaluate((i) => {
    const css = document.createElement('style');
    css.textContent = `#safeProbe { padding: ${i.top}px ${i.right}px ${i.bottom}px ${i.left}px !important; }`
      + `.fake-bar { position: fixed; z-index: 99999; background: rgba(255,0,0,0.28); pointer-events: none; }`;
    document.head.appendChild(css);
    const bar = (s) => {
      const d = document.createElement('div');
      d.className = 'fake-bar';
      d.style.cssText = s;
      document.body.appendChild(d);
    };
    bar(`left:0;right:0;top:0;height:${i.top}px`);
    bar(`left:0;right:0;bottom:0;height:${i.bottom}px`);
    bar(`top:0;bottom:0;left:0;width:${i.left}px`);
    bar(`top:0;bottom:0;right:0;width:${i.right}px`);
    window.dispatchEvent(new Event('resize'));
  }, inset);
  await frames(page);
  await page.waitForTimeout(300);
}

/** Visible elements matching `selector` that reach into an inset. */
const unsafe = (page, selector, inset) => page.evaluate(([selector, i]) => {
  const out = [];
  for (const el of document.querySelectorAll(selector)) {
    const r = el.getBoundingClientRect();
    if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
    if (r.left < i.left - 0.5 || r.top < i.top - 0.5 || r.right > innerWidth - i.right + 0.5
      || r.bottom > innerHeight - i.bottom + 0.5) out.push(el.id || el.className);
  }
  return out;
}, [selector, inset]);

for (const [name, width, height, inset] of CASES) {
  await section(name, async () => {
    const { context, page, errors } = await open(touchDevice(width, height), { creative: true, debug: true });
    await notch(page, inset);
    await shot(page, `${name}-play`);
    ok(!await page.locator('#cheatsChrome .cheat-icon:visible').count(), 'the five are put away to begin with');
    await openExtras(page, (s) => page.tap(s));
    // The button just pressed settles back up.
    await page.waitForTimeout(400);
    await frames(page);
    await shot(page, `${name}-extras`);

    let bad = await unsafe(page, '#playChrome button, #versionTag', inset);
    ok(!bad.length, `screen buttons and version tag clear of the edges ${bad}`);
    const seen = await page.evaluate(async () => {
      const { minimapRect } = await import('/js/render/mapView.js');
      const { W } = await import('/js/core/constants.js');
      const cv = document.getElementById('cv').getBoundingClientRect();
      const k = cv.width / W;
      const m = minimapRect(W);
      const box = (id) => document.getElementById(id).getBoundingClientRect();
      return {
        map: { x: cv.left + m.x * k, y: cv.top + m.y * k, w: m.w * k, h: m.h * k },
        row: [...document.querySelectorAll('#cheatsChrome .cheat-icon')].map(e => e.getBoundingClientRect().toJSON()),
        menu: box('btnMenu').toJSON(),
        extras: box('btnExtras').toJSON(),
      };
    });
    ok(seen.row.length === 5 && seen.row.every(r => r.width >= 43.9), `five cheat buttons, thumb sized (${seen.row.length})`);
    ok(seen.extras.left >= seen.menu.right + 7.5 && Math.abs(seen.extras.top - seen.menu.top) < 1 && seen.extras.width >= 43.9, 'Extras stands beside Menu');
    ok(seen.row.every(r => r.top > seen.menu.bottom + 22 && r.top < seen.menu.bottom + 60
      && (r.left >= seen.map.x + seen.map.w || r.right <= seen.map.x || r.top >= seen.map.y + seen.map.h)),
    'the row is under the top, clear of the coordinates and the small map');

    // The small map is tapped where it is drawn, and the big one closes by its own X.
    await page.touchscreen.tap(seen.map.x + seen.map.w / 2, seen.map.y + seen.map.h / 2);
    await until(page, () => window.__s().ui.mapOpen && window.__s().ui.mapHit.length);
    await frames(page);
    await shot(page, `${name}-map`);
    const hits = await page.evaluate(async () => {
      const { W } = await import('/js/core/constants.js');
      const cv = document.getElementById('cv').getBoundingClientRect();
      const k = cv.width / W;
      return window.__s().ui.mapHit.map(h => ({ kind: h.kind, x: cv.left + h.x * k, y: cv.top + h.y * k, w: h.w * k, h: h.h * k }));
    });
    ok(hits.length === 4 && hits.every(h => h.x >= inset.left && h.y >= inset.top && h.x + h.w <= width - inset.right
      && h.y + h.h <= height - inset.bottom && h.w >= 43.9), 'map buttons clear of the edges');
    const x = hits.find(h => h.kind === 'close');
    await page.touchscreen.tap(x.x + x.w / 2, x.y + x.h / 2);
    await until(page, () => !window.__s().ui.mapOpen);
    ok(true, 'a tap on the X closes the map');

    await page.tap('#btnMenu');
    await page.waitForTimeout(300);
    await shot(page, `${name}-paused`);
    bad = await unsafe(page, '.pause-card, .pause-card button', inset);
    ok(!bad.length, `Paused window ${bad}`);
    await page.tap('#btnMenu');

    for (const [id, press] of [['bag', '#btnBag'], ['craft', '#btnCraft']]) {
      await page.waitForTimeout(500);
      await page.tap(press);
      await page.waitForTimeout(300);
      await shot(page, `${name}-${id}`);
      await page.evaluate(() => { const u = window.__s().ui; u.bagOpen = u.craftOpen = false; });
    }
    for (const [id, press] of [['cheats', '#cheatBtnmenu'], ['debug', '#btnDebugMenu']]) {
      await page.waitForTimeout(500);
      await openExtras(page, (s) => page.tap(s));
      await page.tap(press);
      await page.waitForTimeout(400);
      await shot(page, `${name}-${id}`);
      bad = await unsafe(page, '.menu-card', inset);
      ok(!bad.length, `${id} menu clear of the edges ${bad}`);
      await page.evaluate(() => [...document.querySelectorAll('.menu-exit')].find(b => b.getClientRects().length)?.click());
    }
    // The menus outside a world: each card stays inside the edges.
    await page.tap('#btnMenu');
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: /save and leave/i }).tap();
    await until(page, () => document.querySelector('#screenWorlds:not(.hidden), #screenTitle:not(.hidden)'));
    for (const screen of ['worlds', 'title', 'options']) {
      await page.evaluate((id) => {
        for (const el of document.querySelectorAll('.menu-screen')) el.classList.toggle('hidden', el.dataset.screen !== id);
      }, screen);
      await page.waitForTimeout(300);
      await shot(page, `${name}-${screen}`);
      bad = await unsafe(page, `[data-screen="${screen}"] :is(.menu-card, button, h1)`, inset);
      // Rows scrolled out of sight inside a card do not count.
      bad = bad.length ? await unsafe(page, `[data-screen="${screen}"] :is(.menu-card, h1, .title-menu button)`, inset) : bad;
      ok(!bad.length, `${screen} screen clear of the edges ${bad}`);
    }
    ok(!errors.length, `no errors ${errors.slice(0, 3)}`);
    await context.close();
  });
}
await finish('safe area');
