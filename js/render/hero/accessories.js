/**
 * Shoe styles, the newer extras and the newer hats. Shoes are drawn in the
 * foot's frame, head things in head units, the rest in the torso's frame.
 */
import { LINE, OUT, R, TAU, ell, headLine, headShape, paint } from './ink.js';

// Choices in interact/look.js.
export const FLATS = 1, SNEAKERS = 2, SANDALS = 3, RAINBOOTS = 4;
export const HEADBAND = 4, CLIPS = 5, TIARA = 6, CAT_EARS = 7, NECKLACE = 8, SCARF = 9, WINGS = 10, PACK = 11;

const path = (build) => { const p = new Path2D(); build(p); return p; };

/** The ankle above a low shoe: leg, sock or jeans. */
function ankle(ctx, color) {
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-0.004, -0.026);
  ctx.lineTo(0.002, 0.016);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 0.066 + LINE * 2;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.066;
  ctx.stroke();
}

export function drawShoe(ctx, C, kind, far, stub, skin) {
  const main = far ? C.bootFar : C.boot;
  if (kind === FLATS) {
    ankle(ctx, stub);
    paint(ctx, path((p) => {
      p.moveTo(-0.05, 0.004);
      p.quadraticCurveTo(-0.034, -0.002, -0.022, 0.014);
      p.quadraticCurveTo(0.012, 0.028, 0.044, 0.006);
      p.bezierCurveTo(0.082, 0.004, 0.102, 0.018, 0.098, 0.034);
      p.quadraticCurveTo(0.092, 0.046, 0.068, 0.045);
      p.lineTo(-0.036, 0.045);
      p.quadraticCurveTo(-0.062, 0.04, -0.05, 0.004);
      p.closePath();
    }), main);
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 0.02;
    ctx.beginPath();
    ctx.moveTo(-0.022, -0.002);
    ctx.quadraticCurveTo(0.008, -0.012, 0.038, -0.002);
    ctx.stroke();
    ctx.strokeStyle = main;
    ctx.lineWidth = 0.011;
    ctx.stroke();
    // A little bow on the toe.
    if (!far) {
      paint(ctx, path((p) => { ell(p, 0.042, 0.004, 0.016, 0.011, 0.5); ell(p, 0.07, 0.004, 0.016, 0.011, -0.5); }),
        C.bootHi, LINE * 0.5);
    }
  } else if (kind === SNEAKERS) {
    paint(ctx, path((p) => {
      p.moveTo(-0.05, -0.022);
      p.quadraticCurveTo(-0.018, -0.008, 0.004, -0.028);
      p.quadraticCurveTo(0.03, -0.012, 0.064, -0.004);
      p.bezierCurveTo(0.094, 0.004, 0.11, 0.016, 0.106, 0.034);
      p.lineTo(-0.058, 0.034);
      p.quadraticCurveTo(-0.064, 0.0, -0.05, -0.022);
      p.closePath();
    }), main);
    paint(ctx, path((p) => {
      p.moveTo(-0.058, 0.022);
      p.quadraticCurveTo(0.02, 0.03, 0.106, 0.022);
      p.quadraticCurveTo(0.112, 0.05, 0.078, 0.05);
      p.lineTo(-0.04, 0.05);
      p.quadraticCurveTo(-0.066, 0.046, -0.058, 0.022);
      p.closePath();
    }), far ? '#d5d1c6' : '#fdfbf2', LINE * 0.6);
    paint(ctx, path((p) => {
      p.moveTo(0.072, -0.001);
      p.quadraticCurveTo(0.108, 0.006, 0.106, 0.026);
      p.lineTo(0.066, 0.026);
      p.quadraticCurveTo(0.058, 0.01, 0.072, -0.001);
      p.closePath();
    }), far ? '#d5d1c6' : '#fdfbf2', LINE * 0.45);
    if (!far) {
      ctx.strokeStyle = '#fdfbf2';
      ctx.lineWidth = 0.008;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const x of [0.008, 0.032]) {
        ctx.moveTo(x, -0.016 + x * 0.2);
        ctx.lineTo(x + 0.016, 0.002 + x * 0.1);
      }
      ctx.stroke();
    }
  } else if (kind === SANDALS) {
    ankle(ctx, skin);
    paint(ctx, path((p) => {
      p.moveTo(-0.046, 0.006);
      p.quadraticCurveTo(0.02, -0.004, 0.066, 0.014);
      p.quadraticCurveTo(0.1, 0.022, 0.09, 0.036);
      p.lineTo(-0.044, 0.036);
      p.quadraticCurveTo(-0.058, 0.02, -0.046, 0.006);
      p.closePath();
    }), skin, LINE * 0.7);
    paint(ctx, path((p) => {
      p.moveTo(-0.056, 0.03);
      p.lineTo(0.098, 0.03);
      p.quadraticCurveTo(0.104, 0.05, 0.078, 0.05);
      p.lineTo(-0.04, 0.05);
      p.quadraticCurveTo(-0.064, 0.046, -0.056, 0.03);
      p.closePath();
    }), main, LINE * 0.6);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0.036, 0.008);
    ctx.quadraticCurveTo(0.06, 0.016, 0.062, 0.032);
    ctx.moveTo(-0.032, -0.012);
    ctx.quadraticCurveTo(0.0, 0.0, 0.032, -0.014);
    ctx.moveTo(-0.034, -0.008);
    ctx.lineTo(-0.042, 0.03);
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 0.02;
    ctx.stroke();
    ctx.strokeStyle = main;
    ctx.lineWidth = 0.012;
    ctx.stroke();
  } else if (kind === RAINBOOTS) {
    paint(ctx, path((p) => {
      p.moveTo(-0.052, -0.04);
      p.lineTo(0.042, -0.04);
      p.bezierCurveTo(0.046, -0.01, 0.11, -0.012, 0.11, 0.024);
      p.quadraticCurveTo(0.112, 0.05, 0.074, 0.05);
      p.lineTo(-0.04, 0.05);
      p.quadraticCurveTo(-0.068, 0.046, -0.058, 0.01);
      p.closePath();
    }), main);
    ctx.fillStyle = C.sole;
    ctx.fillRect(-0.055, 0.03, 0.158, 0.012);
  }
}

