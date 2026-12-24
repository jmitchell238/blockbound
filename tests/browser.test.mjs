/**
 * End-to-end: the real game in the installed Chrome.
 *
 * State is read by importing the game's own modules inside the page, so the
 * assertions are about what the game believes, not about pixels or source text.
 * Every wait polls state; there are no fixed sleeps.
 */
import fs from 'fs';
import http from 'http';
import { AsyncLocalStorage } from 'async_hooks';
import path from 'path';
import { fileURLToPath } from 'url';
import { leaveWorld } from './lib/leave.mjs';
import { computeBacking, MAX_PIXELS } from '../js/render/scale.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
// Scenarios run side by side, so each keeps its own lines until it is done.
const lines = new AsyncLocalStorage();
const say = (text) => { const own = lines.getStore(); if (own) own.push(text); else console.log(text); };
const ok = (c, m) => { say((c ? '  ✓ ' : '  ✗ ') + m); if (!c) failed++; };

let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {
  console.error('Browser test needs playwright-core. Run: npm ci');
  process.exit(1);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
};
const server = http.createServer((req, res) => {
  let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(root, rel);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}/`;

let browser;
try {
  browser = await chromium.launch({ channel: 'chrome', headless: true });
} catch (e) {
  console.error('Browser test needs Google Chrome installed (playwright channel "chrome").\n' + e.message);
  server.close();
  process.exit(1);
}

const watchdog = setTimeout(() => {
  console.error('  ✗ browser test ran past 220 s');
  process.exit(1);
}, 220000);

async function open(options) {
  const context = await browser.newContext({ serviceWorkers: 'block', ...options });
  const page = await context.newPage();
  // The game runs slower than real time on a slow machine, so leave plenty of room.
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  // The game catches its own update and render errors, so they only reach the console.
  page.on('console', m => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  await page.goto(url);
  await hook(page);
  return { context, page, errors };
}

/** Expose the game's live modules; must be redone after every reload. */
function hook(page) {
  return page.evaluate(async () => {
    const [session, C, World, blocks] = await Promise.all([
      import('/js/session/index.js'), import('/js/core/constants.js'),
      import('/js/world/index.js'), import('/js/content/blocks.js'),
    ]);
    window.__t = { get s() { return session.getSession(); }, C, World, BLOCK: blocks.BLOCK };
  });
}

const until = (page, fn, arg) => page.waitForFunction(fn, arg, { polling: 'raf' });

async function createWorld(page, press) {
  await press('#btnSingleplayer');
  await press('.create-card-tile');
  await page.fill('#inputWorldName', 'Test World');
  await page.fill('#inputSeed', '12345');
  await press('#sizeRow [data-size="tour"]');
  await press('#btnCreatePlay');
  await until(page, () => window.__t.s && window.__t.s.player.onGround);
}

/** Wait for the camera to stop, so a screen point maps to the tile we meant. */
const settle = (page) => until(page, () => {
  const { cam, player } = window.__t.s;
  const prev = window.__cam;
  window.__cam = { x: cam.x, y: cam.y };
  return prev && player.onGround && Math.abs(player.vx) < 0.01
    && Math.abs(prev.x - cam.x) < 0.002 && Math.abs(prev.y - cam.y) < 0.002;
});

function screenPoint(page, tx, ty) {
  return page.evaluate(([tx, ty]) => {
    const { s, C, World } = window.__t;
    const ts = C.TILE * (s.cam.zoom || 1);
    const rect = document.getElementById('cv').getBoundingClientRect();
    const x = C.W / 2 + World.wrapDeltaX(s.cam.x, tx + 0.5) * ts;
    const y = C.H / 2 + (ty + 0.5 - s.cam.y) * ts;
    return { x: rect.left + x / C.W * rect.width, y: rect.top + y / C.H * rect.height };
  }, [tx, ty]);
}

const tileAt = (page, t) => page.evaluate(
  ([x, y]) => window.__t.World.getTile(window.__t.s.world, x, y), [t.tx, t.ty]);

const distinctColours = (page) => page.evaluate(() => {
  const small = document.createElement('canvas');
  small.width = 64; small.height = 64;
  const g = small.getContext('2d');
  g.drawImage(document.getElementById('cv'), 0, 0, 64, 64);
  const d = g.getImageData(0, 0, 64, 64).data;
  const seen = new Set();
  for (let i = 0; i < d.length; i += 4) seen.add((d[i] >> 3) + ',' + (d[i + 1] >> 3) + ',' + (d[i + 2] >> 3));
  return seen.size;
});

async function backingMatchesDisplay(page, label) {
  const m = await page.evaluate(() => {
    const cv = document.getElementById('cv');
    const rect = cv.getBoundingClientRect();
    return { w: cv.width, h: cv.height, cssW: rect.width, cssH: rect.height, dpr: window.devicePixelRatio };
  });
  const want = computeBacking(m.cssW, m.cssH, m.dpr);
  ok(Math.abs(m.w - want.width) <= 2 && Math.abs(m.h - want.height) <= 2,
    `${label}: canvas backing matches the display (${m.w}x${m.h} for ${want.width}x${want.height})`);
  ok(m.w * m.h <= MAX_PIXELS, `${label}: canvas stays under the pixel cap`);
}

const started = [];
const scenario = (name, fn) => started.push([name, fn]);
async function runScenario([name, fn]) {
  const own = [];
  await lines.run(own, async () => {
    try { await fn(); } catch (e) { ok(false, `${name}: ${e.message.split('\n')[0]}`); }
  });
  console.log(['', name, ...own].join('\n'));
}

scenario('Desktop: keyboard and mouse', async () => {
  const { context, page, errors } = await open({ viewport: { width: 1280, height: 720 } });
  const press = (sel) => page.click(sel);
  try {
    ok(await page.isVisible('#btnSingleplayer'), 'title screen loads');
    ok(errors.length === 0, `no errors on load (${errors.join(' | ') || 'none'})`);
    await createWorld(page, press);
    ok(true, 'creates a world');
    ok(await distinctColours(page) > 20, 'the play canvas draws a picture');
    await backingMatchesDisplay(page, 'desktop');

    const x0 = await page.evaluate(() => window.__t.s.player.x);
    await page.keyboard.down('d');
    await until(page, (from) => window.__t.s.player.x > from + 2, x0).finally(() => page.keyboard.up('d'));
    ok(true, 'the player walks right with the keyboard');
    await settle(page);

    // A soft ground tile a couple of columns away, clear of the player's body.
    const target = await page.evaluate(() => {
      const { s, World, BLOCK } = window.__t;
      const soft = [BLOCK.GRASS, BLOCK.DIRT, BLOCK.SAND, BLOCK.SNOW];
      for (const dx of [2, -2, 3, -3]) {
        const tx = World.wrapX(Math.floor(s.player.x) + dx);
        for (let ty = Math.floor(s.player.y) - 2; ty <= Math.floor(s.player.y) + 1; ty++) {
          const id = World.getTile(s.world, tx, ty);
          if (id === BLOCK.AIR) continue;
          if (soft.includes(id)) return { tx, ty, id };
          break;
        }
      }
      return null;
    });
    if (!target) throw new Error('no mineable ground near the player');

    let p = await screenPoint(page, target.tx, target.ty);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await until(page, (t) => window.__t.World.getTile(window.__t.s.world, t.tx, t.ty) !== t.id, target)
      .finally(() => page.mouse.up());
    ok(await tileAt(page, target) !== target.id, 'holding the mouse mines the block');

    const slot = await page.evaluate(() => window.__t.s.inv.hotbar.findIndex(x => x && x.id === window.__t.BLOCK.WOOD));
    if (slot < 0) throw new Error('starter kit has no wood in the hotbar');
    await page.keyboard.press(String(slot + 1));
    await until(page, (i) => window.__t.s.inv.selected === i, slot);
    await settle(page);
    p = await screenPoint(page, target.tx, target.ty);
    await page.mouse.click(p.x, p.y);
    await until(page, (t) => window.__t.World.getTile(window.__t.s.world, t.tx, t.ty) === window.__t.BLOCK.WOOD, target);
    ok(true, 'clicking places the selected block');

    // The menu button saves; reload is a cold start from storage.
    await leaveWorld(s => page.click(s));
    await page.waitForSelector('#screenWorlds:not(.hidden)');
    await page.reload();
    await hook(page);
    await page.click('#btnSingleplayer');
    await page.click('.world-card:not(.create-card-tile)');
    await page.click('#btnPlayWorld');
    await until(page, () => !!window.__t.s);
    ok(await tileAt(page, target) === await page.evaluate(() => window.__t.BLOCK.WOOD),
      'the edit survives save, reload and reopen');
    ok(errors.length === 0, `no errors during play (${errors.join(' | ') || 'none'})`);
  } finally {
    await context.close();
  }
});

scenario('iPad: kids-mode tap to walk', async () => {
  const { context, page, errors } = await open({
    viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true,
  });
  try {
    await createWorld(page, (sel) => page.tap(sel));
    ok(await page.evaluate(() => window.__t.s.ui.controlMode === 'kids'), 'a touch device gets kids mode');
    await backingMatchesDisplay(page, 'iPad');
    await settle(page);
    const goal = await page.evaluate(() => {
      const { s, World, BLOCK } = window.__t;
      const tx = Math.floor(s.player.x) + 5;
      for (let ty = Math.floor(s.player.y) - 1; ty > Math.floor(s.player.y) - 6; ty--) {
        if (World.getTile(s.world, tx, ty) === BLOCK.AIR) return { tx, ty, from: s.player.x };
      }
      return null;
    });
    if (!goal) throw new Error('no open air to tap on');
    const p = await screenPoint(page, goal.tx, goal.ty);
    await page.touchscreen.tap(p.x, p.y);
    await until(page, (from) => window.__t.s.player.x > from + 2, goal.from);
    ok(true, 'tapping makes the character walk there');

    // Thumbstick: works beside tap-to-walk, and with JUMP under the other thumb.
    await settle(page);
    const cdp = await context.newCDPSession(page);
    const at = (x, y, id) => page.evaluate(([x, y, id]) => {
      const { C } = window.__t;
      const r = document.getElementById('cv').getBoundingClientRect();
      return { x: r.left + (x < 0 ? C.W + x : x) / C.W * r.width, y: r.top + (C.H + y) / C.H * r.height, id };
    }, [x, y, id]);
    const touch = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    const state = () => page.evaluate(() => {
      const { input, player, cam } = window.__t.s;
      return { stick: input.stickX, jump: !!input._touchJump, x: player.x, zoom: cam.zoom || 1 };
    });
    const before = await state();
    const mid = await at(70, -160, 1);
    const left = await at(28, -160, 1);
    const jump = await at(-70, -160, 2);
    await touch('touchStart', mid);
    await touch('touchMove', left);
    await until(page, (x) => window.__t.s.player.x < x - 0.5, before.x);
    ok(true, 'the thumbstick walks him in kids mode');
    await touch('touchStart', left, jump);
    await until(page, () => window.__t.s.input._touchJump && !window.__t.s.player.onGround);
    let now = await state();
    ok(now.stick < -0.5 && now.zoom === before.zoom, `he can walk and jump together (stick ${now.stick.toFixed(2)}, zoom ${now.zoom})`);
    // Chrome's touch simulator only lifts every finger at once.
    const lift = (key) => page.evaluate((key) => document.getElementById('cv').dispatchEvent(
      new PointerEvent('pointerup', { pointerId: window.__t.s.input[key], pointerType: 'touch', bubbles: true })), key);
    await lift('_jumpId');
    await until(page, () => !window.__t.s.input._touchJump);
    now = await state();
    ok(now.stick < -0.5, 'letting go of JUMP keeps him walking');
    await touch('touchEnd');
    await until(page, () => window.__t.s.input.stickX === 0);
    ok(true, 'letting go of the stick stops him');

    // HIT, while running at a zombie.
    await settle(page);
    await page.evaluate(async () => {
      const { s } = window.__t;
      s.ents.hostiles.length = 0;
      s.ents.hostiles.push({ kind: 'zombie', x: s.player.x - 1.2, y: s.player.y, vx: 0, vy: 0, hp: 30, facing: 1, anim: 0 });
    });
    await touch('touchStart', mid);
    await touch('touchMove', left);
    await until(page, () => window.__t.s.player.facing < 0);
    await touch('touchStart', left, await at(-162, -124, 5));
    await until(page, () => { const z = window.__t.s.ents.hostiles[0]; return !z || z.hp <= 15; });
    ok((await state()).stick < -0.5, 'holding HIT keeps swinging while he runs, and hurts the zombie');
    await touch('touchEnd');
    await until(page, () => !window.__t.s.input._touchAttack);
    await page.evaluate(() => { window.__t.s.ents.hostiles.length = 0; });
    const a = await at(260, -300, 3);
    const b = await at(380, -300, 4);
    await touch('touchStart', a, b);
    await touch('touchMove', { ...a, x: a.x - 60 }, { ...b, x: b.x + 60 });
    await until(page, (z) => window.__t.s.cam.zoom > z + 0.1, before.zoom);
    await touch('touchEnd');
    ok(true, 'two fingers on the world still zoom');

    // Auto lowers the resolution on a slow machine; this checks the full one.
    await page.evaluate(async () => (await import('/js/save/save.js')).setGraphics('sharp'));
    // Big enough at dpr 2 that the cap has to apply.
    await page.setViewportSize({ width: 1366, height: 1024 });
    await until(page, () => document.getElementById('cv').getBoundingClientRect().width > 1100);
    await backingMatchesDisplay(page, 'large retina screen');
    ok(errors.length === 0, `no errors on iPad (${errors.join(' | ') || 'none'})`);
  } finally {
    await context.close();
  }
});

/**
 * Draw every panel and message and measure each string against the box it is in:
 * the canvas edge for all of them, and the panel or pill where there is one.
 */
const textSpills = (page) => page.evaluate(async () => {
  const [R, { W, H }] = await Promise.all([
    import('/js/render/index.js'), import('/js/core/constants.js'),
  ]);
  const { s } = window.__t;
  const ctx = document.getElementById('cv').getContext('2d');
  const P = CanvasRenderingContext2D.prototype;
  const realText = P.fillText;
  const bad = [];
  let box = null;
  let where = '';
  P.fillText = function (t, x, y, ...rest) {
    const w = this.measureText(t).width;
    const l = this.textAlign === 'center' ? x - w / 2 : this.textAlign === 'right' ? x - w : x;
    const b = box || { x: 0, y: 0, w: W, h: H };
    if (l < b.x - 0.5 || l + w > b.x + b.w + 0.5 || y < b.y || y > b.y + b.h) bad.push(`${where}: "${t}"`);
    return realText.call(this, t, x, y, ...rest);
  };
  try {
    for (const t of [
      'Tap Chest button · or tap the world',
      'A very long message that could never fit in one line on any phone, however the words are arranged',
    ]) {
      where = 'pill';
      ctx.save();
      ctx.font = '700 14px system-ui';
      const max = Math.min(300, W - 16);
      box = { x: W / 2 - max / 2, y: 100, w: max, h: 26 };
      R.drawPill(ctx, t, W / 2, 100, 26, max, '#000');
      ctx.restore();
    }
    box = null;
    for (const [name, on, off] of [
      ['bag', { bagOpen: true }, { bagOpen: false }],
      ['craft', { craftOpen: true }, { craftOpen: false }],
      ['creative', { creativeOpen: true }, { creativeOpen: false }],
      ['chest', { chestOpen: { x: 0, y: 0, slots: Array(16).fill(null) } }, { chestOpen: null }],
    ]) {
      where = name;
      Object.assign(s.ui, on);
      s.ui.prompt = 'Tap Chest button · or tap the world';
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      await new Promise(r => requestAnimationFrame(r));
      Object.assign(s.ui, off);
    }
  } finally {
    P.fillText = realText;
  }
  return [...new Set(bad)];
});

scenario('Title screen', async () => {
  for (const [label, width, height] of [
    ['desktop', 1920, 1080], ['iPad', 1180, 820], ['iPad upright', 820, 1180], ['phone', 390, 844], ['phone sideways', 844, 390],
  ]) {
    const { context, page, errors } = await open({ viewport: { width, height } });
    try {
      const r = await page.evaluate(() => {
        const box = (id) => document.getElementById(id).getBoundingClientRect();
        const stage = box('cv');
        const parts = ['logoCanvas', 'splashLine', 'btnSingleplayer', 'btnHow', 'btnOptions', 'btnHub'];
        const inside = parts.every((id) => {
          const b = box(id);
          return b.width > 0 && b.left >= stage.left && b.right <= stage.right && b.top >= stage.top && b.bottom <= stage.bottom;
        });
        const cut = parts.slice(2).filter((id) => {
          const e = document.getElementById(id);
          return e.scrollWidth > e.clientWidth + 1;
        });
        const logo = document.getElementById('logoCanvas');
        const d = logo.getContext('2d').getImageData(0, 0, logo.width, logo.height).data;
        let inked = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 200) inked++;
        return { inside, cut, clear: box('splashLine').bottom <= box('btnSingleplayer').top, ink: +(inked / (d.length / 4)).toFixed(2) };
      });
      ok(r.inside && r.clear && !r.cut.length && r.ink > 0.4 && errors.length === 0,
        `${label}: logo and buttons fit without touching (${JSON.stringify(r)}${errors.join('|')})`);
      if (label === 'desktop') {
        // Called directly: if the scene broke, the menu would quietly fall back to plain sky.
        ok(await page.evaluate(async () => {
          const { drawTitleScene } = await import('/js/render/titleScene.js');
          drawTitleScene(document.createElement('canvas').getContext('2d'), 0);
          return true;
        }), 'the scene behind the menu draws');
      }
      // Help was once a 200px window onto 447px of text that looked complete.
      await page.click('#btnHow');
      const how = await page.evaluate(() => {
        const el = document.getElementById('howPanel');
        const b = el.getBoundingClientRect();
        const stage = document.getElementById('cv').getBoundingClientRect();
        const list = el.querySelector('.menu-body');
        list.scrollTop = list.scrollHeight;
        const last = el.querySelector('.inspired').getBoundingClientRect();
        const play = document.getElementById('btnSingleplayer').getBoundingClientRect();
        return {
          tall: +(b.height / stage.height).toFixed(2),
          end: last.bottom <= b.bottom && last.top >= b.top,
          clear: b.bottom <= play.top || b.left >= play.right,
        };
      });
      ok(how.tall > 0.55 && how.end && how.clear, `${label}: help is roomy, scrolls to its last line, and leaves the buttons free (${JSON.stringify(how)})`);
      await page.click('#btnHow');
      ok(!await page.isVisible('#howPanel'), `${label}: help closes again`);
    } finally {
      await context.close();
    }
  }
});

scenario('Text stays in its boxes', async () => {
  for (const [label, options] of [
    ['desktop', { viewport: { width: 1920, height: 1080 } }],
    ['iPad', { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }],
    ['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }],
  ]) {
    const { context, page } = await open(options);
    try {
      await createWorld(page, (sel) => page.click(sel));
      const bad = await textSpills(page);
      ok(bad.length === 0, `${label}: every line fits (${bad.slice(0, 4).join(' | ') || 'none spill'})`);
    } finally {
      await context.close();
    }
  }
});

scenario('Ground cache: patched as it goes, same as painted afresh', async () => {
  // Whole device pixels per tile, so both ways of painting put things in the same place.
  const { context, page } = await open({ viewport: { width: 800, height: 400 } });
  try {
    await createWorld(page, (sel) => page.click(sel));
    const worst = await page.evaluate(async () => {
      const { gameRender } = await import('/js/session/GameController.js');
      const { s, World, BLOCK } = window.__t;
      const now = performance.now();
      performance.now = () => now;
      const cv = document.getElementById('cv');
      const ctx = cv.getContext('2d');
      const snap = () => ctx.getImageData(0, 0, cv.width, cv.height).data;
      // How many pixels are plainly wrong beside the same view painted from nothing. Soft
      // edges round a little differently in a strip; a stale or missing tile is hundreds.
      const stale = () => {
        gameRender(ctx);
        const kept = snap();
        s.world.decorRev = (s.world.decorRev || 0) + 1;
        gameRender(ctx);
        const fresh = snap();
        let wrong = 0;
        for (let i = 0; i < kept.length; i += 4) {
          if (Math.max(...[0, 1, 2].map(k => Math.abs(kept[i + k] - fresh[i + k]))) > 32) wrong++;
        }
        return wrong;
      };
      const walk = (dx, dy) => {
        for (let i = 0; i < 80; i++) { s.cam.x += dx; s.cam.y += dy; gameRender(ctx); }
        return stale();
      };
      const out = { right: walk(0.13, 0), down: walk(0, 0.09), back: walk(-0.11, -0.07) };
      World.setTile(s.world, Math.floor(s.player.x) + 2, Math.floor(s.player.y), BLOCK.AIR);
      gameRender(ctx);
      out.dug = stale();
      return out;
    });
    for (const [how, wrong] of Object.entries(worst)) ok(wrong <= 10, `no stale or missing ground, ${how} (${wrong} pixels)`);
  } finally {
    await context.close();
  }
});

// Two at a time: more than that and slow frames upset the play-throughs.
const lane = async () => { while (started.length) await runScenario(started.shift()); };
await Promise.all([lane(), lane()]);
clearTimeout(watchdog);

await browser.close();
server.close();
console.log(failed ? `\n${failed} failed` : '\nAll browser tests passed');
process.exit(failed ? 1 : 0);
