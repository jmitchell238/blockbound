/** Crafting from the player's pockets plus nearby chests, and the recipe list behind the menu. Pure. */
import { BLOCK, BENCHES, benchLevel } from '../content/blocks.js';
import { RECIPES, BENCH_UPGRADES } from '../content/recipes.js';
import { TOOLS, isTool } from '../content/tools.js';
import { getTile, setTile, wrapDeltaX, wrapX } from '../world/index.js';
import { addItem, removeItem, countItem, countFor, removeFor, takes } from '../inventory/inventory.js';
import { nearBlock } from './use.js';
import { CRAFT_TABS, recipeTabId, stationAvailable } from './stations.js';
import { recipeUnlocked, unlockedRecipes } from './unlocks.js';

export const CHEST_REACH = 6;

/** Slot arrays of the chests close enough to craft from. */
export function nearbyChests(world, px, py, reach = CHEST_REACH) {
  const out = [];
  const chests = world && world.meta && world.meta.chests;
  if (!chests) return out;
  for (const key in chests) {
    const [x, y] = key.split(',').map(Number);
    if (Math.hypot(wrapDeltaX(px, x + 0.5), (py - 0.5) - (y + 0.5)) > reach) continue;
    if (getTile(world, x, y) !== BLOCK.CHEST) continue;
    // Treasure stays shut until the player opens it.
    if (world.meta.treasure && world.meta.treasure[key]) continue;
    out.push(chests[key]);
  }
  return out;
}

export function chestCount(chests, id) {
  let n = 0;
  for (const arr of chests) for (const s of arr) if (s && takes(id, s.id)) n += s.count;
  return n;
}

export function missingFor(inv, chests, recipe, batches = 1) {
  const miss = [];
  for (const [id, n] of recipe.in) {
    const have = countFor(inv, id) + chestCount(chests, id);
    if (have < n * batches) miss.push({ id, need: n * batches, have });
  }
  return miss;
}

/** Most batches the materials allow, ignoring room. */
export function materialBatches(inv, chests, recipe) {
  let max = Infinity;
  for (const [id, n] of recipe.in) {
    max = Math.min(max, Math.floor((countFor(inv, id) + chestCount(chests, id)) / n));
  }
  return Number.isFinite(max) ? max : 0;
}

const copy = (arr) => arr.map(s => (s ? { ...s } : null));

/** Use up one batch's materials, pockets first. */
export function takeMaterials(inv, chests, recipe) {
  for (const [id, n] of recipe.in) {
    const own = Math.min(n, countFor(inv, id));
    if (own) removeFor(inv, id, own);
    let rest = n - own;
    for (const arr of chests) {
      for (let i = arr.length - 1; i >= 0 && rest > 0; i--) {
        const s = arr[i];
        if (!s || !takes(id, s.id)) continue;
        const take = Math.min(s.count, rest);
        s.count -= take;
        rest -= take;
        if (s.count <= 0) arr[i] = null;
      }
    }
  }
}

/** One batch on a scratch copy; false when materials or room run out. */
function applyBatch(inv, chests, recipe) {
  if (missingFor(inv, chests, recipe).length) return false;
  takeMaterials(inv, chests, recipe);
  const [outId, outN] = recipe.out;
  return addItem(inv, outId, isTool(outId) ? 1 : outN) === 0;
}

/** Most batches that fit both the materials and the bag. */
export function maxBatches(inv, chests, recipe) {
  const trial = { hotbar: copy(inv.hotbar), bag: copy(inv.bag) };
  const boxes = chests.map(copy);
  let n = 0;
  while (n < 999) {
    const next = { hotbar: copy(trial.hotbar), bag: copy(trial.bag) };
    const nextBoxes = boxes.map(copy);
    if (!applyBatch(next, nextBoxes, recipe)) break;
    trial.hotbar = next.hotbar;
    trial.bag = next.bag;
    boxes.splice(0, boxes.length, ...nextBoxes);
    n++;
  }
  return n;
}

/** Whether `batches` of a recipe would fit, without making them. */
export function canFit(inv, chests, recipe, batches = 1) {
  const trial = { hotbar: copy(inv.hotbar), bag: copy(inv.bag) };
  const boxes = chests.map(copy);
  for (let i = 0; i < batches; i++) if (!applyBatch(trial, boxes, recipe)) return false;
  return true;
}

