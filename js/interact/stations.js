import { BLOCK, BENCHES, isDecor } from '../content/blocks.js';
import { RECIPES } from '../content/recipes.js';
import { familyOf } from './unlocks.js';
import { isTool, isFood } from '../content/tools.js';
import { countItem } from '../inventory/inventory.js';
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

export function availableRecipesAt(inv, world, px, py) {
  return allRecipesForUi(world, px, py)
    .filter(row => row.stationOk)
    .map(row => row.recipe);
}

/** @deprecated alias — use availableRecipesAt */
export function availableRecipes(inv, world, px, py) {
  return availableRecipesAt(inv, world, px, py);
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

export function allRecipesForUi(world, px, py) {
  return RECIPES.filter(r => !r.hidden).map(r => (
    { recipe: r, stationOk: stationAvailable(world, px, py, r.station) }
  ));
}

export function recipesInTab(tabId, world, px, py) {
  const all = allRecipesForUi(world, px, py);
  if (tabId === 'all') return all;
  return all.filter(row => recipeTabId(row.recipe) === tabId);
}

export function missingMaterials(inv, recipe) {
  const miss = [];
  for (const [id, n] of recipe.in) {
    const have = countItem(inv, id);
    if (have < n) miss.push({ id, need: n, have });
  }
  return miss;
}

export function stationHint(station) {
  return STATION_NAMES[station] ? 'Needs a ' + STATION_NAMES[station] + ' close by' : '';
}
