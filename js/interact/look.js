/** How a character looks: the choices and the small saved record. Pure. */

/** The first of each is how the hero has always looked. */
export const SWATCHES = {
  skin: ['#f8c9a1', '#fbdcc4', '#ecb58a', '#d69d6c', '#b97c50', '#99613c', '#77482c', '#583420'],
  eyes: ['#7a4322', '#46291a', '#2f74c0', '#3f8a55', '#6d8496', '#8a6a2a', '#7b55a8', '#2a8c8c'],
  hair: ['#80462a', '#2f2a30', '#e0b04a', '#c8561f', '#4a2c1c', '#9a9aa2', '#d9669a', '#3f74c0',
    // Added later: light brown, dark blond, pale blond, strawberry, auburn, white,
    // hot pink, pastel pink, purple, lavender, sky blue, teal, green.
    '#b5773c', '#a88f58', '#f7e29c', '#ee9a5c', '#8e2b20', '#eef0f4',
    '#f5127f', '#ffb3cf', '#8434c4', '#bda2ee', '#7fd0f5', '#14a39a', '#55b83a',
    // Added later: black, chestnut, honey, copper, silver, navy, red, orange.
    '#17141a', '#6a3322', '#cf9440', '#a8481c', '#c6cbd6', '#263a7a', '#d8262f', '#ff8a1e'],
  shirt: ['#ea6340', '#4a9be0', '#5cb85c', '#f0b429', '#9b59b6', '#e05c8a', '#e8e4da', '#45505e'],
  trousers: ['#4373b8', '#4a4f5c', '#7a5a3a', '#5f8a4a', '#b0483c', '#7d5aa8', '#c2a86e', '#2f3f66'],
  boots: ['#8a5530', '#33302e', '#b0482f', '#3f6f4a', '#3b5f9c', '#d0a050', '#8a4f8f', '#d8d4cc'],
  hatColour: ['#d9453a', '#3f74c0', '#4c9a4c', '#f0b429', '#9b59b6', '#e05c8a', '#e8e4da', '#45505e'],
  accent: ['#e2457c', '#d9453a', '#f0b429', '#4c9a4c', '#3f9ad0', '#9b59b6', '#f4f1ea', '#3a3f4a'],
};

/** The order swatches are shown in; the saved numbers are the places above. */
export const SWATCH_ORDER = {
  hair: [21, 1, 4, 22, 0, 8, 9, 23, 2, 10, 11, 3, 24, 27, 28, 12, 5, 25, 13, 14, 6, 15, 16, 17, 26, 7, 18, 19, 20],
};

/** Colors that may also be any #rrggbb of the player's own. Skin keeps its boxes. */
export const DYES = ['hair', 'eyes', 'shirt', 'trousers', 'boots', 'hatColour', 'accent'];

export const HATS = ['none', 'cap', 'straw', 'beanie', 'crown', 'sun', 'beret', 'wreath'];
export const HAT_NAMES = ['No hat', 'Cap', 'Straw', 'Beanie', 'Crown', 'Sun hat', 'Beret', 'Flower crown'];
/** Hats that come in a color. */
export const DYED_HATS = [1, 2, 3, 5, 6, 7];
export const STYLE_NAMES = ['Messy', 'Neat', 'Curly', 'Long curls', 'Long', 'Ponytail', 'Braids', 'Bun', 'Buzz',
  'Spiky', 'Side sweep', 'Shaggy', 'Mohawk', 'Afro',
  'Bob', 'Pigtails', 'Side braid', 'Half up', 'Space buns', 'Short curls'];
/** Hair tied with something in the second color. */
export const TIED_STYLES = [5, 6, 15, 16, 17, 18];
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
  'Necklace', 'Scarf', 'Wings', 'Backpack',
  'Sunglasses', 'Hero mask', 'Headphones', 'Bandana', 'Tie', 'Bow tie', 'Cape', 'Watch'];
export const FACE_NAMES = ['Plain', 'Lashes'];

/**
 * Extras are worn one to a place. `key` holds which (a number in EXTRA_NAMES)
 * and `dye` its own color.
 */
export const PLACES = [
  { key: 'xface', dye: 'cface', label: 'Face', items: [2, 12, 13] },
  { key: 'xhair', dye: 'chair', label: 'Head', items: [1, 3, 4, 5, 6, 7, 14, 15] },
  { key: 'xneck', dye: 'cneck', label: 'Neck', items: [8, 9, 16, 17] },
  { key: 'xback', dye: 'cback', label: 'Back', items: [10, 11, 18] },
  { key: 'xwrist', dye: 'cwrist', label: 'Wrist', items: [19] },
];
/** extra number -> the key of its place. */
export const PLACE_OF = Object.fromEntries(PLACES.flatMap(p => p.items.map(v => [v, p.key])));

