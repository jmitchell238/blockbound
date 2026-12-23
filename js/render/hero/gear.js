/**
 * What the hero has on, in the form the painter wants. Null means today's look,
 * and the painter then does exactly what it always did.
 */
import { TOOLS } from '../../content/tools.js';
import { SWATCHES, HATS, DRESS, SKIRTS, PLACES, colorOf, extraColor, isDress } from '../../interact/look.js';

export const METAL = {
  copper: { light: '#ffc59a', base: '#e2804a', shade: '#a84d24', deep: '#80391a' },
  iron: { light: '#ffffff', base: '#cfdae6', shade: '#8798ae', deep: '#5f6e86' },
  gold: { light: '#fff3a0', base: '#ffc928', shade: '#cf8a0c', deep: '#9c6405' },
  // Gadgets, not metals: painted the same way.
  glow: { light: '#d9fff4', base: '#3fbfae', shade: '#23867f', deep: '#175c58' },
  cloud: { light: '#ffffff', base: '#d6ecff', shade: '#86b4e0', deep: '#5585b4' },
};

/** `hex` moved toward black (f < 0) or white (f > 0). */
export function tone(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const to = f > 0 ? 255 : 0;
  const k = Math.abs(f);
  const c = [16, 8, 0].map(s => Math.round(((n >> s) & 255) * (1 - k) + to * k));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}

const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255); };

/**
 * A head of hair from one color. On very dark hair the strands are lighter than
 * the hair, and on very light hair darker still, so they always show.
 */
export function hairShades(h) {
  const l = lum(h);
  const [lo, hi, shine] = l < 62 ? [0.17, 0.3, 0.45] : l > 200 ? [-0.27, 0.45, 0.8] : [-0.3, 0.22, 0.4];
  return { hair: h, hairLo: tone(h, lo), hairHi: tone(h, hi), hairShine: tone(h, shine) };
}

const cloth = (c) => ({ cloth: c, clothLo: tone(c, -0.18), clothHi: tone(c, 0.35) });

function colours(look, legs, boots) {
  const out = {};
  if (look.skin) {
    const c = SWATCHES.skin[look.skin];
    // Deeper skins need a gentler cheek and a nose line that still shows.
    Object.assign(out, {
      skin: c, skinLo: tone(c, -0.14), skinFar: tone(c, -0.12), skinFarLo: tone(c, -0.25),
      nose: tone(c, -0.26), blush: look.skin > 3 ? 'rgba(214,70,66,0.24)' : 'rgba(240,104,92,0.3)',
    });
  }
  if (look.eyes) out.iris = colorOf(look, 'eyes');
  if (look.accent) {
    const c = colorOf(look, 'accent');
    Object.assign(out, { accent: c, accentLo: tone(c, -0.22) });
  }
  if (isDress(look.top)) Object.assign(out, cloth(colorOf(look, 'shirt')));
  else if (SKIRTS.includes(look.bottom)) Object.assign(out, cloth(colorOf(look, 'trousers')));
  if (look.top > DRESS || look.bottom > 2 || look.shoe === 1) Object.assign(out, extraColours(look));
  if (look.top === 3) out.stripe = tone(colorOf(look, 'shirt'), 0.72);
  if (look.hair) Object.assign(out, hairShades(colorOf(look, 'hair')));
  if (look.shirt) {
    const c = colorOf(look, 'shirt');
    Object.assign(out, {
      shirt: c, shirtHi: tone(c, 0.2), shirtLo: tone(c, -0.17),
      shirtFar: tone(c, -0.24), shirtFarLo: tone(c, -0.39),
    });
  }
  const jean = legs ? METAL[legs].base : look.trousers ? colorOf(look, 'trousers') : null;
  if (jean) {
    Object.assign(out, {
      jean, jeanLo: tone(jean, -0.17), jeanFar: tone(jean, -0.24), jeanFarLo: tone(jean, -0.36),
      cuff: tone(jean, 0.4), cuffFar: tone(jean, 0.15),
    });
  }
  const boot = boots ? METAL[boots].shade : look.boots ? colorOf(look, 'boots') : null;
  if (boot) {
    Object.assign(out, {
      boot, bootLo: tone(boot, -0.24), bootFar: tone(boot, -0.22), bootFarLo: tone(boot, -0.42),
      sole: tone(boot, -0.45),
    });
  }
  return out;
}

const DENIM = '#4a78ae';

const RGB = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };

/** `color`, unless it would be lost against `base`. */
function against(color, base) {
  const a = RGB(color), b = RGB(base);
  if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 90) return color;
  return b[0] * 0.3 + b[1] * 0.6 + b[2] * 0.1 > 190 ? tone(base, -0.42) : '#fff6ee';
}

/** The colors only the newer things use. */
function extraColours(look) {
  const accent = colorOf(look, 'accent');
  const shirt = colorOf(look, 'shirt');
  const trim = against(accent, shirt);
  return {
    trim, tee: trim, teeLo: tone(trim, -0.2), accentHi: tone(accent, 0.42), bootHi: tone(colorOf(look, 'boots'), 0.35),
    denimHi: tone(DENIM, 0.28), denimLo: tone(DENIM, -0.2), stitch: '#e8c478',
  };
}

