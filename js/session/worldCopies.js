/**
 * Spare copies of the open world: take one, make sure the first one exists
 * before the debug menu changes anything, and put one back.
 */
import { applyWorldSize } from '../core/worldSize.js';
import {
  save, activeWorldId, sessionSaveText, writeRestoredSave, loadWorldData, getWorldMeta,
} from '../save/save.js';
import { putCopy, getCopy, listCopies, dropCopy, NEW_SLOT } from '../save/copies.js';
import { declineAdditions } from './newThings.js';
import { getSession, enterPlay } from './GameController.js';

const gone = { ok: false, why: 'That world is not open any more' };

function statsNow(s) {
  const t = s.stats;
  return {
    blocksMined: t.blocksMined | 0, distanceWalked: t.distanceWalked || 0,
    circumnavigations: t.circumnavigations | 0, milestones: t.milestones | 0,
    difficultyId: s.difficultyId,
  };
}

/** Copy the world as it is right now into a slot. */
export async function makeCopy(s, slot) {
  if (s !== getSession() || s.noSave) return gone;
  let text;
  try {
    text = sessionSaveText(s.world, s.player, s.inv, s.timeOfDay, s.ents);
  } catch (e) {
    console.warn('[blockbound] copy failed', e);
    return { ok: false, why: 'A safety copy could not be made' };
  }
  return putCopy(activeWorldId, slot, text, statsNow(s));
}

/**
 * Before the first debug change in a world. Nothing may be changed unless this
 * says ok. Taps that arrive while it works share the one copy.
 */
export function ensureAutoCopy(s) {
  if (s !== getSession() || s.noSave) return Promise.resolve(gone);
  if (s.autoCopy) return s.autoCopy;
  s.autoCopy = (async () => {
    const have = await getCopy(activeWorldId, 'auto');
    const r = have ? { ok: true } : await makeCopy(s, 'auto');
    if (!r.ok) s.autoCopy = null;
    return r;
  })();
  return s.autoCopy;
}

export const copiesOfWorld = () => listCopies(activeWorldId);

/** Keep what was changed: the next debug change takes a fresh copy first. */
export async function forgetAutoCopy(s) {
  await dropCopy(activeWorldId, 'auto');
  s.autoCopy = null;
}

/** Put the world back exactly as a copy has it, and carry on playing there. */
export async function restoreCopy(s, slot) {
  if (s !== getSession() || s.noSave) return gone;
  const id = activeWorldId;
  const rec = await getCopy(id, slot);
  if (!rec) return { ok: false, why: 'There is no copy there' };
  if (slot !== 'auto') {
    // Loading a saved state is a change like any other.
    const kept = await ensureAutoCopy(s);
    if (!kept.ok) return kept;
  }
  if (s !== getSession()) return gone;
  // From here the running game must not save over what is being put back.
  s.noSave = true;
  const { added, ...stats } = rec.stats || {};
  // Put back from before new things: they are not to come straight back.
  const payload = slot === NEW_SLOT ? declineAdditions(rec.payload, added) : rec.payload;
  if (!writeRestoredSave(id, payload, stats)) {
    s.noSave = false;
    return { ok: false, why: 'This device is out of room. Nothing was changed' };
  }
  const dbg = s.dbg;
  loadWorldData(id);
  const meta = getWorldMeta(id);
  applyWorldSize(meta.worldSize, { height: save.worldHeight });
  await enterPlay(true, { worldSizeId: meta.worldSizeId, difficultyId: meta.difficultyId, input: s.input, additions: s.additions });
  const now = getSession();
  // The pictures shown over the game stay as they were set.
  if (dbg && now) now.dbg = { show: dbg.show, draw: dbg.draw };
  // The world is that copy again, so the next change copies it afresh.
  if (slot === 'auto') await dropCopy(id, 'auto');
  return { ok: true, at: rec.at };
}
