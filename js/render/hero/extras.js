/**
 * The extras, one to a place: on the face and head (head units, face about 1
 * round, +x forward) and on the neck, back and wrist (the torso's own frame).
 */
import { LINE, OUT, R, TAU, ell, headLine, headShape, paint } from './ink.js';
import { tone } from './gear.js';

// Numbers in EXTRA_NAMES (interact/look.js).
export const BOW = 1, GLASSES = 2, FLOWER = 3, HEADBAND = 4, CLIPS = 5, TIARA = 6, CAT_EARS = 7, NECKLACE = 8,
  SCARF = 9, WINGS = 10, PACK = 11, SHADES = 12, MASK = 13, PHONES = 14, BANDANA = 15, TIE = 16, BOW_TIE = 17,
  CAPE = 18, WATCH = 19;

const path = (build) => { const p = new Path2D(); build(p); return p; };
const oval = (x, y, rx, ry, a = 0) => path((p) => ell(p, x * R, y * R, rx * R, ry * R, a));
const PALE = '#fdf8ec';

/**
 * Where things go on each hair style, in the order of STYLE_NAMES. `top` is how
 * high the hair stands over the middle of the head; `bow`, `flower` and
 * `clips` are [x, y, turn] on the hair; `ears` [near, far]; `back` is how far
 * round the back of the head the hair reaches.
 */
const BASE = {
  top: -1.3, back: -1.1, bow: [-0.58, -1.1, -0.45], flower: [-0.66, -0.56, -0.3], clips: [-0.58, -0.62, -0.62],
  tiara: [0.14, -1.03, 0.06], ears: [[-0.7, -1.04, -0.5], [0.52, -1.18, 0.34]],
};
const at = (over) => ({ ...BASE, ...over });
const ANCHORS = [
  at({ top: -1.34, back: -1.18, bow: [-0.6, -1.08, -0.5], tiara: [0.14, -1.05, 0.06] }),           // messy
  at({}),                                                                                          // neat
  at({ top: -1.36, back: -1.34, bow: [-0.66, -1.12, -0.5], flower: [-0.74, -0.58, -0.3] }),        // curly
  at({ top: -1.36, back: -1.34, bow: [-0.66, -1.12, -0.5], flower: [-0.74, -0.58, -0.3] }),        // long curls
  at({ top: -1.34, back: -1.18 }),                                                                 // long
  at({ top: -1.3, bow: [-0.4, -1.2, -0.3], flower: [-0.62, -0.62, -0.3] }),                        // ponytail
  at({ top: -1.34, back: -1.16 }),                                                                 // braids
  at({ bow: [-0.5, -1.16, -0.4] }),                                                                // bun
  at({ top: -1.06, back: -1.0, bow: [-0.5, -0.9, -0.5], flower: [-0.62, -0.56, -0.3],
    clips: [-0.5, -0.62, -0.62], tiara: [0.12, -0.86, 0.06], ears: [[-0.66, -0.86, -0.55], [0.5, -0.96, 0.4]] }), // buzz
  at({ top: -1.5, back: -1.3, bow: [-0.7, -1.16, -0.55], tiara: [0.14, -1.16, 0.06] }),            // spiky
  at({ top: -1.62, back: -1.14, bow: [-0.66, -1.12, -0.55], tiara: [0.24, -1.36, 0.1],
    ears: [[-0.7, -1.08, -0.5], [0.66, -1.44, 0.4]] }),                                            // side sweep
  at({ top: -1.44, back: -1.3 }),                                                                  // shaggy
  at({ top: -1.9, back: -1.3, bow: [-0.66, -0.72, -0.8], tiara: [0.56, -1.06, 0.4],
    ears: [[-0.8, -0.8, -0.8], [0.72, -0.98, 0.6]] }),                                             // mohawk
  at({ top: -1.98, back: -1.66, bow: [-0.82, -1.5, -0.55], flower: [-0.96, -0.72, -0.3],
    clips: [-0.86, -0.72, -0.8], tiara: [0.14, -1.6, 0.06], ears: [[-0.96, -1.52, -0.55], [0.68, -1.6, 0.4]] }), // afro
  at({ top: -1.36, back: -1.34, flower: [-0.76, -0.58, -0.3], clips: [-0.7, -0.6, -0.9] }),        // bob
  at({ top: -1.3, bow: [-0.42, -1.18, -0.3], flower: [-0.52, -0.82, -0.3], clips: [-0.4, -0.84, -0.5] }), // pigtails
  at({ top: -1.34, back: -1.14 }),                                                                 // side braid
  at({ top: -1.34, back: -1.16, bow: [-0.34, -1.22, -0.2], flower: [-0.62, -0.62, -0.3] }),        // half up
  at({ top: -1.3, bow: [-0.12, -1.24, -0.1], tiara: [0.06, -1.08, 0.02],
    ears: [[-0.34, -1.14, -0.25], [0.3, -1.22, 0.15]] }),                                          // space buns
  at({ top: -1.36, back: -1.36, bow: [-0.66, -1.12, -0.5], flower: [-0.74, -0.58, -0.3] }),        // short curls
];