/** [near, near shade, far, far shade] of a sleeve or a pair of leggings. */
const four = (c) => [c, tone(c, -0.17), tone(c, -0.24), tone(c, -0.39)];

/** What a garment changes about the body and arms under it. */
function cut(l, top, bottom, legs) {
  const accent = colorOf(l, 'accent');
  const out = { body: null, sleeve: null, puff: false, tights: null, overalls: false };
  if (top === 6 || top === 10) out.sleeve = four(against(accent, colorOf(l, 'shirt')));
  if (top === 18) {
    out.body = [DENIM, tone(DENIM, 0.25), tone(DENIM, -0.2)];
    out.sleeve = four(DENIM);
  }
  out.puff = top === 5 || top === 9 || top === 13;
  if (!isDress(top)) {
    out.overalls = bottom === 7;
    if (!legs && bottom === 6) out.tights = four(colorOf(l, 'trousers'));
    if (!legs && bottom === 8) out.tights = four(accent);
  }
  return out;
}

/** Sleeves end above the elbow. */
const SHORT = [1, DRESS, 5, 6, 7, 8, 9, 13, 15, 16];
/** By choice of dress or bottom; anything else is the plain one. */
const DRESS_SKIRT = { 4: 'dress', 5: 'party', 6: 'sun', 7: 'dot', 8: 'flower', 9: 'gown', 10: 'pinafore', 11: 'cozy' };
const BOTTOM_SKIRT = { 2: 'skirt', 3: 'pleats', 4: 'tutu', 5: 'long', 8: 'skirt' };

const MEMO = new Map();
const NONE = {};

/**
 * @param {object|null} look saved clothes choices (see interact/look.js)
 * @param {Array} [worn] the four worn slots
 */
export function heroGear(look, worn) {
  const dressed = !!worn && (!!worn[0] || !!worn[1] || !!worn[2] || !!worn[3]);
  if (!look && !dressed) return null;
  const l = look || NONE;
  const metal = [0, 1, 2, 3].map((i) => {
    const s = !l.hideArmour && worn && worn[i];
    const a = s && TOOLS[s.id] && TOOLS[s.id].armour;
    return (a && (a.look || a.metal)) || null;
  });
  const key = [l.hair, l.shirt, l.trousers, l.boots, l.hat, l.hatColour, ...metal,
    l.skin, l.eyes, l.style, l.top, l.bottom, l.face, l.accent, l.shoe,
    ...PLACES.map(p => l[p.key]), ...PLACES.map(p => l[p.dye])].join();
  let gear = MEMO.get(key);
  if (!gear) {
    const [helmet, chest, legs, boots] = metal;
    const hat = !helmet && l.hat ? HATS[l.hat] : null;
    const style = l.style | 0, top = l.top | 0;
    const inPlace = (i) => (l[PLACES[i].key] ? { v: l[PLACES[i].key], color: extraColor(l, PLACES[i]) } : null);
    const [face, head, neck, back, wrist] = PLACES.map((_, i) => inPlace(i));
    const extras = face || head || neck || back || wrist ? { face, head, neck, back, wrist } : null;
    const soft = !!l.face;
    const plain = !l.hair && !l.shirt && !l.trousers && !l.boots && !hat && metal.every(m => !m)
      && !l.skin && !l.eyes && !style && !top && !l.bottom && !soft && !extras && !l.shoe;
    // A hat or helmet presses the hair down; a crown sits round it.
    const covered = !!helmet || (!!hat && hat !== 'crown' && hat !== 'wreath');
    const dress = isDress(top);
    const bottom = l.bottom | 0;
    gear = plain ? null : {
      colours: colours(l, legs, boots),
      // What is in the cached head pictures: hair, skin and the shape of the face.
      spriteKey: (l.hair ? ':h' + l.hair : '') + (l.skin ? ':k' + l.skin : '')
        + (style ? ':t' + style + (covered ? 'c' : '') : '') + (soft ? ':f' : '')
        + (face ? ':x' + face.v + face.color : '') + (head ? ':y' + head.v + head.color + (covered ? 'c' : '') : '')
        + (helmet ? ':m' : '') + (l.accent ? ':a' + l.accent : ''),
      style,
      soft,
      top,
      extras,
      covered,
      // A hat that sits round the hair takes the top of the head all the same.
      ringed: hat === 'crown' || hat === 'wreath',
      skirt: (dress ? DRESS_SKIRT[top] : BOTTOM_SKIRT[bottom]) || null,
      shorts: !dress && bottom === 1,
      // Leg armour covers bare legs; leggings and overalls leave none.
      bare: !legs && (dress || (bottom > 0 && bottom < 6)),
      short: SHORT.includes(top),
      ...cut(l, top, bottom, legs),
      // Armored boots are boots, whatever shoes are under them.
      shoe: boots ? 0 : l.shoe | 0,
      helmet: helmet && METAL[helmet],
      chest: chest && METAL[chest],
      legs: legs && METAL[legs],
      boots: boots && METAL[boots],
      lamp: helmet === 'glow',
      wings: boots === 'cloud',
      hat,
      hatColour: colorOf(l, 'hatColour'),
    };
    if (MEMO.size >= 32) MEMO.delete(MEMO.keys().next().value);
    MEMO.set(key, gear);
  }
  return gear;
}
