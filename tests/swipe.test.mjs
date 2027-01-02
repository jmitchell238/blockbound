/** A finger drags every drawn list up and down, and a drag is never a tap. In a real Chrome with touch. */
import { open, touchDevice, until, frames, ok, section, finish } from './lib/gamePage.mjs';
import { openExtras } from './lib/extras.mjs';

const { page, errors } = await open(touchDevice(640, 400), { creative: true });
const cdp = await page.context().newCDPSession(page);
await page.evaluate(async () => { window.__C = await import('/js/core/constants.js'); });

/** Stage point to page point. */
const at = (x, y) => page.evaluate(([x, y]) => {
  const r = document.getElementById('cv').getBoundingClientRect();
  return { x: r.left + x * r.width / window.__C.W, y: r.top + y * r.height / window.__C.H };
}, [x, y]);
const settle = async () => { await frames(page); await frames(page); };
const HITS = { creative: 'creativeHit', craft: 'craftHit', awards: 'awardsHit', portals: 'portalHit' };
const hit = (list, kind, extra = {}) => page.evaluate(([list, kind, extra]) => window.__s().ui[list]
  .find(h => h.kind === kind && Object.entries(extra).every(([k, v]) => h[k] === v)), [HITS[list], kind, extra]);
const mid = (r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const touch = async (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [await at(p.x, p.y)] : [] });
const tap = async (p) => { await touch('touchStart', p); await touch('touchEnd'); await settle(); };
/** A finger through real touch events. `hold` waits before moving. */
async function drag(from, to, { hold = 0 } = {}) {
  await touch('touchStart', from);
  if (hold) await page.waitForTimeout(hold);
  for (let i = 1; i <= 4; i++) await touch('touchMove', { x: from.x + (to.x - from.x) * i / 4, y: from.y + (to.y - from.y) * i / 4 });
  await touch('touchEnd');
  await settle();
}
/**
 * The same gesture made inside the page, `gap` ms between moves, so its speed
 * does not depend on how busy the computer is. `then` is tapped at once after
 * the finger lifts, before a frame can pass. Returns the glide's speed.
 */
const flick = (from, to, gap = 0, lift = true, then = null) => page.evaluate(([a, b, gap, lift, then]) => {
  const cv = document.getElementById('cv');
  const send = (type, p) => cv.dispatchEvent(new PointerEvent(type,
    { pointerId: 7, pointerType: 'touch', clientX: p.x, clientY: p.y, button: 0, bubbles: true, cancelable: true }));
  const wait = () => { const end = performance.now() + gap; while (performance.now() < end); };
  send('pointerdown', a);
  for (let i = 1; i <= 4; i++) {
    wait();
    send('pointermove', { x: a.x + (b.x - a.x) * i / 4, y: a.y + (b.y - a.y) * i / 4 });
  }
  if (lift) send('pointerup', b);
  const { move } = window.__s().ui.swipe;
  if (then) { send('pointerdown', then); send('pointerup', then); }
  return move && move.v;
}, [from, to, gap, lift, then]);
const fling = async (from, to, gap, lift, then) => flick(await at(from.x, from.y), await at(to.x, to.y), gap, lift, then && await at(then.x, then.y));

/** Everything a list could have done by mistake. */
const state = () => page.evaluate(() => {
  const s = window.__s();
  const u = s.ui;
  return {
    has: JSON.stringify([...s.inv.hotbar, ...s.inv.bag].map(x => x && [x.id, x.count])),
    open: u.familyOpen || u.craftFamily || null, chosen: u.craftSelected || null,
    creative: u.creativeScroll, craft: u.craftScroll, awards: u.awardsScroll,
    portals: u.portalOpen ? u.portalOpen.scroll : null, travel: !!u.travel,
    moving: !!(u.swipe && u.swipe.move),
  };
});
const same = (a, b) => a.has === b.has && a.open === b.open && a.chosen === b.chosen;
const rest = () => until(page, () => !window.__s().ui.swipe.move);
const area = () => page.evaluate(() => ({ ...window.__s().ui.swipe.list.area, step: window.__s().ui.swipe.list.step }));
const whole = (n) => Number.isInteger(n);

