/**
 * Whatever breaks, he is never locked in and never loses the world. Every
 * window is broken on purpose, in a real Chrome with touch; so are the page
 * panels and single creatures.
 */
import { open, touchDevice, handFrames, ok, section, finish, SHOTS } from './lib/gamePage.mjs';
import { leaveWorld } from './lib/leave.mjs';
import { openExtras } from './lib/extras.mjs';

const { context, page, errors, go } = await open(touchDevice(640, 400), {
  before: (p) => p.addInitScript(handFrames),
});
const cdp = await context.newCDPSession(page);
/** No wolf may wander in: its bite says so, in place of the words looked for here. */
const step = (n = 3) => page.evaluate((n) => {
  const wild = window.__s()?.ents.hostiles;
  if (wild) { wild.length = 0; wild.push = () => 0; }
  window.__step(n);
}, n);
/** Console errors since last asked. */
const logged = () => errors.splice(0);

await page.evaluate(async () => {
  window.__hold();
  const [W, C, blocks, inv, villagers, portals, spawn, save, net] = await Promise.all([
    import('/js/world/index.js'), import('/js/core/constants.js'), import('/js/content/blocks.js'),
    import('/js/inventory/inventory.js'), import('/js/interact/villagers.js'), import('/js/interact/portals.js'),
    import('/js/entities/state.js'), import('/js/save/save.js'), import('/js/core/safety.js'),
  ]);
  const s = window.__s();
  const B = blocks.BLOCK;
  const x = Math.floor(s.player.x);
  const floor = Math.round(s.player.y);
  for (let dx = -16; dx <= 16; dx++) {
    for (let y = floor - 10; y <= floor; y++) W.setTile(s.world, x + dx, y, y === floor ? B.STONE : B.AIR, { silent: true });
  }
  Object.assign(s.player, { x: x + 0.5, y: floor, vx: 0, vy: 0 });
  s.timeOfDay = 0.5;
  s.folk.length = 0;
  s.world.meta.villages = [];
  delete s.world.meta.guide;
  s.ents.hostiles.length = s.ents.animals.length = s.ents.critters.length = s.ents.drops.length = 0;
  s.inv.hotbar.fill(null);
  s.inv.bag.fill(null);
  inv.addItem(s.inv, B.WOOD, 40);
  inv.addItem(s.inv, 'apple', 9);
  window.__m = { W, C, B, inv, villagers, portals, spawn, save, net, x, floor };

  /** Everything he carries, as one line, wherever in the slots it is. */
  window.__carried = (slots = [...window.__s().inv.hotbar, ...window.__s().inv.bag]) => {
    const n = {};
    for (const it of slots) if (it) n[it.id] = (n[it.id] || 0) + (it.count || 1);
    return Object.entries(n).sort().join(' ');
  };
  /** Break one property: reading it ('get') or writing it ('set') throws. */
  window.__break = (on, key, how) => {
    let value = on[key];
    Object.defineProperty(on, key, {
      configurable: true, enumerable: true,
      get() { if (how === 'get') throw new Error('broken ' + key); return how === 'empty' ? [] : value; },
      set(v) { if (how === 'set') throw new Error('broken ' + key); if (how !== 'keep') value = v; },
    });
  };
  window.__mend = (on, key) => { delete on[key]; on[key] = []; };
  const { readWorldText } = await import('/js/save/worldStore.js');
  window.__disk = () => JSON.parse(readWorldText(save.activeWorldId));
  /** The timed save comes due, and what the save on disk then says he carries. */
  window.__saved = async () => {
    const s = window.__s();
    const list = () => localStorage.getItem('blockbound-library-v1');
    const was = list();
    s.saveTimer = 99;
    window.__step(1);
    // The timed save is written when its worker answers; the list is written with it.
    for (let i = 0; list() === was; i++) {
      if (i > 1500) throw new Error('the timed save was never written');
      await new Promise(r => setTimeout(r, 10));
    }
    const { inv: kept } = window.__disk();
    return window.__carried([...kept.hotbar, ...kept.bag]);
  };
});
await step(5);
await page.waitForFunction(() => window.__held() > 0, null, { polling: 30 });
const carried = await page.evaluate(() => window.__carried());

