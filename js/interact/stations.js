import { BLOCK, BENCHES, isDecor } from '../content/blocks.js';
import { familyOf } from './unlocks.js';
import { isTool, isFood } from '../content/tools.js';
import { nearBlock } from './use.js';

export const CRAFT_TABS = [
  { id: 'all', label: 'All' },
  { id: 'blocks', label: 'Blocks' },
  { id: 'tools', label: 'Tools' },
  { id: 'home', label: 'Home' },
  { id: 'decor', label: 'Decor' },
  { id: 'food', label: 'Food' },
  { id: 'smelt', label: 'Smelt' },
];

const BENCH_STATIONS = ['workbench', 'bench2', 'bench3'];

/** What a recipe's station is called, for "Needs a ...". */
export const STATION_NAMES = {
  workbench: 'Workbench', bench2: 'Level 2 Workbench', bench3: 'Level 3 Workbench',
  furnace: 'Furnace', cook: 'Campfire or Furnace',
};

export function stationAvailable(world, px, py, station) {
  if (station === 'hand') return true;
  const level = BENCH_STATIONS.indexOf(station) + 1;
  if (level) return BENCHES.slice(level - 1).some(id => !!nearBlock(world, px, py, id, 3));
  if (station === 'furnace') return !!nearBlock(world, px, py, BLOCK.FURNACE, 3);
  if (station === 'cook') return !!(nearBlock(world, px, py, BLOCK.CAMPFIRE, 3) || nearBlock(world, px, py, BLOCK.FURNACE, 3));
  return false;
}

const HOME = ['workbench', 'furnace', 'chest', 'bed', 'soft_bed', 'gold_bed', 'campfire', 'torch', 'lantern', 'portal', 'house_sign', 'lamp_post', 'trampoline'];

export function recipeTabId(r) {
  if (r.id.startsWith('smelt_')) return 'smelt';
  if (isTool(r.out[0]) || r.id === 'boat' || r.id === 'bucket' || r.id === 'firework') return 'tools';
  if (HOME.includes(familyOf(r))) return 'home';
  if (isDecor(r.out[0])) return 'decor';
  if (isFood(r.out[0])) return 'food';
  return 'blocks';
}

export function stationHint(station) {
  return STATION_NAMES[station] ? 'Needs a ' + STATION_NAMES[station] + ' close by' : '';
}
