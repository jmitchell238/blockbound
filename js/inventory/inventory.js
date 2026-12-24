import { TOOLS } from '../content/tools.js';
import { BLOCK, isLeaves, isLog, oakOf } from '../content/blocks.js';
import { isTool } from '../content/tools.js';

export const HOTBAR_SIZE = 8;
export const BAG_SIZE = 24;

export function makeInventory() {
  return {
    hotbar: Array.from({ length: HOTBAR_SIZE }, () => null),
    bag: Array.from({ length: BAG_SIZE }, () => null),
    worn: [null, null, null, null],   // hat, top, trousers, boots
    selected: 0,
    tool: 'hand',
    toolDurability: Infinity,
  };
}

export function makeSlot(id, count) {
  return { id, count: count || 1 };
}

export function addItem(inv, id, count) {
  count = count || 1;
  if (count <= 0) return 0;
  const places = inv.hotbar.concat(inv.bag);
  for (const slot of places) {
    if (slot && slot.id === id && canStack(id) && slot.count < 99) {
      const space = 99 - slot.count;
      const add = Math.min(space, count);
      slot.count += add;
      count -= add;
      if (count <= 0) return 0;
    }
  }
  for (let i = 0; i < inv.hotbar.length && count > 0; i++) {
    if (!inv.hotbar[i]) {
      const add = canStack(id) ? Math.min(99, count) : 1;
      inv.hotbar[i] = makeSlot(id, add);
      count -= add;
    }
  }
  for (let i = 0; i < inv.bag.length && count > 0; i++) {
    if (!inv.bag[i]) {
      const add = canStack(id) ? Math.min(99, count) : 1;
      inv.bag[i] = makeSlot(id, add);
      count -= add;
    }
  }
  return count;
}

/** A slot's saved form. The star is only written when it is set, so old saves are unchanged. */
function copySlot(s) {
  if (!s) return null;
  const out = { id: s.id, count: s.count, durability: s.durability };
  if (s.fav) out.fav = true;
  return out;
}

export function canStack(id) {
  return !isTool(id);
}

export function removeItem(inv, id, count) {
  count = count || 1;
  const takeFrom = (arr) => {
    for (let i = arr.length - 1; i >= 0 && count > 0; i--) {
      const s = arr[i];
      if (!s || s.id !== id) continue;
      const take = Math.min(s.count, count);
      s.count -= take;
      count -= take;
      if (s.count <= 0) arr[i] = null;
    }
  };
  takeFrom(inv.hotbar);
  takeFrom(inv.bag);
  return count === 0;
}

/**
 * Trade one `outId` for one `inId`, or change nothing at all.
 *
 * Removing first and adding after destroys the new item when every slot is
 * taken and the old one came off a stack, so the trade is tried on a copy.
 */
export function swapItem(inv, outId, inId) {
  const copy = (arr) => arr.map(s => (s ? { ...s } : null));
  const trial = { hotbar: copy(inv.hotbar), bag: copy(inv.bag) };
  if (!removeItem(trial, outId, 1) || addItem(trial, inId, 1) > 0) return false;
  inv.hotbar.splice(0, inv.hotbar.length, ...trial.hotbar);
  inv.bag.splice(0, inv.bag.length, ...trial.bag);
  return true;
}

export function countItem(inv, id) {
  let n = 0;
  for (const s of inv.hotbar) if (s && s.id === id) n += s.count;
  for (const s of inv.bag) if (s && s.id === id) n += s.count;
  return n;
}

/**
 * A recipe or a trade that asks for Wood takes a log of any tree, Planks of
 * any kind and Leaves of any tree. `exact` is for the things made in each wood,
 * which want their own.
 */
export const takes = (want, have, exact) => have === want
  || (!exact && ((want === BLOCK.WOOD && isLog(have)) || (want === BLOCK.PLANKS && oakOf(have) === BLOCK.PLANKS)
    || (want === BLOCK.LEAVES && isLeaves(have))));

/** The tests to run over slots, one pass each: plain Leaves go before any other tree's. */
export const takeOrder = (want, exact) => {
  const any = (id) => takes(want, id, exact);
  return want === BLOCK.LEAVES ? [(id) => id === want, any] : [any];
};

export function countFor(inv, want, exact) {
  let n = 0;
  for (const s of inv.hotbar) if (s && takes(want, s.id, exact)) n += s.count;
  for (const s of inv.bag) if (s && takes(want, s.id, exact)) n += s.count;
  return n;
}

/** removeItem for a recipe: the ordinary kind goes first, then the others. */
export function removeFor(inv, want, count, exact) {
  const own = Math.min(count, countItem(inv, want));
  if (own) removeItem(inv, want, own);
  let rest = count - own;
  for (const arr of [inv.hotbar, inv.bag]) {
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (rest <= 0 || !s || !takes(want, s.id, exact)) continue;
      // Taken from this very stack, so no other of the same kind is passed over.
      const n = Math.min(s.count, rest);
      s.count -= n;
      rest -= n;
      if (s.count <= 0) arr[i] = null;
    }
  }
  return rest <= 0;
}

