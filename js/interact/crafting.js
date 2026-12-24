/** Crafting from the player's pockets plus nearby chests, and the recipe list behind the menu. Pure. */
import { BLOCK, BENCHES, WOODS, benchLevel, oakOf } from '../content/blocks.js';
import { RECIPES, BENCH_UPGRADES } from '../content/recipes.js';
import { TOOLS, isTool } from '../content/tools.js';
import { getTile, setTile, wrapDeltaX, wrapX } from '../world/index.js';
import { addItem, removeItem, countItem, countFor, removeFor, takes, takeOrder } from '../inventory/inventory.js';
import { nearBlock } from './use.js';
import { CRAFT_TABS, recipeTabId, stationAvailable } from './stations.js';
import { recipeUnlocked, unlockedRecipes, familyOf } from './unlocks.js';

export const CHEST_REACH = 6;
/** Craft for Free: set each frame from the cheat switch. */
export const craftRules = { free: false };

/** Slot arrays of the chests close enough to craft from. */
export function nearbyChests(world, px, py, reach = CHEST_REACH) {
  const out = [];
  const chests = world && world.meta && world.meta.chests;
  if (!chests) return out;
  for (const key in chests) {
    const [x, y] = key.split(',').map(Number);
    if (Math.hypot(wrapDeltaX(px, x + 0.5), (py - 0.5) - (y + 0.5)) > reach) continue;
    if (oakOf(getTile(world, x, y)) !== BLOCK.CHEST) continue;
    // Treasure stays shut until the player opens it.
    if (world.meta.treasure && world.meta.treasure[key]) continue;
    out.push(chests[key]);
  }
  return out;
}

export function chestCount(chests, id, exact) {
  let n = 0;
  for (const arr of chests) for (const s of arr) if (s && takes(id, s.id, exact)) n += s.count;
  return n;
}

export function missingFor(inv, chests, recipe, batches = 1) {
  const miss = [];
  if (craftRules.free) return miss;
  for (const [id, n, exact] of recipe.in) {
    const have = countFor(inv, id, exact) + chestCount(chests, id, exact);
    if (have < n * batches) miss.push({ id, exact, need: n * batches, have });
  }
  return miss;
}

/** Most batches the materials allow, ignoring room. */
export function materialBatches(inv, chests, recipe) {
  if (craftRules.free) return 99;
  let max = Infinity;
  for (const [id, n, exact] of recipe.in) {
    max = Math.min(max, Math.floor((countFor(inv, id, exact) + chestCount(chests, id, exact)) / n));
  }
  return Number.isFinite(max) ? max : 0;
}

const copy = (arr) => arr.map(s => (s ? { ...s } : null));

/** Use up one batch's materials, pockets first. */
export function takeMaterials(inv, chests, recipe) {
  if (craftRules.free) return;
  for (const [id, n, exact] of recipe.in) {
    const own = Math.min(n, countFor(inv, id, exact));
    if (own) removeFor(inv, id, own, exact);
    let rest = n - own;
    for (const fits of takeOrder(id, exact)) {
      for (const arr of chests) {
        for (let i = arr.length - 1; i >= 0 && rest > 0; i--) {
          const s = arr[i];
          if (!s || !fits(s.id)) continue;
          const take = Math.min(s.count, rest);
          s.count -= take;
          rest -= take;
          if (s.count <= 0) arr[i] = null;
        }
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
 * Which wood of one thing to offer: one that can be made now (the wood he last
 * picked first), else that pick, else the one he is closest to having.
 */
function bestKind(rows, wood, held) {
  const picked = rows.find(r => r.recipe.wood === wood || (!r.recipe.wood && wood === 'oak'));
  if (picked && picked.can) return picked;
  const can = rows.find(r => r.can);
  if (can) return can;
  if (picked) return picked;
  const share = (r) => r.recipe.in.reduce((t, [id, n, exact]) => t + Math.min(1, held(id, exact) / n), 0) / r.recipe.in.length;
  return rows.reduce((a, b) => (share(b) > share(a) ? b : a));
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
  // One tile for each thing: its woods are kept together behind it.
  const families = new Map();
  for (const r of all) {
    const key = familyOf(r.recipe);
    if (!families.has(key)) families.set(key, []);
    families.get(key).push(r);
  }
  for (const rows of families.values()) rows.sort((a, b) => WOODS.indexOf(a.recipe.wood || 'oak') - WOODS.indexOf(b.recipe.wood || 'oak'));
  const held = (id, exact) => countFor(inv, id, exact) + chestCount(chests, id, exact);
  const tiles = [...families.values()].sort((a, b) => ORDER.get(familyOf(a[0].recipe)) - ORDER.get(familyOf(b[0].recipe)))
    .map(rows => {
      const shown = rows.find(r => r.recipe.id === ui.craftSelected) || bestKind(rows, ui.craftWood, held);
      return { ...shown, can: rows.some(r => r.can), fresh: rows.some(r => r.fresh), kinds: rows.length,
        woods: rows.map(r => r.recipe.wood || 'oak') };
    });
  const tabs = CRAFT_TABS.filter(t => t.id === 'all' || tiles.some(r => recipeTabId(r.recipe) === t.id));
  const tab = tabs.some(t => t.id === ui.craftTab) ? ui.craftTab : 'all';
  const inTab = tiles.filter(r => tab === 'all' || recipeTabId(r.recipe) === tab);
  const list = inTab.filter(r => r.can).concat(ui.craftCanOnly ? [] : inTab.filter(r => !r.can));
  // A recipe reached by a jump stays chosen even if a filter hides its tile.
  const upgrade = benchUpgrade(world, player, ui.benchAt);
  const selected = (upgrade && upgrade.id === ui.craftSelected && row(upgrade))
    || list.find(r => r.recipe.id === ui.craftSelected)
    || all.find(r => r.recipe.id === ui.craftSelected)
    || list[0] || null;
  const count = selected && ui.craftCountFor === selected.recipe.id ? Math.max(1, ui.craftCount | 0) : 1;
  const woods = (selected && families.get(familyOf(selected.recipe))) || [];
  return { all, tabs, tab, list, selected, count, chests, upgrade, woods: woods.length > 1 ? woods : [] };
}

const ORDER = new Map(RECIPES.map((r, i) => [r.id, i]));

/** The recipe to show for a thing named by its oak recipe, when a hint or ingredient asks for any wood. */
export function anyWoodRecipe(inv, world, player, ui, creative, id) {
  const view = craftView(inv, world, player, { ...ui, craftSelected: null, craftTab: 'all', craftCanOnly: false }, creative);
  const tile = view.list.find(r => familyOf(r.recipe) === id);
  return tile ? tile.recipe.id : id;
}

/** The unlocked recipe that makes `id`, if any; failing that the same thing in another wood. */
export function recipeFor(id, known, creative) {
  const open = (r) => !r.hidden && (creative || recipeUnlocked(r, known));
  return RECIPES.find(r => r.out[0] === id && open(r))
    || RECIPES.find(r => oakOf(r.out[0]) === id && open(r)) || null;
}
