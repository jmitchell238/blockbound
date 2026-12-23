/** How a character looks: the choices and the small saved record. Pure. */

/** The first of each is how the hero has always looked. */
export const SWATCHES = {
  skin: ['#f8c9a1', '#fbdcc4', '#ecb58a', '#d69d6c', '#b97c50', '#99613c', '#77482c', '#583420'],
  eyes: ['#7a4322', '#46291a', '#2f74c0', '#3f8a55', '#6d8496', '#8a6a2a', '#7b55a8', '#2a8c8c'],
  hair: ['#80462a', '#2f2a30', '#e0b04a', '#c8561f', '#4a2c1c', '#9a9aa2', '#d9669a', '#3f74c0'],
  shirt: ['#ea6340', '#4a9be0', '#5cb85c', '#f0b429', '#9b59b6', '#e05c8a', '#e8e4da', '#45505e'],
  trousers: ['#4373b8', '#4a4f5c', '#7a5a3a', '#5f8a4a', '#b0483c', '#7d5aa8', '#c2a86e', '#2f3f66'],
  boots: ['#8a5530', '#33302e', '#b0482f', '#3f6f4a', '#3b5f9c', '#d0a050', '#8a4f8f', '#d8d4cc'],
  hatColour: ['#d9453a', '#3f74c0', '#4c9a4c', '#f0b429', '#9b59b6', '#e05c8a', '#e8e4da', '#45505e'],
  accent: ['#e2457c', '#d9453a', '#f0b429', '#4c9a4c', '#3f9ad0', '#9b59b6', '#f4f1ea', '#3a3f4a'],
};

export const HATS = ['none', 'cap', 'straw', 'beanie', 'crown'];
export const HAT_NAMES = ['No hat', 'Cap', 'Straw', 'Beanie', 'Crown'];
export const STYLE_NAMES = ['Messy', 'Neat', 'Curly', 'Long curls', 'Long', 'Ponytail', 'Braids', 'Bun', 'Buzz'];
export const TOP_NAMES = ['Shirt', 'T-shirt', 'Hoodie', 'Stripes', 'Dress'];
export const DRESS = 4;
export const BOTTOM_NAMES = ['Trousers', 'Shorts', 'Skirt'];
export const EXTRA_NAMES = ['Nothing', 'Bow', 'Glasses', 'Flower'];
export const FACE_NAMES = ['Plain', 'Lashes'];

/** key -> how many choices it has. */
export const CHOICES = {
  ...Object.fromEntries(Object.entries(SWATCHES).map(([k, v]) => [k, v.length])),
  hat: HATS.length, style: STYLE_NAMES.length, top: TOP_NAMES.length,
  bottom: BOTTOM_NAMES.length, extra: EXTRA_NAMES.length, face: FACE_NAMES.length,
};

/** A saved look with only real, non-default choices, or null for today's look. */
export function cleanLook(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const key of Object.keys(CHOICES)) {
    const v = raw[key] | 0;
    if (v > 0 && v < CHOICES[key]) out[key] = v;
  }
  if (raw.hideArmour) out.hideArmour = true;
  return Object.keys(out).length ? out : null;
}

export function setLook(look, key, value) {
  return cleanLook({ ...look, [key]: value });
}

/** Whole looks to start from. */
export const BOY = null;
export const GIRL = { face: 1, style: 4, top: DRESS, shirt: 5, boots: 6, extra: 1 };

/** A random look in the spirit of a boy (face 0) or a girl (face 1). */
export function surpriseLook(face, rnd = Math.random) {
  const pick = (list) => list[Math.floor(rnd() * list.length) % list.length];
  const any = (key) => Math.floor(rnd() * CHOICES[key]) % CHOICES[key];
  const look = {
    face,
    skin: any('skin'), eyes: pick([0, 1, 2, 3, 4, 5]), hair: pick([0, 0, 1, 1, 2, 3, 4]),
    shirt: any('shirt'), trousers: any('trousers'), boots: any('boots'),
    hatColour: any('hatColour'), accent: any('accent'),
    style: pick(face ? [3, 4, 5, 6, 7] : [0, 1, 2, 8]),
    top: pick(face ? [0, 1, 2, 3, DRESS, DRESS] : [0, 1, 2, 3]),
    bottom: pick(face ? [0, 1, 2, 2] : [0, 0, 1]),
    hat: pick([0, 0, 0, 0, 1, 2, 3]),
    extra: pick(face ? [0, 1, 1, 2, 3] : [0, 0, 0, 2]),
  };
  return cleanLook(look);
}
