/**
 * Auto tool: which carried tool digs a block. Nothing is moved and the chosen
 * hotbar slot never changes; the tool is used (and worn) where it lies. Pure.
 */
import { BLOCK, COLORS, BENCHES } from '../content/blocks.js';
import { TOOLS, isTool } from '../content/tools.js';
import { refillSlot, countItem } from '../inventory/inventory.js';

const PICK = [BLOCK.STONE, BLOCK.COAL, BLOCK.IRON, BLOCK.GOLD, BLOCK.COPPER, BLOCK.BRICK, BLOCK.FURNACE, BLOCK.MAGMA,
  BLOCK.PILLAR, BLOCK.PLANT_POT, ...COLORS.map((c, i) => BLOCK.RED_TILE + i),
  BLOCK.SANDSTONE, BLOCK.ARCH_STONE, BLOCK.ARCH_BRICK,
  ...[BLOCK.HALF_STONE, BLOCK.SLOPE_STONE, BLOCK.SLOPE_STONE_L].flatMap(id => [id, id + 1, id + 2])];
const AXE = [BLOCK.WOOD, BLOCK.PLANKS, BLOCK.DOOR, BLOCK.DOOR_TOP, BLOCK.CHEST, BLOCK.BED, BLOCK.SOFT_BED, BLOCK.GOLD_BED, ...BENCHES,
  BLOCK.HALF_WOOD, BLOCK.SLOPE_WOOD, BLOCK.SLOPE_WOOD_L, BLOCK.TABLE, BLOCK.CHAIR, BLOCK.HOUSE_SIGN, BLOCK.SHELF, BLOCK.PICTURE, BLOCK.BANNER,
  BLOCK.TRAMPOLINE, BLOCK.LAMP_POST, BLOCK.LAMP_TOP];
const SHOVEL = [BLOCK.DIRT, BLOCK.GRASS, BLOCK.SAND, BLOCK.SNOW, BLOCK.CLAY];

/** 'pick', 'axe', 'shovel', or null when no tool is worth wearing out on it. */
export function toolKindFor(blockId) {
  if (PICK.includes(blockId)) return 'pick';
  if (AXE.includes(blockId)) return 'axe';
  if (SHOVEL.includes(blockId)) return 'shovel';
  return null;
}

/**
 * The strongest carried tool for this block as { arr, i, slot }, or null when
 * there is none. The one in hand wins a tie.
 */
export function chooseTool(inv, blockId) {
  const kind = toolKindFor(blockId);
  if (!kind) return null;
  let best = null;
  const look = (arr, i) => {
    const s = arr[i];
    if (!s || !isTool(s.id) || !s.id.endsWith('_' + kind)) return;
    if (!best || TOOLS[s.id].power > TOOLS[best.slot.id].power) best = { arr, i, slot: s };
  };
  look(inv.hotbar, inv.selected);
  for (let i = 0; i < inv.hotbar.length; i++) look(inv.hotbar, i);
  for (let i = 0; i < inv.bag.length; i++) look(inv.bag, i);
  return best;
}

/** One use of a chosen tool: 'broke', 'replaced' (a spare moved into its hotbar slot) or null. */
export function wearTool(inv, used) {
  const { arr, i, slot } = used;
  if (arr[i] !== slot) return null;
  slot.durability = (slot.durability != null ? slot.durability : TOOLS[slot.id].durability) - 1;
  if (slot.durability > 0) return null;
  arr[i] = null;
  if (inv.tool === slot.id && !countItem(inv, slot.id)) inv.tool = 'hand';
  return arr === inv.hotbar && refillSlot(inv, i, slot.id) ? 'replaced' : 'broke';
}
