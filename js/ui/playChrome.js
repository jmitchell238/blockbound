/**
 * The DOM buttons over the play screen: sized and placed from chromeLayout in
 * stage units, so they grow with the picture and never sit on the pads.
 */
import { W, H } from '../core/constants.js';
import { CHROME, chromeLayout } from '../render/hudLayout.js';
import { actionFor, keyLabel } from '../input/keys.js';

const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true" stroke="#14221c" stroke-width="1.4" stroke-linejoin="round">${body}</svg>`;

/** Hand-drawn icons for the buttons made from code (the fixed ones are in index.html). */
export const ICONS = {
  sun: svg('<circle cx="12" cy="12" r="5" fill="#ffd24a"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4M4 4l3 3M17 17l3 3M20 4l-3 3M7 17l-3 3" stroke="#ffd24a" stroke-width="2.4" fill="none" stroke-linecap="round"/>'),
  moon: svg('<path d="M15 2a10 10 0 1 0 7 14 8.5 8.5 0 0 1-7-14z" fill="#e8eeff"/>'),
  heart: svg('<path d="M12 21C5 16 2 12.500 2 8.500A5 5 0 0 1 12 6a5 5 0 0 1 10 2.500C22 12.500 19 16 12 21z" fill="#ff5560"/>'),
  house: svg('<path d="M2 11L12 3l10 8v2H2z" fill="#e0603c"/><path d="M5 13h14v8H5z" fill="#d9a86a"/><path d="M10 15h4v6h-4z" fill="#6b4526"/>'),
};

/** Icon over a short word, with a corner for the key letter. */
export function faceButton(btn, icon, word) {
  btn.innerHTML = icon + '<span class="lbl"></span><kbd class="key"></kbd>';
  btn.querySelector('.lbl').textContent = word;
}

export function setWord(btn, word) {
  const lbl = btn && btn.querySelector('.lbl');
  if (lbl && lbl.textContent !== word) lbl.textContent = word;
}

/** Safe-area insets in screen pixels, read through a hidden element. */
function safeInsets() {
  let probe = document.getElementById('safeProbe');
  if (!probe) {
    probe = document.createElement('div');
    probe.id = 'safeProbe';
    document.body.appendChild(probe);
  }
  const s = getComputedStyle(probe);
  const px = (v) => parseFloat(v) || 0;
  return { left: px(s.paddingLeft), top: px(s.paddingTop), right: px(s.paddingRight), bottom: px(s.paddingBottom) };
}

export function placeChrome(canvas) {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return;
  const scale = rect.width / W;
  const safe = safeInsets();
  const past = (inset, margin) => Math.max(0, inset - margin) / scale;
  Object.assign(CHROME, {
    scale,
    left: past(safe.left, rect.left),
    top: past(safe.top, rect.top),
    right: past(safe.right, window.innerWidth - rect.right),
    bottom: past(safe.bottom, window.innerHeight - rect.bottom),
  });

  const cheats = [...document.querySelectorAll('#cheatsChrome .cheat-icon')];
  const L = chromeLayout(W, H, { cheats: cheats.length });
  const layer = document.getElementById('playChrome');
  if (layer) layer.style.setProperty('--btn', (L.size * scale).toFixed(1) + 'px');
  const put = (el, r) => {
    if (!el) return;
    el.style.left = (rect.left + r.x * scale).toFixed(1) + 'px';
    el.style.top = (rect.top + r.y * scale).toFixed(1) + 'px';
    el.style.width = (r.w * scale).toFixed(1) + 'px';
    el.style.height = (r.h * scale).toFixed(1) + 'px';
  };
  const byId = (id, r) => put(document.getElementById(id), r);
  byId('btnMenu', L.menu);
  byId('btnBag', L.bag);
  byId('btnCraft', L.craft);
  byId('btnCreative', L.blocks);
  byId('btnFly', L.fly);
  byId('btnTouchAct', L.act);
  byId('btnUndoLastBuild', L.undo);
  cheats.forEach((el, i) => put(el, L.cheats[i]));
}

/** Which key each button answers to. */
const BUTTON_ACTIONS = { btnBag: 'backpack', btnCraft: 'craft', btnCreative: 'creative', btnFly: 'fly' };

/** Found once: this runs every frame. */
const badges = new Map();

export function syncKeyBadges(bindings, touchActKind) {
  // Called every frame. The keys are replaced whole when changed, so the same
  // object with the same button on screen means there is nothing to write.
  if (bindings === shownKeys && touchActKind === shownKind
    && [...badges.values()].every((kbd) => kbd && kbd.isConnected)) return;
  shownKeys = bindings;
  shownKind = touchActKind;
  const set = (id, text) => {
    let kbd = badges.get(id);
    if (!kbd || !kbd.isConnected) badges.set(id, kbd = document.querySelector('#' + id + ' .key'));
    if (kbd && kbd.textContent !== text) kbd.textContent = text;
  };
  for (const [id, action] of Object.entries(BUTTON_ACTIONS)) set(id, keyLabel(bindings[action]));
  // Esc always works for the menu; if something else took P it still does.
  set('btnMenu', actionFor(bindings, 'escape') === 'pause' ? 'Esc' : keyLabel(bindings.pause));
  set('btnTouchAct', keyLabel(bindings[touchActKind === 'attack' ? 'attack' : 'use']));
}

let shownKeys = null;
let shownKind = null;
