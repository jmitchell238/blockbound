/**
 * Screen buttons and hotkeys: the key list, button placement at every size, and
 * real key presses, clicks and taps in Chrome.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
async function section(name, fn) {
  console.log('\n' + name);
  try { await fn(); } catch (e) { ok(false, `${name}: ${e.stack || e.message}`); }
}

const K = await load('js/input/keys.js');
const In = await load('js/input/input.js');
const I = await load('js/inventory/inventory.js');
const E = await load('js/entities/state.js');

await section('Key list', () => {
  const map = K.defaultKeys();
  ok(new Set(Object.values(map)).size === K.ACTIONS.length, 'no key does two things');
  ok(['e', 'i', 'tab', 'b'].every(k => K.actionFor(map, k) === 'backpack'), 'E, I, Tab and B are the backpack');
  ok(K.actionFor(map, 'c') === 'craft' && K.actionFor(map, 'q') === 'drop' && K.actionFor(map, 'control') === null,
    'C crafts, Q drops, Ctrl does nothing by itself');
  const r = K.rebind(map, 'eat', 'x');
  ok(r.ok && r.swapped === 'attack' && r.map.eat === 'x' && r.map.attack === 'h', 'a clash swaps the two keys');
  const taken = K.rebind(map, 'use', 'i');
  ok(K.actionFor(taken.map, 'i') === 'use' && !K.keysFor(taken.map, 'backpack').includes('i'),
    'taking an extra key moves it to its new action');
  ok(!K.rebind(map, 'use', 'escape').ok && !K.rebind(map, 'use', 'f5').ok, 'Esc and browser keys cannot be taken');
  ok(K.keyMap(undefined).use === 'f' && K.keyMap({ use: 'k' }).use === 'k', 'old saves get the defaults');
  ok(K.keyMap({ use: 'c' }).use === 'f', 'a broken save falls back to the defaults');
  ok(JSON.stringify(K.changedKeys(r.map)) === '{"attack":"h","eat":"x"}', 'only changes are saved');
});

await section('Key events', () => {
  const press = (input, key, more = {}, playing = true) => {
    let stopped = false;
    In.handleKey(input, { key, target: {}, preventDefault: () => { stopped = true; }, ...more }, true, playing);
    return stopped;
  };
  let i = In.makeInput();
  ok(press(i, 'q') && i.dropOne && !i.attackPressed, 'Q drops and does not attack');
  press(i, 'Control', { ctrlKey: true });
  ok(!i.attackPressed, 'Ctrl no longer attacks');
  ok(press(i, 'q', { ctrlKey: true }) && i.dropStack, 'Ctrl+Q drops the stack');
  i = In.makeInput();
  const free = ['s', 'r', 'w', 'f', 'd'].every(k => !press(i, k, { ctrlKey: true }) && !press(i, k, { metaKey: true }));
  ok(free && !i.sortPressed && !i.usePressed && !i.keys.s, 'other Ctrl and Cmd keys stay with the browser');
  ok(!press(i, 'e', { target: { tagName: 'INPUT' } }) && !i.bagToggle, 'typing in a box does nothing in the game');
  ok(!press(i, 'Tab', {}, false) && !i.bagToggle, 'Tab works as usual in the menus');
  press(i, 'e', { repeat: true });
  ok(!i.bagToggle, 'a held key does not flick the window');
});

await section('Thrown things', async () => {
  const inv = I.makeInventory();
  inv.hotbar[0] = { id: 'wood_pick', count: 1, durability: 7 };
  inv.tool = 'wood_pick';
  const out = I.takeSelected(inv, false);
  ok(out.durability === 7 && inv.hotbar[0] === null && inv.tool === 'hand', 'a thrown tool leaves his hand');
  const { getWorldW } = await load('js/core/worldSize.js');
  const w = { tiles: new Uint8Array(getWorldW() * 128), meta: null };
  const ents = E.makeEntityState();
  E.spawnDrop(ents, 10, 10, 'wood_pick', 1);
  Object.assign(ents.drops[0], { durability: 7, wait: 0.5, vx: 0, vy: 0 });
  const player = { x: 10, y: ents.drops[0].y + 0.9, h: 1.8 };
  ents.drops[0].x = 10;
  E.updateDrops(ents, w, player, inv, 0.05);
  ok(ents.drops.length === 1, 'it is not picked straight back up');
  const saved = E.deserializeEntities(E.serializeEntities(ents));
  ok(saved.drops[0].durability === 7, 'a dropped tool keeps its wear through a save');
  for (let n = 0; n < 12 && ents.drops.length; n++) {
    player.y = ents.drops[0].y + 0.9;
    E.updateDrops(ents, w, player, inv, 0.05);
  }
  const back = inv.hotbar.concat(inv.bag).find(s => s && s.id === 'wood_pick');
  ok(ents.drops.length === 0 && back && back.durability === 7, 'and comes back just as worn');
});

// —— In Chrome ——
let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {
  console.error('This test needs playwright-core. Run: npm ci');
  process.exit(1);
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  fs.readFile(path.join(root, rel), (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(rel)] || 'application/octet-stream' });
    res.end(data);
  });
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const watchdog = setTimeout(() => { console.error('  ✗ ran past 110 s'); process.exit(1); }, 110000);
const SHOTS = process.env.SHOTS;

const touchDevice = (width, height) => ({ viewport: { width, height }, hasTouch: true, isMobile: true });

async function open(options, { creative = false } = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  // The game runs slower than real time on a slow machine, so leave plenty of room.
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  if (creative) {
    await page.evaluate(async () => (await import('/js/save/save.js')).setCheatsEnabled(true));
  }
  await hook(page);
  const go = options.hasTouch ? (s) => page.tap(s) : (s) => page.click(s);
  await go('#btnSingleplayer');
  await go('.create-card-tile');
  await page.fill('#inputSeed', 'bluebell');
  await go('#sizeRow [data-size="tour"]');
  if (creative) await go('#diffRow [data-diff="creative"]');
  await go('#btnCreatePlay');
  await until(page, () => window.__s() && window.__s().player.onGround);
  return { context, page, errors, go };
}

function hook(page) {
  return page.evaluate(async () => {
    const m = await import('/js/session/index.js');
    window.__s = () => m.getSession();
  });
}

const until = (page, fn, arg) => page.waitForFunction(fn, arg, { polling: 'raf' });
/** Two frames, so a key press has reached the game. */
const frames = (page) => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const ui = (page) => page.evaluate(() => {
  const s = window.__s();
  const u = s.ui;
  return u.bagOpen ? 'bag' : u.craftOpen ? 'craft' : u.creativeOpen ? 'creative' : u.chestOpen ? 'chest' : s.paused ? 'paused' : 'play';
});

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
  ok((await page.textContent('#btnFly')).includes('Flying') && await page.locator('#btnFly svg').count() === 1,
    'Fly flies and keeps its picture');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/flying-390x844.png` });
  const time = await page.evaluate(() => window.__s().timeOfDay);
  await go('#cheatBtndaytime');
  await until(page, (t) => Math.abs(window.__s().timeOfDay - t) > 0.05, time);
  ok(await page.locator('#cheatBtndaytime svg').count() === 1, 'the time button works and keeps a picture');
  await go('#cheatBtnbuild');
  ok(await page.isVisible('#prefabsPanel'), 'Build opens the builds list');
  await go('#btnClosePrefabs');
  await page.waitForTimeout(400);
  await go('#btnMenu');
  await page.waitForSelector('#screenWorlds:not(.hidden)');
  ok(errors.length === 0, `Menu leaves to the world list (${errors.join(' | ') || 'no errors'})`);
  await context.close();
});

await section('Keys in the game', async () => {
  const { context, page, errors } = await open({ viewport: { width: 1280, height: 800 } });
  const key = async (k) => { await page.keyboard.press(k); await frames(page); };
  const is = async (want, msg) => { const got = await ui(page); ok(got === want, `${msg} (${got})`); };

  await key('e'); await is('bag', 'E opens the backpack');
  await key('e'); await is('play', 'E again closes it');
  for (const k of ['i', 'Tab', 'b']) {
    await key(k); await is('bag', `${k} opens the backpack`);
    await key(k); await is('play', `${k} closes it`);
  }
  await key('c'); await is('craft', 'C opens crafting');
  await key('e'); await is('bag', 'E goes over to the backpack');
  await key('c'); await is('craft', 'and C back to crafting');
  await key('c'); await is('play', 'C closes it');
  await key('c'); await key('Escape'); await is('play', 'Esc closes the window');
  await key('Escape'); await is('paused', 'Esc with nothing open pauses');
  await key('e'); await key('Escape'); await is('play', 'keys do not pile up while paused');
  ok(await page.locator('#btnBag .key').isVisible() && await page.textContent('#btnBag .key') === 'E'
    && await page.textContent('#btnMenu .key') === 'Esc', 'key letters show on the buttons');

  const set = () => page.evaluate(() => {
    const s = window.__s();
    s.inv.hotbar.fill(null);
    s.inv.bag.fill(null);
    s.inv.hotbar[0] = { id: 2, count: 5 };
    s.inv.bag[0] = { id: 'apple', count: 1 };
    s.inv.bag[1] = { id: 'bread', count: 1 };
    s.inv.bag[5] = { id: 2, count: 3 };
    s.inv.selected = 0;
    s.player.hunger = 20;
    s.ents.drops.length = 0;
  });
  const state = () => page.evaluate(() => {
    const s = window.__s();
    return {
      held: s.inv.hotbar[s.inv.selected]?.count || 0, sel: s.inv.selected,
      drops: s.ents.drops.map(d => ({ n: d.count, dx: (d.x - s.player.x) * (s.player.facing < 0 ? -1 : 1) })),
      food: s.inv.bag.filter(x => x && typeof x.id === 'string').map(x => x.id), hunger: s.player.hunger,
      attack: s.player.attackCd > 0, bag: s.inv.bag.map(x => x && x.id),
    };
  });
  await set();
  await key('q');
  let st = await state();
  ok(st.held === 4 && st.drops.length === 1 && st.drops[0].n === 1 && !st.attack, `Q throws one and does not hit (${JSON.stringify(st.drops)})`);
  await key('Control+q');
  st = await state();
  ok(st.held === 0 && st.drops.length === 2 && st.drops[1].n === 4, 'Ctrl+Q throws the stack');
  await page.waitForTimeout(700);
  st = await state();
  ok(st.held === 0 && st.drops.length === 2 && st.drops.every(d => d.dx > 0), `and they lie in front, not picked up (${st.drops.map(d => d.dx.toFixed(1))})`);
  await set();
  await key('h');
  st = await state();
  ok(st.food.join() === 'apple' && st.hunger > 20, 'H eats the best food');
  await key('Control');
  ok(!(await state()).attack, 'Ctrl does not hit');
  await key('x');
  ok((await state()).attack, 'X still hits');
  await key('3');
  ok((await state()).sel === 2, '3 picks slot 3');
  await key('r');
  ok((await state()).bag[5] === 2, 'R does nothing outside the backpack');
  await set();
  await key('e'); await key('r');
  st = await state();
  ok(st.bag[0] === 'apple' && st.bag[1] === 'bread' && st.bag[2] === 2 && st.bag[5] === null, `R sorts the backpack (${st.bag.slice(0, 3)})`);
  await key('q');
  ok((await state()).drops.length === 0, 'Q does nothing while a window is open');
  await key('e');
  const map = () => page.evaluate(() => window.__s().ui.showMinimap);
  await key('n'); ok(await map() === false, 'N hides the small map');
  await key('n'); ok(await map() === true, 'N brings it back');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/keys-1280x800.png` });
  await key('F1');
  ok(await page.evaluate(() => window.__s().ui.hideHud) && !await page.isVisible('#btnBag'), 'F1 hides everything');
  await key('F1');
  ok(await page.isVisible('#btnBag'), 'F1 shows it again');

  // Which keys does the game take from the browser?
  await page.evaluate(() => {
    window.__blocked = [];
    window.addEventListener('keydown', e => { if (e.defaultPrevented) window.__blocked.push(e.key); });
  });
  for (const k of ['Control+s', 'Control+f', 'Control+r', 'Meta+d', 'F5']) {
    // Ctrl+R and F5 would really reload the page, so hand the event to the game directly.
    await page.evaluate((combo) => {
      const [mod, k] = combo.includes('+') ? combo.split('+') : [null, combo];
      window.dispatchEvent(new KeyboardEvent('keydown', { key: k, ctrlKey: mod === 'Control', metaKey: mod === 'Meta', cancelable: true }));
    }, k);
  }
  ok((await page.evaluate(() => window.__blocked)).length === 0, 'browser shortcuts are left alone');

  // Clicking a button with the mouse must not leave it holding Space.
  await page.click('#btnBag');
  await page.waitForFunction(() => window.__s().ui.bagOpen);
  await key('Escape');
  await key('Space');
  await is('play', 'Space after a click does not press the button again');

  // Typing on a sign.
  await page.evaluate(() => { window.__s().ui.signEdit = { x: 1, y: 1, text: '' }; });
  await page.waitForSelector('#signPanel:not(.hidden)');
  await page.waitForFunction(() => document.activeElement.id === 'signInput');
  await page.keyboard.type('ecqm3 h');
  await frames(page);
  st = await state();
  ok(await page.inputValue('#signInput') === 'ecqm3 h' && await ui(page) === 'play' && st.sel === 0 && st.drops.length === 0,
    'typing on a sign does nothing else');
  await page.click('#btnSignCancel');
  ok(errors.length === 0, `no errors (${errors.join(' | ') || 'none'})`);
  await context.close();
});

