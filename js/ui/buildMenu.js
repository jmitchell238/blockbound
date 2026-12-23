/**
 * The "Choose a Build" panel: a tab for each group and a card with a real
 * picture for each build.
 */
import { PREFABS } from '../content/prefabs.js';
import { buildPicture, releaseBuildPictures, PICTURE_W, PICTURE_H } from '../render/buildPicture.js';

const TAB_KEY = 'blockbound-build-tab';
const GROUPS = [...new Set(PREFABS.map(p => p.group))];

let tab = null;
let pick = () => {};
let waiting = [];
let timer = 0;

function remembered() {
  if (tab) return tab;
  try { tab = localStorage.getItem(TAB_KEY); } catch (_) { /* private browsing */ }
  return GROUPS.includes(tab) ? tab : (tab = GROUPS[0]);
}

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

/** A few pictures a frame, so opening the panel never freezes. */
function paintSome() {
  timer = 0;
  const panel = document.getElementById('prefabsPanel');
  if (!panel || panel.classList.contains('hidden')) return;
  const start = performance.now();
  while (waiting.length && performance.now() - start < 12) {
    const [canvas, prefab] = waiting.shift();
    canvas.getContext('2d').drawImage(buildPicture(prefab), 0, 0);
    canvas.dataset.painted = '1';
  }
  if (waiting.length) timer = requestAnimationFrame(paintSome);
  else releaseBuildPictures();
}

function card(prefab) {
  const btn = el('button', 'build-card');
  btn.type = 'button';
  btn.dataset.id = prefab.id;
  const canvas = el('canvas', 'build-picture');
  canvas.width = PICTURE_W;
  canvas.height = PICTURE_H;
  waiting.push([canvas, prefab]);
  const name = el('span', 'build-name', prefab.name);
  if (prefab.size) name.appendChild(el('span', 'build-size', prefab.size));
  btn.append(canvas, name, el('span', 'build-line', prefab.line));
  btn.addEventListener('click', () => pick(prefab.id));
  return btn;
}

function show(group, focus) {
  tab = group;
  try { localStorage.setItem(TAB_KEY, group); } catch (_) { /* private browsing */ }
  const box = document.getElementById('prefabsContent');
  waiting = [];
  box.replaceChildren(...PREFABS.filter(p => p.group === group).map(card));
  box.scrollTop = 0;
  for (const b of document.querySelectorAll('#buildTabs button')) {
    const on = b.dataset.group === group;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  if (focus) box.firstElementChild?.focus();
  if (!timer) timer = requestAnimationFrame(paintSome);
}

/** Arrows walk the cards and tabs; Enter presses the one in focus. */
function onKey(e) {
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); return; }
  if (!step) return;
  e.preventDefault();
  e.stopPropagation();
  const box = document.getElementById('prefabsContent');
  const cards = [...box.children];
  const at = cards.indexOf(document.activeElement);
  const inTabs = document.activeElement?.closest('#buildTabs');
  if (inTabs && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    const next = GROUPS[(GROUPS.indexOf(tab) + step + GROUPS.length) % GROUPS.length];
    show(next);
    document.querySelector('#buildTabs button.on').focus();
    return;
  }
  if (at < 0) { cards[0]?.focus(); return; }
  const across = cards.filter(c => c.offsetTop === cards[0].offsetTop).length || 1;
  const to = at + (e.key === 'ArrowUp' || e.key === 'ArrowDown' ? step * across : step);
  if (to < 0) document.querySelector('#buildTabs button.on').focus();
  else cards[Math.min(cards.length - 1, to)].focus();
}

/** Fill the panel and show it; `choose(id)` is called for the card he taps. */
export function openBuildMenu(choose) {
  const panel = document.getElementById('prefabsPanel');
  const tabs = document.getElementById('buildTabs');
  if (!panel || !tabs) return;
  pick = choose;
  if (!tabs.childElementCount) {
    for (const group of GROUPS) {
      const b = el('button', 'build-tab', group);
      b.type = 'button';
      b.dataset.group = group;
      b.setAttribute('role', 'tab');
      b.addEventListener('click', () => show(group));
      tabs.appendChild(b);
    }
    // A wheel over the tabs slides them sideways.
    tabs.addEventListener('wheel', (e) => { tabs.scrollLeft += e.deltaY + e.deltaX; e.preventDefault(); }, { passive: false });
    panel.addEventListener('keydown', onKey);
  }
  panel.classList.remove('hidden');
  show(remembered(), true);
}
