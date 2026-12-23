/**
 * The Debug menu panel: tabs of options from content/debug.js. Fetched the
 * first time it is opened.
 */
import { DEBUG_TABS, DEBUG_OPTIONS } from '../content/debug.js';
import { W, H } from '../core/constants.js';
import { TILE } from '../core/constants.js';
import { wrapX } from '../world/index.js';
import { itemName } from '../content/items.js';
import { getSession } from '../session/index.js';
import { runDebug, debugValue, infoLines, allItems } from '../session/debugTools.js';
import { copiesOfWorld, makeCopy, restoreCopy, forgetAutoCopy } from '../session/worldCopies.js';
import { toast } from './toast.js';
import { el } from './cheatPanel.js';

let host = { sync() {} };
let tab = 'info';
let sub = null;
let giveCount = 1;
let search = '';
let wired = false;

const panel = () => document.getElementById('debugPanel');
const body = () => document.getElementById('debugBody');
export const debugMenuOpen = () => !!panel() && !panel().classList.contains('hidden');

function say(text) {
  document.getElementById('debugSay').textContent = text || '';
}

export function closeDebugMenu() {
  panel().classList.add('hidden');
  host.sync();
}

/** Where the mouse or finger last was over the game, for the info overlay. */
function watchPointer(e) {
  const s = getSession();
  if (!s || !s.dbg || e.target.id !== 'cv') return;
  const r = e.target.getBoundingClientRect();
  const ts = TILE * (s.cam.zoom || 1);
  s.dbg.point = {
    tx: wrapX(Math.floor(s.cam.x + ((e.clientX - r.left) / r.width * W - W / 2) / ts)),
    ty: Math.floor(s.cam.y + ((e.clientY - r.top) / r.height * H - H / 2) / ts),
  };
}

function wire() {
  wired = true;
  window.addEventListener('pointermove', watchPointer, true);
  window.addEventListener('pointerdown', watchPointer, true);
  // The header button is the way out: of the item list first, then of the menu.
  document.getElementById('btnDebugClose').addEventListener('click', () => {
    if (!sub) return closeDebugMenu();
    sub = null;
    draw();
  });
  const tabs = document.getElementById('debugTabs');
  for (const t of DEBUG_TABS) {
    const b = el('button', 'build-tab', t.label);
    b.type = 'button';
    b.dataset.tab = t.id;
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => show(t.id));
    tabs.appendChild(b);
  }
  tabs.addEventListener('wheel', (e) => { tabs.scrollLeft += e.deltaY + e.deltaX; e.preventDefault(); }, { passive: false });
  // Keys stay in the menu; Esc is left for main.js to close it.
  panel().addEventListener('keydown', (e) => { if (e.key !== 'Escape' && e.key !== 'F3') e.stopPropagation(); });
}

export function openDebugMenu(next) {
  host = next;
  if (!wired) wire();
  panel().classList.remove('hidden');
  say('');
  show(tab);
  document.querySelector('#debugTabs button.on')?.focus({ preventScroll: true });
}

function show(id) {
  if (id !== tab) sub = null;
  tab = id;
  for (const b of document.querySelectorAll('#debugTabs button')) {
    const on = b.dataset.tab === id;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', String(on));
    if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  body().scrollTop = 0;
  draw();
}

/** Run an option, then close or redraw as it asks. */
async function press(opt, value) {
  const s = getSession();
  if (!s) return;
  if (opt.id === 'items') { sub = 'items'; search = ''; body().scrollTop = 0; return draw(); }
  const r = await runDebug(s, opt.id, value);
  if (getSession() !== s) {
    // Into a shrine: the game swapped, and the menu must not hold the new one.
    if (opt.close && r.ok) closeDebugMenu();
    return;
  }
  if (opt.id === 'copyInfo') return copy(r.msg);
  say(r.msg);
  if (r.msg) toast(s.ui, r.msg);
  host.sync();
  if (r.ok && opt.close) closeDebugMenu();
  else if (debugMenuOpen()) draw();
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    say('Copied');
  } catch (_) {
    // No clipboard here: show it, ready to select.
    const box = el('textarea', 'debug-text');
    box.value = text;
    box.readOnly = true;
    body().prepend(box);
    box.select();
    say('Select the words above and copy them');
  }
}

function btn(label, press_, on) {
  const b = el('button', 'debug-btn' + (on ? ' on' : ''), label);
  b.type = 'button';
  b.addEventListener('click', press_);
  return b;
}

function control(opt, s) {
  const value = debugValue(s, opt.id);
  if (opt.type === 'button') {
    const b = btn(opt.label, () => press(opt));
    b.dataset.opt = opt.id;
    return b;
  }
  if (opt.type === 'toggle') {
    const b = btn(opt.label + ': ' + (value ? 'On' : 'Off'), () => press(opt, !debugValue(getSession(), opt.id)), value);
    b.dataset.opt = opt.id;
    b.setAttribute('aria-pressed', String(!!value));
    return b;
  }
  const row = el('div', 'debug-row');
  row.dataset.opt = opt.id;
  if (opt.type === 'choice') {
    row.append(el('span', 'debug-label', opt.label));
    const set = el('div', 'debug-choices');
    for (const [v, label] of opt.options) {
      const b = btn(label, () => press(opt, v), v === value);
      b.dataset.value = v;
      b.setAttribute('aria-pressed', String(v === value));
      set.append(b);
    }
    row.append(set);
  } else if (opt.type === 'slider') {
    const label = el('label', 'debug-label', opt.label + ': ' + value);
    const range = el('input', 'debug-range');
    Object.assign(range, { type: 'range', min: opt.min, max: opt.max, step: opt.step, value });
    range.setAttribute('aria-label', opt.label);
    range.addEventListener('input', () => { label.textContent = opt.label + ': ' + range.value; });
    range.addEventListener('change', () => press(opt, Number(range.value)));
    row.append(label, range);
  } else if (opt.type === 'goto') {
    const x = el('input', 'debug-num');
    const y = el('input', 'debug-num');
    Object.assign(x, { type: 'number', value: Math.floor(s.player.x), inputMode: 'numeric' });
    Object.assign(y, { type: 'number', value: Math.floor(s.player.y), inputMode: 'numeric' });
    x.setAttribute('aria-label', 'x');
    y.setAttribute('aria-label', 'y');
    row.append(el('span', 'debug-label', 'x'), x, el('span', 'debug-label', 'y'), y,
      btn('Go', () => press(opt, { x: x.value, y: y.value })));
  }
  return row;
}

