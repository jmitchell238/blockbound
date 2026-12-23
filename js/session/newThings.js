/**
 * New things for a world already saved, before play starts. A spare copy of the
 * save comes first; anything at all going wrong leaves the world as it was, to
 * be tried again next time.
 */
import { worldDataKey } from '../core/constants.js';
import { serializeWorld, flushLight, markLightDirty } from '../world/index.js';
import { applyAdditions, missingAdditions } from '../world/additions.js';
import { additionsFault } from '../world/additionsCheck.js';
import { putCopy, NEW_SLOT } from '../save/copies.js';
import { activeWorldId, getWorldMeta } from '../save/save.js';

/** A device whose database never answers must not keep the world shut. */
export const copyWait = { ms: 8000 };

function inTime(promise) {
  let timer;
  const late = new Promise(resolve => { timer = setTimeout(resolve, copyWait.ms, { ok: false, why: 'the copy took too long' }); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/** @returns the world to play: a changed one, or the very one passed in. */
export async function bringNewThings(world, rows) {
  try {
    const missing = missingAdditions(world.meta, rows);
    const id = activeWorldId;
    const key = worldDataKey(id);
    const text = missing.length && localStorage.getItem(key);
    if (!text) return world;
    const saved = JSON.parse(text);
    // Worked on a copy, so a half finished change can simply be dropped.
    const trial = {
      ...world, tiles: world.tiles.slice(), light: world.light.slice(),
      meta: { ...world.meta }, dirtyLight: false, lightDirtyCols: null,
    };
    const results = applyAdditions(trial, missing, { saved });
    const changed = [];
    for (let i = 0; i < trial.tiles.length; i++) if (trial.tiles[i] !== world.tiles[i]) changed.push(i);
    if (!changed.length) {
      world.meta.added = trial.meta.added;
      return world;
    }
    const lib = getWorldMeta(id);
    // Looked over while the copy is being packed and written, to save the wait.
    const copying = inTime(putCopy(id, NEW_SLOT, text, {
      blocksMined: lib.blocksMined | 0, distanceWalked: lib.distanceWalked || 0,
      circumnavigations: lib.circumnavigations | 0, milestones: lib.milestones | 0,
      difficultyId: lib.difficultyId, added: Object.keys(results),
    }));
    const fault = additionsFault(world, trial, missing, results, saved);
    const copy = await copying;
    if (!copy.ok) return world;
    if (fault) throw new Error(fault);
    // Rock turned to ore lights the same; only the columns of a site are lit
    // again. Doing it for every changed cell would relight the whole world.
    const lit = Object.values(results).flatMap(r => r.at || []);
    for (const [x, y] of lit) markLightDirty(trial, x, y);
    if (lit.length) flushLight(trial);
    // Written now: a world that no longer fits in storage is not changed at all.
    if (localStorage.getItem(key) !== text) return world;
    saved.world = serializeWorld(trial);
    localStorage.setItem(key, JSON.stringify(saved));
    return trial;
  } catch (e) {
    console.warn('[blockbound] new things were left out this time', e);
    return world;
  }
}

/** The save text with these additions marked as turned down. */
export function declineAdditions(text, ids) {
  const data = JSON.parse(text);
  const meta = data.world.meta || (data.world.meta = {});
  meta.added = { ...meta.added };
  for (const id of ids || []) meta.added[id] = { n: 0, no: 1 };
  return JSON.stringify(data);
}