/** How each window is opened, standing in the middle of the cleared floor. */
const WINDOWS = [
  ['backpack', 'bagOpen', 'bagHit', () => { window.__s().ui.bagOpen = true; }],
  ['craft', 'craftOpen', 'craftHit', () => { window.__s().ui.craftOpen = true; }],
  ['creative', 'creativeOpen', 'creativeHit', () => { window.__s().ui.creativeOpen = true; }],
  ['chest', 'chestOpen', 'chestHit', () => { window.__s().ui.chestOpen = { x: 0, y: 0, slots: new Array(27).fill(null) }; }],
  ['portal', 'portalOpen', 'portalHit', () => {
    const { B, W, portals, x, floor } = window.__m;
    const s = window.__s();
    for (let i = 0; i < 6; i++) W.setTile(s.world, x + 6 + i % 2, floor - 1 - Math.floor(i / 2), B.PORTAL + i, { silent: true });
    portals.registerPortal(s.world, x + 6, floor - 1);
    s.ui.portalOpen = { x: x + 6, y: floor - 1, scroll: 0 };
  }],
  ['talk', 'folkOpen', 'folkHit', () => {
    window.__s().ui.folkOpen = { type: 'house', x: window.__m.x - 6, y: window.__m.floor - 3, report: null, at: 0 };
  }],
  ['awards', 'awardsOpen', 'awardsHit', () => { window.__s().ui.awardsOpen = true; }],
  ['map', 'mapOpen', 'mapHit', null],
];

async function openWindow(flag, how) {
  if (how) await page.evaluate(how);
  else await page.keyboard.press('m');
  await step(3);
  return page.evaluate((flag) => !!window.__s().ui[flag], flag);
}

const state = () => page.evaluate(() => {
  const s = window.__s();
  const btn = document.getElementById('btnMenu');
  const r = btn.getBoundingClientRect();
  return {
    open: Object.keys(s.ui).filter(k => /Open$/.test(k) && s.ui[k]),
    menu: btn.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)),
    toast: s.ui.toastT > 0 ? s.ui.toast : '',
    carried: window.__carried(),
    fatal: document.getElementById('bbFatal')?.textContent || '',
    x: s.player.x,
  };
});

/** Push the thumbstick one way for a while; how far he got. */
async function walk(dir) {
  const at = (dx) => page.evaluate((dx) => {
    const { C } = window.__m;
    const r = document.getElementById('cv').getBoundingClientRect();
    return { x: r.left + (70 + dx) / C.W * r.width, y: r.top + (C.H - 160) / C.H * r.height, id: 1 };
  }, dx);
  // After a key press the pads hide until a finger is seen again.
  await page.evaluate(() => { window.__s().input.lastPointerType = 'touch'; });
  await step(2);
  const from = (await state()).x;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [await at(0)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [await at(dir * 45)] });
  await step(20);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await step(3);
  return Math.abs((await state()).x - from);
}

/** The log goes quiet after three of a kind; each check starts counting afresh. */
const forget = () => page.evaluate(() => window.__m.net.forgetFailures());

/** After a window threw: it is gone and the game is all there. */
async function recovered(name, what, dir) {
  await step(3);
  const got = await state();
  const errs = logged();
  ok(!got.open.length && got.menu && /so we closed it/.test(got.toast) && !got.fatal,
    `${name} ${what}: closed, Menu on top, told why (${got.open} ${got.menu} "${got.toast}")`);
  ok(errs.length === 1 && errs[0].includes(`[blockbound] ${name} window`), `${name} ${what}: logged once (${errs.length}: ${(errs[0] || '').slice(0, 90)})`);
  const moved = await walk(dir);
  const saved = await page.evaluate(() => window.__saved());
  // A button ignores a second press within 350 ms.
  await page.waitForTimeout(360);
  await page.tap('#btnBag');
  await step(3);
  const bag = (await state()).open;
  await page.evaluate(() => { window.__s().ui.bagOpen = false; });
  await step(2);
  const now = await state();
  ok(moved > 0.3 && bag.includes('bagOpen') && now.carried === carried && saved === carried,
    `${name} ${what}: he walks (${moved.toFixed(1)}), the bag opens, nothing lost or doubled and it is saved ${moved > 0.3 && bag.includes('bagOpen') && now.carried === carried && saved === carried ? '' : JSON.stringify([bag, now.carried, saved, carried, now.x - (await page.evaluate(() => window.__m.x))])}`);
  logged();
}