/** Give any item: a count, a search box and every item. */
function itemsPage(box) {
  const head = el('div', 'debug-row');
  const counts = el('div', 'debug-choices');
  for (const n of [1, 16, 64, 99]) counts.append(btn('x' + n, () => { giveCount = n; draw(); }, n === giveCount));
  const find = el('input', 'debug-search');
  Object.assign(find, { type: 'search', placeholder: 'Find an item', value: search, autocomplete: 'off' });
  head.append(find, counts);
  const grid = el('div', 'debug-grid');
  const fill = () => {
    const q = search.trim().toLowerCase();
    grid.replaceChildren(...allItems().filter(id => !q || itemName(id).toLowerCase().includes(q)).map((id) => {
      const b = btn(itemName(id), () => press({ id: 'give' }, { id, n: giveCount }));
      b.dataset.item = id;
      return b;
    }));
  };
  find.addEventListener('input', () => { search = find.value; fill(); });
  fill();
  box.append(head, grid);
}

const when = (at) => new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const size = (n) => (n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB');

async function savesPage(box) {
  const s = getSession();
  const have = await copiesOfWorld();
  if (getSession() !== s || tab !== 'saves') return;
  const after = async (work, done) => {
    say('Working…');
    const r = await work();
    const now = getSession();
    say(r.ok ? done : r.why + '. Nothing was changed');
    if (now) toast(now.ui, r.ok ? done : r.why);
    host.sync();
    if (debugMenuOpen()) draw();
  };
  const back = (slot, what) => {
    if (!confirm(`Go back to ${what} from ${when(have[slot].at)}? Everything done since then is lost.`)) return;
    after(() => restoreCopy(getSession(), slot), 'The world is back how it was');
  };

  const auto = el('div', 'debug-slot');
  auto.dataset.slot = 'auto';
  auto.append(el('p', 'debug-label', have.auto
    ? `Before the first debug change: ${when(have.auto.at)}, ${size(have.auto.size)}`
    : 'Nothing has been changed yet. A copy is made first.'));
  if (have.auto) {
    const keep = btn('Keep these changes', async () => {
      if (!confirm('Keep the world as it is now? The copy from before will be thrown away.')) return;
      await forgetAutoCopy(getSession());
      say('Kept. The next change makes a new copy');
      draw();
    });
    auto.append(btn('Put it back how it was', () => back('auto', 'the world')), keep);
  }
  box.append(auto);
  if (have.new) {
    const row = el('div', 'debug-slot');
    row.dataset.slot = 'new';
    row.append(el('p', 'debug-label', `Before new things were added: ${when(have.new.at)}, ${size(have.new.size)}`),
      btn('Put it back', () => back('new', 'the world without the new things')));
    box.append(row);
  }
  for (const slot of ['1', '2', '3']) {
    const row = el('div', 'debug-slot');
    row.dataset.slot = slot;
    const c = have[slot];
    row.append(el('p', 'debug-label', `Slot ${slot}: ${c ? when(c.at) + ', ' + size(c.size) : 'empty'}`));
    row.append(btn('Save state', () => {
      if (c && !confirm(`Replace what is saved in slot ${slot}?`)) return;
      after(() => makeCopy(getSession(), slot), 'Saved in slot ' + slot);
    }));
    const load = btn('Go back', () => back(slot, 'slot ' + slot));
    load.disabled = !c;
    row.append(load);
    box.append(row);
  }
}

function draw() {
  const box = body();
  const s = getSession();
  if (!box || !s) return;
  const top = box.scrollTop;
  const had = document.activeElement?.closest?.('[data-opt]')?.dataset.opt;
  box.replaceChildren();
  document.getElementById('btnDebugClose').textContent = sub ? '← Back' : '✕ Close';
  if (sub === 'items') return itemsPage(box);
  if (tab === 'saves') return void savesPage(box);
  let group = null;
  let grid = null;
  for (const opt of DEBUG_OPTIONS.filter(o => o.tab === tab)) {
    if (opt.group !== group) {
      group = opt.group;
      grid = el('div', 'debug-grid');
      box.append(el('h3', 'cheat-group', group), grid);
    }
    grid.append(control(opt, s));
  }
  if (tab === 'info') {
    const pre = el('pre', 'debug-info', infoLines(s, s.dbg && s.dbg.frame).join('\n'));
    box.append(pre);
  }
  if (tab === 'build' && s.dbg && s.dbg.room) {
    const list = el('ul', 'debug-checks');
    for (const c of s.dbg.room.checks) {
      list.append(el('li', c.ok ? 'ok' : 'no', (c.ok ? '✓ ' : c.ok === false ? '✗ ' : '? ') + c.label));
    }
    box.append(list);
  }
  box.scrollTop = top;
  if (had) box.querySelector(`[data-opt="${had}"]`)?.focus({ preventScroll: true });
}