export const anchorsFor = (style) => ANCHORS[style | 0] || BASE;

// ---------------------------------------------------------------- on the face

/** A lens with soft corners. */
const lens = (p, x, y, rx, ry) => {
  const k = 0.82;
  p.moveTo((x - rx) * R, y * R);
  p.bezierCurveTo((x - rx) * R, (y - ry * k) * R, (x - rx * k) * R, (y - ry) * R, x * R, (y - ry) * R);
  p.bezierCurveTo((x + rx * k) * R, (y - ry) * R, (x + rx) * R, (y - ry * k) * R, (x + rx) * R, y * R);
  p.bezierCurveTo((x + rx) * R, (y + ry * k) * R, (x + rx * k) * R, (y + ry) * R, x * R, (y + ry) * R);
  p.bezierCurveTo((x - rx * k) * R, (y + ry) * R, (x - rx) * R, (y + ry * k) * R, (x - rx) * R, y * R);
  p.closePath();
};

/** The arm back over the top of the ear, and hooked down behind it. */
function arm(ctx, color) {
  const draw = (M, Q) => { M(-0.06, 0.12); Q(-0.34, 0.06, -0.58, 0.12); Q(-0.72, 0.16, -0.72, 0.36); };
  headLine(ctx, color, 0.017, draw);
}

/** Glasses, sunglasses or a hero's mask. */
export function drawFaceExtra(ctx, v, color) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (v === MASK) {
    const lo = tone(color, -0.3);
    headLine(ctx, OUT, 0.052, (M, Q) => { M(-0.14, 0.08); Q(-0.56, -0.06, -0.94, 0.0); });
    headLine(ctx, lo, 0.034, (M, Q) => { M(-0.14, 0.08); Q(-0.56, -0.06, -0.94, 0.0); });
    const p = headShape((M, Q) => {
      M(-0.4, -0.3); Q(0.02, -0.3, 0.26, -0.24); Q(0.4, -0.2, 0.49, -0.12); Q(0.6, -0.24, 0.8, -0.28); Q(0.96, -0.3, 1.14, -0.34);
      Q(1.02, -0.06, 1.0, 0.2); Q(0.98, 0.5, 0.74, 0.5); Q(0.58, 0.48, 0.48, 0.32); Q(0.38, 0.52, 0.16, 0.52);
      Q(-0.14, 0.5, -0.18, 0.18); Q(-0.22, -0.08, -0.4, -0.3);
    });
    for (const [x, y, rx, ry] of [[0.2, 0.17, 0.21, 0.285], [0.74, 0.16, 0.16, 0.27]]) {
      p.moveTo((x + rx) * R, y * R);
      p.ellipse(x * R, y * R, rx * R, ry * R, 0, 0, TAU);
    }
    ctx.strokeStyle = OUT;
    ctx.lineWidth = LINE * 1.3;
    ctx.stroke(p);
    ctx.fillStyle = color;
    ctx.fill(p, 'evenodd');
    headLine(ctx, tone(color, 0.4), 0.013, (M, Q) => { M(-0.2, -0.23); Q(0.02, -0.24, 0.24, -0.18); });
    return;
  }
  const dark = v === SHADES;
  const eyes = dark ? [[0.19, 0.17, 0.3, 0.27], [0.76, 0.16, 0.21, 0.25]] : [[0.19, 0.18, 0.29, 0.32], [0.755, 0.17, 0.21, 0.3]];
  const glass = path((p) => { for (const e of eyes) lens(p, ...e); });
  if (dark) {
    ctx.fillStyle = 'rgba(30,34,52,0.93)';
    ctx.fill(glass);
  } else {
    ctx.fillStyle = 'rgba(190,232,255,0.2)';
    ctx.fill(glass);
  }
  arm(ctx, color);
  const bridge = (M, Q) => {
    const y = dark ? 0.04 : 0.1;
    M(0.48, y); Q(0.515, y - 0.09, 0.55, y);
  };
  headLine(ctx, color, 0.019, bridge);
  ctx.strokeStyle = color;
  ctx.lineWidth = dark ? 0.02 : 0.019;
  ctx.stroke(glass);
  // The glint that says glass.
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 0.013;
  ctx.beginPath();
  for (const [x, y, rx, ry] of eyes) {
    ctx.moveTo((x - rx * 0.62) * R, (y - ry * 0.3) * R);
    ctx.quadraticCurveTo((x - rx * 0.56) * R, (y - ry * 0.66) * R, (x - rx * 0.16) * R, (y - ry * 0.74) * R);
  }
  ctx.stroke();
}

