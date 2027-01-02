/**
 * Mutable world circumference. applyWorldSize changes WORLD_W for gen/load.
 * Importers must read getWorldW() or the live WORLD_W binding via import.
 */

export const WORLD_SIZE_PRESETS = [
  { id: 'tour',     name: 'Tour',     w: 1024,  blurb: '~3 min lap',   default: false },
  { id: 'standard', name: 'Standard', w: 4096,  blurb: '~12 min lap',  default: true },
  { id: 'vast',     name: 'Vast',     w: 8192,  blurb: '~25 min lap',  default: false },
  { id: 'epic',     name: 'Epic',     w: 16384, blurb: 'Blockheads 1×', default: false },
];

/** The heights a world may have. Every world had the first until tall ones. */
export const WORLD_HEIGHTS = [128, 320];

/** The height of a world made now. Worlds there already keep their own. */
export const NEW_WORLD_H = 320;

/** A stored height, fit to use. Absent or not allowed reads as 128. */
export const heightOf = (h) => (WORLD_HEIGHTS.includes(h) ? h : 128);

/**
 * The rows of the world in force, counted from the top. A taller world is the
 * 128-row one with more sky on top: every row that belongs to the land lies
 * ROW_DROP lower. The sky's ceiling (SKY_LIMIT) stays where it is.
 */
export let WORLD_H;
export let ROW_DROP;
/** Approximate sea / surface band. */
export let SURFACE_Y;
/** Magma starts near the bottom (impassable heat zone). */
export let MAGMA_Y;
/** The sea's top row: two rows under ordinary ground. */
export let SEA_TOP;
/** Ground at this row or higher up wears snow (not in the desert). */
export let SNOW_LINE;
/** Ground at this row or higher up shows patches of bare rock. */
export let ROCK_LINE;
/** The highest and the lowest that new ground is ever shaped. */
export let HIGHEST;
export let LOWEST;

function setRows(height) {
  WORLD_H = height;
  ROW_DROP = height - 128;
  SURFACE_Y = 36 + ROW_DROP;
  MAGMA_Y = height - 8;
  SEA_TOP = SURFACE_Y + 3;
  SNOW_LINE = 22 + ROW_DROP;
  ROCK_LINE = 27 + ROW_DROP;
  HIGHEST = 13 + ROW_DROP;
  LOWEST = 58 + ROW_DROP;
}
setRows(128);

/** Mutable so New World size / load can change circumference without rewrite. */
export let WORLD_W = 4096;

/** Widths only a shrine may be. Not presets, so no save of one is ever opened. */
const SHRINE_WIDTHS = [256, 512];

/**
 * Width and height are always set together, so that no height is ever left
 * over from another world.
 */
export function applyWorldSize(w, { shrine = false, height = 128 } = {}) {
  setRows(heightOf(height));
  const n = w | 0;
  const allowed = WORLD_SIZE_PRESETS.some(p => p.w === n) || (shrine && SHRINE_WIDTHS.includes(n));
  WORLD_W = allowed ? n : 4096;
  return WORLD_W;
}

export function worldSizePreset(idOrW) {
  return WORLD_SIZE_PRESETS.find(p => p.id === idOrW || p.w === idOrW)
    || WORLD_SIZE_PRESETS.find(p => p.default)
    || WORLD_SIZE_PRESETS[1];
}

export function getWorldW() {
  return WORLD_W;
}
