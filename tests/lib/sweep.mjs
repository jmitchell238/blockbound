/**
 * For the sweeps over every block, item, creature and recipe. The lists come
 * from the game's own modules, so a new thing is swept by being added. One page
 * does everything, with helpers in it that turn the game's step by hand.
 */
import { start, arena, ok } from './play.mjs';

export { ok };

export async function sweep(opts) {
  const t = await start(opts);
  await arena(t.page);
  await t.page.evaluate(install);
  /** `rows` are [name, what went wrong]; `n` things were looked at. */
  const report = (rule, n, rows) => ok(n > 0 && !rows.length,
    `${rule} (${n} checked)${rows.length ? `: ${rows.length} failed | ${rows.slice(0, 25).map(r => r.join(': ')).join(' | ')}` : ''}`);
  return { ...t, report };
}

/**
 * A list of things left out, with why. Fails when a name in it is not in the
 * game any more, or has no reason.
 */
export function leftOut(what, names, exists) {
  const gone = Object.keys(names).filter(n => !exists(n) || !names[n]);
  ok(!gone.length, `every ${what} left out still exists and says why${gone.length ? ': ' + gone.join(', ') : ''}`);
}

/** In the page. */
async function install() {
  const load = (p) => import('/js/' + p);
  const m = window.__m;
  Object.assign(m, {
    tools: await load('content/tools.js'), diff: await load('core/difficulty.js'), save: await load('save/save.js'),
    safety: await load('core/safety.js'), digging: await load('interact/digging.js'), turn: await load('interact/turn.js'),
    render: await load('render/index.js'), parts: await load('particles/particles.js'), recipes: await load('content/recipes.js'),
  });
  const { W, B, C } = m;
  const at = window.__at;
  const s = window.__s();
  const cv = document.getElementById('cv');

  /** The game's own step, with no picture: many times quicker. */
  window.__tick = (n = 1, dt = 0.05) => {
    for (let i = 0; i < n; i++) { window.__now += dt * 1000; m.G.gameUpdate(dt); }
  };
  window.__render = () => m.G.gameRender(cv.getContext('2d'));
  /** Everything the safety net and the console caught since last asked. */
  window.__errors = () => {
    const fatal = document.getElementById('bbFatal');
    if (fatal) { window.__bad.push('fatal box: ' + fatal.textContent); fatal.remove(); }
    return [...new Set(window.__bad.splice(0))].map(e => e.slice(0, 200));
  };
  window.__mode = (mode) => { m.save.setControlMode(mode); s.ui.controlMode = mode; s.input.controlMode = mode; };
  window.__shut = () => Object.assign(s.ui, {
    bagOpen: false, craftOpen: false, creativeOpen: false, chestOpen: null, portalOpen: null, folkOpen: null,
    awardsOpen: false, mapOpen: null, signEdit: null, invPick: null, invDrag: null, travel: null, hoverTip: null,
  });
  /** The arena as new: stone floor, open sky, empty pockets, nobody about. */
  window.__reset = () => {
    const w = s.world;
    for (let dx = -8; dx <= 9; dx++) {
      for (let y = at.floor - 9; y <= at.floor + 4; y++) {
        const x = at.x + dx;
        W.setTile(w, x, y, y >= at.floor ? B.STONE : B.AIR);
        W.setWall(w, x, y, 0);
      }
    }
    const meta = w.meta;
    for (const k of ['openDoors', 'chests', 'treasure', 'torchFacing', 'turned', 'lanternMode', 'liquid', 'signText', 'portals', 'crops', 'pots']) {
      meta[k] = Object.create(null);
    }
    meta.villages = [];
    meta.villagers = { list: [] };
    delete meta.guide;
    w.gravityCells?.clear();
    Object.assign(s.player, {
      x: at.x + 0.5, y: at.floor, vx: 0, vy: 0, fallDist: 0, fallVy: 0, facing: 1, grapple: null, inBoat: false, ride: null,
      sit: null, flying: false, mining: null, placeCooldown: 0, attackCd: 0, attackT: 0, invuln: 0, working: null,
      hp: s.player.maxHp, hunger: s.player.maxHunger, energy: s.player.maxEnergy,
    });
    s.inv.hotbar.fill(null);
    s.inv.bag.fill(null);
    s.inv.worn.fill(null);
    s.inv.selected = 0;
    s.inv.tool = 'hand';
    window.__shut();
    Object.assign(s.ui, { toast: '', toastT: 0, fireworks: null, turnTarget: null, turnChoice: null, kidsQueue: [], awards: [], awardShown: null });
    Object.assign(s.input, {
      pointerDown: false, holdMining: false, mineTx: null, mineTy: null, placeTx: null, placeTy: null, tapPlace: null,
      moveTarget: null, kidsQueue: [], keys: {}, usePressed: false, turnPressed: false, attackPressed: false, dropStack: false,
    });
    Object.assign(s, { paused: false, craftQ: null, fishing: null, sitGoal: null, boatGoal: null, huntGoal: null, animalGoal: null, _hadBoat: false, timeOfDay: 0.5 });
    s.ui.fishing = null;
    s.folk.length = 0;
    Object.assign(s.ents, { animals: [], hostiles: [], critters: [], drops: [], fish: [], animalsSeeded: true, animalT: 1e9, fishT: 1e9 });
    s.particles.list.length = 0;
    s.cam.x = at.x + 0.5;
    s.cam.y = at.floor - 2;
    s.cam.zoom = 1;
    m.safety.forgetFailures();
  };
  window.__hold1 = (id, count = 1, durability) => {
    const it = { id, count };
    if (m.tools.isTool(id)) it.durability = durability ?? m.tools.TOOLS[id].durability;
    s.inv.hotbar[s.inv.selected] = it;
  };
  window.__tapAt = (tx, ty, ticks = 2) => { s.input.tapPlace = { tx, ty }; window.__tick(ticks); };
  /** Hold a finger on a tile until it changes. False if it never does. */
  window.__dig = (tx, ty, max = 400) => {
    const was = W.getTile(s.world, tx, ty);
    Object.assign(s.input, { pointerDown: true, holdMining: true, placeTx: tx, placeTy: ty, pressStart: 1 });
    let n = 0;
    while (n++ < max && W.getTile(s.world, tx, ty) === was) window.__tick(1);
    Object.assign(s.input, { pointerDown: false, holdMining: false, placeTx: null, placeTy: null, mineTx: null, mineTy: null });
    window.__tick(1);
    return W.getTile(s.world, tx, ty) !== was;
  };
  /** How many of each thing he has, carried or lying about. */
  window.__tally = () => {
    const out = {};
    for (const it of [...s.inv.hotbar, ...s.inv.bag, ...s.inv.worn, ...s.ents.drops]) {
      if (it) out[it.id] = (out[it.id] || 0) + it.count;
    }
    return out;
  };
  /** Every tile about the arena, to see what a placing wrote. */
  window.__cells = () => {
    const out = new Map();
    for (let dx = -8; dx <= 9; dx++) {
      for (let y = at.floor - 9; y <= at.floor + 4; y++) out.set(dx + ',' + y, W.getTile(s.world, at.x + dx, y));
    }
    return out;
  };
  window.__changed = (before) => {
    const out = [];
    for (const [k, id] of window.__cells()) {
      if (before.get(k) === id) continue;
      const [dx, y] = k.split(',').map(Number);
      out.push({ x: at.x + dx, y, id });
    }
    return out;
  };
  /** Pixels of the game picture in a tile box (dx along, rows down from `y`). */
  window.__shot = (x, y, w, h) => {
    const ts = C.TILE * (s.cam.zoom || 1);
    const area = { x: C.W / 2 + W.wrapDeltaX(s.cam.x, x) * ts, y: C.H / 2 + (y - s.cam.y) * ts, w: w * ts, h: h * ts };
    return window.__picture(area).data;
  };
  window.__shotStage = (r) => window.__picture(r).data;
  window.__differ = (a, b) => {
    let n = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 12) n++;
    }
    return n;
  };
  const icon = document.createElement('canvas');
  icon.width = icon.height = 64;
  const ic = icon.getContext('2d', { willReadFrequently: true });
  /** Pixels the game's icon painter covers for a thing. */
  window.__iconPixels = (id) => {
    ic.clearRect(0, 0, 64, 64);
    ic.save();
    m.render.drawItemIcon(ic, 8, 8, 48, id);
    ic.restore();
    const d = ic.getImageData(0, 0, 64, 64).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
    return n;
  };
  /** Close whatever a tap or F opened, by its own ✕. Returns what would not close. */
  window.__close = () => {
    let open = m.safety.openWindow(s.ui);
    if (s.ui.signEdit) { m.G.commitSignText('A name'); if (s.ui.signEdit) return 'sign writing'; }
    for (let i = 0; i < 3 && open; i++) {
      window.__render();
      const hits = s.ui[m.safety.WINDOWS.find(w => w.flag === open).hits] || [];
      const x = hits.filter(h => h.kind === 'close').pop();
      if (!x) return open + ' has no ✕';
      for (const phase of ['down', 'up']) m.G.gameUiPointer(x.x + x.w / 2, x.y + x.h / 2, phase, { touch: true });
      window.__tick(1);
      open = m.safety.openWindow(s.ui);
    }
    return open ? open + ' stayed open' : null;
  };
  window.__reset();
}