// What only a girl (1) or only a boy (0) is offered; everything else is for both.
const ONLY = [
  { style: [0, 1, 2, 8, 9, 10, 11, 12, 13], extra: [16, 17] },
  {
    style: [3, 4, 5, 6, 7, 14, 15, 16, 17, 18, 19],
    top: [...DRESSES, 13, 14, 15],
    bottom: [2, 3, 4, 5, 6, 8],
    shoe: [1],
    hat: [5, 7],
    extra: [1, 3, 4, 5, 6, 7, 8, 10],
  },
];
/** The order things are offered in, where it is not the order they are numbered. */
const SHOWN = {
  style: [0, 1, 2, 8, 9, 10, 11, 12, 13, 4, 14, 5, 15, 6, 16, 17, 7, 18, 19, 3],
  top: [...DRESSES, ...TOPS],
};
const NAMED = {
  style: STYLE_NAMES, top: TOP_NAMES, bottom: BOTTOM_NAMES, shoe: SHOE_NAMES, hat: HAT_NAMES, extra: EXTRA_NAMES,
};

export const allowed = (key, v, face) => !(ONLY[face ? 0 : 1][key] || []).includes(v);

/** The choices a boy (face 0) or girl (face 1) is shown for `key`. */
export function offered(key, face) {
  const list = SHOWN[key] || NAMED[key].map((_, i) => i).filter(i => key !== 'extra' || i);
  return list.filter(v => allowed(key, v, face));
}

/** key -> how many choices it has. */
export const CHOICES = {
  ...Object.fromEntries(Object.entries(SWATCHES).map(([k, v]) => [k, v.length])),
  hat: HATS.length, style: STYLE_NAMES.length, top: TOP_NAMES.length,
  bottom: BOTTOM_NAMES.length, face: FACE_NAMES.length, shoe: SHOE_NAMES.length,
};

const HEX = /^#[0-9a-f]{6}$/;

/** A swatch number or a sound #rrggbb (as its swatch number if it is one); else null. */
function cleanColor(list, raw, dyed) {
  if (typeof raw === 'string') {
    if (!dyed) return null;
    const hex = raw.toLowerCase();
    if (!HEX.test(hex)) return null;
    const i = list.indexOf(hex);
    return i < 0 ? hex : i;
  }
  return Number.isInteger(raw) && raw >= 0 && raw < list.length ? raw : null;
}

/** The color a look shows for `key`, as #rrggbb. */
export function colorOf(look, key) {
  const v = look && look[key];
  return typeof v === 'string' ? v : SWATCHES[key][v || 0];
}

/** [hue 0..360, saturation 0..1, brightness 0..1] of a #rrggbb. */
export function hexToHsv(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, max ? d / max : 0, max];
}

export function hsvToHex([h, s, v]) {
  const c = (k) => {
    const i = (k + h / 60) % 6;
    return Math.round(255 * v * (1 - s * Math.max(0, Math.min(i, 4 - i, 1))));
  };
  return '#' + [c(5), c(3), c(1)].map(x => x.toString(16).padStart(2, '0')).join('');
}

/** What an extra is colored when nothing was picked for it or as second color. */
const OWN_COLOR = { 2: '#2c3742', 12: '#2b2f3a', 13: '#d9453a', 14: '#3f9ad0', 15: '#d9453a', 16: '#3b5f9c', 17: '#d9453a', 19: '#3f9ad0' };

/** The color of the extra in `place` (one of PLACES). */
export function extraColor(look, place) {
  const l = look || {};
  const v = l[place.dye];
  if (typeof v === 'string') return v;
  if (v != null) return SWATCHES.accent[v];
  // Glasses never took the second color.
  if (l.accent && l[place.key] !== 2) return colorOf(l, 'accent');
  return OWN_COLOR[l[place.key]] || SWATCHES.accent[0];
}

/** Which parts of a look show the second color. */
export function accentUses(look) {
  const l = look || {};
  const top = l.top | 0;
  return {
    hair: TIED_STYLES.includes(l.style),
    // Every dress but the sweater one has a sash or a print; so do these tops.
    top: (top >= DRESS && top <= 15) || top === 16 || top === 17 || top === 11,
    bottom: !isDress(top) && (l.bottom === 4 || l.bottom === 8),
  };
}

