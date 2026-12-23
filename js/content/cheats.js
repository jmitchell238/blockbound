/**
 * Cheat catalog — data only, mirroring the style of content/ modules.
 * Cheats make the game easier and are meant for building and playing around.
 *
 * kind 'switch' stays on while playing and starts off. kind 'tap' is a button
 * that does one thing and is offered unless turned off in Options.
 */

export const CHEAT_GROUPS = ['Me', 'Making Things', 'World', 'Time and Weather', 'Go Places'];

const sw = (group, id, name, icon, blurb) => ({ id, name, icon, blurb, group, kind: 'switch' });
const tap = (group, id, name, icon, blurb, word) => ({ id, name, icon, blurb, group, kind: 'tap', word });

export const CHEATS = [
  tap('Me', 'heal', 'Heal & Feed', '❤️', 'Refill hearts and food', 'Heal'),
  sw('Me', 'nohurt', 'Never Get Hurt', '🛡️', 'Nothing can take your hearts'),
  sw('Me', 'nohunger', 'Never Hungry', '🍎', 'Your food stays full'),
  sw('Me', 'runfast', 'Run Fast', '👟', 'Walk and run much quicker'),
  sw('Me', 'highjump', 'High Jump', '🦘', 'Jump twice as high'),
  sw('Me', 'fly', 'Fly', '🪽', 'Use the Fly button, like Creative'),
  sw('Me', 'nofall', 'No Fall Damage', '🪂', 'Falling never hurts'),

  tap('Making Things', 'give', 'Give Items', '🎁', 'Pick anything you like', 'Items'),
  tap('Making Things', 'build', 'Instant Builds', '🏠', 'Place whole houses and fountains', 'Build'),
  tap('Making Things', 'recipes', 'Unlock All Recipes', '📖', 'Show every recipe in Craft', 'Recipes'),
  sw('Making Things', 'fastdig', 'Fast Digging', '⛏️', 'Blocks break right away'),
  sw('Making Things', 'longreach', 'Long Reach', '🦾', 'Dig and build far away'),
  sw('Making Things', 'endless', 'Endless Blocks', '♾️', 'Building uses nothing up'),
  sw('Making Things', 'nobreak', 'Tools Never Break', '🔨', 'Tools and armor do not wear out'),
  sw('Making Things', 'freecraft', 'Craft for Free', '✨', 'Craft without any materials'),

  tap('World', 'hatch', 'Hatch', '🥚', 'Bring a creature to you', 'Hatch'),
  tap('World', 'clearbad', 'Clear Bad Guys', '🧹', 'Send all monsters away', 'Clear'),
  sw('World', 'nobad', 'No Bad Guys', '🕊️', 'No new monsters come'),
  sw('World', 'friendly', 'Animals Are Friendly', '🐾', 'No bites, and one treat makes a friend'),
  sw('World', 'fastcrops', 'Fast Crops', '🌱', 'Plants grow in moments'),
  sw('World', 'lightcaves', 'Light Up Caves', '💡', 'See in the dark everywhere'),

  tap('Time and Weather', 'daytime', 'Time of Day', '☀️', 'Tap to cycle morning, midday, evening, night', 'Time'),
  sw('Time and Weather', 'stoptime', 'Stop Time', '⏸️', 'The sun stays where it is'),
  tap('Time and Weather', 'weather', 'Weather', '🌦️', 'Tap for rain, snow, clear or normal', 'Weather'),

  tap('Go Places', 'gohome', 'Go Home', '🛏️', 'Back to your bed or the start', 'Home'),
  tap('Go Places', 'goplace', 'Go to a Place', '🧭', 'Start, home, villages and portals', 'Places'),
  tap('Go Places', 'showmap', 'Show All the Map', '🗺️', 'Fill in the whole big map', 'Map'),
];

export const SWITCH_IDS = CHEATS.filter(c => c.kind === 'switch').map(c => c.id);

/** What a cheat is set to when nobody has chosen. */
export const cheatDefault = (id) => !SWITCH_IDS.includes(id);

/** Buttons kept out on the play screen: the three that were always there. */
export const DEFAULT_PINS = ['daytime', 'heal', 'build'];
export const MAX_PINS = 3;

/**
 * Lookup a cheat by id. Returns the cheat object or null if not found.
 * @param {string} id
 * @returns {object|null}
 */
export function getCheat(id) {
  return CHEATS.find(c => c.id === id) || null;
}
