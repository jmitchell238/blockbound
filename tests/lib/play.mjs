/**
 * A flat, quiet place in the real game for the play tests: frames turned by
 * hand, a clock that only moves with them, fixed chance, and fingers that tap
 * the world and the buttons as a child's would.
 */
import { open, touchDevice, handFrames, ok } from './gamePage.mjs';

export { ok };

/** Before the page loads: the same chance every run, and complaints kept. */
function fixed() {
  let a = 12345;
  window.__random = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Math.random = window.__random;
  window.__bad = [];
  for (const kind of ['error', 'warn']) {
    const real = console[kind];
    console[kind] = (...args) => {
      if (kind === 'error' || String(args[0]).startsWith('[blockbound]')) {
        window.__bad.push(args.map(x => (x && (x.stack || x.message)) || String(x)).join(' '));
      }
      real.apply(console, args);
    };
  }
  // The pitch of every note, to know a sound was really played.
  window.__notes = [];
  const Audio = window.AudioContext || window.webkitAudioContext;
  const make = Audio.prototype.createOscillator;
  Audio.prototype.createOscillator = function () {
    const o = make.call(this);
    const start = o.start;
    o.start = (...args) => { window.__notes.push(Math.round(o.frequency.value)); return start.apply(o, args); };
    return o;
  };
}

export async function start({ width = 844, height = 390, creative = false, watch } = {}) {
  const { context, page, errors } = await open(touchDevice(width, height), {
    creative,
    before: async (p) => {
      if (watch) await p.addInitScript(watch);
      await p.addInitScript(fixed);
      await p.addInitScript(handFrames);
    },
  });
  await setup(page);

  const step = (n = 2) => page.evaluate((n) => window.__run(n), n);
  const tap = async (at, n = 2) => {
    if (!at) throw new Error('nothing there to tap');
    await page.touchscreen.tap(at.x, at.y);
    await step(n);
  };
  /** Tap the middle of a tile, `dx` along from where the arena was made, `up` above the floor. */
  const tapTile = async (dx, up, n) => tap(await page.evaluate(([dx, up]) =>
    window.__client(window.__at.x + dx + 0.5, window.__at.floor - up + 0.5, true), [dx, up]), n);
  const tapStage = async (x, y, n) => tap(await page.evaluate(([x, y]) => window.__client(x, y, false), [x, y]), n);
  const tapSlot = async (i) => tap(await page.evaluate((i) => {
    const r = window.__m.hud.hudLayout(window.__m.C.W, window.__m.C.H, 8).slots[i];
    return window.__client(r.x + r.w / 2, r.y + r.h / 2, false);
  }, i));
  /** The last drawn button of a window that matches. */
  const press = async (list, match) => tap(await page.evaluate(([list, match]) => {
    const h = window.__s().ui[list].filter(h => Object.entries(match).every(([k, v]) => h[k] === v)).pop();
    return h ? window.__client(h.x + h.w / 2, h.y + h.h / 2, false) : null;
  }, [list, match]));
  const button = async (selector, n = 2) => {
    // The screen buttons ignore a second press that comes at once.
    await step(30);
    await page.tap(selector);
    await step(n);
  };
  /** Run until `test` (in the page) is true, at most `max` frames. */
  const run = (test, max = 600, arg) => page.evaluate(([src, max, arg]) => {
    const done = new Function('arg', 'return (' + src + ')(arg)');
    for (let i = 0; i < max; i++) {
      if (done(arg)) return true;
      window.__run(1);
    }
    return !!done(arg);
  }, [test.toString(), max, arg]);
  /** Nothing may have complained since the last look. */
  const clean = async (name) => {
    const bad = await page.evaluate(() => {
      const fatal = document.getElementById('bbFatal');
      if (fatal) { window.__bad.push('fatal box: ' + fatal.textContent); fatal.remove(); }
      return [...new Set(window.__bad.splice(0))];
    });
    bad.push(...errors.splice(0));
    ok(!bad.length, `${name}: nothing complained${bad.length ? ' | ' + bad.slice(0, 3).join(' | ').slice(0, 800) : ''}`);
  };
  /**
   * How many stage pixels in `area` differ once `on` has run in the page, from
   * the same picture before it. `off` puts things back. No time passes and
   * chance is the same, so nothing else can differ.
   */
  const changed = (area, on, off, arg) => page.evaluate(([area, on, off, arg]) => {
    const run = (src) => new Function('arg', 'return (' + src + ')(arg)')(arg);
    const before = window.__picture(area);
    run(on);
    const after = window.__picture(area);
    run(off);
    window.__picture(area);
    let n = 0;
    for (let i = 0; i < before.data.length; i += 4) {
      const d = Math.abs(before.data[i] - after.data[i]) + Math.abs(before.data[i + 1] - after.data[i + 1])
        + Math.abs(before.data[i + 2] - after.data[i + 2]);
      if (d > 12) n++;
    }
    return Math.round(n / (before.k * before.k));
  }, [area, String(on), String(off || (() => {})), arg]);
  return { context, page, errors, step, tap, tapTile, tapStage, tapSlot, press, button, run, clean, changed };
}