/** The tall shaft of a rain boot, drawn over the leg. `at` is the leg's curve. */
export function rainShaft(ctx, C, at, far) {
  const top = at(0.66), end = at(0.93);
  const main = far ? C.bootFar : C.boot;
  ctx.save();
  ctx.translate(top.x, top.y);
  ctx.rotate(Math.atan2(end.y - top.y, end.x - top.x) - Math.PI / 2);
  const h = Math.hypot(end.x - top.x, end.y - top.y);
  paint(ctx, path((p) => {
    p.moveTo(-0.062, -0.004);
    p.quadraticCurveTo(0, 0.012, 0.062, -0.004);
    p.lineTo(0.05, h);
    p.quadraticCurveTo(0, h + 0.02, -0.05, h);
    p.closePath();
  }), main);
  ctx.lineCap = 'round';
  ctx.strokeStyle = far ? C.bootFarLo : C.bootLo;
  ctx.lineWidth = 0.022;
  ctx.beginPath();
  ctx.moveTo(-0.054, 0.008);
  ctx.quadraticCurveTo(0, 0.026, 0.054, 0.008);
  ctx.stroke();
  if (!far) {
    // The gloss that says rubber.
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 0.014;
    ctx.beginPath();
    ctx.moveTo(-0.026, 0.038);
    ctx.lineTo(-0.02, h * 0.82);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- head things

function flowerAt(ctx, x, y, r, color) {
  const petals = new Path2D();
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5 - 0.3;
    ell(petals, (x + Math.cos(a) * r) * R, (y + Math.sin(a) * r) * R, r * 0.82 * R, r * 0.82 * R);
  }
  paint(ctx, petals, color, LINE * 0.7);
  ctx.fillStyle = '#ffe066';
  ctx.beginPath();
  ctx.arc(x * R, y * R, r * 0.62 * R, 0, TAU);
  ctx.fill();
}

/** Headband, clips, tiara or cat ears. With a hat on they sit where it lets them. */
export function drawHeadExtra(ctx, C, extra, covered) {
  ctx.lineCap = 'round';
  if (extra === HEADBAND) {
    // Over the head from ear to crown; under a hat only its end shows.
    const band = (M, Q) => {
      if (covered) { M(-0.86, -0.5); Q(-0.86, -0.1, -0.64, 0.16); }
      else { M(-0.66, 0.08); Q(-0.62, -1.06, 0.5, -1.2); }
    };
    headLine(ctx, OUT, 0.074, band);
    headLine(ctx, C.accent, 0.054, band);
    if (!covered) {
      for (const [x, y] of [[-0.6, -0.34], [-0.4, -0.76], [-0.08, -1.04], [0.3, -1.16]]) {
        paint(ctx, path((p) => ell(p, x * R, y * R, 0.075 * R, 0.075 * R)), '#fdf8ec', 0);
      }
    }
  } else if (extra === CLIPS) {
    const list = covered
      ? [[-0.76, -0.34, 0.5, C.accent], [-0.82, -0.06, 0.3, '#ffd84a']]
      : [[-0.7, -0.52, -0.5, C.accent], [-0.56, -0.78, -0.62, '#ffd84a'], [-0.36, -0.98, -0.72, '#5fd0ee']];
    for (const [x, y, a, color] of list) {
      paint(ctx, path((p) => ell(p, x * R, y * R, 0.27 * R, 0.095 * R, a)), color, LINE * 0.75);
      headLine(ctx, '#ffffff', 0.008, (M, Q) => { M(x - 0.1, y - 0.1 * a); Q(x, y - 0.02, x + 0.08, y + 0.06 * a); });
    }
  } else if (extra === TIARA) {
    ctx.save();
    ctx.translate(0.2 * R, (covered ? -1.0 : -1.08) * R);
    ctx.rotate(0.08);
    paint(ctx, headShape((M, Q) => {
      M(-0.66, 0.06); Q(-0.52, -0.16, -0.4, -0.34); Q(-0.32, -0.14, -0.22, -0.16); Q(-0.08, -0.36, 0.02, -0.64);
      Q(0.12, -0.36, 0.26, -0.16); Q(0.36, -0.14, 0.44, -0.34); Q(0.54, -0.16, 0.7, 0.06);
      Q(0.02, -0.14, -0.66, 0.06);
    }), '#ffd33a', LINE * 0.75);
    for (const [x, y, r, color] of [[0.02, -0.22, 0.11, C.accent], [-0.4, -0.34, 0.07, '#7fe0f5'], [0.44, -0.34, 0.07, '#7fe0f5'],
      [0.02, -0.66, 0.07, '#ffffff']]) {
      paint(ctx, path((p) => ell(p, x * R, y * R, r * R, r * R)), color, LINE * 0.5);
    }
    ctx.restore();
  } else if (extra === CAT_EARS) {
    const lift = covered ? -0.05 : 0;
    if (!covered) {
      const band = (M, Q) => { M(-0.8, -0.62); Q(-0.1, -1.42, 0.82, -0.96); };
      headLine(ctx, OUT, 0.048, band);
      headLine(ctx, '#3a3440', 0.03, band);
    }
    for (const [x, y, a] of [[-0.6, -1.1 + lift, -0.42], [0.56, -1.18 + lift, 0.3]]) {
      ctx.save();
      ctx.translate(x * R, y * R);
      ctx.rotate(a);
      paint(ctx, headShape((M, Q) => {
        M(-0.42, 0.14); Q(-0.34, -0.42, 0.0, -0.74); Q(0.34, -0.42, 0.42, 0.14); Q(0, -0.02, -0.42, 0.14);
      }), '#3a3440', LINE * 0.8);
      ctx.fillStyle = C.accent;
      ctx.fill(headShape((M, Q) => {
        M(-0.2, 0.0); Q(-0.18, -0.28, 0.0, -0.48); Q(0.18, -0.28, 0.2, 0.0); Q(0, -0.1, -0.2, 0.0);
      }));
      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------- body things

/** Wings, behind everything on him. They beat when he is off the ground. */
export function drawWings(ctx, C, beat) {
  for (const [x, y, rx, ry, a] of [[-0.17, -0.285, 0.15, 0.092, 0.62], [-0.16, -0.12, 0.1, 0.066, -0.5]]) {
    ctx.save();
    ctx.translate(-0.05, -0.17);
    ctx.scale(1 - beat * 0.3, 1);
    ctx.rotate(beat * (y < -0.2 ? 0.2 : -0.12));
    ctx.translate(0.05, 0.17);
    paint(ctx, path((p) => ell(p, x, y, rx, ry, a)), C.accent);
    ctx.fillStyle = C.accentHi;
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
export function drawPack(ctx, C) {
  paint(ctx, path((p) => {
    p.moveTo(-0.07, -0.245);
    p.bezierCurveTo(-0.18, -0.285, -0.278, -0.22, -0.262, -0.11);
    p.bezierCurveTo(-0.255, -0.002, -0.16, 0.005, -0.07, -0.03);
    p.closePath();
  }), C.accent);
  paint(ctx, path((p) => {
    p.moveTo(-0.1, -0.13);
    p.quadraticCurveTo(-0.23, -0.158, -0.244, -0.095);
    p.quadraticCurveTo(-0.238, -0.025, -0.1, -0.038);
    p.closePath();
  }), C.accentLo, LINE * 0.6);
  ctx.strokeStyle = C.accentHi;
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(-0.232, -0.168);
  ctx.quadraticCurveTo(-0.214, -0.238, -0.13, -0.247);
  ctx.stroke();
  ctx.fillStyle = '#ffd84a';
  ctx.beginPath();
  ctx.arc(-0.205, -0.09, 0.018, 0, TAU);
  ctx.fill();
}

/** What shows on the front: necklace, scarf or the backpack's strap. */
export function drawNeck(ctx, C, extra, sway) {
  ctx.lineCap = 'round';
  if (extra === NECKLACE) {
    const beads = [[-0.034, -0.226], [-0.014, -0.198], [0.012, -0.18], [0.04, -0.174], [0.067, -0.185],
      [0.084, -0.208], [0.09, -0.236]];
    for (let i = 0; i < beads.length; i++) {
      paint(ctx, path((p) => ell(p, beads[i][0], beads[i][1], 0.017, 0.017)), i % 2 ? '#fdf8ec' : C.accent, LINE * 0.45);
    }
    paint(ctx, path((p) => ell(p, 0.042, -0.138, 0.028, 0.032)), C.accent, LINE * 0.6);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0.033, -0.149, 0.008, 0, TAU);
    ctx.fill();
  } else if (extra === SCARF) {
    const dx = sway.x, dy = sway.y * 0.5;
    paint(ctx, path((p) => {
      p.moveTo(0.022, -0.23);
      p.quadraticCurveTo(0.012 + dx, -0.14, 0.018 + dx, -0.05 + dy);
      p.lineTo(0.084 + dx, -0.048 + dy);
      p.quadraticCurveTo(0.082 + dx * 0.5, -0.14, 0.076, -0.222);
      p.closePath();
    }), C.accent, LINE * 0.8);
    ctx.strokeStyle = '#fdf8ec';
    ctx.lineWidth = 0.014;
    ctx.beginPath();
    ctx.moveTo(0.022 + dx, -0.08 + dy);
    ctx.lineTo(0.08 + dx, -0.078 + dy);
    ctx.stroke();
    paint(ctx, path((p) => {
      p.moveTo(-0.085, -0.268);
      p.quadraticCurveTo(0.012, -0.236, 0.1, -0.266);
      p.quadraticCurveTo(0.112, -0.226, 0.082, -0.214);
      p.quadraticCurveTo(0.012, -0.184, -0.062, -0.214);
      p.quadraticCurveTo(-0.1, -0.23, -0.085, -0.268);
      p.closePath();
    }), C.accent, LINE * 0.8);
    ctx.strokeStyle = C.accentLo;
    ctx.lineWidth = 0.012;
    ctx.beginPath();
    ctx.moveTo(-0.066, -0.232);
    ctx.quadraticCurveTo(0.012, -0.204, 0.086, -0.234);
    ctx.stroke();
  } else if (extra === PACK) {
    for (const [color, width] of [[OUT, 0.028 + LINE], [C.accentLo, 0.028]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(-0.02, -0.262);
      ctx.bezierCurveTo(0.052, -0.21, 0.04, -0.09, -0.09, -0.072);
      ctx.stroke();
    }
  }
}

// ---------------------------------------------------------------------- hats

/** Sun hat, beret or flower crown; head units, over the hair. */
export function drawNewHat(ctx, hat, color, lo, hi) {
  ctx.lineCap = 'round';
  if (hat === 'sun') {
    const straw = '#f7e3b0';
    // A wide floppy brim, dipping at the ends.
    paint(ctx, headShape((M, Q, B) => {
      M(-2.02, -0.34);
      B(-1.7, -0.98, -0.8, -1.02, 0.0, -1.02);
      B(0.8, -1.04, 1.7, -1.04, 2.02, -0.46);
      B(1.6, -0.62, 0.8, -0.56, 0.0, -0.62);
      B(-0.8, -0.66, -1.5, -0.3, -2.02, -0.34);
    }), straw);
    paint(ctx, headShape((M, Q, B) => {
      M(-1.06, -0.86);
      B(-1.1, -1.96, 0.96, -2.02, 0.98, -0.94);
      Q(0.0, -0.74, -1.06, -0.86);
    }), straw);
    headLine(ctx, '#d9bd7c', 0.012, (M, Q) => { M(-1.55, -0.6); Q(0.1, -0.9, 1.6, -0.72); M(-0.6, -1.56); Q(0.1, -1.76, 0.6, -1.5); });
    const ribbon = (M, Q) => { M(-1.02, -1.06); Q(0, -0.92, 0.95, -1.12); };
    headLine(ctx, OUT, 0.07, ribbon);
    headLine(ctx, color, 0.052, ribbon);
    for (const [a, b, c, d] of [[-1.3, -0.5, -1.86, -0.08], [-1.02, -0.46, -1.2, 0.04]]) {
      const tail = (M, Q) => { M(-1.0, -1.0); Q(a, b, c, d); };
      headLine(ctx, OUT, 0.052, tail);
      headLine(ctx, color, 0.034, tail);
    }
    for (const [x, a] of [[-1.3, -0.45], [-0.66, 0.4]]) {
      paint(ctx, path((p) => ell(p, x * R, -1.12 * R, 0.33 * R, 0.21 * R, a)), color, LINE * 0.7);
    }
    paint(ctx, path((p) => ell(p, -0.98 * R, -1.06 * R, 0.15 * R, 0.15 * R)), lo, LINE * 0.6);
  } else if (hat === 'beret') {
    paint(ctx, headShape((M, Q, B) => {
      M(-1.12, -0.46);
      B(-1.95, -0.6, -1.55, -1.82, -0.2, -1.78);
      B(0.95, -1.76, 1.65, -1.12, 1.14, -0.66);
      Q(0.0, -0.86, -1.12, -0.46);
    }), color);
    const band = (M, Q) => { M(-1.12, -0.54); Q(0.0, -0.94, 1.1, -0.72); };
    headLine(ctx, OUT, 0.062, band);
    headLine(ctx, lo, 0.044, band);
    headLine(ctx, OUT, 0.042, (M, Q) => { M(-0.26, -1.76); Q(-0.24, -1.94, -0.12, -2.0); });
    headLine(ctx, color, 0.02, (M, Q) => { M(-0.26, -1.76); Q(-0.24, -1.94, -0.12, -2.0); });
    headLine(ctx, hi, 0.026, (M, Q) => { M(-1.36, -1.1); Q(-1.02, -1.55, -0.4, -1.6); });
  } else if (hat === 'wreath') {
    const vine = (M, Q) => { M(-1.06, -0.5); Q(-0.56, -1.3, 0.12, -1.2); Q(0.74, -1.14, 1.08, -0.62); };
    headLine(ctx, OUT, 0.06, vine);
    headLine(ctx, '#4f9a48', 0.04, vine);
    for (const [x, y, a] of [[-0.86, -0.94, -0.9], [-0.22, -1.34, 0.4], [0.48, -1.3, -0.4], [1.04, -0.84, 0.9]]) {
      paint(ctx, path((p) => ell(p, x * R, y * R, 0.2 * R, 0.11 * R, a)), '#6cbc58', LINE * 0.6);
    }
    flowerAt(ctx, -1.02, -0.6, 0.17, '#fdf8ec');
    flowerAt(ctx, -0.6, -1.08, 0.21, color);
    flowerAt(ctx, 0.12, -1.24, 0.23, hi === color ? color : '#fdf8ec');
    flowerAt(ctx, 0.76, -1.08, 0.2, color);
    flowerAt(ctx, 1.06, -0.66, 0.14, '#fdf8ec');
  }
}
