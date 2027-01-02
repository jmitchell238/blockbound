/** Footsteps and wading in, for the world and the shrines alike. Only listens. */
import { BLOCK } from '../content/blocks.js';
import { getTile, wrapX } from '../world/index.js';
import { sfxStep, sfxSplash } from './audio.js';

/** Tiles walked between footsteps. */
export const STEP_TILES = 1.15;

/** Call once a frame with how far he walked: a soft step now and then, in the sound of what is under him. */
export function footsteps(s, dx) {
  const { world, player } = s;
  const wet = !!player.swimming;
  if (wet && s.inWater === false && !player.inBoat) sfxSplash();
  s.inWater = wet;
  if (!player.onGround || wet || player.flying || player.ride || player.inBoat) return;
  s.walked = (s.walked || 0) + Math.abs(dx);
  if (s.walked < STEP_TILES) return;
  s.walked = 0;
  const x = wrapX(Math.floor(player.x));
  let id = getTile(world, x, Math.floor(player.y + 0.05));
  // On a slope or a half block his feet are inside its own tile.
  if (id === BLOCK.AIR) id = getTile(world, x, Math.floor(player.y - 0.05));
  if (id !== BLOCK.AIR) sfxStep(id);
}
