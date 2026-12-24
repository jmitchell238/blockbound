/**
 * Every button is pressed by a test. As the game is played, each button on the
 * screen is noted by a short name; each press is checked: nothing complained,
 * and there is still a way back that a finger can reach. At the end, a button
 * that was seen (or is written in the source) and never pressed fails by name.
 *
 * A list of one kind of thing (colors, builds, items, recipes) counts as one
 * button per list; every button that does something of its own counts.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ok } from './gamePage.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

/** Before the page loads: note what listens for taps, and how to name and find buttons. */
export function watchButtons() {
  const heard = new WeakSet();
  const real = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, ...rest) {
    if (this instanceof Element && /^(click|dblclick|pointerdown|pointerup|touchend)$/.test(type)) heard.add(this);
    return real.call(this, type, ...rest);
  };
  const LOOKS = /^(primary|secondary|ghost|danger|chosen|selected|on|active|waiting|menu-exit|menu-card|has-new|is-on|act-use|act-eat|act-hit|act-boat|long-word)$/;
  const isButton = (e) => e.id !== 'cv' && e !== document.body && e !== document.documentElement && e.id !== 'bbFatal'
    && (e.matches('button, [role=button], [role=tab], [role=option], [role=slider], a[href], label.backup-world, input[type=button], input[type=submit]')
      || heard.has(e) || !!e.onclick);
  const keyOf = (e) => {
    if (e.id) return '#' + e.id;
    const scope = e.closest('[id]')?.id;
    const cls = [...e.classList].filter(c => !LOOKS.test(c)).join('.');
    let name = cls ? '.' + cls : e.tagName.toLowerCase();
    const data = [];
    for (const k of ['diff', 'size', 'group', 'tab', 'key']) if (e.dataset[k] != null) data.push(k + '=' + e.dataset[k]);
    // A page of cheats that lists eggs or places is one list, not many buttons.
    const paged = e.dataset.cheat && document.getElementById('cheatTitle')?.textContent !== 'Cheats' && scope === 'cheatList';
    if (e.dataset.cheat) data.push(paged ? 'list' : 'cheat=' + e.dataset.cheat);
    if (e.dataset.pin) data.push('pin=' + e.dataset.pin);
    const opt = e.closest('[data-opt]')?.dataset.opt;
    if (opt) data.push('opt=' + opt);
    if (e.dataset.item) data.push('item');
    // Nothing but the words tells these apart.
    if (!e.id && !data.length && (!cls || /^(debug-btn|primary)$/.test(cls))) data.push('"' + e.textContent.trim().replace(/\d+/g, 'N').slice(0, 30) + '"');
    return (scope ? '#' + scope + ' ' : '') + name + (data.length ? '[' + data.join(',') + ']' : '');
  };
  const shown = (e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 0;

  /** A finger at its middle would land on it. */
  const hittable = (e) => {
    if (!e || !shown(e) || e.disabled) return false;
    const r = e.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
    const at = document.elementFromPoint(x, y);
    return !!at && (at === e || e.contains(at));
  };

  /** Which drawn window is up, and the list of what can be tapped on it. */
  const WINDOWS = [['creativeOpen', 'creativeHit'], ['bagOpen', 'bagHit'], ['chestOpen', 'chestHit'], ['craftOpen', 'craftHit'],
    ['awardsOpen', 'awardsHit'], ['mapOpen', 'mapHit'], ['portalOpen', 'portalHit'], ['folkOpen', 'folkHit']];
  const openWindow = (s) => WINDOWS.find(([flag]) => s.ui[flag]);
  const canvasKey = (win, h) => 'canvas:' + win + ':' + h.kind
    + (h.kind === 'tab' || h.kind === 'ctab' || h.kind === 'wtab' ? ':' + h.tab
      : h.kind === 'slot' ? ':' + h.from : h.kind === 'scroll' ? ':' + h.dir : '');

  const client = (x, y) => {
    const r = document.getElementById('cv').getBoundingClientRect();
    const C = window.__m.C;
    return { x: r.left + x * r.width / C.W, y: r.top + y * r.height / C.H };
  };
  const onCanvas = (h) => {
    const p = client(h.x + h.w / 2, h.y + h.h / 2);
    return document.elementFromPoint(p.x, p.y)?.id === 'cv';
  };

  /** Every button there is to see now, the drawn ones too. */
  const gather = () => {
    const keys = [...document.querySelectorAll('*')].filter(e => isButton(e) && shown(e)).map(keyOf);
    const s = window.__s && window.__s();
    if (s && document.body.classList.contains('is-playing')) {
      const win = openWindow(s);
      if (win) for (const h of s.ui[win[1]]) keys.push(canvasKey(win[0].replace('Open', ''), h));
      else if (s.paused) keys.push('canvas:pause:keep', ...(s.shrine ? [] : ['canvas:pause:awards']));
      else {
        for (const h of s.ui.queueHit || []) keys.push(canvasKey('play', h));
        const g = s.ui.guideCard;
        if (g && !s.ui.hideHud) keys.push(...(g.ask ? ['canvas:guide:yes', 'canvas:guide:no'] : g.done ? [] : ['canvas:guide:close']));
        if (s.ui.showMinimap !== false && !s.shrine) keys.push('canvas:play:minimap');
      }
    }
    return keys;
  };

  /** Null when he can get back to playing, or to where he was; else what is wrong. */
  const wayOut = () => {
    const need = (sel, where) => ([...document.querySelectorAll(sel)].some(hittable) ? null : where + ': no ' + sel + ' to tap');
    const up = (id) => { const e = document.getElementById(id); return e && !e.classList.contains('hidden') && shown(e); };
    const dialog = document.querySelector('.ward-dialog:not(.hidden)');
    if (dialog && shown(dialog)) return need('.ward-dialog .menu-exit', 'question box');
    for (const [id, exit] of [['backupPanel', '#btnBackupClose'], ['signPanel', '#btnSignCancel'], ['cheatPanel', '#btnCheatPanelBack'],
      ['debugPanel', '#btnDebugClose'], ['prefabsPanel', '#btnClosePrefabs'], ['shrinePanel', '#btnShrineNotNow']]) if (up(id)) return need(exit, id);
    if (up('screenChars')) return need('#screenChars .ward-done, #screenChars .ward-cancel, #screenChars .menu-exit', 'characters');
    const screen = [...document.querySelectorAll('.menu-screen[data-screen]')].find(shown);
    if (screen) {
      if (screen.dataset.screen !== 'title') return need(`#${screen.id} .menu-exit`, screen.id);
      return need(up('howPanel') ? '#btnHow' : '#btnSingleplayer', 'title');
    }
    const s = window.__s && window.__s();
    if (!s) return 'no menu and no game: nothing to tap';
    const win = openWindow(s);
    if (win) {
      const close = s.ui[win[1]].find(h => h.kind === 'close');
      return close && onCanvas(close) ? null : win[0] + ': no close button to tap';
    }
    if (s.paused) {
      const C = window.__m.C;
      return onCanvas({ x: C.W / 2 - 5, y: C.H / 2 - 5, w: 10, h: 10 }) ? null : 'paused: a tap would not reach the game';
    }
    // The swirl between portals ends by itself; the portal test waits for that.
    if (s.ui.travel) return null;
    return need(s.shrine ? '#btnLeaveShrine' : '#btnMenu', 'playing');
  };
  window.__buttons = { keyOf, gather, wayOut, hittable, canvasKey, openWindow: (s) => openWindow(s) };
}

