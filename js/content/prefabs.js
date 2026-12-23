/**
 * The catalog of instant builds (Cheats > Build). Each entry has an id, a name,
 * a group, one plain line, and a `grid` drawn the first time it is asked for;
 * the drawings are in builds/, the rules they must pass in tests/builds.test.mjs.
 */
import { TREEHOUSES } from './builds/treehouses.js';
import { HOUSES } from './builds/houses.js';
import { CASTLES } from './builds/castles.js';
import { FARM } from './builds/farm.js';
import { TOWN } from './builds/town.js';
import { FUN } from './builds/fun.js';
import { BRIDGES } from './builds/bridges.js';
import { SECRET } from './builds/secret.js';

import { FANTASY } from './builds/fantasy.js';
import { STATUES } from './builds/statues.js';
import { SNOW } from './builds/snow.js';
import { BAMBOO } from './builds/bamboo.js';

export const PREFABS = [...TREEHOUSES, ...HOUSES, ...CASTLES, ...FARM, ...TOWN, ...FUN, ...BRIDGES, ...SECRET,
  ...FANTASY, ...STATUES, ...SNOW, ...BAMBOO];

export function getPrefab(id) {
  return PREFABS.find(p => p.id === id) || null;
}