await section('Options > Controls', async () => {
  const { context, page, errors } = await open({ viewport: { width: 640, height: 400 } });
  await page.click('#btnMenu');
  await page.click('#btnWorldsBack');
  await page.click('#btnOptions');
  await page.click('#btnKeys');
  const label = (id) => page.textContent(`.key-btn[data-action="${id}"]`);
  const names = await page.locator('.key-btn').count();
  ok(names === K.ACTIONS.length, `every action is listed (${names})`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/controls-640x400.png` });
  await page.click('.key-btn[data-action="backpack"]');
  ok(await label('backpack') === 'Press a key', 'clicking a key waits for a new one');
  await page.keyboard.press('c');
  ok(await label('backpack') === 'C' && await label('craft') === 'E', 'a clash swaps the two');
  ok((await page.textContent('#keyMessage')).includes('Craft is now E'), 'and says so');
  await page.click('.key-btn[data-action="use"]');
  await page.keyboard.press('Escape');
  ok(await label('use') === 'F' && await page.isVisible('#screenKeys'), 'Esc cancels');
  if (SHOTS) {
    await page.setViewportSize({ width: 390, height: 600 });
    await frames(page);
    await page.screenshot({ path: `${SHOTS}/controls-390x600.png` });
    await page.setViewportSize({ width: 1280, height: 800 });
    await frames(page);
    await page.screenshot({ path: `${SHOTS}/controls-1280x800.png` });
  }
  const fits = await page.evaluate(() => {
    const card = document.querySelector('.keys-card').getBoundingClientRect();
    const back = document.getElementById('btnKeysBack').getBoundingClientRect();
    const list = document.getElementById('keyList').getBoundingClientRect();
    return back.bottom <= card.bottom && back.bottom <= innerHeight && list.height > 100;
  });
  ok(fits, 'Back and Reset stay on screen');

  await page.reload();
  await hook(page);
  await page.click('#btnSingleplayer');
  await page.click('.world-card:not(.create-card-tile)');
  await page.click('#btnPlayWorld');
  await until(page, () => !!window.__s());
  await page.keyboard.press('c');
  await frames(page);
  ok(await ui(page) === 'bag', 'the new key is saved and works');
  await page.keyboard.press('c');
  await frames(page);
  ok(await page.textContent('#btnBag .key') === 'C', 'the button shows the new letter');
  await page.click('#btnMenu');
  await page.click('#btnWorldsBack');
  await page.click('#btnOptions');
  await page.click('#btnKeys');
  await page.click('#btnKeysReset');
  ok(await label('backpack') === 'E' && await label('craft') === 'C', 'Reset puts them back');
  ok(errors.length === 0, `no errors (${errors.join(' | ') || 'none'})`);
  await context.close();
});

clearTimeout(watchdog);
await browser.close();
server.close();
console.log(failed ? `\n${failed} controls checks failed` : '\nAll controls tests passed');
process.exit(failed ? 1 : 0);