/** Never pressed, and why. */
export const EXCUSED = {};

/** What has been seen and pressed; one can serve several games in a file. */
export const tally = () => ({ seen: new Set(), pressed: new Set(), trouble: [] });

/** `t` is what start() of lib/play.mjs gave. */
export function presser(t, { seen, pressed, trouble } = tally()) {
  const { page, step, errors } = t;

  // The play-screen buttons ignore a second press that comes at once. Only the
  // clock moves: drawing the frames would be most of the test's time.
  const later = () => page.evaluate(() => { window.__now += 500; });

  const look = async () => {
    for (const k of await page.evaluate(() => window.__buttons.gather())) seen.add(k);
  };
  /** What is wrong now, or ''. */
  const wrong = async () => {
    const got = await page.evaluate(() => {
      const fatal = document.getElementById('bbFatal');
      if (fatal) { window.__bad.push('fatal box: ' + fatal.textContent); fatal.remove(); }
      const s = window.__s && window.__s();
      if (s && /had a problem/.test(s.ui.toast || '') && s.ui.toastT > 0) window.__bad.push('toast: ' + s.ui.toast);
      return [...new Set(window.__bad.splice(0))].concat(window.__buttons.wayOut() || []);
    });
    return [...got, ...errors.splice(0)].join(' | ').slice(0, 600);
  };
  const check = async (label) => {
    // The buttons come back on the frame after a window closes, and the tap may land between two.
    for (let i = 0; i < 5 && await page.evaluate(() => window.__buttons.wayOut()); i++) await step(1);
    const bad = await wrong();
    if (bad) { trouble.push(label); ok(false, `after ${label}: ${bad}`); }
    await look();
  };

  /** Tap a button of the page by selector (the first that shows). */
  const tap = async (selector, frames = 3) => {
    await later();
    const el = await page.waitForSelector(`${selector} >> visible=true`, { timeout: 15000 });
    await look();
    const key = await el.evaluate(e => window.__buttons.keyOf(e));
    seen.add(key);
    // Long: some buttons (every build at once) keep the game busy for a while.
    await el.tap({ timeout: 30000 });
    pressed.add(key);
    await step(frames);
    await check(key);
  };

  /** Where a drawn button is, once it has been drawn. */
  const spot = (match) => page.evaluate((match) => {
    const { C } = window.__m;
    const s = window.__s();
    const win = window.__buttons.openWindow(s);
    const list = win ? s.ui[win[1]] : s.ui.queueHit || [];
    const h = list.filter(h => Object.entries(match).every(([k, v]) => h[k] === v)).pop();
    if (!h) return null;
    const r = document.getElementById('cv').getBoundingClientRect();
    return {
      x: r.left + (h.x + h.w / 2) * r.width / C.W, y: r.top + (h.y + h.h / 2) * r.height / C.H,
      key: window.__buttons.canvasKey(win ? win[0].replace('Open', '') : 'play', h),
    };
  }, match);
  /** Tap a drawn button: of the open window, or else of the list being made. */
  const draw = async (match, frames = 3) => {
    await later();
    await look();
    const at = await spot(match);
    if (!at) throw new Error('no drawn button ' + JSON.stringify(match));
    seen.add(at.key);
    await page.touchscreen.tap(at.x, at.y);
    pressed.add(at.key);
    await step(frames);
    await check(at.key);
  };
  /** A drawn button that is not in a list: the pause window, the tour card, the small map. */
  const stage = async (key, rect, frames = 3) => {
    await later();
    await look();
    const at = await page.evaluate((src) => {
      const { C } = window.__m;
      const r = new Function('return (' + src + ')()')();
      const c = document.getElementById('cv').getBoundingClientRect();
      return { x: c.left + (r.x + r.w / 2) * c.width / C.W, y: c.top + (r.y + r.h / 2) * c.height / C.H };
    }, String(rect));
    seen.add(key);
    await page.touchscreen.tap(at.x, at.y);
    pressed.add(key);
    await step(frames);
    await check(key);
  };

  /** Which file presses a button written in index.html: 'menus', 'play' or 'tools'. */
  const written = (owner) => {
    const html = read('index.html');
    const boxes = { playChrome: 'play', cheatPanel: 'play', prefabsPanel: 'play', signPanel: 'play', debugPanel: 'tools', shrinePanel: 'tools' };
    // Buttons that do not go with the box they are in.
    const own = { btnPauseBackup: 'play', btnResetRoom: 'tools', btnLeaveShrine: 'tools', btnShrineHelp: 'tools' };
    const out = [];
    let box = '';
    for (const m of html.matchAll(/<div[^>]*\bid="(\w+)"|<button\b([^>]*)>/g)) {
      if (m[1]) { if (m[1] in boxes || /^(screen\w+|backupPanel)$/.test(m[1])) box = m[1]; continue; }
      const id = /\bid="(\w+)"/.exec(m[2])?.[1];
      if ((own[id] || boxes[box] || 'menus') === owner) out.push(id ? '#' + id : `a button with no id in ${box}: ${m[0]}`);
    }
    return out;
  };
  /** Every kind of drawn button the source can make. */
  const drawnKinds = () => {
    const kinds = new Set();
    for (const f of ['menus', 'portalMenu', 'folkMenu', 'bigMap', 'guideDraw']) {
      for (const m of read(`js/render/${f}.js`).matchAll(/kind: '(\w+)'/g)) kinds.add(m[1]);
    }
    kinds.add('queued');
    return [...kinds];
  };

  /** Whether a button seen in one file is another's to press. */
  const theirs = (owner, k) => {
    const named = (list) => list.some(x => k === x || k.startsWith(x + ' '));
    if (named(['menus', 'play', 'tools'].filter(o => o !== owner).flatMap(written))) return true;
    if (owner !== 'play' && (k.startsWith('canvas:') || /^#cheat/.test(k))) return true;
    if (owner !== 'menus' && k.startsWith('#worldGrid ')) return true;
    return owner !== 'tools' && /^#(debug|btnDebugMenu)/.test(k) && !(owner === 'play' && k === '#btnDebugMenu');
  };
  /** What should have been pressed and was not. `same` names those another file presses in the same way. */
  const missing = (owner, same = () => false) => {
    const out = [...seen].filter(k => !pressed.has(k) && !theirs(owner, k));
    for (const k of written(owner)) if (![...pressed].some(p => p === k || p.startsWith(k + ' '))) out.push(k);
    if (owner === 'play') {
      for (const kind of drawnKinds()) if (![...pressed].some(p => p.split(':')[2] === kind)) out.push('drawn: ' + kind);
    }
    return [...new Set(out)].filter(k => !(k in EXCUSED) && !same(k)).sort();
  };
  const report = (owner, same) => {
    const left = missing(owner, same);
    for (const k of left) ok(false, 'never pressed: ' + k);
    ok(!left.length, `every button was pressed (${pressed.size} different ones${Object.keys(EXCUSED).length ? ', ' + Object.keys(EXCUSED).length + ' excused' : ''})`);
    ok(!trouble.length, 'nothing complained and there was always a way out');
  };

  return { seen, pressed, later, look, wrong, check, tap, draw, stage, spot, missing, report };
}
