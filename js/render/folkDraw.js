/** Villagers, drawn with the hero's own painter and their own clothes. */
import { W, H } from '../core/constants.js';
import { wrapDeltaX } from '../world/index.js';
import { villagerOf } from '../content/villagers.js';
import { tone, heroGear } from './hero/gear.js';
import { drawHero } from './hero/draw.js';
import { ROBE } from './hero/outfit.js';
import { EAST_LOOKS } from '../content/eastFolk.js';
import { cleanLook } from '../interact/look.js';

const SKINS = ['#f8c9a1', '#e8b088', '#c68a5e', '#9a6440'];
const GEARS = new Map();

export function villagerGear(kind) {
  let gear = GEARS.get(kind);
  if (gear) return gear;
  const v = villagerOf(kind);
  const base = heroGear(v.look, v.helmet ? [{ id: 'glow_helmet' }, null, null, null] : null);
  const skin = SKINS[v.skin];
  gear = {
    ...base,
    colours: {
      ...base.colours,
      skin, skinLo: tone(skin, -0.14), skinFar: tone(skin, -0.12), skinFarLo: tone(skin, -0.25),
    },
    // The head is a cached picture, so the skin has to be in its name.
    spriteKey: base.spriteKey + ':s' + v.skin,
    hat: v.chef ? 'chef' : base.hat,
    bib: v.bib || null,
  };
  GEARS.set(kind, gear);
  return gear;
}

/** A Bamboo Forest villager: cross-collared robe, sash and sometimes a wide straw hat. */
export function eastGear(kind, wear) {
  const key = 'east:' + kind + wear;
  let gear = GEARS.get(key);
  if (gear) return gear;
  const v = EAST_LOOKS[wear % EAST_LOOKS.length];
  const base = heroGear(cleanLook({
    skin: v.skin, hair: v.hair, style: v.style, eyes: 1, face: v.face | 0, extra: v.extra | 0, trousers: 1, boots: 1,
  }));
  const robe = v.robe;
  gear = {
    ...base,
    colours: {
      ...base.colours,
      shirt: robe, shirtHi: tone(robe, 0.22), shirtLo: tone(robe, -0.2),
      shirtFar: tone(robe, -0.25), shirtFarLo: tone(robe, -0.4),
      cloth: robe, clothLo: tone(robe, -0.2), clothHi: v.trim,
      accent: tone(robe, -0.42), accentLo: tone(robe, -0.55), stripe: v.trim,
    },
    spriteKey: base.spriteKey + ':e' + wear,
    top: ROBE,
    skirt: 'dress',
    bare: false,
    hat: v.hat ? 'douli' : null,
    covered: !!v.hat,
    bib: kind === 'baker' ? '#f4efe0' : kind === 'builder' ? '#8a5a2e' : null,
  };
  GEARS.set(key, gear);
  return gear;
}

export const onScreen = (cam, ts, v) => Math.abs(wrapDeltaX(cam.x, v.x)) * ts <= W / 2 + ts * 2
  && Math.abs(v.y - cam.y) * ts <= H / 2 + ts * 3;

let _at = 0;

/** Only those on screen are posed and painted; returns how many. */
export function drawFolk(ctx, folk, cam, ts, frozen) {
  if (!folk || !folk.length) return 0;
  const now = performance.now();
  const dt = frozen ? 0 : Math.min(0.05, Math.max(0, (now - _at) / 1000));
  _at = now;
  let n = 0;
  for (const v of folk) {
    if (!onScreen(cam, ts, v)) continue;
    drawHero(ctx, v, {
      x: wrapDeltaX(cam.x, v.x) * ts + W / 2,
      y: (v.y + (v.lift || 0) - cam.y) * ts + H / 2,
      h: v.h * ts * 1.12,
      dt,
      gear: v.resident && v.resident.wear != null ? eastGear(v.kind, v.resident.wear) : villagerGear(v.kind),
    });
    n++;
  }
  return n;
}
