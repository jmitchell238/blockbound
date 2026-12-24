/**
 * Playing with no connection: what sw-bb.js has saved on this device.
 * Both questions answer { version, complete, saved, total }, or null when there
 * is no worker to ask.
 */
function ask(message, limitMs) {
  const sw = navigator.serviceWorker;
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
