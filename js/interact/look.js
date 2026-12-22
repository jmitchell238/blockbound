/** Clothes for looks: swatches and the small saved record. Pure. */

/** The first of each is how he has always looked. */
export const SWATCHES = {
  hair: ['#80462a', '#2f2a30', '#e0b04a', '#c8561f', '#4a2c1c', '#9a9aa2', '#d9669a', '#3f74c0'],
  shirt: ['#ea6340', '#4a9be0', '#5cb85c', '#f0b429', '#9b59b6', '#e05c8a', '#e8e4da', '#45505e'],
  trousers: ['#4373b8', '#4a4f5c', '#7a5a3a', '#5f8a4a', '#b0483c', '#7d5aa8', '#c2a86e', '#2f3f66'],
  boots: ['#8a5530', '#33302e', '#b0482f', '#3f6f4a', '#3b5f9c', '#d0a050', '#8a4f8f', '#d8d4cc'],
  hatColour: ['#d9453a', '#3f74c0', '#4c9a4c', '#f0b429', '#9b59b6', '#e05c8a', '#e8e4da', '#45505e'],
};

export const HATS = ['none', 'cap', 'straw', 'beanie', 'crown'];
export const HAT_NAMES = ['No hat', 'Cap', 'Straw', 'Beanie', 'Crown'];

/** A saved look with only real, non-default choices, or null for today's look. */
export function cleanLook(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const key of Object.keys(SWATCHES)) {
    const v = raw[key] | 0;
    if (v > 0 && v < SWATCHES[key].length) out[key] = v;
  }
  const hat = raw.hat | 0;
  if (hat > 0 && hat < HATS.length) out.hat = hat;
  if (raw.hideArmour) out.hideArmour = true;
  return Object.keys(out).length ? out : null;
}

export function setLook(look, key, value) {
  return cleanLook({ ...look, [key]: value });
}
