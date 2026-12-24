/**
 * The Forest Heart: a keepsake of the world, not a thing in a bag. So it cannot
 * be dropped, sold, crafted with, stored, lost in a fall, or had twice.
 *
 * It is written among the world's milestones, which every version of the game
 * keeps as it found them; a field of its own would be lost the first time an
 * older copy of the game saved the world.
 */
export const FOREST_HEART = 'keep_forest_heart';

export const KEEPSAKES = {
  dim: { name: 'Forest Heart', lines: ['It is dim.', 'The Forest’s piece of the Heart of the World.'] },
  lit: { name: 'Forest Heart', lines: ['It shines!', 'The Forest’s piece of the Heart of the World.'] },
};

/** null, 'dim' or 'lit'. */
export function forestHeart(meta) {
  const v = meta && meta.milestones && meta.milestones[FOREST_HEART];
  return v ? (v === 'lit' ? 'lit' : 'dim') : null;
}

function set(meta, v) {
  if (!meta.milestones) meta.milestones = Object.create(null);
  meta.milestones[FOREST_HEART] = v;
}

/** True if it is new to this world. */
export function giveForestHeart(meta) {
  if (forestHeart(meta)) return false;
  set(meta, 'dim');
  return true;
}

/** The shrine wakes it. False without one. */
export function lightForestHeart(meta) {
  if (!forestHeart(meta)) return false;
  set(meta, 'lit');
  return true;
}

export function takeForestHeart(meta) {
  if (meta.milestones) delete meta.milestones[FOREST_HEART];
}

/** Kept here for the same reason: he has been near enough to see the Forest Stone. */
const STONE_FOUND = 'keep_forest_stone_found';

export const stoneFound = (meta) => !!(meta && meta.milestones && meta.milestones[STONE_FOUND]);

export function findStone(meta) {
  if (!meta.milestones) meta.milestones = Object.create(null);
  meta.milestones[STONE_FOUND] = 1;
}

export function forgetStone(meta) {
  if (meta.milestones) delete meta.milestones[STONE_FOUND];
}

/** The milestones locked again, with what is kept left alone. */
export function lockedMilestones(meta) {
  const out = Object.create(null);
  for (const key of [FOREST_HEART, STONE_FOUND]) {
    if (meta.milestones && meta.milestones[key]) out[key] = meta.milestones[key];
  }
  return out;
}
