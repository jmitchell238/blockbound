/** Which recipes the player has discovered, and what to try next. Pure. */
import { isVillageChest } from '../world/villages.js';
import { BLOCK, BENCHES, isLeaves, isLog, oakOf } from '../content/blocks.js';
import { RECIPES } from '../content/recipes.js';
import { MATERIALS } from '../content/materials.js';

const VISIBLE = RECIPES.filter(r => !r.hidden);

export function recipeUnlocked(recipe, known) {
  if (!known) return false;
  // The better benches' things wait until everything in them has been found.
  if (recipe.station === 'bench2' || recipe.station === 'bench3') {
    return !!(known[recipe.out[0]] || recipe.in.every(([id]) => known[id]));
  }
  return !!((recipe.in[0] && known[recipe.in[0][0]]) || known[recipe.out[0]]);
}

export function unlockedRecipes(known, creative) {
  return creative ? VISIBLE : VISIBLE.filter(r => recipeUnlocked(r, known));
}

/** The woods of one thing share an id: the oak recipe's. */
export const familyOf = (recipe) => recipe.of || recipe.id;

function eachSlot(arrays, fn) {
  for (const arr of arrays) {
    if (!arr) continue;
    for (const s of arr) {
      if (!s) continue;
      fn(s.id);
      // Any log is Wood to a recipe, so it shows the same ones.
      if (isLog(s.id)) fn(BLOCK.WOOD);
      // And planks of any wood are Planks.
      if (oakOf(s.id) === BLOCK.PLANKS) fn(BLOCK.PLANKS);
      // As are any tree's leaves Leaves.
      if (isLeaves(s.id)) fn(BLOCK.LEAVES);
    }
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
    .filter(([k]) => !(meta.treasure && meta.treasure[k]) && !isVillageChest(meta, k)).map(([, v]) => v)], learn);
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
  // Another wood of a thing already on the list is not a new recipe.
  const had = new Set(VISIBLE.filter(r => !added.includes(r)).map(familyOf));
  const fresh = added.filter(r => recipeUnlocked(r, known) && !had.has(familyOf(r)));
  if (!meta.fresh) meta.fresh = Object.create(null);
  for (const r of fresh) meta.fresh[r.id] = 1;
  return fresh.filter((r, i) => fresh.findIndex(q => familyOf(q) === familyOf(r)) === i);
}

export const shortName = (recipe) => recipe.name.replace(/\s*×\d+$/, '');

export function unlockMessage(recipes) {
  if (!recipes.length) return '';
  return recipes.length === 1
    ? 'New recipe: ' + shortName(recipes[0])
    : recipes.length + ' new recipes!';
}

const PICKS = MATERIALS.filter(m => m.tools && !m.debugOnly).map(m => m.id + '_pick');

/** The first jobs in a world, in words. nextStep and the first-day guide both use them. */
export const TASKS = {
  wood: 'chop a tree for Logs',
  planks: 'make Planks',
  bench: 'make a Workbench',
  stick: 'make Sticks',
  pick: 'make a Wood Pickaxe',
  stone: 'dig down and mine Stone',
  coal: 'find Coal (black spots in stone)',
  torch: 'make Torches',
};

/** How far the things found so far take the player. */
export function progress(known) {
  const has = (...ids) => ids.some(id => !!(known && known[id]));
  const pickFrom = (i) => has(...PICKS.slice(i));
  return {
    wood: has(BLOCK.WOOD, BLOCK.PLANKS),
    planks: has(BLOCK.PLANKS),
    bench: has(...BENCHES),
    stick: has('stick'),
    pick: pickFrom(0),
    stonePick: pickFrom(1),
    ironPick: pickFrom(2),
    stone: has(BLOCK.STONE),
    coal: has(BLOCK.COAL),
    torch: has(BLOCK.TORCH),
  };
}

/** One line of advice worked out from what has been found. Null when done. */
export function nextStep(known) {
  if (!known) return null;
  const has = (...ids) => ids.some(id => known[id]);
  const got = progress(known);
  const step = (text, recipe) => ({ text: 'Next: ' + text, recipe: recipe || null });

  if (!got.pick || !got.bench) {
    if (!got.wood) return step(TASKS.wood);
    if (!got.planks) return step(TASKS.planks, 'planks');
    if (!got.bench) return step(TASKS.bench, 'workbench');
    if (!got.stick) return step(TASKS.stick, 'stick');
    return step(TASKS.pick, 'wood_pick');
  }
  if (!got.stonePick) {
    if (!got.stone) return step(TASKS.stone);
    return step('make a Stone Pickaxe', 'stone_pick');
  }
  if (!got.torch) {
    if (!got.coal) return step(TASKS.coal);
    return step(TASKS.torch, 'torch');
  }
  if (!got.ironPick) {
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
