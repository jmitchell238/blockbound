/**
 * Hair styles other than the hero's own messy crop. Head units: the face is
 * about 1 round, +x forward. The still parts are painted into the cached head
 * pictures; the parts that hang are drawn each frame and swing.
 */
import { LINE, OUT, R, TAU, ell, headLine, headShape, paint } from './ink.js';

export const MESSY = 0, NEAT = 1, CURLY = 2, CURLS = 3, LONG = 4, PONY = 5, BRAIDS = 6, BUN = 7, BUZZ = 8;
export const SPIKY = 9, SWEEP = 10, SHAGGY = 11, MOHAWK = 12, AFRO = 13;
export const BOB = 14, PIGTAILS = 15, SIDE_BRAID = 16, HALF_UP = 17, BUNS = 18, SHORT_CURLS = 19;
const CURLED = [CURLY, CURLS, AFRO, SHORT_CURLS];

/** Round blobs as one mass: stroked first, then filled over the inner lines. */
function puffs(list, path = new Path2D()) {
  for (const [x, y, r] of list) {
    path.moveTo((x + r) * R, y * R);
    path.arc(x * R, y * R, r * R, 0, TAU);
  }
  return path;
}

function curlMarks(ctx, C, list) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = C.hairLo;
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  for (const [x, y, r] of list) {
    ctx.moveTo((x + r * 0.55) * R, y * R);
    ctx.arc(x * R, y * R, r * 0.55 * R, 0, Math.PI * 1.25);
  }
  ctx.stroke();
  ctx.strokeStyle = C.hairHi;
  ctx.beginPath();
  for (const [x, y, r] of list) {
    if (y > -0.6) continue;
    ctx.moveTo(x * R - r * R * 0.6, y * R - r * R * 0.2);
    ctx.arc(x * R, y * R, r * 0.62 * R, Math.PI * 1.1, Math.PI * 1.55);
  }
  ctx.stroke();
}

const CURL_BACK = [[-0.15, -1.08, 0.46], [0.45, -1.02, 0.38], [-0.7, -0.9, 0.44], [-1.02, -0.45, 0.4],
  [-1.08, 0.08, 0.36], [-0.86, 0.45, 0.3], [0.85, -0.74, 0.3], [-0.5, -0.5, 0.6]];
const CURL_FRONT = [[-0.62, -0.78, 0.33], [-0.18, -0.95, 0.36], [0.3, -0.91, 0.32], [0.7, -0.74, 0.27],
  [0.95, -0.52, 0.19], [-0.83, -0.38, 0.25], [-0.82, 0.02, 0.19]];

/** A smooth crown from the far temple over the top and down to the nape. */
const cap = (nape) => headShape((M, Q, B) => {
  M(1.02, -0.4);
  B(1.18, -1.0, 0.55, -1.3, 0, -1.3);
  B(-0.82, -1.32, -1.2, -0.7, -1.11, 0.05);
  Q(-1.08, nape * 0.7, -0.74, nape);
  Q(-0.4, nape * 0.7, -0.3, 0.3);
  Q(0.3, -0.2, 1.02, -0.4);
});

const SWOOP = () => headShape((M, Q, B) => {
  M(-0.74, 0.28);
  Q(-0.56, 0.0, -0.58, -0.3);
  Q(-0.1, -0.26, 0.3, -0.62);
  Q(0.55, -0.36, 1.06, -0.3);
  B(1.18, -1.0, 0.55, -1.3, 0, -1.3);
  B(-0.8, -1.3, -1.14, -0.8, -1.08, -0.2);
  Q(-1.04, 0.14, -0.74, 0.28);
});

const CURTAIN = () => headShape((M, Q, B) => {
  M(-0.72, 0.36);
  Q(-0.5, 0.0, -0.52, -0.34);
  Q(-0.16, -0.36, 0.16, -0.82);
  Q(0.36, -0.36, 1.04, -0.16);
  B(1.2, -1.0, 0.55, -1.34, 0, -1.34);
  B(-0.9, -1.34, -1.24, -0.6, -1.12, 0.1);
  Q(-0.98, 0.42, -0.72, 0.36);
});

// ---------------------------------------------------------------- the later styles

const AFRO_BACK = [[-0.2, -0.62, 1.16], [-1.0, -1.12, 0.46], [-0.42, -1.55, 0.48], [0.3, -1.52, 0.46],
  [0.86, -1.08, 0.42], [-1.36, -0.52, 0.42], [-1.24, 0.12, 0.38], [-0.82, 0.45, 0.32], [1.02, -0.62, 0.3]];
const AFRO_FRONT = [[-0.7, -0.74, 0.34], [-0.3, -0.98, 0.36], [0.14, -1.0, 0.36], [0.56, -0.9, 0.32],
  [0.9, -0.68, 0.24], [-0.92, -0.34, 0.27], [-0.92, 0.04, 0.2]];
