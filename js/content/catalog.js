/** The Creative catalogue's groups and search. Pure. */
import { BLOCK, isDecor, isLog, oakOf } from './blocks.js';
import { FOOD, isArmour, isTool } from './tools.js';
import { SEED_ITEMS } from './crops.js';
import { WALL_ITEMS, WALL_TYPES, wallKind } from './walls.js';
import { itemName } from './items.js';
import { SPAWN_EGGS, isSpawnEgg } from './spawneggs.js';
import { familyOfItem } from './families.js';

export const CREATIVE_TABS = [
  { id: 'all', label: 'All' },
  { id: 'blocks', label: 'Blocks' },
  { id: 'walls', label: 'Walls' },
  { id: 'tools', label: 'Tools' },
  { id: 'wear', label: 'Armor' },
  { id: 'home', label: 'Home' },
  { id: 'decor', label: 'Decor' },
  { id: 'farm', label: 'Farm' },
  { id: 'food', label: 'Food' },
  { id: 'eggs', label: 'Eggs' },
];

const HOME = [BLOCK.WORKBENCH, BLOCK.FURNACE, BLOCK.CHEST, BLOCK.BED, BLOCK.SOFT_BED, BLOCK.GOLD_BED, BLOCK.DOOR, BLOCK.TORCH,
  BLOCK.LANTERN, BLOCK.LADDER, BLOCK.PLATFORM, BLOCK.CAMPFIRE, BLOCK.SIGN, BLOCK.HOUSE_SIGN, BLOCK.PORTAL, BLOCK.FENCE,
  BLOCK.BENCH2, BLOCK.BENCH3, BLOCK.LAMP_POST, BLOCK.TRAMPOLINE, BLOCK.FENCE_GATE,
  BLOCK.TRAPDOOR, BLOCK.IRON_TRAPDOOR];
const FARM = [...SEED_ITEMS, 'sapling', 'wheat', 'pumpkin', 'wool', 'egg'];
const GEAR = ['boat', 'bucket', 'bucket_water', 'heart_crystal', 'firework'];

export function creativeGroup(id) {
  if (isSpawnEgg(id)) return 'eggs';
  if (WALL_ITEMS.includes(id)) return 'walls';
  if (FARM.includes(id)) return 'farm';
  if (isArmour(id)) return 'wear';
  if (isTool(id) || GEAR.includes(id)) return 'tools';
  if (HOME.includes(oakOf(id))) return 'home';
  if (isDecor(id)) return 'decor';
  if (FOOD[id]) return 'food';
  return 'blocks';
}

/** Words a child might type that are not in an item's own name. */
const ALSO = { wear: 'armor', tools: 'tool', food: 'food', farm: 'farm', walls: 'wall', blocks: 'block', decor: 'decor' };

/** 'wood' finds the logs, and what is made straight from any wood. */
function ofWood(id) {
  const from = wallKind(id) ? WALL_TYPES[wallKind(id)].from : id;
  if (typeof from !== 'number') return false;
  const oak = oakOf(from);
  return isLog(from) || oak === BLOCK.PLANKS || oak === BLOCK.HALF_WOOD || oak === BLOCK.SLOPE_WOOD
    || oak === BLOCK.STEPS || oak === BLOCK.TRAPDOOR;
}

/** A typed search looks through every group; otherwise the tab decides. */
export function filterCatalog(list, tab, query) {
  const want = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (want.length) {
    return list.filter(id => {
      const also = isSpawnEgg(id) ? (SPAWN_EGGS[id].family === 'mob' ? 'mob monster' : 'animal') : ALSO[creativeGroup(id)];
      // The name of its family finds a thing too.
      const family = familyOfItem(id);
      const hay = [itemName(id), also, family && family.name, ofWood(id) && 'wood'].filter(Boolean).join(' ').toLowerCase();
      return want.every(w => hay.includes(w));
    });
  }
  return !tab || tab === 'all' ? list.slice() : list.filter(id => creativeGroup(id) === tab);
}
