/**
 * The Paused window, in a real Chrome: the Menu button, Esc and P are one and
 * the same, it is the way out of a world, and a key shown on a button does what
 * the button does.
 */
import { SHOTS, open, touchDevice, frames, until, ok, section, finish } from './lib/gamePage.mjs';
import { start, arena } from './lib/play.mjs';
import { leaveWorld } from './lib/leave.mjs';
import { openExtras } from './lib/extras.mjs';

const t = await start();
const { page, step, tapTile, clean } = t;
const get = (fn, arg) => page.evaluate(fn, arg);
/** A finger on a button of the page, and the frames it takes to answer. */
const tap = async (selector, n = 4) => {
  // The screen buttons ignore a second press that comes at once.
  await get(() => { window.__now += 500; });
  await page.tap(selector);
  await step(n);
};
const key = async (k, n = 4) => { await page.keyboard.press(k); await step(n); };

/** The window as it is: null when shut, or else the buttons it offers. */
const offered = () => get(() => (document.getElementById('pausePanel').checkVisibility()
  ? [...document.querySelectorAll('#pausePanel button')].filter(b => b.checkVisibility()).map(b => b.textContent) : null));
const isOpen = () => get(() => !!window.__s().paused && document.getElementById('pausePanel').checkVisibility());
const isShut = () => get(() => !window.__s().paused && !document.getElementById('pausePanel').checkVisibility());
const WAYS = { 'the Menu button': () => tap('#btnMenu'), Esc: () => key('Escape'), P: () => key('p') };
const OUTSIDE = ['Keep playing', 'Achievements', 'Back up this world', 'Save and leave'];

/** Everything a stray press could change. */
const world = () => get(() => {
  const s = window.__s();
  const tiles = [];
  for (let dx = -6; dx <= 6; dx++) for (let up = -1; up <= 4; up++) tiles.push(window.__tile(dx, up));
  return JSON.stringify({ tiles, x: s.player.x, y: s.player.y, hot: s.inv.hotbar, bag: s.inv.bag, queue: (s.input.kidsQueue || []).length, going: !!s.input.moveTarget });
});
/** The tile there in the world open now (__tile is of the one the arena was made in). */
const nowAt = (dx, up) => get(([dx, up]) => window.__m.W.getTile(window.__s().world, window.__at.x + dx, window.__at.floor - up), [dx, up]);
const stand = async () => {
  await arena(page);
  await get(() => window.__give(0, window.__m.B.WOOD, 5));
  await step(5);
};

await section('Menu, Esc and P are one and the same', async () => {
  await stand();
  for (const [opens, press] of Object.entries(WAYS)) {
    for (const [shuts, again] of Object.entries(WAYS)) {
      await press();
      const got = await offered();
      const good = await isOpen() && String(got) === String(OUTSIDE);
      await again();
      ok(good && await isShut(), `${opens} opens the window and ${shuts} shuts it`);
    }
  }
  await WAYS.Esc();
  ok(await get(() => {
    const b = document.getElementById('btnMenu');
    const r = b.getBoundingClientRect();
    return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) && b.getAttribute('aria-pressed') === 'true';
  }), 'Menu stays on top, held down');
  const time = await get(() => window.__s().timeOfDay);
  await step(120);
  ok(await get(() => window.__s().timeOfDay) === time, 'the world holds still');
  await key('Escape');
  await clean('open and shut');
});

await section('presses in the window do nothing to the world', async () => {
  await stand();
  const before = await world();
  await tap('#btnMenu');
  await tap('#btnMenu', 60);
  ok(await isShut() && await world() === before, 'Menu by accident and again loses nothing');
  await tap('#btnMenu');
  await tap('#btnPauseKeep', 60);
  ok(await isShut() && await world() === before, 'Keep playing, by finger');
  // The title, the words and a gap are not buttons: a press there plays on.
  for (const part of ['#pauseTitle', '#pauseHint']) {
    await tap('#btnMenu');
    const r = await page.locator(part).boundingBox();
    await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    await step(60);
    ok(await isShut() && await world() === before, `a press on ${part} only plays on`);
  }
  await tap('#btnMenu');
  // Far enough along that the window is not over it.
  await tapTile(-6, 0, 60);
  ok(await isShut() && await world() === before, 'a press on the ground beside it digs, places and walks nothing');
  await tapTile(2, 1, 5);
  ok(await t.run(() => window.__tile(2, 1) === window.__m.B.WOOD), 'and the next one builds as ever');
});