const SHORT_BACK = [...CURL_BACK, [-1.1, 0.5, 0.36], [-0.82, 0.86, 0.34], [-0.42, 0.98, 0.3], [1.02, -0.32, 0.24]];
const SHORT_FRONT = [...CURL_FRONT, [-0.9, 0.38, 0.23], [-0.74, 0.7, 0.24]];

/** Curls as [back blobs, front blobs] for the styles made of them. */
const CURLS_OF = {
  [CURLY]: [CURL_BACK, CURL_FRONT], [CURLS]: [CURL_BACK, CURL_FRONT],
  [AFRO]: [AFRO_BACK, AFRO_FRONT], [SHORT_CURLS]: [SHORT_BACK, SHORT_FRONT],
};

/** Path calls in head units: move, then curves, each written as one short list. */
const trace = (list) => headShape((M, Q, B) => {
  M(...list[0]);
  // Two numbers are a straight line: the points of a ragged edge.
  for (const c of list.slice(1)) {
    if (c.length === 6) B(...c);
    else Q(...(c.length === 2 ? [...c, ...c] : c));
  }
});

const gloss = (x, y, k = 1) => trace([[x - 0.52 * k, y + 0.34], [x - 0.18 * k, y - 0.06, x + 0.52 * k, y - 0.04],
  [x + 0.08 * k, y + 0.1, x - 0.12 * k, y + 0.2], [x - 0.32 * k, y + 0.22, x - 0.52 * k, y + 0.34]]);

/** Straight-edged run of points: the ragged and spiky shapes. */
const jag = (list) => {
  const p = new Path2D();
  list.forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo'](x * R, y * R));
  p.closePath();
  return p;
};

/** Which strand lines to draw: each is [x, y, cx, cy, ex, ey]. */
const STRANDS = {
  [SPIKY]: [[-0.5, -0.8, -0.7, -1.1, -1.05, -1.2], [-0.05, -0.85, -0.1, -1.2, -0.35, -1.45],
    [0.45, -0.82, 0.5, -1.15, 0.35, -1.38]],
  [SWEEP]: [[-0.62, -0.62, -0.2, -1.4, 0.78, -1.32], [-0.5, -0.5, 0.1, -0.98, 0.98, -0.82],
    [-0.62, -0.62, -0.98, -0.7, -1.0, -0.2]],
  [SHAGGY]: [[0.1, -1.05, -0.2, -0.75, -0.34, -0.3], [0.2, -1.05, 0.42, -0.8, 0.46, -0.36],
    [-0.4, -1.05, -0.8, -0.7, -0.82, -0.05], [0.35, -1.08, 0.82, -0.9, 0.9, -0.4]],
  [BOB]: [[-0.1, -1.18, -0.9, -0.8, -0.92, 0.62], [0.05, -1.1, 0.3, -0.9, 0.34, -0.56],
    [-0.25, -1.1, -0.5, -0.8, -0.46, -0.52]],
  [PIGTAILS]: [[0.1, -1.2, -0.1, -0.85, -0.56, -0.56], [0.14, -1.2, 0.5, -0.9, 0.82, -0.46],
    [-0.3, -1.18, -0.85, -0.9, -0.95, -0.25]],
  [SIDE_BRAID]: [[0.3, -1.14, -0.2, -0.72, -0.72, -0.4], [-0.1, -1.24, -0.95, -0.9, -0.98, 0.2],
    [0.46, -1.08, 0.66, -0.8, 0.92, -0.42]],
  [HALF_UP]: [[0.16, -0.86, -0.2, -1.22, -0.72, -1.05], [0.18, -0.84, 0.44, -0.62, 0.86, -0.46],
    [-0.55, -0.45, -0.8, -0.7, -0.82, -0.95]],
  [BUNS]: [[0.14, -0.86, 0.02, -1.08, 0.3, -1.28], [0.12, -0.85, -0.3, -1.1, -0.72, -1.02],
    [0.18, -0.84, 0.44, -0.62, 0.86, -0.46]],
};

