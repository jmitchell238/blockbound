/**
 * At a shrine's door. A finished shrine left part way through a second go asks
 * whether to go on or start again. Anything that opens a shrine (the debug
 * menu, the Forest Stone's portal) comes through here. The window also serves
 * the Forest Stone (stoneDoor.js).
 */
import { enterShrine, doorChoice, inShrine } from '../shrine/session.js';
import { SHRINES } from '../shrine/shrines.js';

const byId = (id) => globalThis.document?.getElementById(id);

export function doorAsking() {
  const panel = byId('shrinePanel');
  return !!panel && !panel.classList.contains('hidden');
}

export function closeShrineDoor() {
  byId('shrinePanel')?.classList.add('hidden');
}

const BUTTONS = ['btnShrineGoOn', 'btnShrineAgain', 'btnShrineSkip'];

/**
 * The little window: a title, a line or two, and up to three buttons given as
 * [text, what it does]. Every button closes it, and so does ✕ Close. False on
 * a page without it.
 */
export function showDoor({ title, words = [], buttons }) {
  const panel = byId('shrinePanel');
  if (!panel) return false;
  byId('shrineDoorTitle').textContent = title;
  const text = byId('shrineDoorWords');
  text.textContent = words.join('\n');
  text.classList.toggle('hidden', !words.length);
  BUTTONS.forEach((id, i) => {
    const button = byId(id);
    const [label, run] = buttons[i] || [];
    button.classList.toggle('hidden', !label);
    button.textContent = label || '';
    button.onclick = () => {
      closeShrineDoor();
      run?.();
    };
  });
  byId('btnShrineNotNow').onclick = closeShrineDoor;
  panel.classList.remove('hidden');
  return true;
}

/** @returns {{ ok: boolean, why?: string, asked?: boolean }} asked: the window is up. */
export function openShrineDoor(id) {
  const ask = !inShrine() && doorChoice(id);
  const go = (again) => () => enterShrine(id, undefined, { again });
  const asked = ask && showDoor({
    title: SHRINES[id].name,
    buttons: [['Go on from room ' + (ask.room + 1), go(false)], ['Start again', go(true)]],
  });
  return asked ? { ok: true, asked: true } : enterShrine(id);
}
