/**
 * The only file that touches a world's storage key. A world may be stored plain
 * or squeezed (see squeeze.js); everyone else deals in plain text.
 *
 * Errors from storage are passed on: each caller knows what a failure means.
 */
import { worldDataKey } from '../core/constants.js';
import { squeeze, unsqueeze, isSqueezed } from './squeeze.js';

/** The stored text exactly as it is, or null. */
export const readRawWorld = (id) => localStorage.getItem(worldDataKey(id));

/** The plain save text, or null. Throws if squeezed text is damaged. */
export function readWorldText(id) {
  const raw = readRawWorld(id);
  return isSqueezed(raw) ? unsqueeze(raw) : raw;
}

/** Squeezed, but only when that is proved to give the same text back. */
function squeezedOrPlain(text) {
  try {
    const small = squeeze(text);
    if (unsqueeze(small) === text) return small;
  } catch (e) {
    console.warn('[blockbound] world kept unsqueezed', e);
  }
  return text;
}

/**
 * How often each world has been written or removed since the page opened. A
 * background save asked before the latest one is stale and must be dropped.
 */
const changes = new Map();
export const worldChanges = (id) => changes.get(id) || 0;
// Counted before storage is touched: a write that failed makes older text stale too.
const changed = (id) => changes.set(id, worldChanges(id) + 1);

/** Throws when storage is full, leaving what was there. */
export function writeWorldText(id, text, { squeezed = false } = {}) {
  const stored = squeezed ? squeezedOrPlain(text) : text;
  changed(id);
  localStorage.setItem(worldDataKey(id), stored);
}

/** Text already squeezed, and proved to come back, by the background worker. */
export function writeSqueezedWorld(id, stored) {
  changed(id);
  localStorage.setItem(worldDataKey(id), stored);
}

export function removeWorldText(id) {
  changed(id);
  localStorage.removeItem(worldDataKey(id));
}

/**
 * Keep a copy of unreadable text beside the world, never over an earlier one.
 * @returns {boolean} whether this very text is now kept
 */
export function setAsideWorld(id, raw) {
  for (const more of ['', '2', '3']) {
    const key = worldDataKey(id) + '.corrupt' + more;
    if (!localStorage.getItem(key)) localStorage.setItem(key, raw);
    if (localStorage.getItem(key) === raw) return true;
  }
  return false;
}