function later(style) {
  if (style === SPIKY) {
    return {
      back: jag([[0.98, -0.45], [1.3, -0.96], [0.96, -1.02], [0.98, -1.52], [0.5, -1.3], [0.24, -1.76], [-0.1, -1.36],
        [-0.62, -1.66], [-0.7, -1.22], [-1.26, -1.28], [-1.08, -0.82], [-1.46, -0.56], [-1.12, -0.3], [-1.28, 0.12],
        [-0.98, 0.1], [-0.92, 0.46], [-0.4, 0.3], [0.3, -0.2]]),
      front: jag([[-0.66, 0.2], [-0.56, -0.3], [-0.4, -0.52], [-0.12, -0.44], [0.0, -0.74], [0.24, -0.5], [0.46, -0.78],
        [0.62, -0.5], [0.9, -0.66], [1.06, -0.36], [1.12, -0.86], [0.86, -1.02], [0.9, -1.28], [0.48, -1.12],
        [0.3, -1.46], [0.02, -1.16], [-0.44, -1.36], [-0.56, -1.02], [-1.02, -0.96], [-0.96, -0.52], [-1.08, -0.1],
        [-0.86, 0.06]]),
      shine: gloss(-0.2, -1.04, 0.8),
    };
  }
  if (style === SWEEP) {
    return {
      back: cap(0.5),
      front: trace([[-0.72, 0.26], [-0.5, 0.0, -0.6, -0.42], [-0.1, -0.62, 0.3, -0.52], [0.78, -0.4, 1.1, -0.34],
        [1.3, -0.62, 1.26, -0.9], [1.5, -1.5, 0.82, -1.66, 0.3, -1.62], [-0.3, -1.56, -0.5, -1.3],
        [-1.0, -1.18, -1.14, -0.6], [-1.18, -0.05, -0.92, 0.24], [-0.82, 0.3, -0.72, 0.26]]),
      shine: gloss(0.3, -1.42, 0.9),
    };
  }
  if (style === SHAGGY) {
    return {
      back: trace([[1.02, -0.42], [1.2, -1.0, 0.62, -1.44, 0.0, -1.44], [-0.86, -1.44, -1.34, -0.82, -1.3, -0.04],
        [-1.26, 0.28], [-1.56, 0.66], [-1.18, 0.6], [-1.22, 1.04], [-0.88, 0.8], [-0.7, 1.14], [-0.52, 0.7], [-0.26, 0.6],
        [-0.2, 0.2, 0.3, -0.2]]),
      front: trace([[-0.72, 0.64], [-0.6, 0.22], [-0.42, 0.34], [-0.5, -0.06], [-0.46, -0.34], [-0.36, -0.08],
        [-0.14, -0.36], [0.06, -0.12], [0.2, -0.46], [0.42, -0.16], [0.56, -0.5], [0.82, -0.18], [0.88, -0.48],
        [1.14, -0.28], [1.24, -0.86, 0.72, -1.36, 0.0, -1.36], [-0.78, -1.36, -1.18, -0.8, -1.14, -0.04],
        [-1.1, 0.34], [-1.24, 0.7], [-0.96, 0.52]]),
      shine: gloss(-0.14, -1.12),
    };
  }
  if (style === MOHAWK) {
    // A narrow crest along the middle of the head, brow to nape.
    return {
      back: null,
      front: trace([[0.86, -0.72], [1.16, -1.56], [0.72, -1.36], [0.56, -1.96], [0.2, -1.52], [-0.14, -2.08],
        [-0.34, -1.54], [-0.88, -1.92], [-0.88, -1.34], [-1.46, -1.42], [-1.18, -0.92], [-1.6, -0.6], [-1.02, -0.26],
        [-1.0, -0.82, -0.5, -0.98], [0.1, -1.18, 0.86, -0.72]]),
      shine: gloss(-0.06, -1.3, 0.55),
    };
  }
  if (style === BOB) {
    return {
      back: trace([[1.04, -0.4], [1.2, -1.04, 0.62, -1.38, 0.0, -1.38], [-0.9, -1.4, -1.4, -0.76, -1.36, 0.0],
        [-1.34, 0.5, -1.56, 0.86], [-1.34, 1.14, -0.86, 1.1], [-0.56, 1.06, -0.34, 0.86], [-0.3, 0.2, 0.3, -0.2]]),
      front: trace([[-0.56, 0.98], [-0.34, 0.62, -0.44, 0.1], [-0.52, -0.3, -0.34, -0.5], [0.1, -0.4, 0.5, -0.46],
        [0.86, -0.46, 1.1, -0.3], [1.22, -1.04, 0.56, -1.36, 0.0, -1.36], [-0.84, -1.36, -1.26, -0.74, -1.22, 0.0],
        [-1.2, 0.5, -1.36, 0.86], [-1.16, 1.1, -0.56, 0.98]]),
      shine: gloss(-0.1, -1.14),
    };
  }
  // The girls' styles that start from the parted fringe.
  return {
    back: cap(style === HALF_UP ? 0.9 : style === SIDE_BRAID ? 0.7 : 0.52),
    front: CURTAIN(),
    shine: gloss(-0.18, -1.08),
  };
}

const PATHS = new Map();

