/**
 * The list of cheats: in Options each card turns a cheat on or off; on the play
 * screen (the Cheats button) switches flip and buttons do their thing.
 */
import { CHEATS, CHEAT_GROUPS, getCheat as cheatById } from '../content/cheats.js';
import { SPAWN_EGGS, SPAWN_EGG_IDS } from '../content/spawneggs.js';
import { getCheat, setCheat, getCheatsEnabled, getPins, togglePin } from '../save/save.js';
import { getSession, cheatSetDaytime, cheatHealFeed, TIME_PHASES, nearestTimePhase } from '../session/index.js';
import * as A from '../session/debugActions.js';
import { toast } from './toast.js';
import { faceButton, ICONS } from './playChrome.js';

const WEATHER_WORDS = { rain: 'Rain', snow: 'Snow', clear: 'Clear' };

export const el = (tag, className, text) => {
  const node = document.createElement(tag);
  node.className = className || '';
  if (text != null) node.textContent = text;
  return node;
};

function card(cheat, state, on, press) {
  const btn = el('button', 'cheat-item' + (on ? ' on' : ''));
  btn.type = 'button';
  btn.dataset.cheat = cheat.id;
  const icon = el('span', 'cheat-pic', cheat.icon);
  icon.setAttribute('aria-hidden', 'true');
  const words = el('span', 'cheat-words');
  words.append(el('span', 'cheat-name', cheat.name), el('span', 'cheat-line', cheat.blurb));
  btn.append(icon, words);
  if (state) btn.append(el('span', 'cheat-state', state));
  btn.addEventListener('click', press);
  return btn;
}

function groups(box, cheats, make) {
  for (const group of CHEAT_GROUPS) {
    const list = cheats.filter(c => c.group === group);
    if (!list.length) continue;
    const grid = el('div', 'cheat-grid');
    grid.append(...list.map(make));
    box.append(el('h3', 'cheat-group', group), grid);
  }
}

/** Options > Cheats: every card is that cheat's own on/off switch. */
export function renderCheatSettings(box, changed) {
  box.replaceChildren();
  const master = getCheatsEnabled();
  groups(box, CHEATS, (cheat) => {
    const on = getCheat(cheat.id);
    const btn = card(cheat, on ? 'On' : 'Off', on && master, () => {
      setCheat(cheat.id);
      renderCheatSettings(box, changed);
      box.querySelector(`[data-cheat="${cheat.id}"]`)?.focus();
      changed();
    });
    btn.disabled = !master;
    return btn;
  });
}

/** { close(), build(), sync() }, from main.js */
let host = null;
let page = null;
export function setCheatHost(next) {
  host = next;
}

const panel = () => document.getElementById('cheatPanel');
export const cheatPanelOpen = () => !!panel() && !panel().classList.contains('hidden');

export function closeCheatPanel() {
  panel()?.classList.add('hidden');
  page = null;
}

export function openCheatPanel() {
  page = null;
  panel().classList.remove('hidden');
  say('');
  draw();
  panel().querySelector('button.cheat-item')?.focus({ preventScroll: true });
}

function say(text) {
  document.getElementById('cheatSay').textContent = text || '';
}

/** Say it on the panel, and on the screen for when the panel goes. */
function tell(text) {
  const s = getSession();
  if (s && text) toast(s.ui, text);
  say(text);
}

function leave(run) {
  host.close();
  const s = getSession();
  if (s) run(s);
  host.sync();
}

/** What each button does. */
export function runCheat(id) {
  const s = getSession();
  if (!s || s.shrine) return;
  if (id === 'heal') { cheatHealFeed(); say(s.ui.toast); }
  else if (id === 'daytime') { const p = cheatSetDaytime(); if (p) say('It is ' + p.name.toLowerCase()); }
  else if (id === 'weather') {
    const kind = A.nextWeather(s);
    tell(kind ? 'Weather: ' + WEATHER_WORDS[kind] : 'Weather: as usual');
  } else if (id === 'give') leave(A.openItems);
  else if (id === 'build') { host.close(); host.build(); }
  else if (id === 'recipes') tell(A.unlockAllRecipes(s));
  else if (id === 'clearbad') tell(A.clearBadGuys(s));
  else if (id === 'showmap') tell(A.showAllMap(s));
  else if (id === 'gohome') leave((now) => toast(now.ui, A.goHome(now)));
  else if (id === 'hatch' || id === 'goplace') { page = id; say(''); }
  host.sync();
  if (cheatPanelOpen()) draw();
}