/** A saved look with only real, non-default choices, or null for today's look. */
export function cleanLook(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = {};
  for (const key of Object.keys(CHOICES)) {
    const v = SWATCHES[key] ? cleanColor(SWATCHES[key], raw[key], DYES.includes(key)) : raw[key] | 0;
    if (typeof v === 'string' || (v > 0 && v < CHOICES[key])) out[key] = v;
  }
  for (const p of PLACES) {
    // Looks saved with one extra put it in its place.
    const v = raw[p.key] != null ? raw[p.key] | 0 : PLACE_OF[raw.extra] === p.key ? raw.extra | 0 : 0;
    if (!p.items.includes(v)) continue;
    out[p.key] = v;
    const dye = cleanColor(SWATCHES.accent, raw[p.dye], true);
    if (dye != null) out[p.dye] = dye;
  }
  if (raw.hideArmour) out.hideArmour = true;
  return Object.keys(out).length ? out : null;
}

export function setLook(look, key, value) {
  return cleanLook({ ...look, [key]: value });
}

/** Whole looks to start from. */
export const BOY = null;
export const GIRL = { face: 1, style: 4, top: DRESS, shirt: 5, boots: 6, xhair: 1 };

// What switching between Boy and Girl may change, and what to wear instead.
const SWAPPED = ['style', 'top', 'bottom', 'shoe', 'hat', 'shirt', 'boots', ...PLACES.map(p => p.key)];
const fitsFace = (key, v, face) => allowed(PLACES.some(p => p.key === key) ? 'extra' : key, v, face);
const instead = (key, face) => (key === 'style' && face ? GIRL.style : 0);

/**
 * The same character as a boy or a girl. Only what the other list does not have
 * changes. `memo` keeps what each was wearing, so switching back brings it back.
 */
export function switchFace(look, face, memo) {
  const now = cleanLook(look) || {};
  const from = now.face ? 1 : 0;
  face = face ? 1 : 0;
  if (from === face) return cleanLook(now);
  const left = memo.left || (memo.left = []);
  const came = memo.came || (memo.came = []);
  const next = { ...now, face };
  const had = left[face] || (face && !cleanLook(now) ? GIRL : null);
  for (const key of SWAPPED) {
    const cur = now[key] || 0;
    const fine = fitsFace(key, cur, face);
    // Changed since switching here: keep it. Otherwise give back what they had.
    const changed = came[from] && cur !== (came[from][key] || 0);
    if (changed && fine) continue;
    if (had) next[key] = had[key] || 0;
    else if (!fine) next[key] = instead(key, face);
  }
  left[from] = now;
  came[face] = cleanLook(next) || {};
  return cleanLook(next);
}

/** A random look for a boy (face 0) or a girl (face 1), from their own lists. */
export function surpriseLook(face, rnd = Math.random) {
  const pick = (list) => list[Math.floor(rnd() * list.length) % list.length];
  const any = (key) => Math.floor(rnd() * SWATCHES[key].length) % SWATCHES[key].length;
  const own = (key, list) => pick(list.filter(v => allowed(key, v, face)));
  const natural = [0, 0, 1, 1, 2, 2, 3, 4, 4, 8, 9, 10, 11, 12, 22, 23, 24];
  const bright = [6, 7, 14, 15, 16, 17, 18, 19, 20];
  const girlTops = [...TOPS, ...DRESSES, ...DRESSES];
  const top = own('top', face ? girlTops : [...TOPS, 2, 3]);
  const bottom = own('bottom', face ? [0, 1, 2, 3, 3, 4, 5, 6, 7, 8] : [0, 0, 0, 1, 1, 7]);
  const shirt = any('shirt');
  // A second color that shows up against the first.
  const near = { 0: [0, 1], 1: [4], 2: [3], 3: [2], 4: [5], 5: [0, 1], 6: [6], 7: [7] };
  const accent = pick([0, 1, 2, 3, 4, 5, 6, 7].filter(a => !near[shirt].includes(a)));
  const look = {
    face,
    skin: any('skin'), eyes: pick([0, 1, 2, 3, 4, 5]),
    hair: pick(rnd() < (face ? 0.25 : 0.1) ? bright : natural),
    shirt, trousers: any('trousers'), boots: any('boots'), hatColour: any('hatColour'), accent,
    style: pick(offered('style', face)),
    top, bottom: isDress(top) ? 0 : bottom,
    shoe: own('shoe', face ? [0, 1, 1, 2, 3, 4] : [0, 0, 2, 2, 4]),
    hat: own('hat', [0, 0, 0, 0, 0, 0, 1, 2, 3, 5, 6, 7]),
  };
  const chance = { xface: 0.2, xhair: face ? 0.6 : 0.15, xneck: 0.25, xback: 0.25, xwrist: 0.15 };
  for (const p of PLACES) {
    if (rnd() < chance[p.key]) look[p.key] = own('extra', p.items);
  }
  return cleanLook(look);
}