/** {back, front, fringe (the inked lower edge), shine} for a style. */
function shapes(style) {
  let s = PATHS.get(style);
  if (s) return s;
  if (CURLS_OF[style]) {
    s = { back: puffs(CURLS_OF[style][0]), front: puffs(CURLS_OF[style][1]) };
  } else if (style === BUZZ) {
    // Cropped close: it lies on the head itself, with nothing behind.
    s = {
      back: null,
      front: headShape((M, Q, B) => {
        M(0.94, -0.48);
        B(0.74, -0.9, 0.44, -1.04, 0, -1.04);
        B(-0.7, -1.05, -1.04, -0.6, -1.01, -0.05);
        Q(-0.99, 0.24, -0.86, 0.46);
        Q(-0.66, 0.42, -0.7, 0.08);
        Q(-0.78, -0.2, -0.48, -0.3);
        Q(-0.36, -0.66, 0.0, -0.66);
        Q(0.5, -0.68, 0.94, -0.48);
      }),
    };
  } else if (style > BUZZ) {
    s = later(style);
  } else {
    const long = style === LONG;
    s = {
      back: cap(long ? 0.95 : style === NEAT ? 0.55 : 0.62),
      front: style === NEAT ? SWOOP() : CURTAIN(),
      shine: headShape((M, Q) => {
        M(-0.7, -0.76); Q(-0.36, -1.16, 0.34, -1.14); Q(-0.1, -1.0, -0.3, -0.9); Q(-0.5, -0.88, -0.7, -0.76);
      }),
    };
  }
  PATHS.set(style, s);
  return s;
}

/** With a hat on, nothing may stick out above its edge. */
function underHat(ctx, covered, top) {
  if (!covered) return;
  ctx.beginPath();
  ctx.rect(-3 * R, top * R, 6 * R, 5 * R);
  ctx.clip();
}

export function paintStyleBack(ctx, C, G, lx) {
  const { style, covered } = G;
  const s = shapes(style);
  ctx.save();
  underHat(ctx, covered, -0.74);
  if (style === BUN) {
    const [x, y, r] = covered ? [-1.16, 0.34, 0.42] : [-1.02, -1.02, 0.56];
    paint(ctx, puffs([[x, y, r]]), C.hair);
    ctx.strokeStyle = C.hairLo;
    ctx.lineWidth = 0.014;
    ctx.beginPath();
    ctx.arc(x * R, y * R, r * 0.62 * R, 2.4, 6.0);
    ctx.arc((x + 0.06) * R, y * R, r * 0.3 * R, 6.0, 9.4);
    ctx.stroke();
  }
  if (style === BUNS) {
    // Behind the crown, so each sits in the hair; a hat pushes them down low.
    const list = covered ? [[-1.16, 0.3, 0.4]] : [[-0.86, -1.22, 0.5], [0.62, -1.34, 0.42]];
    for (const [x, y, r] of list) {
      paint(ctx, puffs([[x, y, r]]), C.hair);
      headLine(ctx, C.hairLo, 0.014, (M, Q) => {
        M(x - r * 0.55, y - r * 0.1); Q(x - r * 0.1, y - r * 0.8, x + r * 0.5, y - r * 0.2);
        M(x - r * 0.2, y + r * 0.1); Q(x + r * 0.1, y - r * 0.3, x + r * 0.3, y + r * 0.15);
      });
      headLine(ctx, C.hairHi, 0.016, (M, Q) => { M(x - r * 0.6, y - r * 0.45); Q(x - r * 0.2, y - r * 0.82, x + r * 0.15, y - r * 0.7); });
    }
  }
  if (s.back) paint(ctx, s.back, C.hair);
  if (CURLS_OF[style]) curlMarks(ctx, C, CURLS_OF[style][0]);
  else if (s.back) {
    headLine(ctx, C.hairLo, 0.02, (M, Q) => {
      M(-1.0 * lx - 0.1, -0.5); Q(-1.14 * lx - 0.05, 0.0, -0.9 * lx - 0.1, 0.44);
    });
  }
  if (style === BUNS && !covered) {
    for (const [x, y, a] of [[-0.66, -1.02, -0.7], [0.5, -1.14, 0.3]]) {
      paint(ctx, path((p) => ell(p, x * R, y * R, 0.26 * R, 0.09 * R, a)), C.accent, LINE * 0.6);
    }
  }
  ctx.restore();
}

/** The soft shadow the hair throws on the forehead; part of the face picture. */
export function paintHairShadow(ctx, G, face) {
  if (G.style === BUZZ || G.style === MOHAWK) return;
  ctx.save();
  ctx.clip(face);
  ctx.translate(0, 0.11 * R);
  ctx.fillStyle = 'rgba(150,70,44,0.26)';
  ctx.fill(shapes(G.style).front);
  ctx.restore();
}