function stateOf(cheat, s) {
  if (cheat.kind === 'switch') return getCheat(cheat.id) ? 'On' : 'Off';
  if (cheat.id === 'daytime') return TIME_PHASES[nearestTimePhase(s.timeOfDay)].name;
  if (cheat.id === 'weather') return s.weatherSet ? WEATHER_WORDS[s.weatherSet.kind] : 'Usual';
  return '';
}

function draw() {
  const box = document.getElementById('cheatList');
  const s = getSession();
  if (!box || !s) return;
  const focused = document.activeElement?.dataset?.cheat;
  const top = box.scrollTop;
  box.replaceChildren();
  document.getElementById('cheatTitle').textContent = page ? cheatById(page).name : 'Cheats';
  document.getElementById('btnCheatPanelBack').textContent = page ? '← Back' : '✕ Close';
  if (page === 'hatch') {
    const grid = el('div', 'cheat-grid');
    for (const id of SPAWN_EGG_IDS) {
      const egg = SPAWN_EGGS[id];
      grid.append(card({ id, name: egg.called, icon: '🥚', blurb: egg.info.replace('Tap water to hatch it', 'Needs water close by') }, '', false,
        () => { tell(A.hatchNear(s, id).msg); }));
    }
    box.append(grid);
  } else if (page === 'goplace') {
    const grid = el('div', 'cheat-grid');
    for (const place of A.places(s)) {
      const icon = place.portal ? '🌀' : place.id === 'home' ? '🛏️' : place.id === 'start' ? '🚩' : '🏘️';
      grid.append(card({ id: place.id, name: place.name, icon, blurb: 'Tap to go there' }, '', false,
        () => leave((now) => toast(now.ui, A.goPlace(now, place)))));
    }
    box.append(grid);
  } else {
    const pins = getPins();
    // A button turned off in Options is not offered; switches are all here to flip.
    groups(box, CHEATS.filter(c => c.kind === 'switch' || getCheat(c.id)), (cheat) => {
      const isSwitch = cheat.kind === 'switch';
      const lit = isSwitch ? getCheat(cheat.id) : cheat.id === 'weather' && !!s.weatherSet;
      const btn = card(cheat, stateOf(cheat, s), lit, () => {
        if (!isSwitch) return runCheat(cheat.id);
        const on = setCheat(cheat.id);
        A.applyCheats(s, s.ui.creative);
        say(cheat.name + (on ? ' is on' : ' is off'));
        host.sync();
        draw();
      });
      if (isSwitch) { btn.setAttribute('aria-pressed', String(lit)); return btn; }
      const wrap = el('div', 'cheat-pair');
      const pinned = pins.includes(cheat.id);
      const pin = el('button', 'cheat-pin' + (pinned ? ' on' : ''), '📌');
      pin.type = 'button';
      pin.dataset.pin = cheat.id;
      pin.title = pinned ? 'Take off the play screen' : 'Keep on the play screen';
      pin.setAttribute('aria-label', pin.title + ': ' + cheat.name);
      pin.setAttribute('aria-pressed', String(pinned));
      pin.addEventListener('click', () => {
        const ok = togglePin(cheat.id);
        say(!ok ? 'Three buttons can stay out. Unpin one first'
          : pinned ? cheat.name + ' is off the play screen' : cheat.name + ' stays on the play screen');
        host.sync();
        draw();
      });
      wrap.append(btn, pin);
      return wrap;
    });
  }
  box.scrollTop = top;
  if (focused) box.querySelector(`[data-cheat="${focused}"]`)?.focus({ preventScroll: true });
}

/** The ← button: back to the list, or shut. */
export function cheatPanelBack() {
  if (!page) return host.close();
  page = null;
  say('');
  draw();
}

const PIN_ICONS = { daytime: ICONS.midday, heal: ICONS.heart, build: ICONS.house };
export const glyph = (ch) => `<i class="pic pic-glyph" aria-hidden="true">${ch}</i>`;

/** A play-screen button for a pinned cheat. */
export function pinButton(id, press) {
  const cheat = cheatById(id);
  const btn = el('button', 'icon-btn play-chrome chrome-btn cheat-icon');
  btn.type = 'button';
  btn.id = 'cheatBtn' + id;
  btn.title = cheat.name;
  btn.addEventListener('mousedown', e => e.preventDefault());
  // The clock doubles as the readout, so a child can see that tapping moves on.
  const face = () => {
    const s = getSession();
    if (id === 'daytime' && s) {
      const now = TIME_PHASES[nearestTimePhase(s.timeOfDay)];
      faceButton(btn, ICONS[now.id], now.name);
      btn.title = now.name;
    } else faceButton(btn, PIN_ICONS[id] || glyph(cheat.icon), cheat.word);
  };
  face();
  btn.addEventListener('click', () => { press(id); face(); });
  return btn;
}