export function selectedSlot(inv) {
  return inv.hotbar[inv.selected] || null;
}

export function selectHotbar(inv, i) {
  if (i >= 0 && i < HOTBAR_SIZE) inv.selected = i;
}

export function getHeldTool(inv) {
  const s = selectedSlot(inv);
  if (s && TOOLS[s.id]) return TOOLS[s.id];
  if (inv.tool && TOOLS[inv.tool]) return TOOLS[inv.tool];
  return TOOLS.hand;
}

/** What you fight with: selected tool/weapon, otherwise bare fists. */
export function getMeleeWeapon(inv) {
  const s = selectedSlot(inv);
  if (s && TOOLS[s.id]) return TOOLS[s.id];
  return TOOLS.hand;
}

export function syncEquippedTool(inv) {
  const s = selectedSlot(inv);
  if (s && isTool(s.id)) {
    inv.tool = s.id;
    inv.toolDurability = s.durability != null ? s.durability : (TOOLS[s.id] && TOOLS[s.id].durability) || 100;
  }
}

export function toolPowerFor(toolId, blockId) {
  const t = TOOLS[toolId] || TOOLS.hand;
  let power = t.power || 1;
  if (t.mineBonus && t.mineBonus.indexOf(blockId) >= 0) power *= 1.35;
  if (t.chops &&
      (isLog(blockId) || isLeaves(blockId) || oakOf(blockId) === BLOCK.PLANKS)) {
    power *= t.chops;
  }
  return power;
}

export function canCraft(inv, recipe) {
  for (const [id, n, exact] of recipe.in) {
    if (countFor(inv, id, exact) < n) return false;
  }
  return true;
}

export function craft(inv, recipe) {
  if (!canCraft(inv, recipe)) return false;
  const [outId, outN] = recipe.out;
  // All-or-nothing, as in swapItem: a full bag must not eat the ingredients.
  const copy = (arr) => arr.map(s => (s ? { ...s } : null));
  const trial = { hotbar: copy(inv.hotbar), bag: copy(inv.bag) };
  for (const [id, n, exact] of recipe.in) removeFor(trial, id, n, exact);
  if (addItem(trial, outId, isTool(outId) ? 1 : outN) > 0) return false;
  inv.hotbar.splice(0, inv.hotbar.length, ...trial.hotbar);
  inv.bag.splice(0, inv.bag.length, ...trial.bag);
  if (isTool(outId)) {
    for (const arr of [inv.hotbar, inv.bag]) {
      for (const s of arr) {
        if (s && s.id === outId && s.durability == null) {
          s.durability = TOOLS[outId].durability;
        }
      }
    }
  }
  return true;
}

export function transferSlot(fromArr, fromI, toArr) {
  const s = fromArr[fromI];
  if (!s) return false;
  for (let i = 0; i < toArr.length; i++) {
    if (toArr[i] && toArr[i].id === s.id && canStack(s.id) && toArr[i].count < 99) {
      const space = 99 - toArr[i].count;
      const move = Math.min(space, s.count);
      toArr[i].count += move;
      s.count -= move;
      if (s.fav) toArr[i].fav = true;
      if (s.count <= 0) { fromArr[fromI] = null; return true; }
    }
  }
  for (let i = 0; i < toArr.length; i++) {
    if (!toArr[i]) {
      toArr[i] = s;
      fromArr[fromI] = null;
      return true;
    }
  }
  return false;
}

export function moveOrSwap(fromArr, fromI, toArr, toI) {
  if (fromI < 0 || fromI >= fromArr.length) return false;
  if (toI < 0 || toI >= toArr.length) return false;
  const a = fromArr[fromI];
  const b = toArr[toI];
  if (!a) return false;
  if (b && a.id === b.id && canStack(a.id) && b.count < 99) {
    const space = 99 - b.count;
    const move = Math.min(space, a.count);
    b.count += move;
    a.count -= move;
    if (a.fav && move > 0) b.fav = true;
    if (a.count <= 0) fromArr[fromI] = null;
    return true;
  }
  fromArr[fromI] = b;
  toArr[toI] = a;
  return true;
}

export function bagUsed(inv) {
  let n = 0;
  for (const s of inv.bag) if (s) n++;
  return n;
}

export function bagFree(inv) {
  return BAG_SIZE - bagUsed(inv);
}

export function stowToBag(inv, hotbarIndex) {
  return transferSlot(inv.hotbar, hotbarIndex, inv.bag);
}