/** The modules, the frame clock and the arena. Again after a reload. */
export async function setup(page) {
  await page.evaluate(async () => {
    window.__hold();
    // Time is the frames we turn, so holds, floats and pictures never depend on the computer.
    window.__now = performance.now();
    performance.now = () => window.__now;
    const load = (p) => import('/js/' + p);
    window.__m = {
      W: await load('world/index.js'), B: (await load('content/blocks.js')).BLOCK, blocks: await load('content/blocks.js'),
      C: await load('core/constants.js'), G: await load('session/index.js'), inv: await load('inventory/inventory.js'),
      hud: await load('render/hudLayout.js'), animals: await load('entities/animals.js'), items: await load('content/items.js'),
    };
    window.__run = (n = 1) => { for (let i = 0; i < n; i++) { window.__now += 16; window.__step(1); } };
    /** A world point, or a stage point, as a point on the screen. */
    window.__client = (x, y, world) => {
      const { C } = window.__m;
      const s = window.__s();
      if (world) {
        const ts = C.TILE * (s.cam.zoom || 1);
        x = C.W / 2 + window.__m.W.wrapDeltaX(s.cam.x, x) * ts;
        y = C.H / 2 + (y - s.cam.y) * ts;
      }
      const r = document.getElementById('cv').getBoundingClientRect();
      return { x: r.left + x * r.width / C.W, y: r.top + y * r.height / C.H };
    };
    /** The stage rectangle of a tile box in the arena, `dx` along and `up` above the floor. */
    window.__box = (dx, up, w = 1, h = 1) => {
      const { C } = window.__m;
      const s = window.__s();
      const ts = C.TILE * (s.cam.zoom || 1);
      return {
        x: C.W / 2 + window.__m.W.wrapDeltaX(s.cam.x, window.__at.x + dx) * ts,
        y: C.H / 2 + (window.__at.floor - up - s.cam.y) * ts, w: w * ts, h: h * ts,
      };
    };
    /** Draw the frame as it stands, and read back a stage rectangle of it. */
    window.__picture = (area) => {
      const cv = document.getElementById('cv');
      const ctx = cv.getContext('2d');
      const k = cv.width / window.__m.C.W;
      const random = Math.random;
      Math.random = () => 0.5;
      window.__m.G.gameRender(ctx);
      Math.random = random;
      const x = Math.max(0, Math.floor(area.x * k));
      const y = Math.max(0, Math.floor(area.y * k));
      const w = Math.max(1, Math.min(cv.width - x, Math.ceil(area.w * k)));
      const h = Math.max(1, Math.min(cv.height - y, Math.ceil(area.h * k)));
      return { data: ctx.getImageData(x, y, w, h).data, k };
    };
    window.__run(5);
  });
}

/** Level stone under open sky, nobody about, and empty pockets. */
export async function arena(page) {
  await page.evaluate(() => {
    const s = window.__s();
    const { W, B } = window.__m;
    const x = window.__at ? window.__at.x : Math.floor(s.player.x);
    const floor = window.__at ? window.__at.floor : Math.round(s.player.y);
    window.__at = { x, floor };
    for (let dx = -16; dx <= 16; dx++) {
      for (let y = floor - 12; y <= floor + 4; y++) W.setTile(s.world, x + dx, y, y >= floor ? B.STONE : B.AIR);
    }
    window.__set = (dx, up, id) => W.setTile(s.world, x + dx, floor - up, id);
    window.__tile = (dx, up) => W.getTile(s.world, x + dx, floor - up);
    window.__give = (slot, id, n = 1) => {
      s.inv.hotbar[slot] = null;
      const keep = s.inv.hotbar.slice();
      s.inv.hotbar.fill({ id: B.STONE, count: 999 });
      s.inv.hotbar[slot] = null;
      window.__m.inv.addItem(s.inv, id, n);
      keep.forEach((it, i) => { if (i !== slot) s.inv.hotbar[i] = it; });
    };
    Object.assign(s.player, { x: x + 0.5, y: floor, vx: 0, vy: 0, fallDist: 0, grapple: null, inBoat: false, ride: null });
    s.player.hp = s.player.maxHp;
    s.player.hunger = s.player.maxHunger;
    s.player.energy = s.player.maxEnergy;
    s.player.facing = 1;
    s.inv.hotbar.fill(null);
    s.inv.bag.fill(null);
    s.inv.selected = 0;
    if (s.inv.worn) s.inv.worn.fill(null);
    Object.assign(s.ui, { bagOpen: false, craftOpen: false, creativeOpen: false, chestOpen: null, fireworks: null, toast: '', toastT: 0 });
    s.paused = false;
    s.fishing = s.ui.fishing = null;
    s.animalGoal = null;
    s.input.kidsQueue = [];
    s.input.moveTarget = null;
    s.timeOfDay = 0.5;
    s.folk.length = 0;
    s.world.meta.villages = [];
    s.world.meta.villagers = { list: [] };
    Object.assign(s.ents, { animals: [], hostiles: [], critters: [], drops: [], fish: [], animalsSeeded: true, animalT: 1e9 });
    window.__run(90);
  });
}
