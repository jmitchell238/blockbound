import { DAY_LEN } from '../core/constants.js';
import { flushLight, tickGravity } from '../world/index.js';
import { persistSession, persistRegular, ownsActiveSlot } from '../save/save.js';
import { finishLate } from '../save/lateSave.js';
import { dropUnsupported } from '../interact/decor.js';
import { spawnDrop } from '../entities/state.js';
import { toast } from '../ui/toast.js';
import { updateParticles } from '../particles/particles.js';
import { caught, safely } from '../core/safety.js';

/** Decorations that lost their hold beside `changed` come off as items. */
export function spillDecor(s, changed) {
  for (const { x, y, items } of dropUnsupported(s.world, changed)) {
    for (const id of items) spawnDrop(s.ents, x + 0.5, y + 0.5, id, 1);
  }
}

export function updateWorldServices(s, dt) {
  const { world } = s;

  safely('particles', () => updateParticles(s.particles, dt));
  s.timeOfDay = (s.timeOfDay + dt * (s.timeRate ?? 1) / DAY_LEN) % 1;

  // Only disturbed blocks fall, and only until they land. Nothing here depends
  // on where the player is standing.
  safely('falling blocks', () => {
    s.gravTimer = (s.gravTimer || 0) + dt;
    if (s.gravTimer > 0.25) {
      s.gravTimer = 0;
      const vacated = [];
      tickGravity(world, vacated);
      if (vacated.length) spillDecor(s, vacated);
    }
  });

  safely('lights', () => {
    s.lightTimer += dt;
    if (world.dirtyLight && s.lightTimer > 0.08) {
      flushLight(world);
      s.lightTimer = 0;
    }
  });

  tickAutosave(s, dt);
}

/** Runs behind open windows too, not only during play. */
export function tickAutosave(s, dt) {
  s.saveTimer += dt;
  if (s.saveTimer > 12) saveSession(s, true);
}

/**
 * Save now. Never throws; false means nothing was written. Only the regular
 * timed save may be `regular`: a packed world's is then written a moment later
 * (true until it is known otherwise).
 */
export function saveSession(s, regular = false) {
  s.saveTimer = 0;
  // Being swapped for a spare copy: writing now would undo that.
  if (s.noSave) return false;
  // Another world has been picked in the list: this one was saved on the way out.
  if (!ownsActiveSlot(s.world)) return false;
  let ok;
  try {
    const { world, player, inv, stats, ents } = s;
    const args = [world, player, inv, s.timeOfDay, stats, ents, s.difficultyId];
    ok = regular ? persistRegular(...args, {
      wanted: () => !s.noSave && ownsActiveSlot(s.world),
      done: (written) => tellSaved(s, written),
    }) : persistSession(...args);
  } catch (e) {
    if (caught('save failed', e)) toast(s.ui, 'Could not save just now');
    return false;
  }
  if (ok !== 'later') tellSaved(s, ok !== false);
  return ok !== false;
}

/** The player hears when saving fails, and when it works again. */
function tellSaved(s, ok) {
  // localStorage is ~5 MB for the whole origin and a heavily dug world can be
  // 1.7 MB. When it fills, the write throws and everything built since the
  // last good save is gone. Say so — loudly, and keep saying it, because the
  // child will otherwise keep building into a world nobody is writing down.
  if (ok === false) {
    s._saveFailT = (s._saveFailT || 0) + 1;
    if (s._saveFailT === 1 || s._saveFailT % 5 === 0) {
      toast(s.ui, '⚠ Could not save — device storage is full');
    }
  } else if (s._saveFailT) {
    s._saveFailT = 0;
    toast(s.ui, 'Saved again ✓');
  }
}

/**
 * Save the moment the page is hidden or left, which may be the last chance.
 * `current` gives the session being played, or null on any menu screen: a
 * session left behind there must not be written over another world.
 */
export function saveOnLeave(doc, win, current) {
  // Hiding and leaving arrive together, and nothing changes in between.
  let done = false;
  const leave = () => {
    const s = !done && current();
    if (s) done = saveSession(s);
    // A background save not yet written may never be answered now.
    finishLate();
  };
  const back = () => { done = false; };
  doc.addEventListener('visibilitychange', () => (doc.visibilityState === 'hidden' ? leave() : back()));
  win.addEventListener('pagehide', leave);
  win.addEventListener('pageshow', back);
}