await section('Creative', async () => {
  await page.evaluate(() => { const s = window.__s(); s.inv.hotbar.fill(null); s.inv.bag.fill(null); s.ui.creativeOpen = true; });
  await settle();
  const item = mid(await hit('creative', 'give'));
  // From the second row up onto the first, so the finger lifts over another item.
  const lower = await page.evaluate(() => window.__s().ui.creativeHit.filter(h => h.kind === 'give').sort((a, b) => b.y - a.y || a.x - b.x)[0]);
  let before = await state();
  // Not by real touches: on a busy computer the finger would rest long enough to pick the item up.
  await fling(mid(lower), { x: mid(lower).x + 4, y: mid(lower).y - 42 });
  await rest();
  let now = await state();
  ok(now.creative >= 1 && whole(now.creative), `a finger up the list scrolls it to a whole row (${now.creative})`);
  ok(same(before, now), 'and gives, opens and throws away nothing');

  await page.evaluate(() => { window.__s().ui.creativeScroll = 0; });
  await settle();
  before = await state();
  await tap(item);
  now = await state();
  ok(now.has !== before.has, 'a tap still gives');

  before = now;
  await drag(item, { x: item.x + 5, y: item.y - 6 });
  now = await state();
  ok(now.has !== before.has && now.creative === 0, 'a wobble of a few pixels is still a tap');

  const family = mid(await hit('creative', 'family'));
  before = await state();
  await fling(family, { x: family.x, y: family.y - 45 });
  await rest();
  now = await state();
  ok(now.creative > 0 && same(before, now), 'a drag from a family slot does not open it');

  // Between two rows while the finger is down.
  await page.evaluate(() => { window.__s().ui.creativeScroll = 0; });
  await settle();
  const a = await area();
  const low = { x: a.x + 20, y: a.y + a.h - 8 };
  await fling(low, { x: low.x, y: low.y - 12 - a.step * 1.5 }, 0, false);
  await settle();
  now = await state();
  ok(!whole(now.creative) && now.creative > 0, `it follows the finger between rows (${now.creative.toFixed(2)})`);
  const cut = await page.evaluate(() => {
    const u = window.__s().ui;
    const { y, h } = u.swipe.list.area;
    return u.creativeHit.filter(t => t.kind === 'give' || t.kind === 'family').every(t => t.y >= y && t.y + t.h <= y + h);
  });
  ok(cut, 'half rows take taps only inside the window');
  await page.evaluate(() => document.getElementById('cv').dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, pointerType: 'touch' })));
  await rest();
  ok(whole((await state()).creative), 'and settles on a whole row');

  await page.evaluate(() => { window.__s().ui.creativeScroll = 0; });
  await settle();
  before = await state();
  const speed = await fling(low, { x: low.x, y: low.y - 90 }, 12, true, { x: a.x + 20, y: a.y + 10 });
  ok(speed > 2.5, `a quick finger sends it gliding (${speed && speed.toFixed(1)} rows a second)`);
  await settle();
  now = await state();
  ok(!now.moving && whole(now.creative) && same(before, now), 'a touch stops the glide and does nothing else');
});

await section('Carrying to the bag', async () => {
  const fresh = () => page.evaluate(() => {
    const s = window.__s();
    s.inv.hotbar.fill(null);
    s.inv.bag.fill(null);
    s.ui.creativeScroll = 0;
    s.ui.invPick = null;
    s.ui.invClickLast = null;
  });
  const slot = (i) => page.evaluate((i) => window.__s().ui.creativeHit.find(h => h.kind === 'slot' && h.from === 'bag' && h.i === i), i);
  const got = (i) => page.evaluate((i) => window.__s().inv.bag[i]?.id ?? null, i);
  await fresh();
  await settle();
  const give = await hit('creative', 'give');
  // A slot more across than down.
  const side = await slot(11);
  await drag(mid(give), mid(side));
  ok(await got(11) === give.id && (await state()).creative === 0, 'dragged mostly sideways, it is carried');
  await fresh();
  await settle();
  const under = await page.evaluate((x) => window.__s().ui.creativeHit
    .filter(h => h.kind === 'slot' && h.from === 'bag').sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x) || a.y - b.y)[0], give.x);
  await drag(mid(give), mid(under), { hold: 450 });
  ok(await got(under.i) === give.id && (await state()).creative === 0, 'held a moment, it is carried straight down');

  await fresh();
  await settle();
  const from = mid(give);
  const to = mid(await slot(0));
  const a = await at(from.x, from.y);
  const b = await at(to.x, to.y);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up();
  await settle();
  ok(await got(0) === give.id && (await state()).creative === 0, 'the mouse drags as before, any way');
  await page.mouse.move(a.x, a.y);
  await page.mouse.wheel(0, 100);
  await until(page, () => window.__s().ui.creativeScroll === 1);
  ok(true, 'and the wheel scrolls');
});

