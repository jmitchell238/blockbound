/**
 * The DOM buttons over the play screen: sized and placed from chromeLayout in
 * stage units, so they grow with the picture and never sit on the pads.
 */
import { W, H } from '../core/constants.js';
import { CHROME, chromeLayout, shrineButtons } from '../render/hudLayout.js';
import { actionFor, keyLabel } from '../input/keys.js';

/** A picture from art/buttons.webp; css/style.css says where each one is. */
const pic = (name) => `<i class="pic pic-${name}" aria-hidden="true"></i>`;

/** Pictures for the buttons made from code (the fixed ones are in index.html). */
export const ICONS = {
  morning: pic('morning'), midday: pic('midday'), evening: pic('evening'), night: pic('night'),
  heart: pic('heal'), house: pic('build'),
};

/** Icon over a short word, with a corner for the key letter. */
export function faceButton(btn, icon, word) {
  btn.innerHTML = icon + '<span class="lbl"></span><kbd class="key"></kbd>';
  btn.querySelector('.lbl').textContent = word;
  btn.classList.toggle('long-word', word.length > 6);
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
  const shut = document.getElementById('cheatsChrome')?.classList.contains('shut');
  CHROME.row = shut ? 0 : cheats.length;
  CHROME.more = document.getElementById('btnExtras')?.classList.contains('hidden') === false;
  CHROME.undo = document.getElementById('btnUndoLastBuild')?.classList.contains('hidden') === false;
  // The menus pad themselves with these (css/style.css).
  for (const side of ['left', 'top', 'right', 'bottom']) {
    document.documentElement.style.setProperty('--safe-' + side, (CHROME[side] * scale).toFixed(1) + 'px');
  }
  // The version number keeps under the status bar and clear of the notch.
  const tag = document.getElementById('versionTag');
  if (tag) {
    tag.style.top = CHROME.top ? (CHROME.top * scale + 8).toFixed(1) + 'px' : '';
    tag.style.right = CHROME.right ? (CHROME.right * scale + 10).toFixed(1) + 'px' : '';
  }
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
  byId('btnExtras', L.more);
  byId('btnBag', L.bag);
  byId('btnCraft', L.craft);
  byId('btnCreative', L.blocks);
  byId('btnFly', L.fly);
  byId('btnTouchAct', L.act);
  byId('btnTurn', L.turn);
  byId('btnUndoLastBuild', L.undo);
  cheats.forEach((el, i) => put(el, L.cheats[i]));
  // A shrine's few buttons have their own places.
  const inside = shrineButtons(W, H);
  byId('btnResetRoom', inside.reset);
  byId('btnLeaveShrine', inside.leave);
  byId('btnShrineHelp', inside.help);
  if (layer?.classList.contains('in-shrine')) {
    byId('btnExtras', inside.more);
    byId('btnDebugMenu', inside.debug);
  }
}

/** Which key each button answers to. */
const BUTTON_ACTIONS = { btnBag: 'backpack', btnCraft: 'craft', btnCreative: 'creative', btnFly: 'fly', btnTurn: 'turn', btnShrineHelp: 'help' };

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