// ---------------------------------------------------------------- on the head

/** Runs `draw` turned and moved to [x, y, turn]. */
function placed(ctx, [x, y, a], draw, scale = 1) {
  ctx.save();
  ctx.translate(x * R, y * R);
  ctx.rotate(a);
  if (scale !== 1) ctx.scale(scale, scale);
  draw();
  ctx.restore();
}

function bow(ctx, color) {
  const lo = tone(color, -0.22);
  // Two tails into the hair under the knot, then the loops.
  for (const s of [-1, 1]) {
    paint(ctx, headShape((M, Q) => { M(s * 0.04, 0.04); Q(s * 0.3, 0.2, s * 0.42, 0.52); Q(s * 0.24, 0.44, s * 0.18, 0.56); Q(s * 0.08, 0.3, -s * 0.04, 0.1); }), lo, LINE * 0.7);
  }
  for (const s of [-1, 1]) {
    paint(ctx, headShape((M, Q) => {
      M(0, -0.04); Q(s * 0.34, -0.48, s * 0.66, -0.34); Q(s * 0.8, -0.02, s * 0.62, 0.24); Q(s * 0.34, 0.34, 0, 0.06);
    }), color, LINE * 0.8);
    headLine(ctx, lo, 0.012, (M, Q) => { M(s * 0.16, -0.02); Q(s * 0.32, -0.08, s * 0.48, -0.14); M(s * 0.16, 0.05); Q(s * 0.3, 0.08, s * 0.44, 0.08); });
    headLine(ctx, tone(color, 0.45), 0.012, (M, Q) => { M(s * 0.3, -0.3); Q(s * 0.48, -0.36, s * 0.6, -0.22); });
  }
  paint(ctx, oval(0, 0.01, 0.15, 0.17), color, LINE * 0.7);
}

function flower(ctx, color) {
  const leaf = (x, y, a) => paint(ctx, oval(x, y, 0.22, 0.11, a), '#5fae4a', LINE * 0.6);
  leaf(0.3, 0.14, 0.5);
  leaf(-0.14, 0.32, 1.7);
  const petals = new Path2D();
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5 - 0.3;
    ell(petals, Math.cos(a) * 0.23 * R, Math.sin(a) * 0.23 * R, 0.19 * R, 0.19 * R);
  }
  paint(ctx, petals, color, LINE * 0.8);
  ctx.fillStyle = tone(color, 0.4);
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5 - 0.3;
    ctx.fill(oval(Math.cos(a) * 0.27 - 0.03, Math.sin(a) * 0.27 - 0.04, 0.06, 0.05));
  }
  paint(ctx, oval(0, 0, 0.14, 0.14), '#ffd84a', LINE * 0.5);
}

