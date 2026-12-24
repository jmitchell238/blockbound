/**
 * The debug menu's catalog: every option, by tab. What each one does is in
 * session/debugTools.js under the same id. `look` options change nothing in the
 * world; every other one first needs the safety copy.
 */
import { SPAWN_EGGS, SPAWN_EGG_IDS } from './spawneggs.js';
import { BIOME_NAMES } from './blocks.js';
import { PREFABS } from './prefabs.js';

export const DEBUG_TABS = [
  { id: 'info', label: 'Info' },
  { id: 'show', label: 'Show' },
  { id: 'time', label: 'Time' },
  { id: 'player', label: 'Player' },
  { id: 'creatures', label: 'Creatures' },
  { id: 'build', label: 'Farm & Build' },
  { id: 'progress', label: 'Progress' },
  { id: 'states', label: 'States' },
  { id: 'saves', label: 'Saves' },
  { id: 'shrines', label: 'Shrines' },
];

/** Picture layers drawn over the game. */
export const SHOW_LAYERS = [
  ['hitboxes', 'Hitboxes'],
  ['light', 'Light numbers'],
  ['grid', 'Tile grid'],
  ['states', 'Creature states'],
  ['rooms', 'Room outline'],
  ['camera', 'Camera box'],
];

const item = (tab, group, type, id, label, more = {}) => ({ tab, group, type, id, label, ...more });
const button = (tab, group, id, label, more) => item(tab, group, 'button', id, label, more);
const toggle = (tab, group, id, label, more) => item(tab, group, 'toggle', id, label, more);
const choice = (tab, group, id, label, options, more) => item(tab, group, 'choice', id, label, { options, ...more });
const slider = (tab, group, id, label, min, max, more) => item(tab, group, 'slider', id, label, { min, max, step: 1, ...more });