await section('Craft', async () => {
  await page.evaluate(() => { const u = window.__s().ui; u.creativeOpen = false; u.craftOpen = true; u.craftScroll = 0; });
  await settle();
  const tile = await hit('craft', 'select', { id: 'stick' });
  let before = await state();
  await drag(mid(tile), { x: tile.x + 8, y: tile.y - 60 });
  await rest();
  let now = await state();
  ok(now.craft >= 1 && whole(now.craft) && same(before, now), `a drag scrolls and chooses nothing (${now.craft})`);
  await page.evaluate(() => { window.__s().ui.craftScroll = 0; });
  await settle();
  await drag(mid(tile), { x: tile.x + 90, y: tile.y + 20 });
  ok(same(before, await state()), 'nor does a sideways drag');
  // A tap while the list still settles only stops it.
  await rest();
  await tap(mid(tile));
  ok((await state()).chosen === 'stick', 'a tap chooses');
});

await section('Achievements', async () => {
  await page.evaluate(() => { const u = window.__s().ui; u.craftOpen = false; u.awardsOpen = true; u.awardsScroll = 0; });
  await settle();
  const a = await area();
  const p = { x: a.x + 60, y: a.y + a.h - 20 };
  await drag(p, { x: p.x, y: p.y - 130 });
  await rest();
  const now = await state();
  ok(now.awards >= 1 && whole(now.awards), `a drag scrolls (${now.awards})`);
  ok(await page.evaluate(() => window.__s().ui.awardsOpen), 'and the window stays');
});

await section('Portals', async () => {
  await page.evaluate(async () => {
    const P = await import('/js/interact/portals.js');
    const W = await import('/js/world/index.js');
    const s = window.__s();
    const x = Math.floor(s.player.x);
    for (let i = 0; i < 12; i++) {
      const px = x + 6 + i * 4;
      for (let c = 0; c < 6; c++) W.setTile(s.world, px + (c % 2), 20 - Math.floor(c / 2), 40 + c);
      P.registerPortal(s.world, px, 20, 'Portal ' + i);
    }
    s.ui.awardsOpen = false;
    s.ui.portalOpen = { x: x + 6, y: 20, scroll: 0 };
  });
  await settle();
  const go = mid(await hit('portals', 'go'));
  await drag(go, { x: go.x, y: go.y - 120 });
  await rest();
  const now = await state();
  ok(now.portals >= 1 && whole(now.portals) && !now.travel, `a drag from Go scrolls and goes nowhere (${now.portals})`);
});

await section('Lists made of HTML scroll by themselves', async () => {
  await page.evaluate(() => { window.__s().ui.portalOpen = null; });
  await page.setViewportSize({ width: 390, height: 600 });
  await openExtras(page, (s) => page.tap(s));
  await page.tap('#cheatBtnmenu');
  await page.tap('#cheatList [data-cheat="build"]');
  await page.waitForSelector('#prefabsPanel:not(.hidden)');
  const box = await page.evaluate(() => {
    const el = [...document.querySelectorAll('#prefabsPanel *')]
      .find(e => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 40);
    window.__list = el;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height * 0.8, up: r.height * 0.5 };
  });
  const send = (type, dy) => cdp.send('Input.dispatchTouchEvent',
    { type, touchPoints: dy == null ? [] : [{ x: box.x, y: box.y - dy }] });
  await send('touchStart', 0);
  for (let i = 1; i <= 5; i++) await send('touchMove', box.up * i / 5);
  await send('touchEnd');
  await until(page, () => window.__list.scrollTop > 20);
  ok(true, 'the builds list scrolls under a finger');
});

ok(!errors.length, 'no errors on the page ' + errors.join('; '));
await finish('swipe');
