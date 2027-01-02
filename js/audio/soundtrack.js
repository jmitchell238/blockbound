/**
 * The music: calm pieces that come and go (music.js plays them). A piece suits
 * the place it starts in; one that is playing is never cut off when the place
 * changes. The first comes 30 to 90 seconds into a world, then there are two to
 * six minutes of quiet between pieces.
 */
import { createMusic } from './music.js';
import { MUSIC_TRACKS } from './tracks.js';

/** Which songs suit where. A song may be in several. */
export const POOLS = {
  title: ['northern-glade', 'soaring', 'mana-two-part-1'],
  day: ['northern-glade', 'farm', 'soaring', 'there-is-romance', 'mana-two-part-1', 'cottages'],
  night: ['evening', 'there-is-romance', 'mana-two-part-2', 'northern-glade'],
  underground: ['mana-two-part-2', 'mana-two-part-3', 'evening', 'soaring'],
  village: ['farm', 'manor', 'cottages', 'there-is-romance'],
};

/** Seconds: the wait on the title, into a world, and between pieces. Tests shorten them. */
export const TIMES = { title: [1, 3], enter: [30, 90], back: [20, 60], gap: [120, 360] };

export function placeName({ inWorld, night, underground, village }) {
  if (!inWorld) return 'title';
  if (underground) return 'underground';
  if (village) return 'village';
  return night ? 'night' : 'day';
}

export function makeSoundtrack({ enabled, random = Math.random }) {
  let place = 'title';
  const music = createMusic({
    // The name begins the cache's: not "blockden-", which the worker clears on every release.
    game: 'bd-blockden',
    tracks: MUSIC_TRACKS,
    enabled,
    random,
    gap: TIMES.gap,
    startDelay: TIMES.title,
    available: () => POOLS[place],
  });
  return {
    music,
    place: () => place,
    setPlace(name) { if (POOLS[name]) place = name; },
    /** Just gone into a world. */
    entered() { music.schedule(TIMES.enter); },
    /** Back out to the menus. */
    left() { place = 'title'; music.schedule(TIMES.back); },
  };
}