export const DEBUG_OPTIONS = [
  // A look: the world is saved on the way in, and nothing in it changes.
  button('shrines', 'Forest Shrine', 'enterShrine', 'Enter the shrine', { look: true, close: true }),
  ...['First Light', 'The Gap', 'Only Two', 'The Heavy Log', 'In the Shade', 'Crystals', 'Lift', 'The Great Tree'].map((name, i) => button('shrines', 'Forest Shrine', 'shrineRoom' + (i + 1), `Room ${i + 1}: ${name}`, { look: true, close: true })),
  button('shrines', 'Forest Shrine', 'solveRoom', 'Solve this room', { look: true, close: true }),
  button('shrines', 'Forest Shrine', 'helpNow', 'Show the help light now', { look: true, close: true }),

  button('shrines', 'Forest Stone', 'gotoStone', 'Go to the Forest Stone', { close: true }),
  button('shrines', 'Forest Stone', 'forgetStone', 'Forget the Forest Stone was found'),

  button('shrines', 'Old Bramble', 'brambleWake', 'Wake Old Bramble here', { close: true }),
  button('shrines', 'Old Bramble', 'brambleAway', 'Send Old Bramble away', { close: true }),
  button('shrines', 'Old Bramble', 'forestHeart', 'Give / take the Forest Heart'),

  toggle('info', 'On screen', 'overlay', 'Info overlay', { look: true }),
  button('info', 'On screen', 'copyInfo', 'Copy as text', { look: true }),

  ...SHOW_LAYERS.map(([id, label]) => toggle('show', 'Draw over the game', 'show_' + id, label, { look: true })),

  slider('time', 'Clock', 'hour', 'Hour', 0, 23),
  button('time', 'Clock', 'day', 'Make it day', { close: true }),
  button('time', 'Clock', 'night', 'Make it night', { close: true }),
  choice('time', 'Clock', 'speed', 'Time speed', [[0, 'x0 freeze'], [1, 'x1'], [10, 'x10'], [60, 'x60']]),
  choice('time', 'Weather', 'weather', 'Weather', [['', 'Usual'], ['rain', 'Rain'], ['snow', 'Snow'], ['clear', 'Clear']]),
  slider('time', 'Weather', 'weatherStrength', 'Strength', 10, 100, { step: 10 }),
  toggle('time', 'The game', 'pause', 'Pause the game', { look: true }),
  button('time', 'The game', 'step', 'Step one frame'),
  toggle('time', 'The game', 'slow', 'Slow motion'),

  slider('player', 'Body', 'hearts', 'Hearts', 0, 15),
  slider('player', 'Body', 'maxHearts', 'Most hearts', 10, 15),
  slider('player', 'Body', 'hunger', 'Food', 0, 100),
  slider('player', 'Body', 'energy', 'Energy', 0, 100),
  button('player', 'Body', 'fire', 'Set on fire', { close: true }),
  button('player', 'Body', 'hurt', 'Hurt one heart'),
  button('player', 'Body', 'die', 'Die', { close: true }),
  button('player', 'Body', 'respawn', 'Respawn', { close: true }),
  button('player', 'Body', 'clearEffects', 'Clear effects'),
  choice('player', 'Things', 'armor', 'Armor', [['', 'None'], ['copper', 'Copper'], ['iron', 'Iron'], ['gold', 'Gold'], ['diamond', 'Diamond']]),
  button('player', 'Things', 'items', 'Give any item', { look: true }),
  button('player', 'Things', 'fillBag', 'Fill the bag'),
  button('player', 'Things', 'emptyBag', 'Empty the bag'),
  button('player', 'Things', 'wornTools', 'Tools nearly broken'),
  item('player', 'Go to', 'goto', 'gotoXY', 'Go to x, y', { close: true }),
  ...BIOME_NAMES.map((name, i) => button('player', 'Go to', 'biome' + i, name, { close: true })),
  button('player', 'Go to', 'gotoVillage', 'Village', { close: true }),
  button('player', 'Go to', 'gotoDungeon', 'Treasure cave', { close: true }),
  button('player', 'Go to', 'gotoLava', 'Lava', { close: true }),
  button('player', 'Go to', 'gotoSky', 'High in the sky', { close: true }),
  button('player', 'Go to', 'gotoSeam', 'World seam', { close: true }),
  button('player', 'Go to', 'setHome', 'Set home here'),

  choice('creatures', 'Spawn', 'count', 'How many', [[1, '1'], [5, '5'], [20, '20']], { look: true }),
  ...SPAWN_EGG_IDS.map(id => button('creatures', 'Spawn', id, SPAWN_EGGS[id].called, { close: true })),
  button('creatures', 'Friends', 'tame', 'Tame the nearest'),
  ...[['sit', 'sits'], ['munch', 'munches'], ['nap', 'naps'], ['rear', 'stands up'], ['walk', 'walks']]
    .map(([s, word]) => button('creatures', 'Nearest red panda', 'panda_' + s, 'Panda ' + word, { close: true })),
  button('creatures', 'All creatures', 'hostile', 'Make a monster appear', { close: true }),
  button('creatures', 'All creatures', 'removeAll', 'Remove them all'),
  toggle('creatures', 'All creatures', 'freeze', 'Freeze creatures'),

  button('build', 'Farming', 'grow', 'Grow all crops now'),
  toggle('build', 'Farming', 'dry', 'Keep crops dry'),
  button('build', 'Farming', 'fell', 'Fell the nearest tree', { close: true }),
  button('build', 'Farming', 'water', 'Run water ticks'),
  button('build', 'Building', 'allBuilds', `Place all ${PREFABS.length} builds in a row`, { close: true }),
  button('build', 'Building', 'room', 'Check the room here', { look: true }),

  button('progress', 'Milestones', 'awardsAll', 'Unlock them all'),
  button('progress', 'Milestones', 'awardsNone', 'Lock them all'),
  button('progress', 'Recipes', 'recipesAll', 'Unlock every recipe'),
  button('progress', 'Recipes', 'recipesNone', 'Lock the recipes'),
  button('progress', 'Map', 'mapAll', 'Show all the map'),
  button('progress', 'Map', 'mapNone', 'Hide the map'),
  button('progress', 'World', 'moveIn', 'Villager moves in'),
  button('progress', 'World', 'tour', 'Quick tour again', { close: true }),

  ...[
    ['st_dying', 'Almost dead at night'], ['st_boss', 'Full armor, boss ready'], ['st_starving', 'Starving'],
    ['st_water', 'Under water, worn out'], ['st_cave', 'Deep cave with torches'], ['st_lava', 'Beside lava'],
    ['st_village', 'Village at noon'], ['st_new', 'New player'], ['st_late', 'Late game kit'],
  ].map(([id, label]) => button('states', 'Ready-made situations', id, label, { close: true })),

  item('saves', 'Copies of this world', 'saves', 'saves', 'Saved states'),
];

export const getOption = (id) => DEBUG_OPTIONS.find(o => o.id === id) || null;