export function paintStyleFront(ctx, C, G, lx) {
  const { style, covered } = G;
  const s = shapes(style);
  ctx.save();
  underHat(ctx, covered, -0.62);
  if (style === MOHAWK) {
    // Shaved at the sides, so the crest is all there is of it.
    ctx.globalAlpha = 0.42;
    paint(ctx, shapes(BUZZ).front, C.hair, 0);
    ctx.globalAlpha = 1;
  }
  if (style === BUZZ) {
    ctx.globalAlpha = 0.86;
    paint(ctx, s.front, C.hair, 0);
    ctx.globalAlpha = 1;
    headLine(ctx, C.hairHi, 0.014, (M, Q) => { M(-0.5, -0.86); Q(-0.1, -1.0, 0.36, -0.9); });
  } else if (CURLS_OF[style]) {
    paint(ctx, s.front, C.hair, LINE * 0.85);
    curlMarks(ctx, C, CURLS_OF[style][1]);
  } else if (style === MOHAWK) {
    paint(ctx, s.front, C.hair, LINE * 0.85);
    ctx.fillStyle = C.hairHi;
    ctx.fill(s.shine);
    headLine(ctx, C.hairLo, 0.015, (M, Q) => {
      for (const [x, y, ex, ey] of [[0.6, -0.98, 0.84, -1.36], [0.14, -1.14, 0.42, -1.66], [-0.3, -1.14, -0.2, -1.76],
        [-0.7, -0.98, -0.8, -1.6], [-0.94, -0.66, -1.22, -1.2]]) { M(x, y); Q((x + ex) / 2 + 0.08, (y + ey) / 2, ex, ey); }
    });
  } else if (STRANDS[style]) {
    paint(ctx, s.front, C.hair, LINE * 0.85);
    ctx.fillStyle = C.hairHi;
    ctx.fill(s.shine);
    headLine(ctx, C.hairLo, 0.013, (M, Q) => {
      for (const [x, y, cx, cy, ex, ey] of STRANDS[style]) { M(x, y); Q(cx, cy, ex, ey); }
    });
  } else {
    paint(ctx, s.front, C.hair, LINE * 0.85);
    ctx.fillStyle = C.hairHi;
    ctx.fill(s.shine);
    headLine(ctx, C.hairLo, 0.013, (M, Q) => {
      if (style === NEAT) {
        M(0.3, -0.62); Q(0.0, -1.0, -0.5, -1.02);
        M(0.5, -0.56); Q(0.62, -0.86, 0.4, -1.08);
        M(-0.62, -0.3); Q(-0.8, -0.6, -0.66, -0.86);
      } else {
        M(0.16, -0.82); Q(-0.14, -0.62, -0.66, -0.56);
        M(0.18, -0.84); Q(0.44, -0.62, 0.86, -0.46);
        M(0.14, -0.86); Q(0.1, -1.1, -0.2, -1.24);
      }
    });
    if (style === BRAIDS) {
      // Drawn back from the crown to where each plait is gathered.
      headLine(ctx, dark(C.hair) ? C.hairHi : C.hairLo, 0.012, (M, Q) => {
        M(-0.24, -1.14); Q(-0.98, -0.86, -0.94, 0.3);
      });
    } else if (style !== NEAT && style !== LONG) {
      headLine(ctx, C.hairLo, 0.012, (M, Q) => { M(-0.9, -0.1); Q(-0.86, -0.7, -0.3, -1.1); });
    }
  }
  ctx.restore();
}

const at = (x, y) => [x * R, y * R];

/** A hanging lock: `pts` is the outline, and each point swings by how low it is. */
function lock(sway, build) {
  const p = new Path2D();
  const sw = (x, y) => {
    const k = Math.max(0, Math.min(1, (y + 0.3) / 2));
    return [x * R + sway.x * k * k, y * R + sway.y * k * k];
  };
  build(
    (x, y) => p.moveTo(...sw(x, y)),
    (a, b, x, y) => p.quadraticCurveTo(...sw(a, b), ...sw(x, y)),
  );
  p.closePath();
  return p;
}

/** Hair so dark that the outline colour would not show as a line on it. */
function dark(hex) {
  const n = parseInt(hex.slice(1), 16);
  return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255) < 70;
}

/**
 * A plait, in head units, along a curve from `a` through `b` to `c` where the
 * band is tied. Plump strands come in from each side in turn, and each one
 * tucks under the next, so the middle reads as a stack of Vs. It is drawn once
 * into a cached picture, which is leaned over to swing it.
 */
