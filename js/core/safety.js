/**
 * What happens when part of the game breaks: the player is never locked in and
 * never loses the world. Nothing here is sent anywhere. No DOM.
 */
const LIMIT = 3;
const SPAN = 10000;
/** Frames an open window may go without a ✕ before it counts as broken. */
const STUCK_FRAMES = 30;

const seen = new Map();

/** Log a caught failure. False once the same thing has failed too often to say again. */
export function caught(what, err) {
  const now = performance.now();
  let at = seen.get(what);
  if (!at || now - at.from > SPAN) seen.set(what, at = { from: now, n: 0 });
  if (++at.n > LIMIT) return false;
  try { console.error('[blockbound] ' + what, err); } catch (_) {}
  return true;
}

/** For tests: start counting afresh. */
export function forgetFailures() {
  seen.clear();
}

/** Run `fn`; a failure is logged and the caller carries on. */
export function safely(what, fn) {
  try { fn(); } catch (err) { caught(what, err); }
}

/** `list.map(fn)` without its falsy results, leaving out any entry that throws. */
export function mapSafe(list, what, fn) {
  const out = [];
  for (const item of list) {
    try {
      const got = fn(item);
      if (got) out.push(got);
    } catch (err) { caught(what, err); }
  }
  return out;
}

/** The windows drawn on the game: the flag that opens each, and its tap list. */
export const WINDOWS = [
  { flag: 'chestOpen', name: 'chest', hits: 'chestHit', off: null },
  { flag: 'portalOpen', name: 'portal', hits: 'portalHit', off: null },
  { flag: 'folkOpen', name: 'talk', hits: 'folkHit', off: null },
  { flag: 'bagOpen', name: 'backpack', hits: 'bagHit', off: false },
  { flag: 'creativeOpen', name: 'creative', hits: 'creativeHit', off: false },
  { flag: 'craftOpen', name: 'craft', hits: 'craftHit', off: false },
  { flag: 'awardsOpen', name: 'awards', hits: 'awardsHit', off: false },
  { flag: 'mapOpen', name: 'map', hits: 'mapHit', off: null },
];

let closer = null;
/** The game's own way of closing a window, given (ui, window). */
export function setWindowCloser(fn) {
  closer = fn;
}

/** Shut every window by its flag alone. Nothing carried ever leaves its slot. */
function clearWindows(ui) {
  for (const w of WINDOWS) {
    try { ui[w.flag] = w.off; void ui[w.flag]; } catch (_) {
      try { delete ui[w.flag]; ui[w.flag] = w.off; } catch (e) { caught('closing the ' + w.name + ' window', e); }
    }
  }
  for (const k of ['invPick', 'invDrag', 'hoverTip', 'travel']) {
    try { ui[k] = null; } catch (_) {}
  }
}

/** Close the window that just threw (all of them if it is not known), and say so. */
export function windowFailed(ui, flag, err) {
  const w = WINDOWS.find(w => w.flag === flag);
  const say = caught((w ? w.name : 'unknown') + ' window', err);
  try {
    if (!w || !closer) clearWindows(ui);
    else {
      closer(ui, w);
      void ui[w.flag];
    }
  } catch (e) {
    caught('closing a window', e);
    clearWindows(ui);
  }
  if (say) {
    ui.toast = 'That window had a problem, so we closed it';
    ui.toastT = 4;
  }
}

/** The flag of the window that is open, or null. */
export function openWindow(ui) {
  for (const w of WINDOWS) {
    try { if (ui[w.flag]) return w.flag; } catch (_) { return w.flag; }
  }
  return null;
}

/** A flag that cannot even be read would break everything that asks. */
export function checkFlags(ui) {
  for (const w of WINDOWS) {
    try { void ui[w.flag]; } catch (err) { windowFailed(ui, w.flag, err); }
  }
}

const blank = new Map();
/** After a frame is drawn: close a window that has long shown no way out. */
export function checkStuck(ui) {
  for (const w of WINDOWS) {
    let shut = false;
    try {
      shut = !!ui[w.flag] && !(ui.drawn && ui.drawn[w.flag]);
    } catch (_) { shut = true; }
    const n = shut ? (blank.get(w.flag) || 0) + 1 : 0;
    blank.set(w.flag, n > STUCK_FRAMES ? 0 : n);
    if (n > STUCK_FRAMES) windowFailed(ui, w.flag, new Error('drew no way out'));
  }
}