let dir = 1;
for (const [name, flag, hits, how] of WINDOWS) {
  await section(name + ' window', async () => {
    ok(await openWindow(flag, how), 'opens');
    await step(60);
    { const g = await state(); const e = logged(); ok(g.open.includes(flag) && !e.length, 'a whole window is left alone ' + e.join(' | ').slice(0, 400)); }

    await forget();
    await page.evaluate(([hits]) => {
      const u = window.__s().ui;
      u.invPick = { from: 'hotbar', i: 0 };
      window.__break(u, hits, 'set');
    }, [hits]);
    await step(3);
    await page.evaluate((hits) => window.__mend(window.__s().ui, hits), hits);
    await recovered(name, 'drawing', dir *= -1);

    ok(await openWindow(flag, how), 'opens again once mended');
    await forget();
    const at = await page.evaluate((hits) => {
      const u = window.__s().ui;
      const p = u.panelRect;
      const r = document.getElementById('cv').getBoundingClientRect();
      window.__break(u, hits, 'get');
      return { x: r.left + (p.x + p.w / 2) * r.width / window.__m.C.W, y: r.top + (p.y + p.h / 2) * r.height / window.__m.C.H };
    }, hits);
    await page.touchscreen.tap(at.x, at.y);
    await page.evaluate((hits) => window.__mend(window.__s().ui, hits), hits);
    const left = await page.evaluate(() => {
      const i = window.__s().input;
      return i.pointerDown || i.holdMining || !!i.tapPlace || !!i.stickX;
    });
    ok(!left, 'the tap leaves nothing held down');
    await recovered(name, 'tapping', dir *= -1);

    // Drawn, but with no way out.
    await forget();
    await openWindow(flag, how);
    await page.evaluate((hits) => window.__break(window.__s().ui, hits, 'empty'), hits);
    await step(20);
    const early = (await state()).open.includes(flag);
    await step(20);
    const got = await state();
    ok(early && !got.open.length && got.menu, 'no ✕ drawn for half a second: closed');
    await page.evaluate((hits) => window.__mend(window.__s().ui, hits), hits);
    logged();
  });
}

await section('A flag that cannot be read, the wheel and a key', async () => {
  await page.evaluate(() => window.__break(window.__s().ui, 'folkOpen', 'get'));
  await step(5);
  let got = await state();
  ok(!got.open.length && got.menu && !got.fatal, 'a broken flag is cleared');
  await openWindow('craftOpen', WINDOWS[1][3]);
  await forget();
  logged();
  await page.evaluate(() => {
    window.__break(window.__s().ui, 'wheelAcc', 'get');
    const c = document.getElementById('cv');
    c.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
    delete window.__s().ui.wheelAcc;
  });
  await step(3);
  got = await state();
  const said = logged();
  ok(!got.open.length && got.menu && said.length === 1 && said[0].includes('craft window'), 'a wheel that throws closes its window');
  await openWindow('mapOpen', null);
  await page.evaluate(() => window.__break(window.__s().input, 'keys', 'get'));
  await step(2);
  await page.evaluate(() => { delete window.__s().input.keys; window.__s().input.keys = {}; });
  await step(2);
  got = await state();
  ok(got.menu && !got.fatal, 'keys that throw leave the Menu button');
  await page.evaluate(() => { window.__s().ui.mapOpen = null; });
  await step(2);
  await page.keyboard.press('Escape');
  await step(2);
  ok(await page.evaluate(() => window.__s().paused), 'Escape still works');
  await page.keyboard.press('Escape');
  await step(2);
  logged();
});

await section('The same failure over and over', async () => {
  await forget();
  // All at once, well inside the ten seconds.
  const toasts = await page.evaluate(() => {
    const u = window.__s().ui;
    let said = 0;
    for (let i = 0; i < 12; i++) {
      u.toast = '';
      u.toastT = 0;
      u.awardsOpen = true;
      window.__break(u, 'awardsScroll', 'get');
      window.__step(2);
      delete u.awardsScroll;
      if (/closed it/.test(u.toast)) said++;
      if (u.awardsOpen) return -1;
    }
    return said;
  });
  const errs = logged();
  ok(toasts === 3 && errs.length === 3, `12 times: closed every time, told ${toasts}, logged ${errs.length}`);
});