/** Clips lie side by side across the lock they hold back. */
function clips(ctx, color, list) {
  list.forEach((c, i) => {
    const x = i * 0.04 - 0.02, y = (i - (list.length - 1) / 2) * 0.23;
    paint(ctx, path((p) => {
      p.moveTo((x - 0.22) * R, (y - 0.075) * R);
      p.quadraticCurveTo((x + 0.05) * R, (y - 0.1) * R, (x + 0.24) * R, (y - 0.055) * R);
      p.quadraticCurveTo((x + 0.31) * R, y * R, (x + 0.24) * R, (y + 0.055) * R);
      p.quadraticCurveTo((x + 0.05) * R, (y + 0.1) * R, (x - 0.22) * R, (y + 0.075) * R);
      p.quadraticCurveTo((x - 0.3) * R, y * R, (x - 0.22) * R, (y - 0.075) * R);
    }), c, LINE * 0.65);
    headLine(ctx, '#ffffff', 0.009, (M, Q) => { M(x - 0.14, y - 0.025); Q(x, y - 0.05, x + 0.14, y - 0.025); });
  });
}

/** The curve of a band from just behind the ear, over the hair, to the far side. */
const overTop = (top, back, lift = 0) => (M, Q) => {
  const peak = top + 0.14 - lift;
  M(-0.82, 0.1);
  Q(back + 0.02 - lift, peak + 0.62, -0.46, peak + 0.22);
  Q(-0.02, peak - 0.1, 0.56, peak + 0.14);
};

function band(ctx, color, width, build) {
  headLine(ctx, OUT, width + LINE * 1.3, build);
  headLine(ctx, color, width, build);
}

function headband(ctx, color, A) {
  const curve = overTop(A.top, A.back);
  band(ctx, color, 0.046, curve);
  headLine(ctx, tone(color, 0.35), 0.01, curve);
  // Dots along it, found on the same two curves.
  const peak = A.top + 0.14;
  const quad = (a, b, c, t) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;
  const spots = [[0, 0.34], [0, 0.64], [0, 0.93], [1, 0.36], [1, 0.74]];
  for (const [seg, t] of spots) {
    const x = seg ? quad(-0.46, -0.02, 0.56, t) : quad(-0.82, A.back + 0.02, -0.46, t);
    const y = seg ? quad(peak + 0.22, peak - 0.1, peak + 0.14, t) : quad(0.1, peak + 0.62, peak + 0.22, t);
    paint(ctx, oval(x, y, 0.072, 0.072), PALE, 0);
  }
}

function tiara(ctx, color) {
  const gold = '#ffd33a';
  paint(ctx, headShape((M, Q) => {
    M(-0.66, 0.12); Q(-0.56, -0.1, -0.44, -0.28); Q(-0.34, -0.06, -0.22, -0.12); Q(-0.1, -0.34, 0.0, -0.6);
    Q(0.1, -0.34, 0.22, -0.12); Q(0.34, -0.06, 0.44, -0.28); Q(0.56, -0.1, 0.66, 0.12);
    Q(0.0, -0.16, -0.66, 0.12);
  }), gold, LINE * 0.75);
  headLine(ctx, '#fff3a0', 0.012, (M, Q) => { M(-0.5, -0.04); Q(0, -0.2, 0.5, -0.04); });
  for (const [x, y, r, c] of [[0, -0.22, 0.1, color], [-0.44, -0.3, 0.065, '#7fe0f5'], [0.44, -0.3, 0.065, '#7fe0f5'],
    [0, -0.62, 0.065, '#ffffff']]) paint(ctx, oval(x, y, r, r), c, LINE * 0.5);
}

