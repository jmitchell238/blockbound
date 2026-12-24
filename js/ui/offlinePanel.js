/**
 * Play Offline: what is really saved on this device, the Download button, and
 * how to put the game on the home screen. Nothing here touches worlds.
 */
import {
  offlineStatus, saveForOffline, keepStorage, offlineState, percent, saveNews, onSaveNews, forgetSaveNews,
} from '../systems/offline.js';
import {
  deviceKind, HOME_STEPS, afterSteps, standalone, canInstall, justInstalled, onInstallChange, install,
} from '../systems/install.js';

const WORDS = {
  checking: ['Looking at what is saved\u2026', ''],
  idle: ['Not saved yet.', 'Download the game so it can open with no internet.'],
  saving: ['Saving the game\u2026', 'Stay on this page until it is done.'],
  ready: ['\u2714 Ready to play offline', 'The whole game is saved on this device.'],
  other: ['\u2714 The game is saved.', 'But this page is still showing another version of it. Tap to open the saved one.'],
  failed: ['Could not finish. Check the internet and try again.', ''],
  nonet: ['No internet right now.', 'Connect to the internet, then tap Download.'],
  cannot: ['This browser cannot save the game for offline play.', 'A private window cannot. Try a normal window in Safari, Chrome or Edge.'],
};
/** What register() throws where workers are switched off, as against a failed fetch. */
const BARRED = ['SecurityError', 'InvalidStateError', 'NotSupportedError'];
const LOOK_MS = 1000;

/** @param {{ register: () => Promise<ServiceWorkerRegistration> }} o */
export function makeOfflinePanel({ register }) {
  const $ = (id) => document.getElementById(id);
  const secure = () => location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  let able = !!(navigator.serviceWorker && window.caches && secure());
  let isOpen = false;
  let back = () => {};
  let timer = 0;
  let turn = 0;
  let status = null;
  let asked = false;
  let reg = null;
  let kept = false;
  /** His press is being worked on. */
  let pressed = false;
  let failed = false;
  /** The button opens the saved release instead of saving one. */
  let opens = false;
  /** The bar never goes back while one save runs. */
  let shown = 0;

  const set = (id, text) => { const e = $(id); if (e.textContent !== text) e.textContent = text; };
  const show = (id, on) => $(id).classList.toggle('hidden', !on);

  async function look() {
    const mine = ++turn;
    let r = null;
    let s = null;
    try {
      r = able ? await navigator.serviceWorker.getRegistration() : null;
      s = r && r.active ? await offlineStatus() : null;
      kept = !!(await navigator.storage?.persisted?.());
    } catch (_) {}
    if (mine !== turn) return;
    reg = r;
    status = s;
    asked = true;
    render();
  }

  function render() {
    if (!isOpen) return;
    const told = saveNews();
    const first = !!(reg && !reg.active && (reg.installing || reg.waiting));
    const busy = pressed || first || !!(told && !told.ended);
    const state = offlineState({
      able, online: navigator.onLine !== false, status, busy, failed: failed || !!(told && told.ended && !told.ok), asked,
    });
    const [says, more] = WORDS[state];
    set('offlineSays', says);
    $('offlineSays').classList.toggle('good', state === 'ready' || state === 'other');
    $('offlineSays').classList.toggle('bad', state === 'failed' || state === 'nonet' || state === 'cannot');
    set('offlineMore', state === 'ready' && !kept ? more + ' The browser may still clear it if space runs short.' : more);

    shown = state === 'saving' ? Math.max(shown, told ? percent(told.done, told.total) : 0) : 0;
    show('offlineBar', state === 'saving');
    $('offlineBar').firstElementChild.style.width = shown + '%';
    $('offlineBar').setAttribute('aria-valuenow', shown);
    if (state === 'saving') set('offlineSays', `Saving the game\u2026 ${shown}%`);

    const update = reg && reg.active && state !== 'cannot'
      ? (reg.waiting ? 'A new version is waiting. It goes in when you go back to the title screen.'
        : reg.installing ? 'A new version is downloading.' : '')
      : '';
    set('offlineUpdate', update);
    show('offlineUpdate', !!update);

    opens = state === 'other';
    const button = state === 'other' ? 'Open it' : state === 'failed' ? 'Try again' : state === 'idle' || state === 'nonet' ? 'Download' : '';
    if (button) set('btnOfflineGet', button);
    show('btnOfflineGet', !!button);
    renderHome(state);
  }

  function renderHome(state) {
    show('offlineHome', state !== 'cannot');
    const done = standalone() || justInstalled();
    const kind = deviceKind(navigator.userAgent, navigator.maxTouchPoints);
    const offered = !done && canInstall();
    set('offlineHomeTitle', done ? '\u2714 Installed' : 'Put it on your home screen');
    show('btnInstall', offered);
    show('offlineShare', !done && !offered && (kind === 'ipad' || kind === 'iphone' || kind === 'apple-other'));
    const steps = done || offered ? [] : HOME_STEPS[kind];
    const after = !done ? afterSteps(kind)
      : justInstalled() && !standalone() ? ['Open it from its new icon.', ...afterSteps(kind).slice(0, 1)] : [];
    const list = $('offlineSteps');
    const key = steps.join('|');
    if (list.dataset.key !== key) {
      list.dataset.key = key;
      list.replaceChildren(...steps.map(t => Object.assign(document.createElement('li'), { textContent: t })));
      list.classList.toggle('one', steps.length === 1);
    }
    set('offlineAfter', after.join(' '));
  }

  async function get() {
    if (pressed) return;
    // The worker in charge serves the release it saved.
    if (opens) { location.reload(); return; }
    keepStorage();
    failed = false;
    forgetSaveNews();
    if (navigator.onLine === false) { render(); return; }
    pressed = true;
    render();
    try {
      let r = await navigator.serviceWorker.getRegistration();
      if (!r || (!r.active && !r.installing && !r.waiting)) r = await register();
      if (!r) throw new Error('no worker');
      reg = r;
      if (r.active) {
        const s = await saveForOffline();
        if (s) status = s;
        // No answer while files are still coming is not a failure.
        const told = saveNews();
        failed = !(s && s.complete) && !(told && !told.ended);
      }
      // Else the new worker is saving, and says how it goes.
    } catch (err) {
      console.warn('[sw] download failed', err);
      if (BARRED.includes(err && err.name)) able = false;
      else failed = true;
    }
    pressed = false;
    await look();
  }

  function close() {
    isOpen = false;
    turn++;
    clearInterval(timer);
  }

  $('btnOfflineBack').addEventListener('click', () => { close(); back(); });
  $('btnOfflineGet').addEventListener('click', get);
  $('btnInstall').addEventListener('click', install);
  onSaveNews((n) => {
    if (!isOpen) return;
    render();
    if (n.ended) look();
  });
  onInstallChange(render);
  window.addEventListener('online', render);
  window.addEventListener('offline', render);

  return {
    /** @param {() => void} goBack shows the menu he came from */
    open(goBack) {
      back = goBack;
      isOpen = true;
      asked = false;
      shown = 0;
      document.querySelector('#screenOffline .menu-body').scrollTop = 0;
      render();
      look();
      clearInterval(timer);
      // Workers change state with no one to hear it, so look again now and then.
      timer = setInterval(look, LOOK_MS);
    },
    close,
  };
}