await section('One broken thing does not stop the rest', async () => {
  await forget();
  await page.evaluate(() => {
    const s = window.__s();
    const { spawn, villagers, x, floor, B } = window.__m;
    const animal = (dx, more) => s.ents.animals.push({
      kind: 'sheep', x: x + dx, y: floor, homeX: x + dx, vx: 0, facing: 1, state: 'walk', timer: 99, anim: 0,
      loveT: 0, hopT: 0, ready: 0, tame: true, name: more,
    });
    animal(-9, 'Bad');
    animal(-11, 'Good');
    window.__break(s.ents.animals.find(a => a.name === 'Bad'), 'loveT', 'get');
    spawn.spawnDrop(s.ents, x + 9, floor - 3, 'apple', 1);
    spawn.spawnDrop(s.ents, x + 11, floor - 3, 'apple', 1);
    window.__break(s.ents.drops[0], 'bob', 'get');
    window.__break(s.ents.drops[0], 'life', 'get');
    s.folk.push(villagers.makeWalker({ kind: 'farmer', village: true }, [x + 13, floor]));
    window.__break(s.folk[0], 'vx', 'get');
    s.ents.critters.push({ kind: 'rabbit', x: x - 13, y: floor, vx: 1, hp: 5 });
    window.__break(s.ents.critters[0], 'hop', 'get');
    s.craftQ = { jobs: [{ get recipe() { throw new Error('broken job'); }, left: 1 }], prog: 0, still: 9, away: 0 };
    s.input.kidsQueue = [{ get kind() { throw new Error('broken queued job'); } }];
    void B;
  });
  const before = await page.evaluate(() => ({ good: window.__s().ents.animals.find(a => a.name === 'Good').anim, drop: window.__s().ents.drops[1].y }));
  const moved = await walk(-1);
  await step(30);
  const got = await page.evaluate(() => {
    const s = window.__s();
    s.ents.drops[1] && (s.ents.drops[1].wait = 0);
    return {
      good: s.ents.animals.find(a => a.name === 'Good').anim, drop: s.ents.drops[1]?.y, jobs: s.craftQ.jobs.length, queued: s.input.kidsQueue.length,
      clock: s.saveTimer,
    };
  });
  ok(moved > 0.3, `he walks (${moved.toFixed(1)})`);
  ok(got.good > before.good && got.drop > before.drop, `the other sheep walks on and the other apple falls ${JSON.stringify([before, got])}`);
  ok(!got.jobs && !got.queued, 'the broken jobs are given up');
  const saved = await page.evaluate(async () => {
    const kept = await window.__saved();
    const { ents } = window.__disk();
    return { kept, pets: ents.pets.map(p => p.n), drops: ents.drops.length };
  });
  ok(saved.kept === carried && saved.pets.includes('Good') && saved.drops >= 1,
    `the world is still saved (pets ${saved.pets}, drops ${saved.drops})`);
  const now = await state();
  ok(now.menu && !now.fatal, 'Menu is there and no red box');
  const errs = logged();
  ok(errs.length && errs.length <= 18, `each broken thing logged a few times at most (${errs.length})`);
  await page.evaluate(() => {
    const s = window.__s();
    s.ents.animals.length = s.ents.drops.length = s.ents.critters.length = s.folk.length = 0;
    delete s.craftQ;
    s.world.meta.villagers = {};
  });
  await step(3);
  logged();
});

/** Out to the world list and straight back in. */
async function replay() {
  await leaveWorld(async (s) => { await page.tap(s); await step(3); });
  await step(3);
  await playAgain();
}

async function playAgain() {
  await go('#btnPlayWorld');
  for (let i = 0; i < 200 && !(await page.evaluate(() => document.body.classList.contains('is-playing') && !!window.__s())); i++) await step(1);
  await step(5);
}

/** A click without the finger: Chrome's pretend touches can eat the next one. */
const click = (selector) => page.evaluate((s) => document.querySelector(s).click(), selector);