function ear(ctx, color) {
  paint(ctx, headShape((M, Q) => {
    M(-0.4, 0.18); Q(-0.36, -0.38, -0.02, -0.7); Q(0.34, -0.4, 0.4, 0.18); Q(0, 0.02, -0.4, 0.18);
  }), '#3a3440', LINE * 0.85);
  ctx.fillStyle = color;
  ctx.fill(headShape((M, Q) => {
    M(-0.2, 0.02); Q(-0.19, -0.26, -0.02, -0.45); Q(0.18, -0.26, 0.2, 0.02); Q(0, -0.08, -0.2, 0.02);
  }));
}

function catEars(ctx, color, A, ears) {
  const [near, far] = ears;
  placed(ctx, far, () => ear(ctx, color), 0.9);
  band(ctx, '#3a3440', 0.032, overTop(A.top, A.back));
  placed(ctx, near, () => ear(ctx, color));
}

/** Big soft cups on a band over the top: one on the near ear, the far one just showing. */
function phones(ctx, color, A, hatted) {
  const lo = tone(color, -0.28);
  const top = A.top + 0.06;
  // Under a hat the band goes up into it.
  const over = (M, Q) => {
    M(-0.58, 0);
    if (hatted) Q(-0.66, -0.3, -0.62, -0.56);
    else { Q(-0.72, top + 0.06, 0.08, top); Q(1.12, top + 0.02, 1.1, -0.02); }
  };
  if (!hatted) paint(ctx, oval(1.08, 0.14, 0.15, 0.34, 0.06), lo, LINE * 0.8);
  band(ctx, color, 0.038, over);
  headLine(ctx, tone(color, 0.4), 0.009, over);
  paint(ctx, oval(-0.57, 0.3, 0.37, 0.45, -0.12), lo, LINE * 0.9);
  paint(ctx, oval(-0.54, 0.3, 0.27, 0.35, -0.12), color, LINE * 0.6);
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fill(oval(-0.63, 0.16, 0.06, 0.11, 0.5));
}

/** Tied round the forehead, over whatever hair there is, tails at the back. */
function bandana(ctx, color, A) {
  const lo = tone(color, -0.25);
  const x = A.back - 0.02, y = -0.14;
  const strip = headShape((M, Q) => {
    M(x, -0.34); Q(-0.4, -1.04, 1.02, -0.8); Q(1.14, -0.66, 1.08, -0.46); Q(-0.3, -0.68, x + 0.04, 0.0);
    Q(x - 0.06, -0.16, x, -0.34);
  });
  paint(ctx, strip, color, LINE * 0.8);
  headLine(ctx, lo, 0.013, (M, Q) => { M(x + 0.12, -0.08); Q(-0.3, -0.74, 1.04, -0.52); });
  for (const [dx, dy] of [[-0.66, -0.52], [-0.24, -0.71], [0.22, -0.74], [0.68, -0.72]]) paint(ctx, oval(dx, dy, 0.05, 0.05), PALE, 0);
  for (const [dx, dy, ex, ey] of [[-0.62, -0.06, -0.72, 0.42], [-0.34, 0.24, -0.34, 0.76]]) {
    paint(ctx, headShape((M, Q) => {
      M(x, y - 0.1); Q(x + dx * 0.6, y + dy - 0.2, x + ex, y + ey - 0.16); Q(x + ex * 0.86, y + ey + 0.04, x + ex * 0.6, y + ey + 0.04);
      Q(x + dx * 0.3, y + dy + 0.1, x + 0.06, y + 0.08);
    }), color, LINE * 0.75);
  }
  paint(ctx, oval(x + 0.01, y, 0.15, 0.17), lo, LINE * 0.7);
}

/**
 * Everything worn on the head but the face things. `covered` is a hat pressing
 * the hair down, `ringed` a crown round it, `helmet` armor over all of it.
 */
