/**
 * How lamps look: their colors, how they fade and how dark a room gets at night.
 * Pure, and only for drawing: the light the rules read is world.light.
 */
import { BLOCK, PORTAL_CELLS } from '../content/blocks.js';

const lamp = (rgb, power, reach) => ({ rgb, power, reach });

export const LAMPS = {
  [BLOCK.TORCH]: lamp([255, 150, 55], 0.9, 7.5),
  [BLOCK.CAMPFIRE]: lamp([255, 130, 45], 0.95, 7.5),
  [BLOCK.LANTERN]: lamp([255, 196, 75], 1, 8.5),
  [BLOCK.LAMP_TOP]: lamp([255, 205, 110], 1, 8.5),
  [BLOCK.WALL_LAMP]: lamp([255, 188, 85], 0.95, 8),
  [BLOCK.CANDLE]: lamp([255, 172, 75], 0.75, 5.5),
  [BLOCK.PAPER_LANTERN]: lamp([255, 128, 70], 0.95, 7.5),
  [BLOCK.STONE_LANTERN]: lamp([255, 190, 90], 0.75, 5.5),
  [BLOCK.FURNACE]: lamp([255, 75, 40], 0.35, 3.5),
  [BLOCK.LAVA]: lamp([255, 70, 35], 0.45, 4),
  [BLOCK.MAGMA]: lamp([255, 70, 35], 0.3, 3),
  [BLOCK.HEART_CRYSTAL]: lamp([255, 105, 175], 0.6, 4.5),
};
// Six cells make one portal, so each gives a little.
for (let i = 0; i < PORTAL_CELLS; i++) LAMPS[BLOCK.PORTAL + i] = lamp([160, 105, 255], 0.18, 5);

/** The Glow Helmet, carried by the hero. */
export const HELMET = lamp([205, 232, 255], 0.8, 9);
/** Without it he only shows the floor close round his feet. */
export const HERO = lamp([255, 214, 160], 0.4, 3.5);
/** The farthest any lamp reaches, in tiles. */
export const LAMP_REACH = 9;

/** 1 beside the lamp, 0 at its reach, flat at both ends so there is no ring. */
export function falloff(d2, reach) {
  const t = 1 - d2 / (reach * reach);
  return t > 0 ? t * t : 0;
}

/** Room brightness at night (share of full color). No corner goes below the floor. */
export const NIGHT_FLOOR = 0.3;
export const NIGHT_FLOOR_KIDS = 0.38;
export const NIGHT_TOP = 0.98;

export function nightShade(strength, kids) {
  const floor = kids ? NIGHT_FLOOR_KIDS : NIGHT_FLOOR;
  return floor + (NIGHT_TOP - floor) * Math.min(1, Math.max(0, strength));
}

/** A grid of `res` samples per tile, `bw` by `bh`, with a strength and color in each. */
export function makeLampField(bw, bh) {
  const n = bw * bh;
  return {
    bw, bh,
    strength: new Float32Array(n), r: new Float32Array(n), g: new Float32Array(n), b: new Float32Array(n),
  };
}

/**
 * Fill the field from `lamps` ({ x, y, id } in tiles). `gate(tx, ty)` is 0..1:
 * how much lamp light the rules let into that tile, so walls stop it.
 * Strengths add up without passing 1; colors average by weight, then are
 * brought back to full brightness so that a mix never turns muddy.
 */
export function fillLampField(F, lamps, otx, oty, res, gate) {
  const { bw, bh, strength, r, g, b } = F;
  const dim = strength.fill(1); // what is left dark, until the end
  r.fill(0);
  g.fill(0);
  b.fill(0);
  for (const e of lamps) {
    const { rgb, power, reach } = LAMPS[e.id];
    const i0 = Math.max(0, Math.floor((e.x - reach - otx) * res));
    const i1 = Math.min(bw - 1, Math.ceil((e.x + reach - otx) * res));
    const j0 = Math.max(0, Math.floor((e.y - reach - oty) * res));
    const j1 = Math.min(bh - 1, Math.ceil((e.y + reach - oty) * res));
    for (let j = j0; j <= j1; j++) {
      const dy = oty + (j + 0.5) / res - e.y;
      for (let i = i0; i <= i1; i++) {
        const dx = otx + (i + 0.5) / res - e.x;
        const w = power * falloff(dx * dx + dy * dy, reach);
        if (w <= 0) continue;
        const t = j * bw + i;
        dim[t] *= 1 - Math.min(0.97, w);
        r[t] += rgb[0] * w;
        g[t] += rgb[1] * w;
        b[t] += rgb[2] * w;
      }
    }
  }
  for (let j = 0; j < bh; j++) {
    const fy = oty + (j + 0.5) / res - 0.5;
    const y0 = Math.floor(fy);
    const ay = fy - y0;
    for (let i = 0; i < bw; i++) {
      const t = j * bw + i;
      const top = Math.max(r[t], g[t], b[t]);
      if (top <= 0) { strength[t] = 0; continue; }
      const k = 255 / top;
      r[t] *= k;
      g[t] *= k;
      b[t] *= k;
      let open = 1;
      if (gate) {
        const fx = otx + (i + 0.5) / res - 0.5;
        const x0 = Math.floor(fx);
        const ax = fx - x0;
        open = (gate(x0, y0) * (1 - ax) + gate(x0 + 1, y0) * ax) * (1 - ay)
          + (gate(x0, y0 + 1) * (1 - ax) + gate(x0 + 1, y0 + 1) * ax) * ay;
      }
      strength[t] = (1 - dim[t]) * open;
    }
  }
  return F;
}
