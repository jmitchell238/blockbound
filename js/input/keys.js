/**
 * Keyboard actions and their keys. Pure: the game, the Options > Controls page
 * and the button badges all read the same list.
 */

const slot = (n) => ({ id: 'slot' + n, name: 'Hotbar slot ' + n, key: String(n) });

export const ACTIONS = [
  { id: 'left', name: 'Walk left', key: 'a', alt: ['arrowleft'] },
  { id: 'right', name: 'Walk right', key: 'd', alt: ['arrowright'] },
  { id: 'up', name: 'Climb or swim up', key: 'w', alt: ['arrowup'] },
  { id: 'down', name: 'Climb down', key: 's', alt: ['arrowdown'] },
  { id: 'jump', name: 'Jump', key: ' ' },
  { id: 'sprint', name: 'Run', key: 'shift' },
  { id: 'use', name: 'Use or open', key: 'f', alt: ['enter'] },
  { id: 'attack', name: 'Hit', key: 'x', alt: ['j'] },
  { id: 'eat', name: 'Eat the best food', key: 'h' },
  { id: 'drop', name: 'Drop one (with Ctrl: all)', key: 'q' },
  { id: 'backpack', name: 'Backpack', key: 'e', alt: ['i', 'tab', 'b'] },
  { id: 'craft', name: 'Craft', key: 'c' },
  { id: 'sort', name: 'Sort the backpack', key: 'r' },
  { id: 'minimap', name: 'Show or hide the map', key: 'm' },
  { id: 'hud', name: 'Hide everything on screen', key: 'f1' },
  { id: 'pause', name: 'Pause, or close a window', key: 'p', alt: ['escape'] },
  { id: 'creative', name: 'Creative blocks', key: 'g', alt: ['v'] },
  { id: 'fly', name: 'Fly (creative)', key: 'z' },
  { id: 'zoomIn', name: 'Zoom in', key: '=' },
  { id: 'zoomOut', name: 'Zoom out', key: '-' },
  ...[1, 2, 3, 4, 5, 6, 7, 8].map(slot),
];

/** Escape always closes things; the others belong to the browser or the system. */
const RESERVED = ['escape', 'control', 'meta', 'alt', 'altgraph', 'capslock', 'contextmenu',
  'f5', 'f11', 'f12', 'numlock', 'scrolllock', 'dead', 'unidentified', 'os'];

export function defaultKeys() {
  const map = {};
  for (const a of ACTIONS) map[a.id] = a.key;
  return map;
}

/** Defaults plus the saved changes. A broken save (two actions on one key) falls back to defaults. */
export function keyMap(saved) {
  const map = defaultKeys();
  if (saved && typeof saved === 'object') {
    for (const a of ACTIONS) {
      const k = saved[a.id];
      if (typeof k === 'string' && k && !RESERVED.includes(k)) map[a.id] = k;
    }
  }
  return new Set(Object.values(map)).size === ACTIONS.length ? map : defaultKeys();
}

/** Only what differs from the defaults is saved. */
export function changedKeys(map) {
  const out = {};
  for (const a of ACTIONS) if (map[a.id] !== a.key) out[a.id] = map[a.id];
  return out;
}

/** The action's own key, then any extra keys no other action has taken. */
export function keysFor(map, id) {
  const action = ACTIONS.find(a => a.id === id);
  const taken = Object.values(map);
  return [map[id], ...(action.alt || []).filter(k => !taken.includes(k))];
}

export function actionFor(map, key) {
  for (const a of ACTIONS) if (map[a.id] === key) return a.id;
  for (const a of ACTIONS) if (a.alt && a.alt.includes(key)) return a.id;
  return null;
}

/** Give `id` the key. An action that had it takes the old one. */
export function rebind(map, id, key) {
  if (RESERVED.includes(key)) return { ok: false, map, swapped: null };
  const next = { ...map };
  const other = ACTIONS.find(a => a.id !== id && map[a.id] === key);
  if (other) next[other.id] = map[id];
  next[id] = key;
  return { ok: true, map: next, swapped: other ? other.id : null };
}

const LABELS = {
  ' ': 'Space', arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓', escape: 'Esc',
  enter: 'Enter', tab: 'Tab', shift: 'Shift', backspace: 'Bksp', delete: 'Del',
  pageup: 'PgUp', pagedown: 'PgDn', insert: 'Ins', home: 'Home', end: 'End',
};

export function keyLabel(key) {
  return LABELS[key] || (key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1));
}

/** The name a keyboard event is matched by. */
export function eventKey(e) {
  const k = String(e.key || '').toLowerCase();
  if (k === '_') return '-';
  if (k === '+') return '=';
  // Shift turns 1 into "!"; the number row still means a slot.
  const digit = e.shiftKey && /^Digit(\d)$/.exec(e.code || '');
  return digit ? digit[1] : k;
}
