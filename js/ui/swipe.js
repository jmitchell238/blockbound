/**
 * Finger scrolling for every list drawn on the canvas. Whoever draws a list
 * reports it each frame; the pointer code asks here first. Positions are in
 * rows: between rows while moving, a whole row once at rest. Pure.
 */

/** A finger that moves less than this is still tapping. */
export const SLOP = 10;
/** Held still this long, a press on a thing picks it up to carry it any way. */
export const CARRY_HOLD_MS = 300;
/** Glide: how fast it slows, and the speed at which it settles on a row. */
const DRAG = 4;
const REST = 2.5;
const SETTLE = 14;
const MAX_V = 40;
/** A finger that stopped this long before lifting throws nothing. */
const STALE_MS = 90;

const clamp = (v, max) => Math.max(0, Math.min(max, v));

const state = (ui) => ui.swipe || (ui.swipe = { list: null, press: null, move: null });

/**
 * The list on screen. { key, area, step, max, live(), get(), set(rows) }
 * A new key (another tab, other search words) ends any motion.
 */
export function swipeList(ui, list) {
  const s = state(ui);
  if (s.list && s.list.key !== list.key) stopSwipe(ui);
  s.list = list;
}

/** Ends any press or glide, leaving the list on a whole row. */
export function stopSwipe(ui) {
  const s = state(ui);
  if (s.list && (s.move || (s.press && s.press.scrolling))) s.list.set(clamp(Math.round(s.list.get()), s.list.max));
  s.press = null;
  s.move = null;
}

const moving = (s) => !!s.move;

/**
 * A press. 'stop' means it only stopped a glide and must do nothing else;
 * 'list' that it may turn into a scroll.
 */
export function swipeDown(ui, x, y, { id = 0, now = 0, mouse = true } = {}) {
  const s = state(ui);
  const l = s.list;
  // A second finger changes nothing while one is scrolling.
  if (s.press && s.press.scrolling && s.press.id !== id) return 'other';
  s.press = null;
  if (!l || !l.live()) return null;
  const a = l.area;
  if (x < a.x || x > a.x + a.w || y < a.y || y > a.y + a.h) return null;
  const stopped = moving(s);
  if (stopped) {
    s.move = null;
    l.set(clamp(Math.round(l.get()), l.max));
  }
  // Kept even when there is nothing to scroll, so a drag is still not a tap.
  s.press = { id, x, y, from: l.get(), t0: now, mouse, scrolling: stopped, stop: stopped, trail: [[now, y]] };
  return stopped ? 'stop' : 'list';
}

/**
 * A move. 'scroll' while the list follows the pointer, 'wait' while it cannot
 * be told yet, else null: carrying, or not ours. `carry` says the press is on
 * something that can be carried off.
 */
export function swipeMove(ui, x, y, { id = 0, now = 0, carry = false } = {}) {
  const s = state(ui);
  const p = s.press;
  const l = s.list;
  if (!p || !l) return null;
  if (p.id !== id) return p.scrolling ? 'scroll' : null;
  if (!p.scrolling) {
    const dx = x - p.x;
    const dy = y - p.y;
    if (Math.hypot(dx, dy) < SLOP) return 'wait';
    // Mostly sideways, or after a short hold, is carrying.
    // With nothing to scroll, any drag can carry.
    if (carry && (l.max <= 0 || Math.abs(dx) > Math.abs(dy) || now - p.t0 >= CARRY_HOLD_MS)) {
      s.press = null;
      return null;
    }
    p.scrolling = true;
    // From here, so the list does not jump by the slop.
    p.y = y;
  }
  p.trail.push([now, y]);
  while (p.trail.length > 2 && now - p.trail[0][0] > 120) p.trail.shift();
  const want = p.from + (p.y - y) / l.step;
  const to = clamp(want, l.max);
  // Past an end, turning back moves the list at once.
  if (to !== want) p.y -= (to - want) * l.step;
  l.set(to);
  return 'scroll';
}

/** True when the press was a scroll or a stop, so it must not count as a tap. */
export function swipeUp(ui, { id = 0, now = 0 } = {}) {
  const s = state(ui);
  const p = s.press;
  const l = s.list;
  if (!p || p.id !== id) return !!(p && p.scrolling);
  s.press = null;
  if (!p.scrolling || !l) return false;
  const [t0, y0] = p.trail[0];
  const [t1, y1] = p.trail[p.trail.length - 1];
  const thrown = !p.mouse && t1 > t0 && now - t1 < STALE_MS;
  const v = thrown ? Math.max(-MAX_V, Math.min(MAX_V, (y0 - y1) / l.step / ((t1 - t0) / 1000))) : 0;
  s.move = { v, to: null, dir: Math.sign(v) };
  return true;
}

/** The buttons, the wheel and jumps: whole rows, at once. */
export function swipeStep(ui, get, set, dir) {
  stopSwipe(ui);
  set(Math.max(0, Math.round(get()) + dir));
}

/** Glides on and settles. */
export function swipeTick(ui, dt) {
  const s = state(ui);
  const m = s.move;
  const l = s.list;
  if (!m || !l) return;
  if (!l.live()) {
    stopSwipe(ui);
    return;
  }
  let at = l.get();
  if (m.to == null) {
    if (Math.abs(m.v) > REST) {
      at += m.v * dt;
      m.v *= Math.exp(-DRAG * dt);
      if (at <= 0 || at >= l.max) m.v = 0;
      l.set(clamp(at, l.max));
      return;
    }
    // On to the next whole row the way it was going, or the nearest.
    const to = m.dir > 0 ? Math.ceil(at - 0.05) : m.dir < 0 ? Math.floor(at + 0.05) : Math.round(at);
    m.to = clamp(to, l.max);
  }
  at += (m.to - at) * Math.min(1, dt * SETTLE);
  if (Math.abs(m.to - at) < 0.01) {
    at = m.to;
    s.move = null;
  }
  l.set(at);
}

/** The part of `r` inside the list's window, or null. A cut-off tile takes taps only where it shows. */
export function clipRect(r, area) {
  const y = Math.max(r.y, area.y);
  const h = Math.min(r.y + r.h, area.y + area.h) - y;
  return h > 2 ? { ...r, y, h } : null;
}
