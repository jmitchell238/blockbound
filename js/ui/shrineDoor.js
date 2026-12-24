/**
 * At a shrine's door. The one question there is: a finished shrine left part
 * way through a second go asks whether to go on or start again. Anything that
 * opens a shrine (the debug menu, later the portal) comes through here.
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

/** @returns {{ ok: boolean, why?: string, asked?: boolean }} asked: the window is up. */
export function openShrineDoor(id) {
  const ask = !inShrine() && doorChoice(id);
  const panel = byId('shrinePanel');
  if (!ask || !panel) return enterShrine(id);
  const go = (again) => () => {
    closeShrineDoor();
    enterShrine(id, undefined, { again });
  };
  byId('shrineDoorTitle').textContent = SHRINES[id].name;
  byId('btnShrineGoOn').textContent = 'Go on from room ' + (ask.room + 1);
  byId('btnShrineGoOn').onclick = go(false);
  byId('btnShrineAgain').onclick = go(true);
  byId('btnShrineNotNow').onclick = closeShrineDoor;
  panel.classList.remove('hidden');
  return { ok: true, asked: true };
}
