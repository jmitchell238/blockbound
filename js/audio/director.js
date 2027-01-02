/**
 * Looks at the game a few times a second and tells the music and the bed where
 * the player is. Reads only: it changes nothing in the world.
 */
import { makeSoundtrack, placeName } from './soundtrack.js';
import { createAmbience } from './ambience.js';
import { audioMuted, ensureAudio, soundRandom, sfxCreature, preloadSounds } from './audio.js';
import { isUnderground } from '../interact/explored.js';
import { villageAt } from '../world/villages.js';
import { isShelteredAir } from '../world/shelter.js';
import { wrapDeltaX, wrapX } from '../world/index.js';

const LOOK_MS = 250;
const CALL_SECONDS = [9, 22];
const CALL_REACH = 9;

/** Where the player is, from a session (or null in the menus). */
export function whereIs(s) {
  if (!s || !s.player || !s.world) return { inWorld: false };
  const { world, player, ui } = s;
  const x = wrapX(Math.floor(player.x));
  const y = Math.floor(player.y);
  const day = Math.sin(s.timeOfDay * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5;
  const underground = !!s.shrine || isUnderground(world, x, y);
  // Indoors counts with the villages: it is where the building music belongs.
  const village = !underground && (!!villageAt(world, x, 4) || isShelteredAir(world, x, y - 1));
  const falling = (ui && ui.weather) || 0;
  return {
    inWorld: true,
    night: day < 0.35,
    underground,
    village,
    rain: ui && ui.precip === 'rain' ? falling : 0,
    snow: ui && ui.precip === 'snow' ? falling : 0,
  };
}

export function makeDirector({ musicOn }) {
  const track = makeSoundtrack({ enabled: musicOn });
  // A browser allows no audio before a tap; a reload can drop straight into a world.
  const allowed = () => tapped || !!globalThis.navigator?.userActivation?.hasBeenActive;
  const bed = createAmbience({ context: () => (audioMuted() || !allowed() ? null : ensureAudio()), random: soundRandom });
  let last = null;
  // A world was gone into and its wait for music is still to be set.
  let arriving = false;
  let lookedAt = 0;
  let callAt = 0;
  let tapped = false;

  /** Now and then an animal or a creature close by is heard. */
  function calls(s, now) {
    if (!callAt) callAt = now + CALL_SECONDS[0] * 1000;
    if (now < callAt) return;
    callAt = now + (CALL_SECONDS[0] + soundRandom() * (CALL_SECONDS[1] - CALL_SECONDS[0])) * 1000;
    const { ents, player } = s;
    if (!ents) return;
    const near = [...(ents.animals || []), ...(ents.hostiles || [])]
      .filter(e => Math.abs(wrapDeltaX(player.x, e.x)) < CALL_REACH && Math.abs(player.y - e.y) < 6);
    if (near.length) sfxCreature(near[Math.floor(soundRandom() * near.length)].kind);
  }

  const look = (s, now = Date.now()) => {
    const where = whereIs(s);
    track.setPlace(where.inWorld ? placeName(where) : 'title');
    if (s !== last) {
      if (s && !last) arriving = true;
      else if (!s) { arriving = false; track.left(); }
      last = s;
    }
    // A reload can drop straight into a world, before the tap that music needs.
    if (arriving && track.music.status().unlocked) {
      arriving = false;
      track.entered();
    }
    const hidden = typeof document !== 'undefined' && document.hidden;
    bed.update(where, !audioMuted() && !hidden);
    if (s && allowed() && !audioMuted() && !hidden) calls(s, now);
  };

  return {
    track,
    bed,
    look,
    /** Call every frame; `s` is the session being played, or null. */
    tick(s, now) {
      if (now - lookedAt < LOOK_MS) return;
      lookedAt = now;
      look(s, now);
    },
    listen() {
      track.music.listen();
      const first = () => {
        if (tapped) return;
        tapped = true;
        preloadSounds();
      };
      for (const type of ['pointerup', 'keydown']) window.addEventListener(type, first, { capture: true, passive: true });
      // No frames run while hidden, so the bed is hushed here.
      document.addEventListener('visibilitychange', () => { if (document.hidden) look(last); });
    },
  };
}