await section('Page panels', async () => {
  await forget();
  const closed = async (name, id, how) => {
    await how();
    await step(4);
    const got = await state();
    const hidden = await page.evaluate((id) => document.getElementById(id).classList.contains('hidden'), id);
    ok(hidden && got.menu && !got.fatal && /so we closed it/.test(got.toast) && logged().some(e => e.includes('[blockbound] ' + id)),
      `${name} is closed (${hidden} ${got.menu} "${got.toast}")`);
    const moved = await walk(dir *= -1);
    ok(moved > 0.3, `${name}: and he walks (${moved.toFixed(1)})`);
    await page.evaluate(() => { window.__s().ui.toastT = 0; });
    logged();
  };
  /** A handler in the panel throws, however it got there. */
  const boom = () => page.evaluate(() => new Promise((done) => {
    setTimeout(() => { setTimeout(done, 0); throw new Error('broken handler'); }, 0);
  }));
  await page.evaluate(async () => {
    const save = window.__m.save;
    save.setCheatsEnabled(true);
    save.setDebugEnabled(true);
  });
  // The buttons for them are made on the way into a world.
  await replay();
  logged();

  await closed('cheats', 'cheatPanel', async () => {
    await page.evaluate(() => { document.getElementById('cheatList').replaceChildren = () => { throw new Error('broken list'); }; });
    await openExtras(page, click, step);
    await click('#cheatBtnmenu');
    await page.evaluate(() => { delete document.getElementById('cheatList').replaceChildren; });
  });
  await closed('debug', 'debugPanel', async () => {
    await openExtras(page, click, step);
    await click('#btnDebugMenu');
    await page.waitForFunction(() => !!document.querySelector('#debugTabs button'), null, { polling: 30 });
    await boom();
  });
  await closed('builds', 'prefabsPanel', async () => {
    await openExtras(page, click, step);
    await click('#cheatBtnmenu');
    await click('#cheatList [data-cheat="build"]');
    await boom();
  });
  await closed('backup', 'backupPanel', async () => {
    await page.keyboard.press('Escape');
    await step(2);
    await click('#btnPauseBackup');
    await boom();
    await page.keyboard.press('Escape');
  });
  await closed('sign words', 'signPanel', async () => {
    await page.evaluate(() => { window.__s().ui.signEdit = { x: 0, y: 0, text: '' }; });
    await step(2);
    await boom();
  });
  await closed('look', 'screenChars', async () => {
    await page.evaluate(() => { window.__s().ui.bagOpen = true; });
    await step(2);
    await page.evaluate(() => { window.__s().ui.lookOpen = true; });
    await step(3);
    await boom();
    await page.evaluate(() => { window.__s().ui.bagOpen = false; });
  });
  ok((await state()).carried === carried, 'nothing lost or doubled');
});

await section('What nothing else handled', async () => {
  await forget();
  const boom = () => page.evaluate(() => new Promise((done) => {
    setTimeout(() => { setTimeout(done, 0); throw new Error('loose'); }, 0);
  }));
  await boom();
  const text = (await state()).fatal;
  ok(/Tap here to keep playing/.test(text) && !/console/i.test(text), 'plain words');
  // Chrome may spend the first pretend tap on ending the swipe he walked with.
  await page.tap('#bbFatal');
  if ((await state()).fatal) await page.tap('#bbFatal');
  ok(!(await state()).fatal, 'a tap dismisses it, the second at the latest');
  for (let i = 0; i < 6; i++) await boom();
  await page.evaluate(() => document.getElementById('bbFatal')?.remove());
  await boom();
  ok(!(await state()).fatal, 'and it does not keep coming back');
  logged();
});

await section('The world loads again', async () => {
  if (SHOTS) {
    await page.evaluate(() => { window.__s().ui.bagOpen = true; window.__break(window.__s().ui, 'bagHit', 'set'); });
    await step(4);
    await page.screenshot({ path: SHOTS + '/after.png' });
    await page.evaluate(() => window.__mend(window.__s().ui, 'bagHit'));
    logged();
  }
  await replay();
  ok(await page.evaluate(() => window.__carried()) === carried, 'with everything he carried');
  ok(!logged().length, 'and nothing complains');
});

await section('A damaged world no copy can be kept of', async () => {
  await leaveWorld(async (s) => { await page.tap(s); await step(3); });
  await step(3);
  const key = await page.evaluate(() => {
    const k = 'blockbound-w-' + window.__m.save.activeWorldId;
    window.__good = localStorage.getItem(k);
    localStorage.setItem(k, '{"world":');
    const set = Storage.prototype.setItem;
    window.__room = () => { Storage.prototype.setItem = set; };
    Storage.prototype.setItem = function (name, v) {
      if (name.includes('.corrupt')) throw new DOMException('full', 'QuotaExceededError');
      return set.call(this, name, v);
    };
    return k;
  });
  const said = [];
  const hear = (d) => { said.push(d.message()); d.dismiss().catch(() => {}); };
  page.on('dialog', hear);
  await page.tap('#btnPlayWorld');
  await page.waitForFunction(() => !document.getElementById('btnPlayWorld').disabled);
  ok(said.length === 1 && /could not be read/.test(said[0]), 'he is told: ' + said.join('|'));
  ok(await page.isVisible('#btnPlayWorld'), 'and stays at the list of worlds');
  await step(30);
  ok(await page.evaluate((k) => localStorage.getItem(k), key) === '{"world":', 'nothing is written over it');
  await page.evaluate((k) => { window.__room(); localStorage.setItem(k, window.__good); }, key);
  page.off('dialog', hear);
  logged();
  await playAgain();
  ok(await page.evaluate(() => window.__carried()) === carried, 'once it can be read again, it opens with everything');
});

await finish('safetynet');