export function drawHeadExtra(ctx, v, color, { style, covered, ringed, helmet }) {
  const A = anchorsFor(style);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const low = covered || ringed;
  // Under a helmet only what hangs out below its edge shows.
  if (helmet && v !== BOW && v !== FLOWER && v !== CLIPS) return;
  if (v === BOW) {
    placed(ctx, low ? [-1.12, 0.14, -1.0] : A.bow, () => bow(ctx, color), low ? 0.76 : 0.88);
  } else if (v === FLOWER) {
    placed(ctx, low ? [-0.98, 0.06, -0.3] : A.flower, () => flower(ctx, color), low ? 0.9 : 1);
  } else if (v === CLIPS) {
    const list = [color, '#ffd84a', '#5fd0ee'];
    placed(ctx, low ? [-0.92, 0.04, -0.5] : A.clips, () => clips(ctx, color, low ? list.slice(0, 2) : list));
  } else if (v === HEADBAND) {
    // A hat takes the top of the head, and a band has nowhere else to go.
    if (!low) headband(ctx, color, A);
  } else if (v === TIARA) {
    // There is no room for a tiara under or inside another hat.
    if (!low) placed(ctx, A.tiara, () => tiara(ctx, color));
  } else if (v === CAT_EARS) {
    if (!covered) catEars(ctx, color, A, A.ears);
    else {
      placed(ctx, [0.72, -1.4, 0.45], () => ear(ctx, color), 0.8);
      placed(ctx, [-0.86, -1.24, -0.6], () => ear(ctx, color), 0.9);
    }
  } else if (v === PHONES) {
    phones(ctx, color, A, low);
  } else if (v === BANDANA) {
    if (!covered) bandana(ctx, color, A);
  }
}

// ---------------------------------------------------------------- on the back

/** Wings, behind everything on him. They beat when he is off the ground. */
export function drawWings(ctx, color, beat) {
  const hi = tone(color, 0.42);
  for (const [x, y, rx, ry, a] of [[-0.17, -0.285, 0.15, 0.092, 0.62], [-0.16, -0.12, 0.1, 0.066, -0.5]]) {
    ctx.save();
    ctx.translate(-0.05, -0.17);
    ctx.scale(1 - beat * 0.3, 1);
    ctx.rotate(beat * (y < -0.2 ? 0.2 : -0.12));
    ctx.translate(0.05, 0.17);
    paint(ctx, path((p) => ell(p, x, y, rx, ry, a)), color);
    ctx.fillStyle = hi;
    ctx.fill(path((p) => ell(p, x - 0.012, y - 0.008, rx * 0.64, ry * 0.6, a)));
    ctx.fillStyle = '#ffffff';
    ctx.fill(path((p) => {
      ell(p, x - rx * 0.55, y - ry * (y < -0.2 ? 0.55 : -0.3), 0.017, 0.017);
      ell(p, x - rx * 0.1, y - ry * 0.1, 0.01, 0.01);
    }));
    ctx.restore();
  }
}

/** A small round backpack; the strap goes on later, over the shirt. */
export function drawPack(ctx, color) {
  paint(ctx, path((p) => {
    p.moveTo(-0.06, -0.255);
    p.bezierCurveTo(-0.14, -0.31, -0.262, -0.29, -0.264, -0.18);
    p.lineTo(-0.268, -0.045);
    p.quadraticCurveTo(-0.266, 0.008, -0.21, 0.006);
    p.lineTo(-0.06, -0.012);
    p.closePath();
  }), color);
  paint(ctx, path((p) => {
    p.moveTo(-0.1, -0.128);
    p.quadraticCurveTo(-0.248, -0.152, -0.25, -0.092);
    p.lineTo(-0.252, -0.04);
    p.quadraticCurveTo(-0.248, -0.016, -0.215, -0.018);
    p.lineTo(-0.1, -0.028);
    p.closePath();
  }), tone(color, -0.22), LINE * 0.6);
  ctx.strokeStyle = tone(color, 0.42);
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(-0.232, -0.168);
  ctx.quadraticCurveTo(-0.214, -0.238, -0.13, -0.247);
  ctx.stroke();
  ctx.fillStyle = '#ffd84a';
  ctx.beginPath();
  ctx.arc(-0.21, -0.085, 0.018, 0, TAU);
  ctx.fill();
}