function braid(ctx, C, lx, { a, b, c, wide, thin, n = 5, first = -1 }) {
  const CROSS = n + 0.45;           // the curve's length, in strand spacings
  const spine = (t) => {
    const u = 1 - t;
    const x = u * u * a[0] + 2 * u * t * b[0] + t * t * c[0];
    const y = u * u * a[1] + 2 * u * t * b[1] + t * t * c[1];
    const dx = u * (b[0] - a[0]) + t * (c[0] - b[0]), dy = u * (b[1] - a[1]) + t * (c[1] - b[1]);
    const d = Math.hypot(dx, dy) || 1;
    return { x, y, tx: dx / d, ty: dy / d };
  };
  const half = (t) => wide + (thin - wide) * t;
  /** `u` across in half widths, `v` down in strand spacings, to canvas units. */
  const on = (u, v) => {
    const t = v / CROSS, q = spine(t), w = half(Math.min(1, t)) * u;
    return [(q.x + q.ty * w) * R, (q.y - q.tx * w) * R];
  };
  const curve = (p, i, s, pts) => {
    const at3 = (k) => on(pts[k][0] * s, i + pts[k][1]);
    p.bezierCurveTo(...at3(0), ...at3(1), ...at3(2));
  };
  const strands = [];
  const all = new Path2D();
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? -first : first;
    const p = new Path2D();
    p.moveTo(...on(-0.1 * s, i + 0.36));
    curve(p, i, s, [[0.2, -0.06], [0.8, -0.2], [1.06, 0.3]]);
    curve(p, i, s, [[1.3, 0.92], [0.66, 1.46], [-0.3, 1.9]]);
    curve(p, i, s, [[-0.46, 1.24], [-0.4, 0.74], [-0.1, 0.36]]);
    p.closePath();
    strands.push([p, s]);
    all.addPath(p);
  }
  // The core keeps any chink between two strands from showing the sky.
  const core = new Path2D();
  core.moveTo(...on(-0.3, 0.55));
  for (const [u, v] of [[0.3, 0.55], [0.55, 1.1], [0.74, n * 0.5], [0.6, n + 0.3], [-0.6, n + 0.3], [-0.74, n * 0.5]]) core.lineTo(...on(u, v));
  core.closePath();
  all.addPath(core);

  // The tuft below the band: a brush that ends in a soft point.
  const end = spine(1), w = thin;
  const off = (u, v) => [(end.x + end.ty * u * w + end.tx * v) * R, (end.y - end.tx * u * w + end.ty * v) * R];
  const tuft = new Path2D();
  tuft.moveTo(...off(-0.66, -0.02));
  tuft.bezierCurveTo(...off(-1.55, 0.2), ...off(-1.05, 0.36), ...off(-0.2, 0.54));
  tuft.quadraticCurveTo(...off(0.12, 0.6), ...off(0.34, 0.5));
  tuft.bezierCurveTo(...off(1.4, 0.3), ...off(1.3, 0.14), ...off(0.66, -0.02));
  tuft.closePath();
  paint(ctx, tuft, C.hair, LINE * 0.75);
  const night = dark(C.hair);
  const inner = night ? C.hairHi : OUT;
  ctx.lineCap = 'round';
  ctx.strokeStyle = night ? C.hairHi : C.hairLo;
  ctx.lineWidth = 0.009;
  ctx.beginPath();
  for (const u of [-0.42, 0.34]) {
    ctx.moveTo(...off(u * 0.6, 0.08));
    ctx.quadraticCurveTo(...off(u * 1.9, 0.24), ...off(u * 0.6, 0.42));
  }
  ctx.stroke();

  // Filled one at a time: the two sides wind opposite ways and would cancel.
  paint(ctx, all, 'rgba(0,0,0,0)', LINE * 0.75);
  ctx.fillStyle = C.hair;
  ctx.fill(core);
  for (let i = 0; i < n; i++) {
    const [p, s] = strands[i];
    ctx.fillStyle = C.hair;
    ctx.fill(p);
    // Shade where this one runs in under the next: the next one's own shape,
    // a little higher, kept inside this one.
    if (i < n - 1) {
      ctx.save();
      ctx.clip(p);
      ctx.translate(0, -0.028);
      ctx.globalAlpha = night ? 0.85 : 0.7;
      ctx.fillStyle = night ? OUT : C.hairLo;
      ctx.fill(strands[i + 1][0]);
      ctx.restore();
    }
    ctx.strokeStyle = inner;
    ctx.lineWidth = night ? 0.0065 : 0.0075;
    ctx.stroke(p);
    // A shine on the plump of it, toward the light.
    ctx.strokeStyle = C.hairHi;
    ctx.lineWidth = 0.013;
    ctx.beginPath();
    ctx.moveTo(...on(0.3 * s - 0.1 * lx, i + 0.2));
    ctx.quadraticCurveTo(...on(0.72 * s - 0.1 * lx, i + 0.08), ...on(0.82 * s - 0.1 * lx, i + 0.54));
    ctx.stroke();
  }

  // The band, over the ends of the last strands.
  const band = new Path2D();
  ell(band, end.x * R, end.y * R, w * 0.92 * R, 0.078 * R, Math.atan2(-end.tx, end.ty));
  paint(ctx, band, C.accent, LINE * 0.65);
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 0.009;
  ctx.beginPath();
  ctx.moveTo(...off(-0.6 * lx, -0.02));
  ctx.lineTo(...off(-0.2 * lx, -0.026));
  ctx.stroke();
}

/** The near plait, behind the ear and down over the shoulder. */
const NEAR_PLAIT = { a: [-0.88, 0.36], b: [-1.05, 1.1], c: [-0.74, 1.72], wide: 0.34, thin: 0.23 };
/** Its match on the other side, mostly hidden: it shows past the chin. */
const FAR_PLAIT = { a: [0.62, 0.4], b: [1.08, 1.0], c: [0.98, 1.7], wide: 0.28, thin: 0.19, first: 1 };

