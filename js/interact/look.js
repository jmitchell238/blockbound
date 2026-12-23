/** How a character looks: the choices and the small saved record. Pure. */

/** The first of each is how the hero has always looked. */
export const SWATCHES = {
  skin: ['#f8c9a1', '#fbdcc4', '#ecb58a', '#d69d6c', '#b97c50', '#99613c', '#77482c', '#583420'],
  eyes: ['#7a4322', '#46291a', '#2f74c0', '#3f8a55', '#6d8496', '#8a6a2a', '#7b55a8', '#2a8c8c'],
  hair: ['#80462a', '#2f2a30', '#e0b04a', '#c8561f', '#4a2c1c', '#9a9aa2', '#d9669a', '#3f74c0',
    // Added later: light brown, dark blond, pale blond, strawberry, auburn, white,
    // hot pink, pastel pink, purple, lavender, sky blue, teal, green.
    '#b5773c', '#a88f58', '#f7e29c', '#ee9a5c', '#8e2b20', '#eef0f4',
    '#f5127f', '#ffb3cf', '#8434c4', '#bda2ee', '#7fd0f5', '#14a39a', '#55b83a'],
  shirt: ['#ea6340', '#4a9be0', '#5cb85c', '#f0b429', '#9b59b6', '#e05c8a', '#e8e4da', '#45505e'],
  trousers: ['#4373b8', '#4a4f5c', '#7a5a3a', '#5f8a4a', '#b0483c', '#7d5aa8', '#c2a86e', '#2f3f66'],
  boots: ['#8a5530', '#33302e', '#b0482f', '#3f6f4a', '#3b5f9c', '#d0a050', '#8a4f8f', '#d8d4cc'],
  hatColour: ['#d9453a', '#3f74c0', '#4c9a4c', '#f0b429', '#9b59b6', '#e05c8a', '#e8e4da', '#45505e'],
  accent: ['#e2457c', '#d9453a', '#f0b429', '#4c9a4c', '#3f9ad0', '#9b59b6', '#f4f1ea', '#3a3f4a'],
};

/** The order swatches are shown in; the saved numbers are the places above. */
export const SWATCH_ORDER = {
  hair: [1, 4, 0, 8, 9, 2, 10, 11, 3, 12, 5, 13, 14, 6, 15, 16, 17, 7, 18, 19, 20],
};

export const HATS = ['none', 'cap', 'straw', 'beanie', 'crown', 'sun', 'beret', 'wreath'];
export const HAT_NAMES = ['No hat', 'Cap', 'Straw', 'Beanie', 'Crown', 'Sun hat', 'Beret', 'Flower crown'];
/** Hats that come in a color. */
export const DYED_HATS = [1, 2, 3, 5, 6, 7];
export const STYLE_NAMES = ['Messy', 'Neat', 'Curly', 'Long curls', 'Long', 'Ponytail', 'Braids', 'Bun', 'Buzz'];
export const TOP_NAMES = ['Shirt', 'T-shirt', 'Hoodie', 'Stripes', 'Dress',
  'Party dress', 'Sundress', 'Dot dress', 'Flower dress', 'Princess', 'Pinafore', 'Cozy dress',
  'Cardigan', 'Puff blouse', 'Frill blouse', 'Heart tee', 'Star tee', 'Sweater', 'Denim jacket'];
export const DRESS = 4;
export const DRESSES = [DRESS, 5, 6, 7, 8, 9, 10, 11];
export const TOPS = TOP_NAMES.map((_, i) => i).filter(i => !DRESSES.includes(i));
export const isDress = (top) => DRESSES.includes(top);
export const BOTTOM_NAMES = ['Trousers', 'Shorts', 'Skirt', 'Pleated skirt', 'Tutu', 'Long skirt', 'Leggings',
  'Overalls', 'Skirt & leggings'];
export const SKIRTS = [2, 3, 4, 5, 8];
export const SHOE_NAMES = ['Boots', 'Flats', 'Sneakers', 'Sandals', 'Rain boots'];
export const EXTRA_NAMES = ['Nothing', 'Bow', 'Glasses', 'Flower', 'Headband', 'Hair clips', 'Tiara', 'Cat ears',
  'Necklace', 'Scarf', 'Wings', 'Backpack'];
export const FACE_NAMES = ['Plain', 'Lashes'];

/** key -> how many choices it has. */
export const CHOICES = {
  ...Object.fromEntries(Object.entries(SWATCHES).map(([k, v]) => [k, v.length])),
  hat: HATS.length, style: STYLE_NAMES.length, top: TOP_NAMES.length,
  bottom: BOTTOM_NAMES.length, extra: EXTRA_NAMES.length, face: FACE_NAMES.length, shoe: SHOE_NAMES.length,
};

/** Which parts of a look show the second color. */
export function accentUses(look) {
  const l = look || {};
  const top = l.top | 0, extra = l.extra | 0;
  return {
    hair: l.style === 5 || l.style === 6,
    // Every dress but the sweater one has a sash or a print; so do these tops.
    top: (top >= DRESS && top <= 15) || top === 16 || top === 17 || top === 11,
    bottom: !isDress(top) && (l.bottom === 4 || l.bottom === 8),
    extra: extra !== 0 && extra !== 2,
  };
}
export const usesAccent = (look) => Object.values(accentUses(look)).some(Boolean);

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
  const natural = [0, 0, 1, 1, 2, 2, 3, 4, 4, 8, 9, 10, 11, 12];
  const bright = [6, 7, 14, 15, 16, 17, 18, 19, 20];
  const top = pick(face ? [0, 1, 2, 3, 12, 13, 14, 15, 16, 17, 18, DRESS, ...DRESSES.slice(1), ...DRESSES.slice(1)]
    : [0, 1, 2, 3, 3, 16, 17, 18]);
  const bottom = pick(face ? [0, 1, 2, 3, 3, 4, 5, 6, 7, 8] : [0, 0, 0, 1, 1, 7]);
  const shirt = any('shirt');
  // A second color that shows up against the first.
  const near = { 0: [0, 1], 1: [4], 2: [3], 3: [2], 4: [5], 5: [0, 1], 6: [6], 7: [7] };
  const look = {
    face,
    skin: any('skin'), eyes: pick([0, 1, 2, 3, 4, 5]),
    hair: pick(rnd() < (face ? 0.25 : 0.1) ? bright : natural),
    shirt, trousers: any('trousers'), boots: any('boots'), hatColour: any('hatColour'),
    accent: pick([0, 1, 2, 3, 4, 5, 6, 7].filter(a => !near[shirt].includes(a))),
    style: pick(face ? [3, 4, 5, 6, 7] : [0, 1, 2, 8]),
    top, bottom: isDress(top) ? 0 : bottom,
    shoe: pick(face ? [0, 1, 1, 2, 3, 4] : [0, 0, 2, 2, 4]),
    hat: pick(face ? [0, 0, 0, 0, 0, 1, 2, 3, 5, 6, 7] : [0, 0, 0, 0, 1, 2, 3]),
    extra: pick(face ? [0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] : [0, 0, 0, 0, 2, 9, 11]),
  };
  return cleanLook(look);
}