/** A cape from the shoulders. `blow` 0 hangs, 1 streams out behind. */
export function drawCape(ctx, color, blow, sway) {
  const x = -0.14 * blow + sway.x, y = -0.17 * blow + sway.y * 0.5;
  paint(ctx, path((p) => {
    p.moveTo(0.02, -0.255);
    p.quadraticCurveTo(-0.11, -0.29, -0.14, -0.2);
    p.quadraticCurveTo(-0.21 + x * 0.3, -0.04 + y * 0.2, -0.285 + x, 0.155 + y);
    p.quadraticCurveTo(-0.22 + x, 0.135 + y, -0.175 + x * 0.9, 0.185 + y * 0.9);
    p.quadraticCurveTo(-0.11 + x * 0.8, 0.14 + y * 0.8, -0.06 + x * 0.7, 0.165 + y * 0.7);
    p.quadraticCurveTo(-0.04, -0.04, 0.02, -0.255);
    p.closePath();
  }), color);
  ctx.strokeStyle = tone(color, -0.25);
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.018;
  ctx.beginPath();
  ctx.moveTo(-0.09, -0.19);
  ctx.quadraticCurveTo(-0.12 + x * 0.4, -0.03 + y * 0.3, -0.15 + x * 0.85, 0.12 + y * 0.85);
  ctx.stroke();
  ctx.strokeStyle = tone(color, 0.3);
  ctx.lineWidth = 0.014;
  ctx.beginPath();
  ctx.moveTo(-0.13, -0.17);
  ctx.quadraticCurveTo(-0.16 + x * 0.4, -0.04 + y * 0.3, -0.21 + x * 0.85, 0.11 + y * 0.85);
  ctx.stroke();
}

// ---------------------------------------------------------------- on the front

function strap(ctx, color, width, build) {
  for (const [c, w] of [[OUT, width + LINE], [color, width]]) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    build();
    ctx.stroke();
  }
}

