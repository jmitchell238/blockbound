/** Sorting, quick moves, splitting and chest shortcuts. Every one keeps the item total. Pure. */
import { SHAPE_MATS, POLISHED, STEP_MATS, BLOCK, isDecor, oakOf } from '../content/blocks.js';
import { TOOLS, FOOD, isTool, isFood, isWeapon, isArmour } from '../content/tools.js';
import { MATERIALS as KINDS_OF_STUFF, ORES, ROCK_LEVEL } from '../content/materials.js';
import { getsDrop, oreWord, pickNeeded } from './digging.js';
import { putOn, takeOff } from './wear.js';
import { itemName } from '../content/items.js';
import { canStack } from '../inventory/inventory.js';
import { isWallItem } from '../content/walls.js';
import { SPAWN_EGGS, isSpawnEgg } from '../content/spawneggs.js';
import { isSeed } from '../content/crops.js';

const INGOTS = KINDS_OF_STUFF.filter(m => m.item);
const MATERIALS = ['stick', ...INGOTS.map(m => m.item)];

function sortGroup(id) {
  if (isArmour(id)) return 1.5;
  if (isWeapon(id)) return 1;
  if (isTool(id) || id === 'boat' || id === 'bucket' || id === 'bucket_water' || id === 'bucket_milk') return 0;
  if (isFood(id)) return 2;
  if (MATERIALS.includes(id)) return 3;
  return isDecor(id) ? 5 : 4;
}

/** Merge stacks and order them, in place. Starred slots stay exactly where they are. */
export function sortSlots(arr) {
  const out = [];
  const stacks = new Map();
  let room = 0;
  for (const s of arr) {
    if (s && s.fav) continue;
    room++;
    if (!s) continue;
    if (!canStack(s.id)) { out.push(s); continue; }
    stacks.set(s.id, (stacks.get(s.id) || 0) + s.count);
  }
  for (const [id, total] of stacks) {
    for (let left = total; left > 0; left -= 99) out.push({ id, count: Math.min(99, left) });
  }
  // Oversized stacks could need more room than there is; leave things be then.
  if (out.length > room) return false;
  out.sort((a, b) => sortGroup(a.id) - sortGroup(b.id)
    || itemName(a.id).localeCompare(itemName(b.id))
    || (b.durability || 0) - (a.durability || 0)
    || b.count - a.count);
  for (let i = 0, n = 0; i < arr.length; i++) {
    if (!(arr[i] && arr[i].fav)) arr[i] = out[n++] || null;
  }
  return true;
}

/**
 * Move one slot into `targets`: top up matching stacks first, then take an
 * empty slot. Whatever does not fit stays put. Returns how many items moved.
 */
export function moveInto(from, i, targets) {
  const s = from[i];
  if (!s) return 0;
  const start = s.count;
  if (canStack(s.id)) {
    for (const to of targets) {
      for (const t of to) {
        if (!t || t === s || t.id !== s.id || t.count >= 99 || s.count <= 0) continue;
        const n = Math.min(99 - t.count, s.count);
        t.count += n;
        s.count -= n;
        if (s.fav) t.fav = true;
      }
    }
  }
  if (s.count <= 0) { from[i] = null; return start; }
  for (const to of targets) {
    const free = to.findIndex(t => !t);
    if (free >= 0) {
      to[free] = s;
      from[i] = null;
      return start;
    }
  }
  return start - s.count;
}

/** Shift-click: hotbar and backpack trade places; with a chest open, to or from it. */
export function quickMove(inv, chest, from, i) {
  if (from === 'chest') return chest ? moveInto(chest, i, [inv.hotbar, inv.bag]) : 0;
  if (from === 'worn') return takeOff(inv, i);
  const src = from === 'hotbar' ? inv.hotbar : inv.bag;
  if (!chest && src[i] && isArmour(src[i].id)) return putOn(inv, src, i);
  return moveInto(src, i, [chest || (from === 'hotbar' ? inv.bag : inv.hotbar)]);
}

/** Send the chest everything it already has some of. Tools and starred things stay with the player. */
export function putMatching(inv, chest) {
  const ids = new Set(chest.filter(Boolean).map(s => s.id));
  let moved = 0;
  for (const src of [inv.hotbar, inv.bag]) {
    for (let i = 0; i < src.length; i++) {
      const s = src[i];
      if (s && ids.has(s.id) && !isTool(s.id) && !s.fav) moved += moveInto(src, i, [chest]);
    }
  }
  return moved;
}

/**
 * Put away into every nearby chest that already holds the same thing.
 * `left` counts what such a chest had no room for.
 */
