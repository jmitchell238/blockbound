/** How long a block takes with a tool, and whether anything comes out of it. Pure. */
import { BLOCK_META } from '../content/blocks.js';
import { MATERIALS, ROCK_LEVEL } from '../content/materials.js';
import { TOOLS } from '../content/tools.js';
import { toolPowerFor } from '../inventory/inventory.js';

// Anything that is not a pick, on stone or ore.
const HAND_SPEED = 0.4;
// Too weak a tool: slower the harder the ore, and never as long as WEAK_MAX.
const WEAK_MAX = 3;
const WEAK_HALF = 0.45;
// Very quick digs are squeezed, not cut off, so a better tool is still quicker.
const FLOOR = 0.12;
const SQUEEZE_UNDER = 0.24;

const PICKS = MATERIALS.filter(m => m.tools && m.tools.pick);
const pickRow = (toolId) => PICKS.find(m => m.id + '_pick' === toolId);

export const pickLevel = (toolId) => pickRow(toolId)?.level || 0;
export const getsDrop = (toolId, blockId) => pickLevel(toolId) >= (ROCK_LEVEL[blockId] || 0);

export function digSeconds(toolId, blockId) {
  const hard = BLOCK_META[blockId].mine;
  if (blockId in ROCK_LEVEL) {
    const t = hard / (pickRow(toolId)?.digSpeed || HAND_SPEED);
    return getsDrop(toolId, blockId) ? t : WEAK_MAX * t / (t + WEAK_HALF);
  }
  const t = hard / Math.max(0.5, toolPowerFor(toolId, blockId));
  return t >= SQUEEZE_UNDER ? t : FLOOR + t * (SQUEEZE_UNDER - FLOOR) / SQUEEZE_UNDER;
}

/** Whether tool `a` is the better one of the two for this block. */
export function betterDig(a, b, blockId) {
  const gets = getsDrop(a, blockId);
  if (gets !== getsDrop(b, blockId)) return gets;
  return digSeconds(a, blockId) < digSeconds(b, blockId);
}

/** 'coal', 'iron'... for an ore block. */
export const oreWord = (blockId) => BLOCK_META[blockId].name.replace(/ Ore$/, '').toLowerCase();

/** 'a Stone Pickaxe' / 'an Iron Pickaxe': the weakest pick that gets this ore. */
export function pickNeeded(blockId) {
  const m = PICKS.find(p => p.level >= (ROCK_LEVEL[blockId] || 0));
  const name = TOOLS[m.id + '_pick'].name;
  return (/^[AEIOU]/.test(name) ? 'an ' : 'a ') + name;
}

export const needPickWords = (blockId) => `You need ${pickNeeded(blockId)} to get ${oreWord(blockId)}`;