/** Make `batches` of a recipe, all of them or none. */
export function craftBatches(inv, chests, recipe, batches = 1) {
  if (batches < 1) return false;
  const trial = { hotbar: copy(inv.hotbar), bag: copy(inv.bag) };
  const boxes = chests.map(copy);
  for (let i = 0; i < batches; i++) {
    if (!applyBatch(trial, boxes, recipe)) return false;
  }
  inv.hotbar.splice(0, inv.hotbar.length, ...trial.hotbar);
  inv.bag.splice(0, inv.bag.length, ...trial.bag);
  chests.forEach((arr, i) => arr.splice(0, arr.length, ...boxes[i]));
  const outId = recipe.out[0];
  if (isTool(outId)) {
    for (const s of inv.hotbar.concat(inv.bag)) {
      if (s && s.id === outId && s.durability == null) s.durability = TOOLS[outId].durability;
    }
  }
  return true;
}

/**
 * The bench within reach that can be made better, as the upgrade's "recipe"
 * with its place. `at` is the bench he tapped; otherwise the best one wins.
 */
export function benchUpgrade(world, player, at) {
  const near = (x, y) => Math.abs(wrapDeltaX(Math.floor(player.x) + 0.5, x + 0.5)) <= 3
    && Math.abs(y - Math.floor(player.y)) <= 3;
  if (at && near(at.x, at.y)) {
    const up = BENCH_UPGRADES.find(u => u.from === getTile(world, at.x, at.y));
    if (up) return { ...up, x: wrapX(at.x), y: at.y };
  }
  for (let level = BENCHES.length - 2; level >= 0; level--) {
    const spot = nearBlock(world, player.x, player.y, BENCHES[level], 3);
    if (spot) return { ...BENCH_UPGRADES[level], x: spot.x, y: spot.y };
  }
  return null;
}

/** Pay and change the bench where it stands, or do nothing at all. */
export function upgradeBench(inv, chests, world, up) {
  if (getTile(world, up.x, up.y) !== up.from || missingFor(inv, chests, up).length) return false;
  takeMaterials(inv, chests, up);
  setTile(world, up.x, up.y, up.out[0]);
  return true;
}

/**
 * Everything the Craft tab shows. Reads only, so drawing and clicking see the
 * same list.
 */
export function craftView(inv, world, player, ui, creative) {
  const meta = world.meta || {};
  const known = meta.known;
  const chests = nearbyChests(world, player.x, player.y);
  const at = {
    hand: true,
    workbench: stationAvailable(world, player.x, player.y, 'workbench'),
    bench2: stationAvailable(world, player.x, player.y, 'bench2'),
    bench3: stationAvailable(world, player.x, player.y, 'bench3'),
    furnace: stationAvailable(world, player.x, player.y, 'furnace'),
    cook: stationAvailable(world, player.x, player.y, 'cook'),
  };
  const row = (recipe) => {
    const stationOk = !!at[recipe.station];
    return {
      recipe,
      stationOk,
      can: stationOk && !missingFor(inv, chests, recipe).length,
      fresh: !!(!creative && meta.fresh && meta.fresh[recipe.id]),
    };
  };
  const all = unlockedRecipes(known, creative).map(row);
  const tabs = CRAFT_TABS.filter(t => t.id === 'all' || all.some(r => recipeTabId(r.recipe) === t.id));
  const tab = tabs.some(t => t.id === ui.craftTab) ? ui.craftTab : 'all';
  const inTab = all.filter(r => tab === 'all' || recipeTabId(r.recipe) === tab);
  const list = inTab.filter(r => r.can).concat(ui.craftCanOnly ? [] : inTab.filter(r => !r.can));
  // A recipe reached by a jump stays chosen even if a filter hides its tile.
  const upgrade = benchUpgrade(world, player, ui.benchAt);
  const selected = (upgrade && upgrade.id === ui.craftSelected && row(upgrade))
    || list.find(r => r.recipe.id === ui.craftSelected)
    || all.find(r => r.recipe.id === ui.craftSelected)
    || list[0] || null;
  const count = selected && ui.craftCountFor === selected.recipe.id ? Math.max(1, ui.craftCount | 0) : 1;
  return { all, tabs, tab, list, selected, count, chests, upgrade };
}

/** The unlocked recipe that makes `id`, if any. */
export function recipeFor(id, known, creative) {
  return RECIPES.find(r => !r.hidden && r.out[0] === id && (creative || recipeUnlocked(r, known))) || null;
}
