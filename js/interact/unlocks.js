/** Which recipes the player has discovered, and what to try next. Pure. */
import { BLOCK } from '../content/blocks.js';
import { RECIPES } from '../content/recipes.js';

const VISIBLE = RECIPES.filter(r => !r.hidden);

export function recipeUnlocked(recipe, known) {
  if (!known) return false;
  return !!((recipe.in[0] && known[recipe.in[0][0]]) || known[recipe.out[0]]);
}

export function unlockedRecipes(known, creative) {
  return creative ? VISIBLE : VISIBLE.filter(r => recipeUnlocked(r, known));
}

function eachSlot(arrays, fn) {
  for (const arr of arrays) {
    if (!arr) continue;
    for (const s of arr) if (s) fn(s.id);
  }
}

/**
 * First look at a world: everything already owned counts, without announcement.
 * An old save (`deep`) also gets whatever it took to make those things; a new
 * world's starter kit does not, so there is still something to discover.
 */
export function seedKnown(meta, inv, deep = true) {
  const known = Object.create(null);
  const learn = (id) => {
    if (known[id]) return;
    known[id] = 1;
    if (!deep) return;
    for (const r of VISIBLE) {
      if (r.out[0] === id) for (const [need] of r.in) learn(need);
    }
  };
  eachSlot([inv.hotbar, inv.bag, inv.worn, ...Object.entries(meta.chests || {})
    .filter(([k]) => !(meta.treasure && meta.treasure[k])).map(([, v]) => v)], learn);
  meta.known = known;
  meta.fresh = Object.create(null);
  return known;
}

/**
 * Note everything now carried. Returns the recipes this newly revealed and
 * marks them fresh (1 = not yet noticed, 2 = menu opened but not looked at).
 */
export function learnFromInventory(meta, inv) {
  if (!meta.known) { seedKnown(meta, inv); return []; }
  const known = meta.known;
  let added = null;
  eachSlot([inv.hotbar, inv.bag, inv.worn], (id) => {
    if (known[id]) return;
    if (!added) added = VISIBLE.filter(r => !recipeUnlocked(r, known));
    known[id] = 1;
  });
  if (!added) return [];
  const fresh = added.filter(r => recipeUnlocked(r, known));
  if (!meta.fresh) meta.fresh = Object.create(null);
  for (const r of fresh) meta.fresh[r.id] = 1;
  return fresh;
}

export const shortName = (recipe) => recipe.name.replace(/\s*×\d+$/, '');

export function unlockMessage(recipes) {
  if (!recipes.length) return '';
  return recipes.length === 1
    ? 'New recipe: ' + shortName(recipes[0])
    : recipes.length + ' new recipes!';
}

const PICKS = ['wood_pick', 'stone_pick', 'iron_pick', 'gold_pick'];

/** One line of advice worked out from what has been found. Null when done. */
export function nextStep(known) {
  if (!known) return null;
  const has = (...ids) => ids.some(id => known[id]);
  const pickFrom = (i) => has(...PICKS.slice(i));
  const step = (text, recipe) => ({ text: 'Next: ' + text, recipe: recipe || null });

  if (!pickFrom(0) || !has(BLOCK.WORKBENCH)) {
    if (!has(BLOCK.WOOD, BLOCK.PLANKS)) return step('chop a tree for Wood');
    if (!has(BLOCK.PLANKS)) return step('make Planks', 'planks');
    if (!has(BLOCK.WORKBENCH)) return step('make a Workbench', 'workbench');
    if (!has('stick')) return step('make Sticks', 'stick');
    return step('make a Wood Pickaxe', 'wood_pick');
  }
  if (!pickFrom(1)) {
    if (!has(BLOCK.STONE)) return step('dig down and mine Stone');
    return step('make a Stone Pickaxe', 'stone_pick');
  }
  if (!has(BLOCK.TORCH)) {
    if (!has(BLOCK.COAL)) return step('find Coal (black spots in stone)');
    return step('make Torches', 'torch');
  }
  if (!pickFrom(2)) {
    if (!has(BLOCK.FURNACE)) return step('make a Furnace', 'furnace');
    if (!has('iron_ingot')) {
      if (!has(BLOCK.IRON)) return step('find Iron Ore deeper down');
      return step('smelt an Iron Ingot', 'smelt_iron');
    }
    return step('make an Iron Pickaxe', 'iron_pick');
  }
  if (!has('gold_pick')) {
    if (!has('gold_ingot')) {
      if (!has(BLOCK.GOLD)) return step('find Gold Ore far below');
      return step('smelt a Gold Ingot', 'smelt_gold');
    }
    return step('make a Gold Pickaxe', 'gold_pick');
  }
  return null;
}
