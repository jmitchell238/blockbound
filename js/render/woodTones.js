/**
 * The colors each kind of wood is painted in. The furniture painters read
 * WOOD, so the same drawing makes an oak, a pine or a spruce one.
 */
export const TONES = {
  oak: { hi: '#efcc92', light: '#d9a865', base: '#bd8748', shade: '#96652f', deep: '#653d22', board: '#e0b878', boardHi: '#f2d29a', boardLine: '#c99c5c' },
  pine: { hi: '#f7b078', light: '#e8894a', base: '#c96430', shade: '#9c4722', deep: '#6a2c15', board: '#ee9c5c', boardHi: '#f9ba80', boardLine: '#c4682e' },
  spruce: { hi: '#a88c7c', light: '#866858', base: '#66493d', shade: '#4a332c', deep: '#2e1e1a', board: '#8c6e5e', boardHi: '#a68878', boardLine: '#63483c' },
};

export let WOOD = TONES.oak;

/** Run a painter with another wood's colors. */
export function inTone(wood, paint) {
  const before = WOOD;
  WOOD = TONES[wood] || TONES.oak;
  try {
    return paint();
  } finally {
    WOOD = before;
  }
}