export function takeFromBag(inv, bagIndex) {
  return transferSlot(inv.bag, bagIndex, inv.hotbar);
}

export function serializeInv(inv) {
  const out = {
    hotbar: inv.hotbar.map(copySlot),
    bag: inv.bag.map(copySlot),
    selected: inv.selected,
    tool: inv.tool,
  };
  // Only when something is worn, so older saves are written back unchanged.
  if (inv.worn && inv.worn.some(Boolean)) out.worn = inv.worn.map(copySlot);
  return out;
}

export function deserializeInv(data) {
  const inv = makeInventory();
  if (!data) return inv;
  if (data.hotbar) {
    for (let i = 0; i < HOTBAR_SIZE; i++) {
      const s = data.hotbar[i];
      inv.hotbar[i] = copySlot(s);
    }
  }
  if (data.bag) {
    for (let i = 0; i < BAG_SIZE; i++) {
      const s = data.bag[i];
      inv.bag[i] = copySlot(s);
    }
  }
  if (data.worn) for (let i = 0; i < inv.worn.length; i++) inv.worn[i] = copySlot(data.worn[i]);
  inv.selected = data.selected | 0;
  inv.tool = data.tool || 'hand';
  return inv;
}

/** @deprecated Prefer applyStarterKit from core/difficulty.js */
export function starterKit(inv) {
  addItem(inv, BLOCK.TORCH, 4);
}

/** 'pick', 'axe', 'shovel' or 'sword'. */
function toolKind(id) {
  return String(id).split('_').pop();
}

/**
 * Fill empty hotbar slot `i` from the bag after `id` ran out there: the same
 * block, or for a tool the strongest of its kind. The stack moves, so nothing
 * is made or lost.
 */
export function refillSlot(inv, i, id) {
  if (inv.hotbar[i]) return false;
  let best = -1;
  for (let j = 0; j < inv.bag.length; j++) {
    const s = inv.bag[j];
    if (!s) continue;
    if (isTool(id)) {
      if (!isTool(s.id) || toolKind(s.id) !== toolKind(id)) continue;
      if (best < 0 || TOOLS[s.id].power > TOOLS[inv.bag[best].id].power) best = j;
    } else if (s.id === id) {
      best = j;
      break;
    }
  }
  if (best < 0) return false;
  inv.hotbar[i] = inv.bag[best];
  inv.bag[best] = null;
  return true;
}

/** Use up one placed block, from the selected slot first, refilling it when it empties. */
export function consumePlaced(inv, id) {
  const s = selectedSlot(inv);
  if (!s || s.id !== id) return removeItem(inv, id, 1);
  s.count -= 1;
  if (s.count <= 0) {
    inv.hotbar[inv.selected] = null;
    refillSlot(inv, inv.selected, id);
  }
  return true;
}

/** One use of the selected tool: 'broke', 'replaced' (broke, spare moved in) or null. */
export function wearSelectedTool(inv) {
  const s = selectedSlot(inv);
  if (!s || !isTool(s.id) || TOOLS[s.id].armour || TOOLS[s.id].noWear) return null;
  s.durability = (s.durability != null ? s.durability : TOOLS[s.id].durability) - 1;
  if (s.durability > 0) return null;
  inv.hotbar[inv.selected] = null;
  inv.tool = 'hand';
  if (!refillSlot(inv, inv.selected, s.id)) return 'broke';
  syncEquippedTool(inv);
  return 'replaced';
}

/**
 * Select the first of `ids` that is carried. A bag item is swapped into the
 * hotbar: into an empty slot if there is one, else the selected slot.
 */
export function pickToHotbar(inv, ids) {
  for (const id of ids) {
    const i = inv.hotbar.findIndex(s => s && s.id === id);
    if (i >= 0) {
      inv.selected = i;
      syncEquippedTool(inv);
      return true;
    }
    const j = inv.bag.findIndex(s => s && s.id === id);
    if (j < 0) continue;
    const empty = inv.hotbar.indexOf(null);
    const to = !inv.hotbar[inv.selected] || empty < 0 ? inv.selected : empty;
    const out = inv.hotbar[to];
    inv.hotbar[to] = inv.bag[j];
    inv.bag[j] = out;
    inv.selected = to;
    syncEquippedTool(inv);
    return true;
  }
  return false;
}


/** Take one (or the whole stack) out of the selected slot: { id, count, durability } or null. */
export function takeSelected(inv, all) {
  const s = selectedSlot(inv);
  if (!s) return null;
  const count = all ? s.count : 1;
  const out = { id: s.id, count, durability: s.durability };
  s.count -= count;
  if (s.count <= 0) inv.hotbar[inv.selected] = null;
  // A thrown tool must stop doing its work.
  if (isTool(out.id) && inv.tool === out.id && !countItem(inv, out.id)) inv.tool = 'hand';
  return out;
}