/** One thick plait, brought forward over the shoulder. */
const SIDE_PLAIT = { a: [-0.86, 0.34], b: [-0.92, 1.42], c: [-0.2, 1.94], wide: 0.42, thin: 0.25 };

/** The hair drawn back into the top of the near plait, so it grows from the head. */
function gather(ctx, C) {
  const p = new Path2D();
  p.moveTo(-0.98 * R, -0.36 * R);
  p.bezierCurveTo(-1.12 * R, -0.2 * R, -1.11 * R, -0.08 * R, -1.11 * R, 0.02 * R);
  p.quadraticCurveTo(-1.12 * R, 0.3 * R, -1.0 * R, 0.52 * R);
  p.lineTo(-0.68 * R, 0.5 * R);
  p.bezierCurveTo(-0.7 * R, 0.24 * R, -0.62 * R, 0.04 * R, -0.6 * R, -0.18 * R);
  p.closePath();
  ctx.fillStyle = C.hair;
  ctx.fill(p);
  headLine(ctx, OUT, LINE * 0.8, (M, Q) => { M(-1.152, 0.06); Q(-1.14, 0.32, -1.02, 0.52); });
  // Drawn down together, into the top of the plait.
  headLine(ctx, dark(C.hair) ? C.hairHi : C.hairLo, 0.011, (M, Q) => {
    M(-0.66, -0.1); Q(-0.7, 0.22, -0.84, 0.42);
  });
}

function shineLine(ctx, C, sway, x, y, cx, cy, ex, ey) {
  ctx.strokeStyle = C.hairHi;
  ctx.lineWidth = 0.016;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(...at(x, y));
  ctx.quadraticCurveTo(cx * R + sway.x * 0.3, cy * R + sway.y * 0.3, ex * R + sway.x * 0.75, ey * R + sway.y * 0.75);
  ctx.stroke();
}

const path = (build) => { const p = new Path2D(); build(p); return p; };

const CURL_HANG = [[-0.98, 0.3, 0.42], [-1.14, 0.78, 0.4], [-0.66, 0.72, 0.44], [-1.02, 1.26, 0.36],
  [-0.56, 1.22, 0.38], [-1.22, 1.6, 0.26], [-0.78, 1.66, 0.3]];

/**
 * What hangs behind his back, in head space. `sway` moves the free ends.
 */
export function drawHairBehind(ctx, C, G, sway, lx = 1) {
  const { style } = G;
  if (style === LONG) {
    paint(ctx, lock(sway, (M, Q) => {
      M(-0.7, -0.8);
      Q(-1.4, -0.2, -1.4, 0.7);
      Q(-1.38, 1.5, -1.72, 1.98);
      Q(-1.3, 2.36, -0.94, 2.08);
      Q(-0.62, 2.36, -0.26, 1.98);
      Q(-0.3, 1.2, 0.1, 0.5);
    }), C.hair);
    ctx.fillStyle = C.hairLo;
    ctx.fill(lock(sway, (M, Q) => {
      M(-0.86, 0.4);
      Q(-1.0, 1.3, -1.02, 2.04);
      Q(-0.66, 2.3, -0.32, 1.96);
      Q(-0.36, 1.1, -0.3, 0.4);
    }));
    shineLine(ctx, C, sway, -1.02, 0.5, -1.16, 1.2, -1.28, 1.86);
    shineLine(ctx, C, sway, -1.2, 0.9, -1.24, 1.5, -1.5, 1.94);
  } else if (style === CURLS) {
    const p = new Path2D();
    for (const [x, y, r] of CURL_HANG) {
      const k = Math.min(1, (y + 0.3) / 2);
      const cx = x * R + sway.x * k * k, cy = y * R + sway.y * k * k;
      p.moveTo(cx + r * R, cy);
      p.arc(cx, cy, r * R, 0, TAU);
    }
    paint(ctx, p, C.hair);
    // A few loose curls marked on it, in one stroke.
    ctx.strokeStyle = C.hairLo;
    ctx.lineWidth = 0.013;
    ctx.beginPath();
    for (const [x, y] of [[-1.16, 0.78], [-0.98, 1.3], [-1.18, 1.56]]) {
      const k = Math.min(1, (y + 0.3) / 2);
      const cx = x * R + sway.x * k * k, cy = y * R + sway.y * k * k;
      ctx.moveTo(cx + 0.2 * R, cy);
      ctx.arc(cx, cy, 0.2 * R, 0, Math.PI * 1.25);
    }
    ctx.stroke();
  } else if (style === PONY) {
    const low = G.covered;
    const y = low ? 0.0 : -0.55;
    paint(ctx, lock(sway, (M, Q) => {
      M(-0.9, y - 0.2);
      Q(-1.8, y - 0.55, -1.98, y + 0.45);
      Q(-2.08, y + 1.3, -1.66, y + 2.2);
      Q(-1.5, y + 1.72, -1.28, y + 1.7);
      Q(-1.14, y + 0.7, -0.86, y + 0.24);
    }), C.hair);
    shineLine(ctx, C, sway, -1.4, y - 0.14, -1.86, y + 0.4, -1.7, y + 1.5);
  } else if (style === BRAIDS) {
    braid(ctx, C, lx, FAR_PLAIT);
  } else if (style === HALF_UP) {
    paint(ctx, lock(sway, (M, Q) => {
      M(-0.7, -0.6);
      Q(-1.36, -0.1, -1.3, 0.6);
      Q(-1.24, 1.2, -1.52, 1.56);
      Q(-1.1, 1.9, -0.76, 1.6);
      Q(-0.42, 1.84, -0.14, 1.5);
      Q(-0.3, 0.9, 0.1, 0.4);
    }), C.hair);
    shineLine(ctx, C, sway, -1.02, 0.4, -1.12, 1.0, -1.2, 1.5);
  } else if (style === PIGTAILS) {
    // The far tail shows past the face.
    paint(ctx, lock(sway, (M, Q) => {
      M(0.72, -0.62);
      Q(1.78, -0.72, 1.7, 0.3);
      Q(1.6, 1.0, 1.92, 1.42);
      Q(1.26, 1.62, 1.02, 1.04);
      Q(0.86, 0.3, 0.6, 0.1);
    }), C.hair);
    shineLine(ctx, C, sway, 1.22, -0.36, 1.56, 0.0, 1.46, 0.8);
  }
}

