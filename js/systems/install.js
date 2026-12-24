/**
 * Putting the game on the home screen: which steps fit the device in hand, and
 * the browser's own install button where it offers one.
 */

/** What device and browser this is. An iPad says it is a Mac, but a Mac has no touch screen. */
export function deviceKind(ua, touchPoints = 0) {
  const apple = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  if (apple) {
    // Other browsers on an iPad carry Safari's name too.
    const safari = /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//.test(ua);
    return safari ? (/iPhone|iPod/.test(ua) ? 'iphone' : 'ipad') : 'apple-other';
  }
  if (/Android/.test(ua)) return /Chrome\//.test(ua) && !/SamsungBrowser|OPR\/|EdgA\//.test(ua) ? 'android' : 'other';
  if (/Edg\/|Chrome\//.test(ua) && !/OPR\//.test(ua)) return 'desktop';
  if (/Macintosh/.test(ua) && /Version\/.*Safari\//.test(ua)) return 'mac-safari';
  return 'other';
}

const IPAD_STEPS = [
  'Tap the Share button (the box with the arrow) in Safari.',
  'Tap Add to Home Screen. You may need to scroll down to find it.',
  'Tap Add.',
];

/** The steps for a device, one line each. */
export const HOME_STEPS = {
  ipad: IPAD_STEPS,
  iphone: IPAD_STEPS,
  'apple-other': ['Open this page in Safari, tap the Share button, then Add to Home Screen.'],
  android: ['Tap the menu (three dots) in Chrome, then Add to Home screen or Install app.'],
  desktop: ['Click the install icon in the address bar, or pick Install from the browser menu.'],
  'mac-safari': ['In Safari, open the File menu and pick Add to Dock.'],
  other: ['Look in your browser\u2019s menu for Install or Add to Home Screen.'],
};

/** What to say under the steps. */
export function afterSteps(kind) {
  const lines = ['Open it once from the new icon with the internet on, before you go offline.'];
  if (kind === 'ipad' || kind === 'iphone' || kind === 'apple-other') {
    const it = kind === 'iphone' ? 'an iPhone' : 'an iPad';
    lines.push(`On ${it}, the new icon may keep its worlds apart from the browser\u2019s. Back up first: in the world list, tap Back up all worlds. Then use Bring in a world from the new icon.`);
  }
  return lines;
}

/** Already opened from its own icon. */
export function standalone(win = window) {
  return win.navigator.standalone === true
    || ['standalone', 'minimal-ui'].some(mode => !!win.matchMedia?.(`(display-mode: ${mode})`).matches);
}

// The browser offers once, often before anyone looks, so the offer is kept.
let offer = null;
let installed = false;
const listeners = new Set();
const changed = () => { for (const f of listeners) f(); };

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; changed(); });
  window.addEventListener('appinstalled', () => { offer = null; installed = true; changed(); });
}

export const canInstall = () => !!offer;
export const justInstalled = () => installed;
export const onInstallChange = (f) => { listeners.add(f); };

/** Show the browser's own install question. */
export function install() {
  const o = offer;
  if (!o) return;
  offer = null;
  try { Promise.resolve(o.prompt()).catch(() => {}); } catch (_) {}
  changed();
}
