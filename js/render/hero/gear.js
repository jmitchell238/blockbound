/**
 * What the hero has on, in the form the painter wants. Null means today's look,
 * and the painter then does exactly what it always did.
 */
import { TOOLS } from '../../content/tools.js';
import { SWATCHES, HATS } from '../../interact/look.js';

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

function colours(look, legs, boots) {
  const out = {};
  if (look.hair) {
    const h = SWATCHES.hair[look.hair];
    Object.assign(out, { hair: h, hairLo: tone(h, -0.3), hairHi: tone(h, 0.22), hairShine: tone(h, 0.4) });
  }
  if (look.shirt) {
    const c = SWATCHES.shirt[look.shirt];
    Object.assign(out, {
      shirt: c, shirtHi: tone(c, 0.2), shirtLo: tone(c, -0.17),
      shirtFar: tone(c, -0.24), shirtFarLo: tone(c, -0.39),
    });
  }
  const jean = legs ? METAL[legs].base : look.trousers ? SWATCHES.trousers[look.trousers] : null;
  if (jean) {
    Object.assign(out, {
      jean, jeanLo: tone(jean, -0.17), jeanFar: tone(jean, -0.24), jeanFarLo: tone(jean, -0.36),
      cuff: tone(jean, 0.4), cuffFar: tone(jean, 0.15),
    });
  }
  const boot = boots ? METAL[boots].shade : look.boots ? SWATCHES.boots[look.boots] : null;
  if (boot) {
    Object.assign(out, {
      boot, bootLo: tone(boot, -0.24), bootFar: tone(boot, -0.22), bootFarLo: tone(boot, -0.42),
      sole: tone(boot, -0.45),
    });
  }
  return out;
}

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
  const key = [l.hair, l.shirt, l.trousers, l.boots, l.hat, l.hatColour, ...metal].join();
  let gear = MEMO.get(key);
  if (!gear) {
    const [helmet, chest, legs, boots] = metal;
    const hat = !helmet && l.hat ? HATS[l.hat] : null;
    const plain = !l.hair && !l.shirt && !l.trousers && !l.boots && !hat && metal.every(m => !m);
    gear = plain ? null : {
      colours: colours(l, legs, boots),
      // Only the hair is in the cached head pictures.
      spriteKey: l.hair ? ':h' + l.hair : '',
      helmet: helmet && METAL[helmet],
      chest: chest && METAL[chest],
      legs: legs && METAL[legs],
      boots: boots && METAL[boots],
      lamp: helmet === 'glow',
      wings: boots === 'cloud',
      hat,
      hatColour: SWATCHES.hatColour[l.hatColour || 0],
    };
    if (MEMO.size >= 32) MEMO.delete(MEMO.keys().next().value);
    MEMO.set(key, gear);
  }
  return gear;
}
