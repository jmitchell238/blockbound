/**
 * Auto tool: which carried tool digs a block. Nothing is moved and the chosen
 * hotbar slot never changes; the tool is used (and worn) where it lies. Pure.
 */
import { TOOLS, TOOL_BLOCKS, isTool } from '../content/tools.js';
import { refillSlot, countItem } from '../inventory/inventory.js';
import { getsDrop } from './digging.js';

/** 'pick', 'axe', 'shovel', or null when no tool is worth wearing out on it. */
export function toolKindFor(blockId) {
  return Object.keys(TOOL_BLOCKS).find(kind => TOOL_BLOCKS[kind].includes(blockId)) || null;
}

/**
 * The strongest carried tool for this block as { arr, i, slot }, or null when
 * there is none. One that gets the ore out beats any that does not, and the one
 * in hand wins a tie.
 */
export function chooseTool(inv, blockId) {
  const kind = toolKindFor(blockId);
  if (!kind) return null;
  let best = null;
  const look = (arr, i) => {
    const s = arr[i];
    if (!s || !isTool(s.id) || !s.id.endsWith('_' + kind)) return;
    const gain = best ? getsDrop(s.id, blockId) - getsDrop(best.slot.id, blockId) : 1;
    if (gain > 0 || (!gain && TOOLS[s.id].power > TOOLS[best.slot.id].power)) best = { arr, i, slot: s };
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