/** What hangs in front of the shoulder, and ties, over the finished head. */
export function drawHairFront(ctx, C, G, sway, lx = 1) {
  const { style } = G;
  if (style === LONG) {
    paint(ctx, lock(sway, (M, Q) => {
      M(-0.6, -0.5);
      Q(-0.98, 0.3, -0.84, 1.0);
      Q(-0.78, 1.5, -0.5, 1.72);
      Q(-0.3, 1.46, -0.42, 1.0);
      Q(-0.66, 0.3, -0.46, -0.36);
    }), C.hair, LINE * 0.8);
  } else if (style === CURLS) {
    const k = sway.x * 0.5;
    paint(ctx, puffs([[-0.82 + k / R, 0.5, 0.22], [-0.7 + k / R, 0.82, 0.19]]), C.hair, LINE * 0.8);
  } else if (style === PONY) {
    const [x, y] = G.covered ? [-1.04, -0.02] : [-1.02, -0.62];
    const tie = new Path2D();
    ell(tie, x * R, y * R, 0.14 * R, 0.27 * R, 0.5);
    paint(ctx, tie, C.accent, LINE * 0.7);
  } else if (style === BRAIDS) {
    gather(ctx, C);
    braid(ctx, C, lx, NEAR_PLAIT);
  } else if (style === SIDE_BRAID) {
    gather(ctx, C);
    braid(ctx, C, lx, SIDE_PLAIT);
  } else if (style === PIGTAILS) {
    const y = G.covered ? 0.18 : -0.34;
    paint(ctx, lock(sway, (M, Q) => {
      M(-0.86, y - 0.2);
      Q(-1.84, y - 0.46, -1.92, y + 0.46);
      Q(-1.92, y + 1.2, -2.16, y + 1.66);
      Q(-1.5, y + 1.9, -1.2, y + 1.3);
      Q(-0.92, y + 0.6, -0.8, y + 0.22);
    }), C.hair);
    shineLine(ctx, C, sway, -1.3, y - 0.1, -1.72, y + 0.3, -1.66, y + 1.2);
    shineLine(ctx, C, sway, -1.06, y + 0.3, -1.4, y + 0.8, -1.42, y + 1.3);
    paint(ctx, path((p) => ell(p, -0.92 * R, y * R, 0.13 * R, 0.27 * R, 0.55)), C.accent, LINE * 0.7);
  } else if (style === HALF_UP) {
    // The top half, tied in a short tail at the back of the crown.
    const [x, y] = G.covered ? [-1.06, -0.06] : [-0.94, -0.76];
    paint(ctx, lock(sway, (M, Q) => {
      M(x + 0.04, y - 0.14);
      Q(x - 0.56, y - 0.22, x - 0.6, y + 0.36);
      Q(x - 0.54, y + 0.74, x - 0.74, y + 1.0);
      Q(x - 0.24, y + 0.96, x - 0.12, y + 0.6);
      Q(x + 0.02, y + 0.3, x + 0.14, y + 0.12);
    }), C.hair, LINE * 0.8);
    shineLine(ctx, C, sway, x - 0.2, y - 0.04, x - 0.46, y + 0.2, x - 0.44, y + 0.66);
    paint(ctx, path((p) => ell(p, x * R, y * R, 0.13 * R, 0.24 * R, 0.55)), C.accent, LINE * 0.7);
  }
}