export function putAway(inv, chests) {
  let moved = 0;
  for (const chest of chests) moved += putMatching(inv, chest);
  const held = new Set();
  for (const chest of chests) for (const s of chest) if (s) held.add(s.id);
  let left = 0;
  for (const s of inv.hotbar.concat(inv.bag)) {
    if (s && !s.fav && !isTool(s.id) && held.has(s.id)) left += s.count;
  }
  return { moved, left };
}

/**
 * Move `n` of one slot onto another: into an empty slot or the same kind.
 * Returns how many went; a different item there takes none.
 */
export function moveSome(from, i, to, j, n) {
  const s = from[i];
  const t = to[j];
  if (!s || t === s) return 0;
  n = Math.min(n, s.count);
  if (!t) {
    if (n === s.count) {
      to[j] = s;
      from[i] = null;
      return n;
    }
    to[j] = { id: s.id, count: n };
  } else {
    if (t.id !== s.id || !canStack(s.id)) return 0;
    n = Math.max(0, Math.min(n, 99 - t.count));
    t.count += n;
    if (s.fav && n === s.count) t.fav = true;
  }
  s.count -= n;
  if (s.count <= 0) from[i] = null;
  return n;
}

/** Returns true when the slot is now starred. */
export function toggleStar(slot) {
  if (slot.fav) delete slot.fav;
  else slot.fav = true;
  return !!slot.fav;
}

export function takeAll(inv, chest) {
  let moved = 0;
  for (let i = 0; i < chest.length; i++) moved += moveInto(chest, i, [inv.hotbar, inv.bag]);
  return moved;
}

/** Swap any slot with a hotbar slot. */
export function swapSlots(a, i, b, j) {
  const t = a[i];
  a[i] = b[j];
  b[j] = t;
}

const BLOCK_USES = {
  [BLOCK.WORKBENCH]: 'Lets you make tools',
  [BLOCK.BENCH2]: 'Makes more kinds of things',
  [BLOCK.BENCH3]: 'Makes the very best things',
  [BLOCK.RED_GLASS]: 'A window with color',
  [BLOCK.YELLOW_GLASS]: 'A window with color',
  [BLOCK.GREEN_GLASS]: 'A window with color',
  [BLOCK.BLUE_GLASS]: 'A window with color',
  [BLOCK.LAMP_POST]: 'A tall light for your street',
  [BLOCK.TRAMPOLINE]: 'Jump on it to bounce high',
  firework: 'Use it outside and look up',
  [BLOCK.FURNACE]: 'Melts ore, sand and clay',
  [BLOCK.CHEST]: 'Keeps your things safe',
  [BLOCK.BED]: 'Sleep until morning',
  [BLOCK.SOFT_BED]: 'Sleep and wake with more food',
  [BLOCK.GOLD_BED]: 'Sleep early, wake full of food',
  [BLOCK.CAMPFIRE]: 'Sit by it to warm up',
  [BLOCK.TORCH]: 'Lights up the dark',
  [BLOCK.LANTERN]: 'A bright, far light',
  [BLOCK.DOOR]: 'Opens and closes',
  [BLOCK.LADDER]: 'Climb up and down',
  [BLOCK.PLATFORM]: 'Stand on it, jump up through it',
  [BLOCK.SIGN]: 'Write words on it',
  [BLOCK.HOUSE_SIGN]: 'Put it in a room, then tap it',
  [BLOCK.TABLE]: 'Walk past it or stand on it',
  [BLOCK.CHAIR]: 'Tap to sit',
  [BLOCK.SHELF]: 'Hangs on a wall',
  [BLOCK.PLANT_POT]: 'Tap it with a seed or plant',
  [BLOCK.BANNER]: 'Hang it from above or on a wall',
  [BLOCK.PICTURE]: 'A picture for your wall',
  [BLOCK.RUG]: 'Covers the floor',
  [BLOCK.PILLAR]: 'Stack them into tall columns',
  [BLOCK.SANDSTONE]: 'A warm building stone',
  ...Object.fromEntries(SHAPE_MATS.flatMap((m, i) => [
    [BLOCK.HALF_WOOD + i, 'Walk up onto it'], [BLOCK.SLOPE_WOOD + i, 'Faces the way you face'],
  ])),
  ...Object.fromEntries(POLISHED.flatMap((m) => [
    [m.block, 'A smooth, shiny building block'], [m.half, 'Walk up onto it'], [m.slope, 'Faces the way you face'],
  ])),
  ...Object.fromEntries([BLOCK.STEPS, ...STEP_MATS.map((m) => m.steps)].map((id) => [id, 'Walk up and down, no jumping'])),
  [BLOCK.TRAPDOOR]: 'A hatch that opens in a floor',
  [BLOCK.IRON_TRAPDOOR]: 'A strong hatch for a floor',
  [BLOCK.BAMBOO]: 'Red pandas love to munch it',
  [BLOCK.ARCH_STONE]: 'A curve under a roof or bridge',
  [BLOCK.ARCH_BRICK]: 'A curve under a roof or bridge',
  [BLOCK.VINE]: 'Hangs down. You can climb it',
  [BLOCK.WALL_LAMP]: 'A warm lamp for your wall',
  [BLOCK.CANDLE]: 'A little light for a table or shelf',
  [BLOCK.FENCE]: 'Keeps animals and monsters out',
  [BLOCK.FENCE_GATE]: 'Opens and closes in a fence',
  [BLOCK.WELL_BUCKET]: 'Hang it over a well. Climb its rope',
  [BLOCK.WELL_POST]: 'Holds the beam of a well',
  wool: 'Soft wool from a sheep',
  egg: 'Cook it at a campfire',
  bucket_milk: 'Drink it and keep the bucket',
  [BLOCK.PORTAL]: 'Jump between your portals',
  [BLOCK.COAL]: 'Fuel. Dig with ' + pickNeeded(BLOCK.COAL),
  ...Object.fromEntries(ORES.map(m => [m.ore.block, 'Melt it. Dig with ' + pickNeeded(m.ore.block)])),
  heart_crystal: 'Use it for one more heart',
  stick: 'Used to make tools',
  ...Object.fromEntries(INGOTS.map(m => [m.item, m.tools ? 'Used to make tools' : 'Used to make armor'])),
  boat: 'Use next to water, then sail',
  fish: 'Cook it at a campfire',
  bucket: 'Scoops up water',
  bucket_water: 'Pour water out',
};