/** What shows on the chest, in the torso's frame. The chin is at y -0.27. */
export function drawNeck(ctx, v, color, sway) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const lo = tone(color, -0.22);
  if (v === NECKLACE) {
    const beads = [[-0.034, -0.243], [-0.02, -0.218], [-0.001, -0.201], [0.022, -0.193], [0.046, -0.195], [0.066, -0.209],
      [0.079, -0.232]];
    for (let i = 0; i < beads.length; i++) {
      paint(ctx, path((p) => ell(p, beads[i][0], beads[i][1], 0.0135, 0.0135)), i % 2 ? PALE : color, LINE * 0.4);
    }
    paint(ctx, path((p) => ell(p, 0.031, -0.166, 0.022, 0.025)), color, LINE * 0.55);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0.024, -0.174, 0.007, 0, TAU);
    ctx.fill();
  } else if (v === SCARF) {
    const dx = sway.x, dy = sway.y * 0.5;
    paint(ctx, path((p) => {
      p.moveTo(0.022, -0.23);
      p.quadraticCurveTo(0.012 + dx, -0.14, 0.018 + dx, -0.07 + dy);
      p.lineTo(0.078 + dx, -0.068 + dy);
      p.quadraticCurveTo(0.078 + dx * 0.5, -0.14, 0.074, -0.222);
      p.closePath();
    }), color, LINE * 0.8);
    ctx.strokeStyle = PALE;
    ctx.lineWidth = 0.014;
    ctx.beginPath();
    ctx.moveTo(0.022 + dx, -0.1 + dy);
    ctx.lineTo(0.076 + dx, -0.098 + dy);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.009;
    ctx.beginPath();
    for (const x of [0.028, 0.048, 0.068]) {
      ctx.moveTo(x + dx, -0.066 + dy);
      ctx.lineTo(x + dx - 0.002, -0.045 + dy);
    }
    ctx.stroke();
    // The wrap: a soft roll right round the neck.
    paint(ctx, path((p) => {
      p.moveTo(-0.092, -0.272);
      p.quadraticCurveTo(0.012, -0.244, 0.104, -0.272);
      p.quadraticCurveTo(0.12, -0.23, 0.088, -0.214);
      p.quadraticCurveTo(0.012, -0.184, -0.064, -0.214);
      p.quadraticCurveTo(-0.11, -0.232, -0.092, -0.272);
      p.closePath();
    }), color, LINE * 0.8);
    ctx.strokeStyle = lo;
    ctx.lineWidth = 0.012;
    ctx.beginPath();
    ctx.moveTo(-0.072, -0.236);
    ctx.quadraticCurveTo(0.012, -0.206, 0.092, -0.238);
    ctx.stroke();
  } else if (v === TIE || v === BOW_TIE) {
    // A turned-down white collar for it to hang from.
    for (const [a, b, c] of [[[-0.035, -0.256], [-0.006, -0.198], [0.028, -0.232]], [[0.028, -0.232], [0.058, -0.2], [0.082, -0.254]]]) {
      paint(ctx, path((p) => { p.moveTo(...a); p.lineTo(...b); p.lineTo(...c); p.closePath(); }), PALE, LINE * 0.55);
    }
    if (v === TIE) {
      paint(ctx, path((p) => {
        p.moveTo(0.016, -0.222); p.lineTo(0.042, -0.222); p.lineTo(0.064, -0.098);
        p.lineTo(0.035, -0.062); p.lineTo(0.004, -0.098); p.closePath();
      }), color, LINE * 0.65);
      ctx.strokeStyle = tone(color, 0.4);
      ctx.lineWidth = 0.01;
      ctx.beginPath();
      for (const y of [-0.17, -0.128]) { ctx.moveTo(0.012, y + 0.014); ctx.lineTo(0.052, y - 0.008); }
      ctx.stroke();
      paint(ctx, path((p) => { p.moveTo(0.008, -0.238); p.lineTo(0.05, -0.238); p.lineTo(0.042, -0.21); p.lineTo(0.016, -0.21); p.closePath(); }), lo, LINE * 0.55);
    } else {
      for (const s of [-1, 1]) {
        paint(ctx, path((p) => {
          p.moveTo(0.028, -0.21);
          p.quadraticCurveTo(0.028 + s * 0.03, -0.246, 0.028 + s * 0.062, -0.24);
          p.quadraticCurveTo(0.028 + s * 0.072, -0.21, 0.028 + s * 0.062, -0.18);
          p.quadraticCurveTo(0.028 + s * 0.03, -0.174, 0.028, -0.21);
        }), color, LINE * 0.65);
      }
      paint(ctx, path((p) => ell(p, 0.028, -0.21, 0.014, 0.017)), lo, LINE * 0.55);
    }
  } else if (v === PACK) {
    strap(ctx, lo, 0.028, () => {
      ctx.moveTo(-0.035, -0.262);
      ctx.bezierCurveTo(0.012, -0.22, 0.006, -0.12, -0.09, -0.098);
    });
  } else if (v === CAPE) {
    strap(ctx, color, 0.02, () => {
      ctx.moveTo(-0.07, -0.248);
      ctx.quadraticCurveTo(0.01, -0.19, 0.082, -0.245);
    });
    paint(ctx, path((p) => ell(p, 0.012, -0.217, 0.022, 0.022)), '#ffd33a', LINE * 0.6);
    ctx.fillStyle = '#fff3a0';
    ctx.beginPath();
    ctx.arc(0.006, -0.223, 0.007, 0, TAU);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- on the wrist

/** A watch round the near arm; (x, y) is the wrist and `a` the arm's angle. */
export function drawWatch(ctx, color, x, y, a) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  paint(ctx, path((p) => {
    p.moveTo(-0.017, -0.045);
    p.quadraticCurveTo(0.006, -0.05, 0.017, -0.045);
    p.quadraticCurveTo(0.028, 0, 0.017, 0.045);
    p.quadraticCurveTo(0.006, 0.05, -0.017, 0.045);
    p.quadraticCurveTo(-0.006, 0, -0.017, -0.045);
  }), color, LINE * 0.6);
  paint(ctx, path((p) => ell(p, 0.004, 0, 0.028, 0.028)), '#dfe6ef', LINE * 0.7);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0.004, 0, 0.018, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 0.006;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0.004, -0.012);
  ctx.lineTo(0.004, 0);
  ctx.lineTo(0.013, 0.004);
  ctx.stroke();
  ctx.restore();
}
