/** Options > Controls: every action with its key, changed by pressing a new one. */
import { ACTIONS, defaultKeys, keysFor, rebind, keyLabel, eventKey } from '../input/keys.js';
import { getKeys, setKeys } from '../save/save.js';

const HINT = 'Click a key, then press the new one.';

export function makeControlsPage({ list, message, isOpen, onChange, onBack }) {
  let waiting = null;

  const name = (id) => ACTIONS.find(a => a.id === id).name;

  function render() {
    const map = getKeys();
    list.innerHTML = '';
    for (const a of ACTIONS) {
      const row = document.createElement('div');
      row.className = 'key-row';
      const label = document.createElement('span');
      label.textContent = a.name;
      const extra = keysFor(map, a.id).slice(1);
      if (extra.length) {
        const also = document.createElement('small');
        also.textContent = 'also ' + extra.map(keyLabel).join(', ');
        label.appendChild(also);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'key-btn' + (waiting === a.id ? ' waiting' : '');
      btn.dataset.action = a.id;
      btn.textContent = waiting === a.id ? 'Press a key' : keyLabel(map[a.id]);
      btn.addEventListener('click', () => {
        waiting = waiting === a.id ? null : a.id;
        message.textContent = waiting ? 'Press a key for ' + a.name + ' (Esc cancels)' : HINT;
        render();
      });
      row.append(label, btn);
      list.appendChild(row);
    }
  }

  function apply(map) {
    setKeys(map);
    onChange(getKeys());
  }

  window.addEventListener('keydown', (e) => {
    if (!isOpen()) return;
    const key = eventKey(e);
    if (!waiting) {
      if (key === 'escape') onBack();
      return;
    }
    // Leave the browser's own shortcuts alone.
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (key === 'escape') {
      message.textContent = HINT;
    } else {
      const map = getKeys();
      const id = waiting;
      const r = rebind(map, id, key);
      if (!r.ok) {
        message.textContent = keyLabel(key) + ' cannot be used. Try another key.';
        return;
      }
      apply(r.map);
      message.textContent = name(id) + ' is now ' + keyLabel(key)
        + (r.swapped ? '. ' + name(r.swapped) + ' is now ' + keyLabel(r.map[r.swapped]) : '') + '.';
    }
    waiting = null;
    render();
  }, true);

  return {
    open() {
      waiting = null;
      message.textContent = HINT;
      render();
    },
    reset() {
      waiting = null;
      apply(defaultKeys());
      message.textContent = 'All keys are back to normal.';
      render();
    },
  };
}