/** 'Gets coal and copper', worked out from the ores so it stays true. */
function pickGets(toolId) {
  const ores = Object.keys(ROCK_LEVEL).map(Number).filter(id => ROCK_LEVEL[id] > 0)
    .sort((a, b) => ROCK_LEVEL[a] - ROCK_LEVEL[b]);
  const got = ores.filter(id => getsDrop(toolId, id)).map(oreWord);
  if (got.length === ores.length) return 'Gets every ore';
  return 'Gets ' + [got.slice(0, -1).join(', '), got[got.length - 1]].filter(Boolean).join(' and ');
}

const TOOL_USES = { fishing_rod: 'Tap water to fish' };
for (const m of KINDS_OF_STUFF) {
  if (m.tools && m.tools.pick) TOOL_USES[m.id + '_pick'] = pickGets(m.id + '_pick') + (m.pickUse || '');
  for (const [kind, use] of Object.entries(m.uses || {})) TOOL_USES[m.id + '_' + kind] = use;
}

/** One short, plain line about an item. */
export function itemInfo(slot) {
  const id = slot.id;
  if (isSpawnEgg(id)) return SPAWN_EGGS[id].info;
  const info = TOOLS[id] && TOOLS[id].info;
  if (info) {
    if (!isArmour(id)) return info;
    const left = slot.durability == null ? 1 : slot.durability / TOOLS[id].durability;
    return info + ' ' + Math.max(1, Math.round(left * 100)) + '% left';
  }
  if (isArmour(id)) {
    const n = TOOLS[id].armour.shields;
    const left = slot.durability == null ? 1 : slot.durability / TOOLS[id].durability;
    return 'Protects: ' + n + (n === 1 ? ' shield. ' : ' shields. ') + Math.max(1, Math.round(left * 100)) + '% left';
  }
  if (isTool(id)) {
    const t = TOOLS[id];
    const use = TOOL_USES[id] || (t.weapon ? 'For fighting' : t.shovel ? 'Digs dirt and sand' : 'Chops wood');
    const left = slot.durability == null ? 1 : slot.durability / t.durability;
    return use + '. ' + Math.max(1, Math.round(left * 100)) + '% left';
  }
  if (isFood(id) && !BLOCK_USES[id]) return 'Fills ' + Math.round(FOOD[id].hunger / 10) + ' hunger';
  if (BLOCK_USES[oakOf(id)]) return BLOCK_USES[oakOf(id)];
  if (isWallItem(id)) return 'Goes behind things';
  if (isSeed(id)) return 'Tap grass or dirt to plant';
  if (id === 'wheat') return 'Bake it at a campfire';
  if (id === 'pumpkin') return 'Makes pumpkin pie';
  return typeof id === 'number' ? 'Build with it' : 'Used for crafting';
}
