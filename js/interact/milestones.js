import { BLOCK } from '../content/blocks.js';
import { MILESTONES } from '../content/milestones.js';
import { ARMOUR_PIECES } from '../content/tools.js';
import { MAGMA_Y, SURFACE_Y } from '../core/constants.js';

/** Unlock a one-shot milestone. With no `ui` it is granted without a banner. */
export function unlockMilestone(meta, stats, ui, id) {
  if (!meta.milestones) meta.milestones = Object.create(null);
  if (meta.milestones[id]) return false;
  meta.milestones[id] = true;
  if (stats) {
    stats.milestones = (stats.milestones | 0) + 1;
  }
  if (ui && MILESTONES[id]) (ui.awards || (ui.awards = [])).push(id);
  return true;
}

export const earnedCount = (meta) => Object.keys(MILESTONES).filter(id => meta.milestones && meta.milestones[id]).length;

/**
 * Things that can be read straight off the world. Also run once on load, with no
 * `ui`, so an old world is given what it has plainly done.
 */
export function grantOwned(meta, stats, ui, { inv, ents }) {
  const give = (id) => unlockMilestone(meta, stats, ui, id);
  if (inv.worn && ARMOUR_PIECES.every((_, i) => inv.worn[i])) give('full_armor');
  if (ents && ents.animals && ents.animals.some(a => a.tame)) give('first_tame');
  if (meta.known && meta.known[BLOCK.PORTAL]) give('first_portal');
}

/** Checked as the game runs. */
export function watchAwards(meta, stats, ui, { inv, ents, player }) {
  grantOwned(meta, stats, ui, { inv, ents });
  if (player.ride) unlockMilestone(meta, stats, ui, 'donkey_ride');
  if (meta.milestones && meta.milestones.magma_return) return;
  if (player.y >= MAGMA_Y - 4) meta.beenDeep = 1;
  else if (meta.beenDeep && player.y <= SURFACE_Y + 4) {
    delete meta.beenDeep;
    unlockMilestone(meta, stats, ui, 'magma_return');
  }
}