await section('the buttons', async () => {
  await stand();
  await tap('#btnMenu');
  await tap('#btnPauseAwards');
  ok(await get(() => window.__s().ui.awardsOpen && !window.__s().paused) && !await offered(), 'Achievements opens them');
  await key('Escape');
  await tap('#btnMenu');
  await tap('#btnPauseBackup');
  ok(await page.isVisible('#backupPanel') && !await offered(), 'Back up this world opens the backups');
  await tap('#btnBackupClose');
  ok(await isOpen(), 'and Back comes to the window again');
  await tap('#btnPauseKeep');
});

await section('saving and leaving', async () => {
  await stand();
  const places = [2, -2, 3];
  for (const [how, press] of Object.entries(WAYS)) {
    const dx = places.shift();
    await tapTile(dx, 1, 5);
    const wood = await get(() => window.__m.B.WOOD);
    const placed = await t.run(([dx, wood]) => window.__m.W.getTile(window.__s().world, window.__at.x + dx, window.__at.floor - 1) === wood, 600, [dx, wood]);
    await press();
    await tap('#btnPauseLeave');
    const gone = await page.isVisible('#screenWorlds') && await get(() => !window.__s() && !document.getElementById('pausePanel').checkVisibility());
    await tap('#btnPlayWorld');
    await until(page, () => !!window.__s());
    await step(20);
    ok(placed && gone && await nowAt(dx, 1) === wood, `${how}, Save and leave: the block just placed is there again`);
  }
  await tap('#btnMenu');
  await get(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await step(10);
  ok(await isOpen(), 'put in the background while paused, it is still paused');
  await tap('#btnPauseKeep');
  await clean('leaving');
});

await section('other windows and panels', async () => {
  await stand();
  const menuThere = () => page.isVisible('#btnMenu');
  for (const [flag, opener] of [['bagOpen', 'e'], ['craftOpen', 'c'], ['mapOpen', 'm']]) {
    await key(opener);
    const hidden = !await menuThere();
    await key('Escape');
    ok(hidden && await get((f) => !window.__s().ui[f], flag) && await isShut(), `${flag}: Menu stands aside, Esc shuts it and does not pause`);
    await key(opener);
    // In the one frame before the button stands aside, it does what Esc does.
    await get((f) => { window.__s().ui[f] = false; }, flag);
    await step(3);
    await get((f) => {
      window.__now += 500;
      // The map is opened as a tap on the small one does, with no frame between.
      if (f === 'mapOpen') window.__m.G.mapTap(window.__m.C.W - 50, 60); else window.__s().ui[f] = true;
      document.getElementById('btnMenu').click();
    }, flag);
    await step(3);
    ok(await get((f) => !window.__s().ui[f], flag) && await isShut(), `${flag}: a Menu press that gets in shuts it first`);
  }
  // Cheats, builds and debug are tried below.
  await get(() => { window.__s().ui.signEdit = { x: 0, y: 0, text: '' }; });
  await step(4);
  await get(() => document.activeElement.blur());
  await key('Escape');
  ok(await page.isHidden('#signPanel') && await isShut(), 'the sign box: Esc shuts it, even once the typing is left');
  await get(() => { window.__s().ui.hideHud = true; window.__s().input.lastPointerType = 'mouse'; });
  await key('Escape');
  const hiddenOpen = await isOpen();
  await get(() => document.getElementById('btnPauseKeep').click());
  await step(4);
  ok(hiddenOpen && await isShut(), 'with everything hidden, Esc still opens the window');
  await get(() => { window.__s().ui.hideHud = false; window.__s().dbg = { hold: true }; });
  await key('Escape');
  const held = await isOpen();
  await key('Escape');
  const let1 = await isShut();
  await tap('#btnMenu');
  ok(held && let1 && await isOpen(), 'with the game held by the debug menu, Esc and Menu still answer');
  await tap('#btnPauseKeep');
  await get(() => { window.__s().dbg = null; });
  await get(async () => {
    const save = await import('/js/save/save.js');
    save.setCheatsEnabled(true);
    save.setDebugEnabled(true);
  });
  // The buttons for them are made on the way into a world.
  await leaveWorld(tap);
  await tap('#btnPlayWorld');
  await until(page, () => !!window.__s());
  await step(10);
  const click = (s) => get((s) => document.querySelector(s).click(), s);
  for (const [name, id, opens] of [
    ['cheats', '#cheatPanel', ['#cheatBtnmenu']],
    ['builds', '#prefabsPanel', ['#cheatBtnmenu', '#cheatList [data-cheat="build"]']],
    ['debug', '#debugPanel', ['#btnDebugMenu']],
  ]) {
    await openExtras(page, click, step);
    for (const s of opens) { await page.waitForSelector(s, { state: 'attached' }); await click(s); await step(4); }
    await page.waitForSelector(id, { state: 'visible' });
    await step(4);
    const hidden = !await menuThere();
    await key('Escape');
    ok(hidden && await page.isHidden(id) && await isShut(), `${name}: Menu stands aside, Esc shuts it and does not pause`);
  }
  await clean('other windows');
});

await section('in a shrine', async () => {
  const enter = async () => {
    await get(async () => (await import('/js/shrine/session.js')).enterShrine('forest', 1));
    await t.run(() => !!window.__s().shrine?.draw && window.__s().player.onGround);
    await step(10);
  };
  const inside = ['Keep playing', 'Leave the shrine', 'Save and leave'];
  await arena(page);
  await enter();
  for (const [how, press] of Object.entries(WAYS)) {
    await press();
    const good = String(await offered()) === String(inside)
      && !await page.isVisible('#btnLeaveShrine') && !await page.isVisible('#btnResetRoom');
    await press();
    ok(good && await isShut() && await get(() => !!window.__s().shrine), `${how}: the window, without Reset and Leave behind it`);
  }
  await tap('#btnMenu');
  await tap('#btnPauseShrine', 10);
  ok(await get(() => !window.__s().shrine && !window.__s().paused), 'Leave the shrine: outside, and playing');
  await enter();
  // The scene at the end waits too, and can be left from.
  await get(() => { window.__s().shrine.ending = { t: 0, kept: true, result: {} }; });
  await key('Escape');
  await step(400);
  ok(await isOpen() && await get(() => window.__s().shrine.ending.t < 0.2), 'the ending waits while paused');
  await tap('#btnPauseLeave', 10);
  ok(await page.isVisible('#screenWorlds') && await get(() => !window.__s()), 'Save and leave: out to the worlds');
  await tap('#btnPlayWorld');
  await until(page, () => !!window.__s());
  await step(10);
  ok(await get(() => !window.__s().shrine) && await nowAt(0, 0) === await get(() => window.__m.B.STONE), 'and the world outside was saved, not the shrine');
  await clean('shrine');
});

await section('a key shown on a button does what the button does', async () => {
  const covered = new Set();
  /** Set up, press, look; and the same with the key the button shows. */
  const same = async (p, id, ready, seen) => {
    const run = (n) => p.page.evaluate((n) => { for (let i = 0; i < n; i++) { window.__now += 16; window.__step(1); } }, n);
    const prepare = async () => { await ready(); await run(40); };
    await prepare();
    const label = await p.page.textContent(`#${id} .key`);
    const before = await p.page.evaluate(seen);
    await p.page.tap('#' + id);
    await run(5);
    const byButton = await p.page.evaluate(seen);
    await prepare();
    await p.page.keyboard.press(label === 'Esc' ? 'Escape' : label.toLowerCase());
    await run(5);
    const byKey = await p.page.evaluate(seen);
    covered.add(id);
    ok(label && byButton !== before && byKey === byButton, `${id} says ${label}: ${byKey === byButton ? byButton : `button ${byButton}, key ${byKey}`}`);
  };
  const state = () => JSON.stringify((({ paused, ui, player, inv }) => [paused, !!ui.bagOpen, !!ui.craftOpen, !!ui.creativeOpen,
    !!ui.chestOpen, !!player.flying, ui.turnChoice?.left ?? null, inv.hotbar[0]?.count ?? 0])(window.__s()));
  const shut = () => get(() => {
    const s = window.__s();
    Object.assign(s.ui, { bagOpen: false, craftOpen: false, creativeOpen: false, chestOpen: null, turnChoice: null });
    s.paused = false;
  });
  const plain = async () => { await shut(); await arena(page); };
  await same(t, 'btnMenu', plain, state);
  await same(t, 'btnBag', plain, state);
  await same(t, 'btnCraft', plain, state);
  await same(t, 'btnTurn', async () => { await plain(); await get(() => window.__give(0, window.__m.B.CHAIR)); }, state);
  await same(t, 'btnTouchAct', async () => { await plain(); await get(() => { window.__set(1, 1, window.__m.B.CHEST); window.__s().player.facing = 1; }); }, state);
  await same(t, 'btnTouchAct', async () => {
    await plain();
    await get(() => { window.__give(0, 'apple', 3); window.__s().player.hunger = 2; });
  }, state);
  await shut();
  await get(async () => (await import('/js/shrine/session.js')).enterShrine('forest', 1));
  await t.run(() => !!window.__s().shrine?.draw && window.__s().player.onGround);
  await same(t, 'btnShrineHelp', () => get(() => {
    const s = window.__s();
    s.shrine.helpNow();
    Object.assign(s.shrine.help, { step: 0, t: 0, at: 0 });
  }), () => JSON.stringify(window.__s().shrine.help.step));
  await get(() => window.__s().shrine.leave());

  const c = await start({ creative: true });
  const fly = () => c.page.evaluate(() => { const s = window.__s(); s.ui.creativeOpen = false; s.player.flying = false; });
  await same(c, 'btnFly', fly, state);
  await same(c, 'btnCreative', fly, state);
  await c.context.close();
  const all = await get(() => [...document.querySelectorAll('#playChrome button[id^="btn"]')]
    .filter(b => b.querySelector('.key')?.textContent).map(b => b.id));
  ok(all.every(id => covered.has(id)), `every button with a key was tried (${all.filter(id => !covered.has(id)).join(' ') || 'all'})`);
});

/** The window at one size: big enough, inside the screen, apart, and in its box. */
const fits = (p) => p.evaluate(() => {
  const box = (e) => e.getBoundingClientRect();
  const card = box(document.querySelector('.pause-card'));
  const menu = box(document.getElementById('btnMenu'));
  const parts = [...document.querySelectorAll('.pause-card > *')].filter(e => e.checkVisibility());
  const buttons = parts.filter(e => e.tagName === 'BUTTON').map(box);
  const apart = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
  const bad = [];
  if (card.left < 0 || card.top < 0 || card.right > innerWidth || card.bottom > innerHeight) bad.push('off the screen');
  if (!apart(card, menu)) bad.push('over Menu');
  if (buttons.some(r => r.width < 44 || r.height < 44)) bad.push('small');
  if (parts.some(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1)) bad.push('words out');
  if (buttons.some((a, i) => buttons.some((b, j) => i < j && !apart(a, b)))) bad.push('on each other');
  return { bad: bad.join(', '), n: buttons.length, hint: document.getElementById('pauseHint').textContent };
});

await section('at every size', async () => {
  const sizes = [[390, 600, true], [640, 400, true], [844, 390, true], [1180, 820, true], [1280, 800, false]];
  for (const [w, h, touch] of sizes) {
    const p = await open(touch ? touchDevice(w, h) : { viewport: { width: w, height: h } });
    for (const where of ['outside', 'shrine']) {
      if (where === 'shrine') {
        await p.page.evaluate(async () => (await import('/js/shrine/session.js')).enterShrine('forest', 1));
        await until(p.page, () => window.__s().shrine?.draw);
      }
      // A second press that comes at once is not heeded.
      await p.page.waitForTimeout(400);
      await p.go('#btnMenu');
      await p.page.waitForSelector('#btnPauseKeep');
      await frames(p.page);
      const got = await fits(p.page);
      const words = touch ? got.hint === 'Tap anywhere to keep playing' : got.hint === 'Click or press Esc to keep playing';
      ok(!got.bad && got.n === (where === 'shrine' ? 3 : 4) && words, `${w}x${h} ${where}: ${got.n} buttons, "${got.hint}" ${got.bad}`);
      if (SHOTS) await p.page.screenshot({ path: `${SHOTS}/${where}-${w}x${h}${touch ? '' : '-mouse'}.png` });
      if (!touch) {
        // By mouse, and by keyboard from a focused button.
        await p.page.click('#btnPauseKeep');
        await frames(p.page);
        const clicked = await p.page.evaluate(() => !window.__s().paused);
        await p.page.keyboard.press('p');
        await p.page.waitForSelector('#btnPauseKeep');
        await p.page.focus('#btnPauseKeep');
        await p.page.keyboard.press(where === 'shrine' ? 'Space' : 'Enter');
        await frames(p.page);
        ok(clicked && await p.page.evaluate(() => !window.__s().paused), `${where}: Keep playing by mouse and by key`);
      } else await p.page.tap('#btnPauseKeep');
      await frames(p.page);
    }
    ok(!p.errors.length, `${w}x${h}: no errors ${p.errors.join(' | ')}`);
    await p.context.close();
  }
});

await finish('pause');
