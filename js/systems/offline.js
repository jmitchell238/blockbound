/**
 * Playing with no connection: what sw-bb.js has saved on this device.
 * Both questions answer { version, complete, saved, total }, or null when there
 * is no worker to ask.
 */
import { GAME_VERSION } from '../core/constants.js';

function ask(message, limitMs) {
  const sw = typeof navigator !== 'undefined' && navigator.serviceWorker;
  if (!sw) return Promise.resolve(null);
  return sw.getRegistration().then(reg => new Promise(resolve => {
    if (!reg || !reg.active) { resolve(null); return; }
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), limitMs);
    channel.port1.onmessage = (e) => { clearTimeout(timer); resolve(e.data); };
    reg.active.postMessage(message, [channel.port2]);
  })).catch(() => null);
}

export const offlineStatus = () => ask({ type: 'BB_STATUS' }, 10000);

/** Fetch whatever is not saved yet. */
export const saveForOffline = () => ask({ type: 'BB_SAVE' }, 180000);

/** Ask the browser not to clear the game and its worlds when space runs short. */
export function keepStorage() {
  try {
    navigator.storage?.persist?.()?.catch(() => {});
  } catch (_) {}
}

/** A save that has said nothing for this long has been stopped by the browser. */
const QUIET_MS = 40000;
/** The last word from a worker saving this release: { done, total, ended, ok, at }. */
let news = null;
const listeners = new Set();
export const onSaveNews = (f) => { listeners.add(f); };

if (typeof navigator !== 'undefined') {
  navigator.serviceWorker?.addEventListener('message', (e) => {
    const d = e.data;
    // A newer release saving itself says nothing about this one.
    if (!d || d.type !== 'BB_PROGRESS' || d.version !== GAME_VERSION) return;
    news = { done: d.done, total: d.total, ended: !!d.ended, ok: !!d.ok, at: Date.now() };
    for (const f of listeners) f(news);
  });
}

export const forgetSaveNews = () => { news = null; };

export const saveNews = (now = Date.now()) => (news && (news.ended || now - news.at < QUIET_MS) ? news : null);

/**
 * Which of the panel's states is true.
 *  cannot: this browser has no way to save the game
 *  ready: every file of this release is saved (`status`, from the worker, says so)
 *  other: a whole game is saved, but not the release this page is running
 *  saving, checking, nonet, failed, idle (not saved yet)
 */
export function offlineState({ able, online, status, busy, failed, asked }) {
  if (!able) return 'cannot';
  if (status && status.complete === true && status.version === GAME_VERSION) return 'ready';
  if (busy) return 'saving';
  if (status && status.complete === true) return 'other';
  if (!asked) return 'checking';
  if (!online) return 'nonet';
  return failed ? 'failed' : 'idle';
}

/** Whole percent saved. 100 is only ever said by 'ready'. */
export const percent = (done, total) => (total > 0 ? Math.max(0, Math.min(99, Math.floor(done / total * 100))) : 0);
