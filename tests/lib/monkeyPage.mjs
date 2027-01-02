/**
 * The half of the monkey that runs in the page (added before the game loads, so
 * it must need nothing from outside itself). `set` is what the seed decided.
 */
export function playInPage(set) {
  const STEP_MS = 33;
  const mulberry = (a) => () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // The game's chance and the monkey's are kept apart.
  Math.random = mulberry(set.seed * 7919 + 1);
  const rand = mulberry(set.seed);
  const int = (n) => Math.floor(rand() * n);
  const one = (list) => list[int(list.length)];
  const between = (a, b) => a + rand() * (b - a);

  let now = 1000;
  performance.now = () => now;
  Date.now = () => 1.8e12 + now;
  let held = [];
  const nativeFrame = window.requestAnimationFrame.bind(window);
  /** The browser tells of a new screen size only as it draws. */
  const drawnOnce = () => new Promise(r => nativeFrame(() => setTimeout(r, 0)));
  window.requestAnimationFrame = (f) => held.push(f);
  window.cancelAnimationFrame = () => {};
  let hidden = false;
  Object.defineProperty(document, 'hidden', { get: () => hidden });
  Object.defineProperty(document, 'visibilityState', { get: () => (hidden ? 'hidden' : 'visible') });
  window.confirm = () => rand() < 0.5;
  // The browser refuses to capture a pointer it did not make itself.
  const capture = Element.prototype.setPointerCapture;
  Element.prototype.setPointerCapture = function (id) { try { capture.call(this, id); } catch { /* one of ours */ } };
  window.alert = (m) => bad.push('alert: ' + m);

  const bad = [];
  for (const kind of ['error', 'warn']) {
    const real = console[kind];
    console[kind] = (...args) => {
      if (kind === 'error' || String(args[0]).startsWith('[blockbound]')) {
        bad.push(args.map(x => (x && (x.stack || x.message)) || String(x)).join(' ').slice(0, 700));
      }
      real.apply(console, args);
    };
  }
  window.addEventListener('error', (e) => bad.push('error: ' + ((e.error && e.error.stack) || e.message)));
  window.addEventListener('unhandledrejection', (e) => bad.push('rejected: ' + ((e.reason && e.reason.stack) || e.reason)));

  const log = [];
  const counts = {};
  const note = (line) => { log.push(line); if (log.length > 40) log.shift(); };
  let m = null;         // the game's modules
  let spots = [];       // places worth going to
  let pending = null;   // a new screen size for the test to set
  let n = 0;
  const session = () => m.G.getSession();
  const playing = () => document.body.classList.contains('is-playing') && !!session();
  const nextTask = () => new Promise(r => setTimeout(r, 0));

  // Only the last frame of a step is put on the canvas: painting is most of the
  // time, and the game's own drawing code runs all the same.
  let unseen = false;
  for (const name of ['drawImage', 'fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'strokeText']) {
    const real = CanvasRenderingContext2D.prototype[name];
    CanvasRenderingContext2D.prototype[name] = function (...a) {
      if (!unseen || this.canvas.id !== 'cv') return real.apply(this, a);
    };
  }

  /** `frames` of the game, exactly STEP_MS each. A hidden page draws none. */
  function step(frames = 1) {
    for (let i = 0; i < frames; i++) {
      if (hidden) return;
      now += STEP_MS;
      unseen = i < frames - 1;
      for (const f of held.splice(0)) f(now);
      unseen = false;
    }
  }

  // ── Fingers, the mouse and keys ──────────────────────────────────────────
  const fingers = new Map();  // id -> { x, y, target, mouse, button }
  const keysDown = new Set();
  let nextId = 2;
  let lastClick = { el: null, t: 0 };

  const under = (x, y) => document.elementFromPoint(x, y) || document.body;
  function pointer(el, type, f, id, extra = {}) {
    const down = type === 'pointerdown' || type === 'pointermove';
    const ev = new PointerEvent(type, {
      bubbles: type !== 'pointerleave', cancelable: true, composed: true,
      pointerId: id, pointerType: f.mouse ? 'mouse' : 'touch', isPrimary: fingers.size <= 1,
      clientX: f.x, clientY: f.y, button: type === 'pointermove' ? -1 : f.button,
      buttons: down ? (f.button === 2 ? 2 : f.button === 1 ? 4 : 1) : 0,
      shiftKey: keysDown.has('Shift'), ctrlKey: keysDown.has('Control'), altKey: keysDown.has('Alt'),
      ...extra,
    });
    el.dispatchEvent(ev);
    return ev;
  }
  const mouseEvent = (el, type, f, detail = 1) => el.dispatchEvent(new MouseEvent(type, {
    bubbles: true, cancelable: true, composed: true, clientX: f.x, clientY: f.y, button: f.button, detail,
  }));

  function down(x, y, { mouse = !set.touch, button = 0 } = {}) {
    const id = mouse ? 1 : nextId++;
    if (fingers.has(id)) up(id);
    const f = { x, y, target: under(x, y), mouse, button };
    fingers.set(id, f);
    pointer(f.target, 'pointerdown', f, id);
    mouseEvent(f.target, 'mousedown', f);
    return id;
  }
  function move(id, x, y) {
    const f = fingers.get(id);
    if (!f) return;
    f.x = x; f.y = y;
    const el = f.mouse ? under(x, y) : f.target;
    if (!el.isConnected) return;
    pointer(el, 'pointermove', f, id);
  }
  const BUTTONISH = 'button, a[href], [role=button], [role=option], [role=tab], label, input';
  function up(id) {
    const f = fingers.get(id);
    if (!f) return;
    fingers.delete(id);
    const at = under(f.x, f.y);
    const el = f.mouse || !f.target.isConnected ? at : f.target;
    pointer(el, 'pointerup', f, id);
    mouseEvent(el, 'mouseup', f);
    if (f.button === 2) { mouseEvent(el, 'contextmenu', f); return; }
    const button = f.target.closest(BUTTONISH) || f.target;
    if (f.button !== 0 || !button.isConnected || !button.contains(at) || button.disabled) return;
    if (/^(btnHub|btnForceUpdate)$/.test(button.id) || button.matches('a[href]') || button.type === 'file') return;
    const twice = lastClick.el === button && now - lastClick.t < 500;
    lastClick = { el: button, t: twice ? 0 : now };
    mouseEvent(f.target, 'click', f, twice ? 2 : 1);
    if (twice) mouseEvent(f.target, 'dblclick', f, 2);
  }
  function cancel(id) {
    const f = fingers.get(id);
    if (!f) return;
    fingers.delete(id);
    if (f.target.isConnected) pointer(f.target, 'pointercancel', f, id);
    else pointer(document.body, 'pointercancel', f, id);
  }
  const liftAll = () => { for (const id of [...fingers.keys()]) up(id); };

  const CODES = { ' ': 'Space' };
  function key(type, k, repeat = false) {
    const el = document.activeElement || document.body;
    el.dispatchEvent(new KeyboardEvent(type, {
      bubbles: true, cancelable: true, composed: true, key: k, code: CODES[k] || (/^\d$/.test(k) ? 'Digit' + k : ''), repeat,
      shiftKey: keysDown.has('Shift'), ctrlKey: keysDown.has('Control'), altKey: keysDown.has('Alt'),
    }));
  }
  const press = (k) => { keysDown.add(k); key('keydown', k); };
  const release = (k) => { keysDown.delete(k); key('keyup', k); };
  const releaseAll = () => { for (const k of [...keysDown]) release(k); };

  // ── Where to aim ─────────────────────────────────────────────────────────
  const canvas = () => document.getElementById('cv');
  const client = (x, y) => {
    const r = canvas().getBoundingClientRect();
    return { x: r.left + x * r.width / m.C.W, y: r.top + y * r.height / m.C.H };
  };
  /** A tile near him, as a point on the screen. */
  function nearHim(rx = 5, ry = 4) {
    const s = session();
    const ts = m.C.TILE * (s.cam.zoom || 1);
    const tx = Math.floor(s.player.x) + int(rx * 2 + 1) - rx;
    const ty = Math.floor(s.player.y - 0.8) + int(ry * 2 + 1) - ry;
    return client(m.C.W / 2 + m.W.wrapDeltaX(s.cam.x, tx + 0.5) * ts, m.C.H / 2 + (ty + 0.5 - s.cam.y) * ts);
  }
  const anywhere = () => ({ x: between(0, innerWidth - 1), y: between(0, innerHeight - 1) });
  /** A thing alive, as a point on the screen. */
  function creature() {
    const s = session();
    const all = [...s.ents.animals, ...s.ents.hostiles, ...s.ents.critters, ...s.folk];
    const near = all.filter(a => Math.abs(m.W.wrapDeltaX(s.player.x, a.x)) < 8 && Math.abs(a.y - s.player.y) < 5);
    if (!near.length) return null;
    const a = one(near);
    const ts = m.C.TILE * (s.cam.zoom || 1);
    return client(m.C.W / 2 + m.W.wrapDeltaX(s.cam.x, a.x) * ts, m.C.H / 2 + (a.y - 0.4 - s.cam.y) * ts);
  }
  function hudSlot() {
    const r = m.hud.hudLayout(m.C.W, m.C.H, 8).slots[int(8)];
    return client(r.x + r.w / 2, r.y + r.h / 2);
  }
  /** Something drawn in the open window. */
  function drawn() {
    const s = playing() && session();
    const win = s && window.__buttons.openWindow(s);
    if (!win) return null;
    const list = s.ui[win[1]];
    if (!list.length) return null;
    let h = one(list);
    // Closing is the rarer wish, or no window would be looked at for long.
    if (h.kind === 'close' && rand() < 0.7) h = one(list);
    return client(h.x + between(2, Math.max(3, h.w - 2)), h.y + between(2, Math.max(3, h.h - 2)));
  }
  function domButton() {
    const list = [...document.querySelectorAll('button, [role=button], [role=option], label.backup-world, input[type=text], input[type=search]')]
      .filter(e => !/^(btnHub|btnForceUpdate)$/.test(e.id) && window.__buttons.hittable(e));
    if (!list.length) return null;
    const r = one(list).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  function aim() {
    const r = rand();
    if (playing()) {
      const d = drawn();
      if (d && r < 0.75) return d;
      if (!d) {
        if (r < 0.5) return nearHim();
        if (r < 0.62) return creature() || nearHim(3, 2);
        if (r < 0.69) return hudSlot();
      }
      if (r < 0.9) return domButton() || anywhere();
      return anywhere();
    }
    return r < 0.85 ? domButton() || anywhere() : anywhere();
  }
  /** `p`, or now and then a point a little or a lot away. */
  const away = (p) => (rand() < 0.5
    ? { x: p.x + between(-60, 60), y: p.y + between(-60, 60) }
    : anywhere());
  const inside = (p) => ({ x: Math.max(0, Math.min(innerWidth - 1, p.x)), y: Math.max(0, Math.min(innerHeight - 1, p.y)) });
  const say = (p) => `${Math.round(p.x)},${Math.round(p.y)}`;

  // ── The actions ──────────────────────────────────────────────────────────
  const KEYS = ['a', 'd', 'w', 's', ' ', 'Shift', 'f', 'Enter', 'x', 'j', 'h', 'q', 'e', 'i', 'Tab', 'b', 'c', 'r', 't', 'm', 'n',
    'F1', 'p', 'Escape', 'g', 'v', 'z', '=', '-', '1', '2', '3', '4', '5', '6', '7', '8', 'Control', 'Alt', 'F3', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
  const WALK = ['a', 'd', 'w', 's', ' ', 'Shift', 'ArrowLeft', 'ArrowRight'];

  function goods() {
    const B = m.B;
    return [B.DIRT, B.STONE, B.PLANKS, B.WOOD, B.TORCH, B.LANTERN, B.CHEST, B.BED, B.CHAIR, B.TABLE, B.WORKBENCH, B.FURNACE,
      B.CAMPFIRE, B.DOOR, B.SIGN, B.HOUSE_SIGN, B.PORTAL, B.LADDER, B.PLATFORM, B.SAND, B.TRAMPOLINE, B.PLANT_POT, B.WATER,
      'boat', 'fishing_rod', 'grapple_hook', 'bucket', 'bucket_water', 'apple', 'bread', 'heart_crystal', 'firework', 'wheat',
      'carrot', 'seed_wheat', 'wall_wood', 'wall_glass', 'spawn_sheep', 'spawn_donkey', 'spawn_wolf', 'spawn_zombie',
      'spawn_skeleton', 'spawn_fish_blue', 'spawn_rabbit', 'spawn_redpanda',
      'wood_pick', 'iron_axe', 'iron_sword', 'iron_shovel', 'iron_hat', 'iron_boots'].filter(known);
  }
  function known(id) {
    if (typeof id === 'number') return !!m.blocks.BLOCK_META[id];
    return !!(m.tools.FOOD[id] || m.tools.ITEM_NAMES[id] || m.tools.TOOLS[id] || m.eggs.SPAWN_EGGS[id]);
  }

  /** Things that are not fingers or keys, so the game gets far. */
  const nudges = {
    give(s) {
      const id = one(goods());
      const i = int(8);
      s.inv.selected = i;
      s.inv.hotbar[i] = { id, count: m.tools.isTool(id) || id === 'boat' ? 1 : 1 + int(20) };
      if (m.tools.TOOLS[id]) s.inv.hotbar[i].durability = m.tools.TOOLS[id].durability;
      m.inv.syncEquippedTool(s.inv);
      // Looked at again from here.
      boats = null;
      return 'give ' + id;
    },
    go(s) {
      if (s.shrine || !spots.length) return null;
      const spot = one(spots);
      Object.assign(s.player, { x: m.W.wrapX(spot.x + 0.5), y: spot.y, vx: 0, vy: 0, fallDist: 0, ride: null, inBoat: false, sit: null, grapple: null, flying: false });
      for (const a of s.ents.animals) a.ridden = false;
      s._hadBoat = false;
      m.G2.sanitizePlayerInWorld(s.world, s.player);
      m.G2.snapCameraToPlayer(s);
      boats = null;
      return 'go to ' + spot.name;
    },
    monster(s) {
      if (s.shrine) return null;
      const kind = one(['zombie', 'skeleton', 'wolf']);
      m.mobs.spawnHostile(s.ents, m.W.wrapX(s.player.x + one([-3, -2, 2, 3])), s.player.y, kind);
      return 'a ' + kind;
    },
    night(s) { s.timeOfDay = one([0.02, 0.27, 0.5, 0.74, 0.8, 0.95]); return 'time ' + s.timeOfDay; },
    hurt(s) {
      s.player.hp = one([0, 1, 5, 30]);
      if (rand() < 0.3) s.player.hunger = 0;
      return 'hp ' + s.player.hp;
    },
    shrine(s) {
      if (s.shrine) return null;
      const r = m.shrine.enterShrine('forest', int(8));
      return 'into the shrine ' + r.ok;
    },
  };

  const actions = [
    [20, async function tap() { const p = inside(aim()); note_(`tap ${say(p)}`); const id = down(p.x, p.y); step(int(3)); up(id); }],
    [4, async function doubleTap() {
      const p = inside(aim()); note_(`double tap ${say(p)}`);
      for (let i = 0; i < 2; i++) { const id = down(p.x, p.y); step(1); up(id); step(1 + int(3)); }
    }],
    [7, async function hold() {
      const p = inside(aim()); const t = 5 + int(80); note_(`hold ${say(p)} ${t} frames`);
      const id = down(p.x, p.y); step(t); up(id);
    }],
    [8, async function drag() {
      const p = inside(aim()); const q = inside(away(p)); const k = 1 + int(8); const wait = rand() < 0.25 ? 12 : 0;
      note_(`drag ${say(p)} to ${say(q)} in ${k}${wait ? ' after a hold' : ''}`);
      const id = down(p.x, p.y); step(wait || 1);
      for (let i = 1; i <= k; i++) { move(id, p.x + (q.x - p.x) * i / k, p.y + (q.y - p.y) * i / k); step(1); }
      up(id);
    }],
    [5, async function fingerDown() {
      if (fingers.size >= 3) return;
      const p = inside(aim()); const button = !set.touch && rand() < 0.2 ? one([1, 2]) : 0;
      const id = down(p.x, p.y, { button }); note_(`down #${id} ${say(p)}${button ? ' button ' + button : ''}`);
    }],
    [5, async function fingerMove() {
      if (!fingers.size) return;
      const id = one([...fingers.keys()]); const p = inside(away(fingers.get(id))); note_(`move #${id} ${say(p)}`); move(id, p.x, p.y);
    }],
    [6, async function fingerUp() { if (!fingers.size) return; const id = one([...fingers.keys()]); note_(`up #${id}`); up(id); }],
    [2, async function fingerCancel() { if (!fingers.size) return; const id = one([...fingers.keys()]); note_(`cancel #${id}`); cancel(id); }],
    [3, async function pinch() {
      if (!set.touch) return;
      const p = inside(aim()); const q = inside({ x: p.x + between(-200, 200), y: p.y + between(-120, 120) });
      note_(`two fingers ${say(p)} ${say(q)}`);
      const a = down(p.x, p.y); const b = down(q.x, q.y);
      for (let i = 0; i < 4; i++) { move(b, q.x + i * between(-20, 20), q.y + i * between(-20, 20)); step(1); }
      if (rand() < 0.5) { up(a); step(int(3)); up(b); } else { up(b); step(int(3)); up(a); }
    }],
    [9, async function keyTap() { const k = one(KEYS); note_(`key ${k}`); press(k); step(int(3)); release(k); }],
    [6, async function keyDown() {
      const k = rand() < 0.6 ? one(WALK) : one(KEYS); note_(`key down ${k}${keysDown.has(k) ? ' (repeat)' : ''}`);
      if (keysDown.has(k)) key('keydown', k, true); else press(k);
    }],
    [6, async function keyUp() { if (!keysDown.size) return; const k = one([...keysDown]); note_(`key up ${k}`); release(k); }],
    [3, async function wheel() {
      const p = inside(aim()); const dy = one([-300, -100, -40, -4, 4, 40, 100, 300]); const ctrlKey = rand() < 0.2;
      note_(`wheel ${dy}${ctrlKey ? ' ctrl' : ''} at ${say(p)}`);
      under(p.x, p.y).dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: dy, clientX: p.x, clientY: p.y, ctrlKey }));
    }],
    [6, async function panel() {
      if (!playing()) return;
      const id = one(['btnBag', 'btnCraft', 'btnCreative', 'btnFly', 'btnTurn', 'btnTouchAct', 'btnUndoLastBuild', 'btnExtras', 'cheatBtnmenu', 'btnDebugMenu', 'btnPauseKeep', 'btnPauseAwards', 'btnPauseBackup', 'btnPauseShrine', 'btnPauseLeave', 'btnLeaveShrine', 'btnResetRoom']);
      const el = document.getElementById(id);
      if (!window.__buttons.hittable(el)) return;
      step(12); note_(`button ${id}`);
      const r = el.getBoundingClientRect(); const f = down(r.left + r.width / 2, r.top + r.height / 2); step(1); up(f);
    }],
    [3, async function mapOrAwards() {
      if (!playing()) return;
      const s = session(); if (window.__buttons.openWindow(s)) return;
      if (rand() < 0.5) { note_('tap the small map'); press('m'); release('m'); } else if (s.paused) {
        note_('tap Achievements'); click(document.getElementById('btnPauseAwards'));
      }
    }],
    [2, async function typing() {
      const el = [...document.querySelectorAll('input[type=text], input:not([type]), input[type=search]')].find(e => window.__buttons.hittable(e));
      if (!el) return;
      el.value = one(['', 'Home', 'a very very very long name indeed 123456', 'oak', '<b>', '   ', '42']);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.focus(); note_(`type "${el.value}" in #${el.id}`);
      if (rand() < 0.5) { const k = one(['Enter', 'Escape']); press(k); release(k); }
    }],
    [2, async function scroll() {
      const list = [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(e).overflowY));
      if (!list.length) return;
      const el = one(list); el.scrollTop = int(el.scrollHeight); note_(`scroll ${el.id || el.className}`);
    }],
    [2, async function hide() {
      note_('page hidden'); const kind = one(['hidden', 'blur', 'both', 'leave']);
      if (kind !== 'blur') { hidden = true; document.dispatchEvent(new Event('visibilitychange')); }
      if (kind === 'blur' || kind === 'both') window.dispatchEvent(new Event('blur'));
      if (kind === 'leave') window.dispatchEvent(new PageTransitionEvent('pagehide'));
      // While away a key or a button may be let go without a word, or the system takes the finger.
      if (rand() < 0.5) keysDown.clear();
      if (rand() < 0.5) for (const id of [...fingers.keys()]) if (rand() < 0.5) cancel(id); else fingers.delete(id);
      await nextTask();
      hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
      if (kind === 'leave') window.dispatchEvent(new PageTransitionEvent('pageshow'));
      window.dispatchEvent(new Event('focus'));
    }],
    [2, async function rotate() {
      pending = rand() < 0.7 ? { width: innerHeight, height: innerWidth }
        : one([{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1024, height: 768 }, { width: 640, height: 400 }, { width: 320, height: 568 }]);
      if (pending.width < 320 || pending.height < 320) pending = { width: Math.max(320, pending.width), height: Math.max(320, pending.height) };
      note_(`screen ${pending.width}x${pending.height}`);
    }],
    [7, async function wait() { const t = 5 + int(100); note_(`wait ${t}`); step(t); }],
    [14, async function nudge() {
      if (!playing()) return;
      const s = session();
      const r = rand();
      const kind = r < 0.45 ? 'give' : r < 0.8 ? 'go' : r < 0.87 ? 'monster' : r < 0.92 ? 'night' : r < 0.97 ? 'hurt' : 'shrine';
      const did = nudges[kind](s);
      if (did) note_(did);
    }],
    [1, async function rest() { note_('let everything go'); releaseAll(); liftAll(); step(3); }],
    [2, async function reload() {
      if (!playing() || session().shrine) return;
      note_('menu, then play again: the world must be the same');
      const why = await roundTrip();
      if (why) bad.push(why);
    }],
  ];
  const total = actions.reduce((a, [w]) => a + w, 0);
  let current = '';
  function note_(line) { current = line; note(`#${n} ${line}`); }

  // ── Menus ────────────────────────────────────────────────────────────────
  function click(el) {
    if (!window.__buttons.hittable(el)) return false;
    step(12);
    const r = el.getBoundingClientRect();
    const id = down(r.left + r.width / 2, r.top + r.height / 2);
    step(1);
    up(id);
    step(2);
    return true;
  }
  const shownScreen = () => [...document.querySelectorAll('.menu-screen[data-screen]')].find(e => !e.classList.contains('hidden'))?.dataset.screen;

  /** Out to the title by the buttons a player has. What is wrong, or ''. */
  async function goHome() {
    releaseAll(); liftAll();
    hidden = false;
    for (let i = 0; i < 40; i++) {
      step(3);
      await nextTask();
      if (playing() && session().ui.hideHud) { press('F1'); release('F1'); step(3); }
      let stuck = way();
      if (stuck) { step(5); stuck = way(); }
      if (stuck) return 'no way out: ' + stuck;
      const shown = (s) => [...document.querySelectorAll(s)].find(window.__buttons.hittable);
      const dialog = shown('.ward-dialog .menu-exit');
      if (dialog) { click(dialog); continue; }
      const panel = shown('#btnBackupClose, #btnSignCancel, #btnCheatPanelBack, #btnDebugClose, #btnClosePrefabs, #screenChars .ward-done, #screenChars .ward-cancel, #screenChars .menu-exit');
      if (panel) { click(panel); continue; }
      if (playing()) {
        const s = session();
        const win = window.__buttons.openWindow(s);
        if (win) {
          const close = s.ui[win[1]].find(h => h.kind === 'close');
          const p = client(close.x + close.w / 2, close.y + close.h / 2);
          const id = down(p.x, p.y); step(1); up(id);
          continue;
        }
        // Out: Menu, then Save and leave, in a shrine too.
        if (s.paused) { click(document.getElementById('btnPauseLeave')); step(1); continue; }
        if (s.ui.travel) continue;
        click(document.getElementById('btnMenu'));
        continue;
      }
      const screen = shownScreen();
      if (screen === 'title') {
        if (!document.getElementById('howPanel').classList.contains('hidden')) { click(document.getElementById('btnHow')); continue; }
        return takeBad();
      }
      const exit = shown(`.menu-screen[data-screen="${screen}"] .menu-exit`);
      if (exit) click(exit);
      if (bad.length) return takeBad();
    }
    return 'could not get back to the title from ' + (playing() ? 'play' : shownScreen());
  }

  /** A world being opened takes real time: waited out, so a seed replays. */
  async function settled() {
    await nextTask();
    for (let i = 0; i < 2000; i++) {
      const at = !playing() && shownScreen();
      const opening = (at === 'create' && document.getElementById('btnCreatePlay').disabled)
        || (at === 'worlds' && m.save.listWorlds().length && document.getElementById('btnPlayWorld').disabled);
      if (!opening) break;
      // Making a world yields to the screen, so it goes on only as frames do.
      step(1);
      await nextTask();
    }
    await nextTask();
  }

  /** A window opened a moment ago has no list of taps until it is first drawn. */
  function way() {
    const s = playing() && session();
    const win = s && window.__buttons.openWindow(s);
    if (win && !s.ui[win[1]]) step(2);
    return window.__buttons.wayOut();
  }

  const loaded = async () => {
    for (let i = 0; i < 2000; i++) {
      if (playing()) return true;
      step(1);
      await nextTask();
    }
    return false;
  };

  /** From any menu into a world. */
  async function intoWorld() {
    if (playing()) return '';
    const why = await goHome();
    if (why) return why;
    click(document.getElementById('btnSingleplayer'));
    const play = document.getElementById('btnPlayWorld');
    if (play.disabled) await create();
    else click(play);
    if (!await loaded()) return 'the world would not open again';
    step(3);
    boats = null;
    return takeBad();
  }

  /** What saving would write, to compare across a load. */
  function snapshot(s) {
    const text = m.save.sessionSaveText(s.world, s.player, s.inv, s.timeOfDay, s.ents);
    return JSON.parse(text);
  }
  async function roundTrip() {
    releaseAll(); liftAll();
    // A finger lifted just now may have pressed Menu itself.
    const old = session();
    if (!old || old.shrine) return '';
    // Out of every window first, as Menu is under them.
    for (let i = 0; i < 6 && playing(); i++) {
      step(12);
      const btn = document.getElementById('btnMenu');
      const save = document.getElementById('btnPauseLeave');
      if (window.__buttons.hittable(save)) click(save);
      else if (!session().paused && window.__buttons.hittable(btn)) click(btn);
      else {
        const why = await goHome();
        if (why) return why;
      }
    }
    const id = m.save.activeWorldId;
    const before = snapshot(old);
    const why = await goHome();
    if (why) return why;
    click(document.getElementById('btnSingleplayer'));
    // He may have made more worlds: this one, not whichever is picked.
    const card = document.querySelector(`[data-world-id="${id}"]`);
    if (!card) return 'the world played is not in the list';
    card.scrollIntoView({ block: 'center' });
    click(card);
    click(document.getElementById('btnPlayWorld'));
    if (!await loaded()) return 'the world would not open again';
    const s = session();
    const after = snapshot(s);
    boats = null;
    // Opening looks round him, which may add to what he has seen.
    for (const w of [before, after]) if (w.world.meta) delete w.world.meta.explored;
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const diff = [];
    for (const k of Object.keys(before.world)) if (!same(before.world[k], after.world[k])) diff.push('world.' + k + differs(before.world[k], after.world[k]));
    if (!same(before.inv, after.inv)) diff.push('bag' + differs(before.inv, after.inv));
    for (const k of ['hp', 'hunger', 'spawnX', 'spawnY', 'inBoat', 'maxHp']) {
      if (!same(before.player[k], after.player[k])) diff.push(`player.${k} ${before.player[k]} -> ${after.player[k]}`);
    }
    const tame = (x) => (x.ents?.animals || []).map(a => a.kind).sort().join();
    if (tame(before) !== tame(after)) diff.push(`animals ${tame(before)} -> ${tame(after)}`);
    return diff.length ? 'saved and loaded it is not the same: ' + diff.join('; ').slice(0, 500) : takeBad();
  }
  function differs(a, b) {
    const x = JSON.stringify(a) || 'undefined';
    const y = JSON.stringify(b) || 'undefined';
    let i = 0;
    while (i < x.length && x[i] === y[i]) i++;
    return ` (…${x.slice(Math.max(0, i - 50), i + 60)} / …${y.slice(Math.max(0, i - 50), i + 60)})`;
  }

  // ── The rules ────────────────────────────────────────────────────────────
  /** For a missing ✕: where it was drawn and what is on top of it. */
  function covering() {
    const s = playing() && session();
    const win = s && window.__buttons.openWindow(s);
    if (!win) return '';
    const h = s.ui[win[1]].find(h => h.kind === 'close');
    if (!h) return ` (no ✕ in the list of ${s.ui[win[1]].length}, ${innerWidth}x${innerHeight})`;
    const p = client(h.x + h.w / 2, h.y + h.h / 2);
    const el = document.elementFromPoint(p.x, p.y);
    return ` (✕ at ${say(p)} of ${innerWidth}x${innerHeight} is under ${el && (el.id || el.className || el.tagName)})`;
  }
  let boats = null;
  let buried = 0;
  const takeBad = () => [...new Set(bad.splice(0))].slice(0, 3).join(' | ');

  function itemsWrong(s) {
    const slots = [...s.inv.hotbar, ...s.inv.bag, ...(s.inv.worn || [])];
    const chests = Object.values(s.world.meta.chests || {});
    for (const c of chests) slots.push(...(Array.isArray(c) ? c : c.slots || []));
    const seen = new Set();
    let boat = s.player.inBoat ? 1 : 0;
    for (const it of slots) {
      if (!it) continue;
      if (seen.has(it)) return `one stack of ${it.id} is in two slots at once`;
      seen.add(it);
      if (!known(it.id)) return 'an unknown item ' + JSON.stringify(it);
      if (!Number.isInteger(it.count) || it.count < 1 || it.count > 99) return `a stack of ${it.count} ${it.id}`;
      if (m.tools.isTool(it.id) && it.count !== 1) return `${it.count} of the tool ${it.id} in one slot`;
      if (it.id === 'boat') boat += it.count;
    }
    for (const d of s.ents.drops) {
      if (!known(d.id)) return 'an unknown item lying ' + d.id;
      if (!(d.count >= 1)) return `${d.count} of ${d.id} lying`;
      if (![d.x, d.y].every(Number.isFinite)) return 'a dropped ' + d.id + ' is nowhere';
      if (d.id === 'boat') boat += d.count;
    }
    // Only the creative window, a recipe or a trade makes another boat.
    const made = s.ui.creative || s.ui.creativeOpen || s.ui.craftOpen || (s.craftQ && s.craftQ.jobs.length);
    if (!s.shrine) {
      if (boats != null && !made && boat > boats) { const was = boats; boats = boat; return `${was} boats became ${boat}`; }
      boats = made ? null : boat;
    }
    return '';
  }

  /** Inside solid ground: the same spots the game itself mends on loading. */
  function inGround(s) {
    const { world, player } = s;
    if (player.ride || player.inBoat) return false;
    const x = Math.floor(player.x);
    const whole = (y) => m.trees.bodySolid(world, x, y) && !m.shapes.isShaped(m.W.getTile(world, x, y)) && !m.blocks.isPlatform(m.W.getTile(world, x, y));
    return whole(Math.floor(player.y - 0.6)) && !m.blocks.isWalkThrough(m.W.getTile(world, x, Math.floor(player.y - 0.6)));
  }

  function stillPressed(s) {
    const i = s.input;
    const on = ['pointerDown', 'holdMining', '_touchJump', '_touchAttack', '_touchFlyDown', '_touchFlyUp', 'pinching', 'left', 'right', 'up', 'down', 'sprint', 'stickX', 'stickY']
      .filter(k => i[k]);
    // Tap-to-walk, a walk to a chair and the bench steer by these same flags,
    // and behind a window or a panel the keys are not read.
    const reading = !s.paused && !s.ui.travel && !window.__buttons.openWindow(s)
      && !document.querySelector('#screenChars:not(.hidden), #cheatPanel:not(.hidden), #debugPanel:not(.hidden)')
      && !i.moveTarget && !i.kidsQueue?.length && !s.sitGoal && !s.boatGoal && !s.huntGoal && !s.talkGoal && !s.craftQ?.jobs.length;
    const stuck = on.filter(k => reading || !['left', 'right', 'up', 'down', 'sprint'].includes(k));
    if (stuck.length) return 'nothing is touched, yet still: ' + stuck.join(', ');
    const keys = Object.keys(i.keys).filter(k => i.keys[k]);
    return keys.length ? 'no key is down, yet held: ' + keys.join() : '';
  }

  function rules() {
    let why = takeBad();
    if (why) return why;
    const fatal = document.getElementById('bbFatal');
    if (fatal) return 'fatal box: ' + fatal.textContent;
    if (!held.length && !hidden) return 'the game loop has stopped';
    why = way();
    // F1 hid everything, and F1 brings it back.
    if (why && playing() && session().ui.hideHud) why = null;
    if (why) {
      step(5);
      why = way();
      if (why) return 'no way out: ' + why + covering();
    }
    if (!playing()) return '';
    const s = session();
    const p = s.player;
    if (/had a problem|went wrong|Could not save/i.test(s.ui.toast || '') && s.ui.toastT > 0) return 'it said: ' + s.ui.toast;
    const nums = {
      'player.x': p.x, 'player.y': p.y, 'player.vx': p.vx, 'player.vy': p.vy, 'player.hp': p.hp, 'player.hunger': p.hunger,
      'player.energy': p.energy, 'cam.x': s.cam.x, 'cam.y': s.cam.y, 'cam.zoom': s.cam.zoom, timeOfDay: s.timeOfDay,
    };
    for (const [k, v] of Object.entries(nums)) if (!Number.isFinite(v)) return `${k} is ${v}`;
    for (const [kind, list] of Object.entries(s.ents)) {
      if (!Array.isArray(list)) continue;
      for (const e of list) if (![e.x, e.y].every(Number.isFinite)) return `one of the ${kind} is at ${e.x}, ${e.y}`;
    }
    if (p.y < 0 || p.y > s.world.h || p.x < -1 || p.x > s.world.w + 1) return `outside the world at ${p.x}, ${p.y}`;
    if (inGround(s)) {
      step(20);
      if (inGround(s)) {
        const x = Math.floor(p.x);
        return `inside the ground at ${p.x.toFixed(2)}, ${p.y.toFixed(2)} (tile ${m.W.getTile(s.world, x, Math.floor(p.y - 0.6))}, after "${current}")`;
      }
      buried++;
    }
    why = itemsWrong(s);
    if (why) return why;
    const open = m.safety.WINDOWS.filter(w => s.ui[w.flag]).map(w => w.name);
    if (open.length > 1) return 'two windows at once: ' + open.join(' and ');
    // With nothing touched and no key down, nothing is still pressed.
    if (!fingers.size && !keysDown.size && !hidden) {
      step(2);
      // A walk that arrives on this very frame has steered for it: look again.
      if (stillPressed(s)) step(2);
      why = stillPressed(s);
      if (why) return why;
    }
    // One finger alone is never a pinch.
    if (fingers.size === 1 && !hidden && session().input.pinching) return 'one finger alone is taken for two';
    return takeBad();
  }

  // ── The start ────────────────────────────────────────────────────────────
  async function create() {
    click(document.querySelector('.create-card-tile'));
    document.getElementById('inputSeed').value = 'bluebell';
    click(document.querySelector('#sizeRow [data-size="tour"]'));
    click(document.querySelector(`#diffRow [data-diff="${set.level}"]`));
    click(document.getElementById('btnCreatePlay'));
  }

  /** A flat place with one of everything to fool with. */
  function furnish() {
    const s = session();
    const { world, player } = s;
    const B = m.B;
    let x = Math.floor(player.x);
    if (set.village && world.meta.villages?.length) {
      const v = world.meta.villages[0];
      x = v.x ?? v.x0 ?? x;
      player.x = x + 0.5;
      player.y = world.surface[m.W.wrapX(x)] - 1;
      m.G2.sanitizePlayerInWorld(world, player);
      m.G2.snapCameraToPlayer(s);
      spots.push({ name: 'the village', x, y: player.y });
    }
    const floor = Math.round(player.y);
    const at = (dx) => m.W.wrapX(x + dx);
    const set_ = (dx, up, id) => m.W.setTile(world, at(dx), floor - up, id);
    if (!(set.village && world.meta.villages?.length)) {
      for (let dx = -22; dx <= 30; dx++) {
        for (let up = 1; up <= 14; up++) set_(dx, up, B.AIR);
        for (let up = -4; up <= 0; up++) set_(dx, up, B.STONE);
        world.surface[at(dx)] = floor - 1;
      }
      // A pond deep enough for a boat, a fishing line and a swim.
      for (let dx = -16; dx <= -10; dx++) for (let up = -3; up <= 0; up++) set_(dx, up, B.WATER);
      const things = [[-8, B.WORKBENCH], [-7, B.FURNACE], [-6, B.CAMPFIRE], [-4, B.CHEST], [-3, B.CHAIR], [-2, B.TABLE], [2, B.SIGN], [3, B.HOUSE_SIGN]];
      for (const [dx, id] of things) set_(dx, 1, id);
      m.meta.getChest(world.meta, at(-4), floor - 1)[0] = { id: 'apple', count: 5 };
      set_(4, 1, B.DOOR); set_(4, 2, B.DOOR_TOP);
      for (let up = 1; up <= 6; up++) set_(6, up, B.LADDER);
      set_(5, 4, B.PLATFORM); set_(7, 4, B.PLATFORM);
      for (const dx of [-20, 9]) m.portals.placePortal(world, at(dx), floor - 1);
      m.prefab.placePrefab(world, m.prefabs.getPrefab('starter-hut'), at(14), floor, { growDir: 1 });
      player.x = x + 0.5; player.y = floor;
      for (const [name, dx] of [['the bench', -7], ['the chair', -3], ['the chest', -5], ['the water', -9], ['the pond', -13], ['the portal', -20], ['the other portal', 9], ['the door', 3], ['the hut', 17], ['the ladder', 6], ['the signs', 2], ['the open', 25]]) {
        spots.push({ name, x: at(dx), y: floor });
      }
    }
    spots.push({ name: 'where he started', x, y: floor });
    for (const [kind, dx, tame] of [['donkey', 2, true], ['sheep', -5, false], ['cow', 8, true], ['chicken', -2, false], ['redpanda', 10, true]]) {
      const a = m.animals.makeAnimal(kind, at(dx) + 0.5, floor);
      a.tame = tame;
      s.ents.animals.push(a);
    }
    m.inv.addItem(s.inv, 'boat', 1);
    m.inv.addItem(s.inv, B.WOOD, 40);
    m.inv.addItem(s.inv, B.STONE, 60);
    m.inv.addItem(s.inv, 'fishing_rod', 1);
    m.inv.addItem(s.inv, 'apple', 30);
    step(20);
  }

  window.__monkey = {
    log,
    async begin() {
      const load = (p) => import('/js/' + p);
      // Waits for the first frames of the title screen.
      for (let i = 0; i < 3; i++) { step(1); await new Promise(r => setTimeout(r, 30)); }
      const [W, C, blocks, G, G2, inv, hud, tools, eggs, safety, save, animals, mobs, portals, prefab, prefabs, meta, trees, shapes, guide, shrine] = await Promise.all([
        'world/index.js', 'core/constants.js', 'content/blocks.js', 'session/index.js', 'session/GameController.js', 'inventory/inventory.js',
        'render/hudLayout.js', 'content/tools.js', 'content/spawneggs.js', 'core/safety.js', 'save/save.js', 'entities/animals.js',
        'entities/mobs.js', 'interact/portals.js', 'world/prefab.js', 'content/prefabs.js', 'interact/meta.js', 'world/trees.js',
        'world/shapes.js', 'render/guideLayout.js', 'shrine/session.js'].map(load));
      // Fetched on first use otherwise, which would come at a different step each time.
      await Promise.all(['ui/debugMenu.js', 'render/shrineDraw.js'].map(load));
      m = { W, C, blocks, B: blocks.BLOCK, G, G2, inv, hud, tools, eggs, safety, save, animals, mobs, portals, prefab, prefabs, meta, trees, shapes, guide, shrine };
      window.__m = m;
      window.__s = () => G.getSession();
      save.setControlMode(set.kids ? 'kids' : 'classic');
      if (set.cheats) { save.setCheatsEnabled(true); save.setDebugEnabled(true); }
      click(document.getElementById('btnSingleplayer'));
      await create();
      if (!await loaded()) throw new Error('no world: ' + takeBad());
      step(5);
      furnish();
    },
    goHome,
    async run(count, trace) {
      let done = 0;
      let failure = '';
      const lines = [];
      if (pending) { await drawnOnce(); await drawnOnce(); }
      pending = null;
      for (; done < count && !failure && !pending; done++) {
        n++;
        current = '';
        let r = rand() * total;
        const [, act] = actions.find(([w]) => (r -= w) < 0) || actions[0];
        counts[act.name] = (counts[act.name] || 0) + 1;
        try {
          await act();
          await settled();
          step(1 + int(4));
          // Not left in the menus for long: most of the game is in play.
          if (!playing() && rand() < 0.3) {
            note('#' + n + ' back into the world');
            failure = await intoWorld();
          }
          failure = failure || rules();
        } catch (e) {
          failure = 'the monkey fell over: ' + e.stack;
        }
        if (trace) {
          const s = session();
          lines.push(`#${n} ${act.name} ${current}` + (s ? ` | ${s.player.x.toFixed(2)},${s.player.y.toFixed(2)} pinch=${s.input.pinching} down=${s.input.pointerDown} win=${window.__buttons.openWindow(s)?.[0] || ''}` : ` | ${shownScreen()}`));
        }
      }
      return { done, failure, log, counts: { ...counts, buried }, resize: pending, trace: trace ? lines : null };
    },
  };
}
