/**
 * One drawing for each kind of thing a material comes in: tools, armor, ingot,
 * gem. A material changes the colors and the finish, never the outline.
 *
 * Tools share one convention: handle butt at lower-left, head at upper-right,
 * along the 45 degree diagonal, so the hand grips them all at the same point
 * and one swing suits all. They are painted in a frame turned -45 degrees where
 * +u runs from handle to head and +v points down and right, away from the
 * light. A point stays inside the icon box while |u| + |v| <= 0.73.
 *
 * Armor and ingots are painted straight into the 1x1 box.
 */
import { tone } from './hero/gear.js';

export const OUTLINE = '#3a2418';
const EDGE = 0.064;            // stroked before the fill, so half of it shows
const D = Math.SQRT1_2;

/** Where the light falls away to, in the frame being painted. */
const TOOL_DOWN = [0, 1];
const FLAT_DOWN = [D, D];

const WOOD = { dark: '#5a3517', shade: '#74481f', base: '#96602f', light: '#c68f52', shine: '#e8bd80' };
const LEATHER = { dark: '#3c2414', shade: '#5a381f', base: '#7a4e2b', light: '#a5764a', shine: '#c99a6a' };

/** A small set of colors round one color, for trim and other one-off parts. */
const around = (c) => ({ dark: tone(c, -0.5), shade: tone(c, -0.26), base: c, light: tone(c, 0.35), shine: tone(c, 0.7) });

function trace(g, build) {
  g.beginPath();
  build(g);
}

function line(g, build, color, width) {
  trace(g, build);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke();
}

function flat(g, build, color) {
  trace(g, build);
  g.fillStyle = color;
  g.fill();
}

const poly = (pts) => (c) => {
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
};

const disc = (x, y, rx, ry = rx, rot = 0) => (c) => {
  c.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot));
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
};

export function sparkle(g, x, y, r) {
  trace(g, (c) => {
    c.moveTo(x, y - r);
    c.quadraticCurveTo(x, y, x + r, y);
    c.quadraticCurveTo(x, y, x, y + r);
    c.quadraticCurveTo(x, y, x - r, y);
    c.quadraticCurveTo(x, y, x, y - r);
  });
  g.fillStyle = '#ffffff';
  g.fill();
}

// ─── Finishes ───────────────────────────────────────────────────────────────
// Each is painted inside a part's outline. `p(s, t)` is s along and t down
// from its middle, in multiples of its radius.

function grain(g, m, p, r) {
  for (const [t, a, b] of [[-0.5, -1.1, 0.5], [-0.08, -0.4, 1.1], [0.34, -1.1, 0.2], [0.68, -0.2, 1.1]]) {
    line(g, (c) => {
      c.moveTo(...p(a, t));
      c.quadraticCurveTo(...p((a + b) / 2 - 0.2, t - 0.16), ...p((a + b) / 2, t));
      c.quadraticCurveTo(...p((a + b) / 2 + 0.25, t + 0.14), ...p(b, t - 0.02));
    }, m.shade, r * 0.085);
  }
  flat(g, disc(...p(0.3, 0.14), r * 0.15, r * 0.09, -Math.PI / 4), m.dark);
}

function fleck(g, m, p, r) {
  // Knapped faces, a crack and a scatter of grit: matte, no shine at all.
  flat(g, poly([p(-1.2, -0.2), p(-0.42, -0.8), p(-0.05, -0.08), p(-0.62, 0.3)]), m.light);
  flat(g, poly([p(0.18, -0.12), p(0.82, -0.42), p(1.25, 0.45), p(0.4, 0.5)]), m.shade);
  flat(g, poly([p(-0.55, 0.45), p(-0.05, 0.2), p(0.2, 0.85), p(-0.4, 1.0)]), m.shade);
  flat(g, poly([p(0.15, -0.95), p(0.62, -0.6), p(0.12, -0.45)]), m.light);
  line(g, (c) => { c.moveTo(...p(-0.05, -0.08)); c.lineTo(...p(0.18, 0.22)); c.lineTo(...p(0.02, 0.62)); }, m.dark, r * 0.085);
  for (const [s, t, k] of [[-0.6, -0.18, 0.13], [0.45, -0.42, 0.11], [-0.28, 0.4, 0.14], [0.6, 0.2, 0.12], [0.1, -0.62, 0.09]]) {
    flat(g, disc(...p(s, t), r * k), m.dark);
    flat(g, disc(...p(s - 0.08, t - 0.11), r * k * 0.5), m.shine);
  }
}

function metal(g, m, p, r, strength = 0.6) {
  g.save();
  g.globalAlpha *= strength;
  for (const [s, w] of [[-0.3, 0.28], [0.12, 0.09]]) {
    line(g, (c) => { c.moveTo(...p(s + 0.5, -1.2)); c.lineTo(...p(s - 0.5, 1.2)); }, m.shine, r * w);
  }
  g.restore();
}

function glow(g, m, p, r) {
  // Gold: a soft polish, a warm light welling up and motes of it.
  g.save();
  g.globalAlpha *= 0.4;
  flat(g, disc(...p(0.2, 0.42), r * 0.5), m.light);
  g.restore();
  metal(g, m, p, r, 0.45);
  for (const [s, t] of [[0.55, 0.28], [-0.62, 0.18], [0.02, -0.45]]) flat(g, disc(...p(s, t), r * 0.08), m.shine);
}

function gem(g, m, p) {
  const hub = p(-0.12, -0.12);
  const ring = [p(-1.3, -0.15), p(-0.6, -1.1), p(0.5, -1.2), p(1.3, -0.25), p(0.85, 1), p(-0.3, 1.25)];
  const faces = [m.light, m.shine, m.base, m.light, m.shade, m.base];
  ring.forEach((a, i) => flat(g, poly([hub, a, ring[(i + 1) % ring.length]]), faces[i]));
  g.save();
  g.globalAlpha *= 0.8;
  for (const a of ring) line(g, (c) => { c.moveTo(...hub); c.lineTo(...a); }, m.shine, 0.014);
  g.restore();
}

export const FINISHES = { grain, fleck, metal, glow, gem };

/**
 * One chunky piece: outline, a fill lit from the upper left, the material's
 * finish, then a bright lip on the lit side and a dark one on the far side.
 * `at` is [x, y, radius] of the piece.
 */
export function part(g, build, m, { at, down = FLAT_DOWN, finish = null, lip = 0.028, edge = EDGE }) {
  const [x, y, r] = at;
  const [dx, dy] = down;
  if (edge) line(g, build, OUTLINE, edge);
  const fill = g.createLinearGradient(x - dx * r, y - dy * r, x + dx * r, y + dy * r);
  fill.addColorStop(0, m.light);
  fill.addColorStop(0.45, m.base);
  fill.addColorStop(1, m.shade);
  flat(g, build, fill);
  g.save();
  trace(g, build);
  g.clip();
  // The along axis is a quarter turn back from the down one.
  if (finish && FINISHES[finish]) {
    FINISHES[finish](g, m, (s, t) => [x + (dy * s + dx * t) * r, y + (-dx * s + dy * t) * r], r);
  }
  if (lip) {
    const matte = finish === 'grain' || finish === 'fleck';
    for (const [k, color] of [[1, matte ? m.light : m.shine], [-1, m.dark]]) {
      g.save();
      g.translate(dx * lip * k, dy * lip * k);
      line(g, build, color, lip * 1.5);
      g.restore();
    }
  }
  g.restore();
}

/** The glints that only polished and cut things have. */
function glints(g, m, spots) {
  const n = m.finish === 'glow' || m.finish === 'gem' ? 2 : m.finish === 'metal' ? 1 : 0;
  for (let i = 0; i < n; i++) sparkle(g, ...spots[i]);
}

// ─── Tools ──────────────────────────────────────────────────────────────────

/** A round stick from u = a to u = b. */
function haft(g, a, b, width = 0.11) {
  const run = (v) => (c) => { c.moveTo(a, v); c.lineTo(b, v); };
  line(g, run(0), OUTLINE, width + EDGE);
  line(g, run(0), WOOD.base, width);
  line(g, run(width * 0.24), WOOD.shade, width * 0.36);
  line(g, run(-width * 0.2), WOOD.light, width * 0.3);
}

/** Leather wound round the grip, with the material's knob at the end. */
function grip(g, m, from, to) {
  const wrap = (c) => c.roundRect(from, -0.072, to - from, 0.144, 0.035);
  part(g, wrap, LEATHER, { at: [(from + to) / 2, 0, 0.09], down: TOOL_DOWN, lip: 0.018 });
  for (let u = from + 0.045; u < to - 0.02; u += 0.062) {
    line(g, (c) => { c.moveTo(u - 0.018, -0.06); c.lineTo(u + 0.018, 0.06); }, m.trim, 0.024);
  }
}

/** The socket that holds a head on its haft. */
function collar(g, m, u, w = 0.13, h = 0.19) {
  const build = (c) => c.roundRect(u - w / 2, -h / 2, w, h, 0.035);
  part(g, build, around(m.trim), { at: [u, 0, h / 2], down: TOOL_DOWN, lip: 0.022 });
  flat(g, disc(u, -0.01, 0.028), m.shine);
}

function pickHead(c) {
  c.moveTo(0.0, -0.545);
  c.bezierCurveTo(0.29, -0.49, 0.5, -0.27, 0.51, 0);
  c.bezierCurveTo(0.5, 0.27, 0.29, 0.49, 0.0, 0.545);
  c.quadraticCurveTo(0.09, 0.3, 0.2, 0.15);
  c.lineTo(0.2, -0.15);
  c.quadraticCurveTo(0.09, -0.3, 0.0, -0.545);
  c.closePath();
}

function axeHead(c) {
  c.moveTo(0.17, -0.07);
  c.quadraticCurveTo(0.14, -0.25, -0.035, -0.37);
  c.bezierCurveTo(0.09, -0.57, 0.37, -0.55, 0.53, -0.2);
  c.quadraticCurveTo(0.44, -0.15, 0.45, -0.04);
  c.lineTo(0.45, 0.14);
  c.lineTo(0.18, 0.14);
  c.closePath();
}

function shovelBlade(c) {
  c.moveTo(0.08, -0.1);
  c.quadraticCurveTo(0.16, -0.12, 0.18, -0.21);
  c.quadraticCurveTo(0.2, -0.25, 0.27, -0.245);
  c.lineTo(0.43, -0.235);
  c.bezierCurveTo(0.57, -0.2, 0.68, -0.09, 0.71, 0);
  c.bezierCurveTo(0.68, 0.09, 0.57, 0.2, 0.43, 0.235);
  c.lineTo(0.27, 0.245);
  c.quadraticCurveTo(0.2, 0.25, 0.18, 0.21);
  c.quadraticCurveTo(0.16, 0.12, 0.08, 0.1);
  c.closePath();
}

const TOOL_PAINT = {
  pick(g, m) {
    haft(g, -0.55, 0.3);
    grip(g, m, -0.5, -0.24);
    part(g, pickHead, m, { at: [0.29, 0, 0.42], down: TOOL_DOWN, finish: m.finish, lip: 0.034 });
    collar(g, m, 0.32, 0.15, 0.2);
    glints(g, m, [[0.3, -0.27, 0.1], [0.1, -0.44, 0.06]]);
  },

  axe(g, m) {
    haft(g, -0.55, 0.44);
    grip(g, m, -0.5, -0.24);
    part(g, axeHead, m, { at: [0.24, -0.21, 0.32], down: TOOL_DOWN, finish: m.finish, lip: 0.03 });
    // The ground cutting edge, bright whatever the metal.
    line(g, (c) => { c.moveTo(0.04, -0.37); c.bezierCurveTo(0.14, -0.48, 0.33, -0.465, 0.46, -0.215); }, m.dark, 0.055);
    line(g, (c) => { c.moveTo(0.05, -0.39); c.bezierCurveTo(0.15, -0.495, 0.34, -0.48, 0.475, -0.228); }, m.shine, 0.03);
    collar(g, m, 0.31, 0.15, 0.2);
    glints(g, m, [[0.2, -0.33, 0.1], [0.38, -0.14, 0.055]]);
  },

  shovel(g, m) {
    // A D-shaped hand grip at the butt.
    const dee = (c) => { c.moveTo(-0.46, 0); c.lineTo(-0.56, -0.105); c.lineTo(-0.6, 0); c.lineTo(-0.56, 0.105); c.closePath(); };
    line(g, dee, OUTLINE, 0.058 + EDGE);
    line(g, dee, WOOD.base, 0.058);
    line(g, (c) => { c.moveTo(-0.56, -0.105); c.lineTo(-0.47, -0.012); }, WOOD.light, 0.022);
    haft(g, -0.47, 0.12);
    grip(g, m, -0.43, -0.22);
    part(g, shovelBlade, m, { at: [0.4, 0, 0.3], down: TOOL_DOWN, finish: m.finish, lip: 0.034 });
    line(g, (c) => { c.moveTo(0.18, 0.012); c.lineTo(0.47, 0.012); }, m.dark, 0.042);
    line(g, (c) => { c.moveTo(0.18, -0.018); c.lineTo(0.46, -0.018); }, m.shine, 0.026);
    collar(g, m, 0.12, 0.13, 0.17);
    glints(g, m, [[0.49, -0.12, 0.1], [0.3, 0.12, 0.055]]);
  },

  sword(g, m) {
    haft(g, -0.53, -0.27, 0.09);
    grip(g, m, -0.49, -0.29);
    part(g, disc(-0.562, 0, 0.082), m, { at: [-0.562, 0, 0.09], down: TOOL_DOWN, lip: 0.022 });
    const blade = poly([[-0.17, -0.125], [0.5, -0.125], [0.71, 0], [0.5, 0.125], [-0.17, 0.125]]);
    part(g, blade, m, { at: [0.24, 0, 0.3], down: TOOL_DOWN, finish: m.finish, lip: 0.03 });
    // Two bevels meeting on a bright ridge.
    g.save();
    g.globalAlpha *= 0.6;
    flat(g, poly([[-0.15, 0.012], [0.66, 0.012], [0.49, 0.108], [-0.15, 0.108]]), m.shade);
    g.restore();
    line(g, (c) => { c.moveTo(-0.12, 0); c.lineTo(0.6, 0); }, m.shine, 0.028);
    const guard = (c) => {
      c.moveTo(-0.24, -0.235);
      c.quadraticCurveTo(-0.11, -0.27, -0.11, -0.17);
      c.quadraticCurveTo(-0.16, 0, -0.11, 0.17);
      c.quadraticCurveTo(-0.11, 0.27, -0.24, 0.235);
      c.quadraticCurveTo(-0.27, 0, -0.24, -0.235);
      c.closePath();
    };
    part(g, guard, around(m.trim), { at: [-0.19, 0, 0.23], down: TOOL_DOWN, lip: 0.022 });
    part(g, disc(-0.19, 0, 0.05), m, { at: [-0.19, 0, 0.055], down: TOOL_DOWN, lip: 0.016, edge: 0.04 });
    glints(g, m, [[0.36, -0.07, 0.1], [0.02, -0.08, 0.055]]);
  },
};

/** Paint the `kind` tool of material `m`, turned into the diagonal. */
export function paintTool(g, m, kind, fit) {
  g.translate(0.5, 0.5);
  g.rotate(-Math.PI / 4);
  g.scale(fit, fit);
  TOOL_PAINT[kind](g, m);
}

// ─── Armor ──────────────────────────────────────────────────────────────────

/** A shaded band or strap across a piece. */
function strap(g, m, build, at) {
  part(g, build, { ...m, light: m.base, base: m.shade, shade: m.dark, shine: m.light }, { at, lip: 0.018, edge: 0.05 });
}

function stud(g, m, x, y, r = 0.03) {
  flat(g, disc(x, y, r), m.dark);
  flat(g, disc(x - r * 0.25, y - r * 0.3, r * 0.6), m.shine);
}

/** A cut stone on a gem set, so it is told apart even by someone color blind. */
function jewel(g, m, x, y, r) {
  if (m.finish !== 'gem') return;
  line(g, poly([[x, y - r], [x + r, y], [x, y + r], [x - r, y]]), OUTLINE, 0.04);
  flat(g, poly([[x, y - r], [x + r, y], [x, y + r], [x - r, y]]), m.shade);
  flat(g, poly([[x, y - r], [x, y], [x - r, y]]), m.shine);
}

function helmet(g, m) {
  const dome = (c) => {
    c.moveTo(0.09, 0.76);
    c.bezierCurveTo(0.02, 0.0, 0.98, 0.0, 0.91, 0.76);
    c.quadraticCurveTo(0.91, 0.82, 0.82, 0.82);
    c.lineTo(0.68, 0.82);
    c.lineTo(0.65, 0.66);
    c.quadraticCurveTo(0.5, 0.57, 0.35, 0.66);
    c.lineTo(0.32, 0.82);
    c.lineTo(0.18, 0.82);
    c.quadraticCurveTo(0.09, 0.82, 0.09, 0.76);
    c.closePath();
  };
  part(g, dome, m, { at: [0.5, 0.46, 0.44], finish: m.finish, lip: 0.04 });
  strap(g, m, (c) => c.roundRect(0.43, 0.1, 0.14, 0.44, 0.07), [0.5, 0.32, 0.22]);
  strap(g, m, (c) => {
    c.moveTo(0.09, 0.53);
    c.quadraticCurveTo(0.5, 0.37, 0.91, 0.53);
    c.lineTo(0.915, 0.68);
    c.quadraticCurveTo(0.5, 0.5, 0.085, 0.68);
    c.closePath();
  }, [0.5, 0.55, 0.3]);
  for (const [x, y] of [[0.2, 0.575], [0.35, 0.53], [0.65, 0.53], [0.8, 0.575]]) stud(g, m, x, y);
  jewel(g, m, 0.5, 0.47, 0.1);
  glints(g, m, [[0.28, 0.27, 0.11], [0.74, 0.37, 0.06]]);
}

function chestplate(g, m) {
  const body = (c) => {
    c.moveTo(0.21, 0.24);
    c.lineTo(0.35, 0.13);
    c.quadraticCurveTo(0.5, 0.34, 0.65, 0.13);
    c.lineTo(0.79, 0.24);
    c.lineTo(0.79, 0.82);
    c.quadraticCurveTo(0.5, 0.98, 0.21, 0.82);
    c.closePath();
  };
  part(g, body, m, { at: [0.5, 0.52, 0.42], finish: m.finish, lip: 0.035 });
  line(g, (c) => {
    c.moveTo(0.5, 0.33); c.lineTo(0.5, 0.7);
    c.moveTo(0.26, 0.45); c.quadraticCurveTo(0.37, 0.57, 0.5, 0.47); c.quadraticCurveTo(0.63, 0.57, 0.74, 0.45);
  }, m.dark, 0.032);
  strap(g, m, (c) => {
    c.moveTo(0.215, 0.69);
    c.quadraticCurveTo(0.5, 0.79, 0.785, 0.69);
    c.lineTo(0.785, 0.8);
    c.quadraticCurveTo(0.5, 0.9, 0.215, 0.8);
    c.closePath();
  }, [0.5, 0.78, 0.2]);
  part(g, (c) => c.roundRect(0.43, 0.7, 0.14, 0.15, 0.03), around(m.trim), { at: [0.5, 0.77, 0.08], lip: 0.018, edge: 0.045 });
  for (const left of [1, -1]) {
    const x = (v) => 0.5 + (v - 0.5) * left;
    const pauldron = (c) => {
      c.moveTo(x(0.04), 0.46);
      c.bezierCurveTo(x(0.01), 0.14, x(0.2), 0.08, x(0.35), 0.14);
      c.quadraticCurveTo(x(0.38), 0.27, x(0.27), 0.38);
      c.quadraticCurveTo(x(0.17), 0.49, x(0.04), 0.46);
      c.closePath();
    };
    part(g, pauldron, m, { at: [x(0.2), 0.28, 0.2], finish: m.finish, lip: 0.028 });
    stud(g, m, x(0.14), 0.36);
  }
  jewel(g, m, 0.5, 0.52, 0.11);
  glints(g, m, [[0.34, 0.4, 0.11], [0.74, 0.62, 0.06]]);
}

function leggings(g, m) {
  const legs = (c) => {
    c.moveTo(0.2, 0.14);
    c.lineTo(0.8, 0.14);
    c.lineTo(0.87, 0.9);
    c.lineTo(0.57, 0.93);
    c.lineTo(0.5, 0.47);
    c.lineTo(0.43, 0.93);
    c.lineTo(0.13, 0.9);
    c.closePath();
  };
  part(g, legs, m, { at: [0.5, 0.52, 0.45], finish: m.finish, lip: 0.035 });
  strap(g, m, (c) => c.roundRect(0.17, 0.07, 0.66, 0.17, 0.04), [0.5, 0.15, 0.3]);
  part(g, (c) => c.roundRect(0.42, 0.075, 0.16, 0.16, 0.035), around(m.trim), { at: [0.5, 0.155, 0.09], lip: 0.018, edge: 0.045 });
  strap(g, m, poly([[0.137, 0.78], [0.45, 0.8], [0.43, 0.92], [0.13, 0.9]]), [0.29, 0.85, 0.16]);
  strap(g, m, poly([[0.55, 0.8], [0.863, 0.78], [0.87, 0.9], [0.57, 0.92]]), [0.71, 0.85, 0.16]);
  for (const x of [0.29, 0.71]) {
    part(g, disc(x, 0.56, 0.11, 0.125), m, { at: [x, 0.56, 0.12], lip: 0.03, edge: 0.05 });
    stud(g, m, x, 0.565, 0.033);
  }
  jewel(g, m, 0.5, 0.33, 0.085);
  glints(g, m, [[0.28, 0.35, 0.1], [0.74, 0.72, 0.055]]);
}

function boot(g, m, x, y) {
  const shoe = (c) => {
    c.moveTo(x + 0.04, y + 0.06);
    c.lineTo(x + 0.3, y + 0.06);
    c.lineTo(x + 0.31, y + 0.34);
    c.bezierCurveTo(x + 0.5, y + 0.34, x + 0.55, y + 0.44, x + 0.54, y + 0.58);
    c.lineTo(x + 0.03, y + 0.58);
    c.closePath();
  };
  part(g, shoe, m, { at: [x + 0.26, y + 0.33, 0.3], finish: m.finish, lip: 0.03 });
  strap(g, m, (c) => c.roundRect(x + 0.015, y, 0.31, 0.12, 0.04), [x + 0.17, y + 0.06, 0.16]);
  strap(g, m, (c) => c.roundRect(x + 0.005, y + 0.54, 0.555, 0.11, 0.045), [x + 0.28, y + 0.6, 0.28]);
  line(g, (c) => { c.moveTo(x + 0.33, y + 0.41); c.quadraticCurveTo(x + 0.45, y + 0.42, x + 0.48, y + 0.51); }, m.shine, 0.034);
  stud(g, m, x + 0.17, y + 0.22, 0.033);
  jewel(g, m, x + 0.17, y + 0.39, 0.07);
}

function boots(g, m) {
  boot(g, m, 0.4, 0.09);
  boot(g, m, 0.04, 0.27);
  glints(g, m, [[0.14, 0.48, 0.09], [0.54, 0.24, 0.055]]);
}

export const ARMOUR_PAINT = { helmet, chestplate, leggings, boots };

// ─── Ingots and gems ────────────────────────────────────────────────────────

export function paintIngot(g, m) {
  const top = [[0.07, 0.49], [0.28, 0.23], [0.82, 0.23], [0.68, 0.49]];
  const front = [[0.07, 0.49], [0.68, 0.49], [0.63, 0.8], [0.12, 0.8]];
  const side = [[0.68, 0.49], [0.82, 0.23], [0.94, 0.53], [0.63, 0.8]];
  line(g, poly([top[0], top[1], top[2], side[2], side[3], front[3]]), OUTLINE, EDGE + 0.03);
  part(g, poly(side), { ...m, light: m.base, base: m.shade, shade: m.dark, shine: m.light }, { at: [0.8, 0.52, 0.25], finish: m.finish, lip: 0.022, edge: 0.035 });
  part(g, poly(front), m, { at: [0.37, 0.65, 0.34], finish: m.finish, lip: 0.028, edge: 0.035 });
  part(g, poly(top), { ...m, light: m.shine, base: m.light, shade: m.base }, { at: [0.44, 0.36, 0.34], finish: m.finish, lip: 0.022, edge: 0.035 });
  // The stamp pressed into the top.
  line(g, poly([[0.25, 0.43], [0.35, 0.3], [0.68, 0.3], [0.6, 0.43]]), m.shade, 0.028);
  sparkle(g, 0.25, 0.3, 0.13);
}

export function paintGem(g, m) {
  const outline = [[0.27, 0.13], [0.73, 0.13], [0.95, 0.39], [0.5, 0.92], [0.05, 0.39]];
  line(g, poly(outline), OUTLINE, EDGE + 0.03);
  flat(g, poly(outline), m.base);
  const faces = [
    [[[0.27, 0.13], [0.36, 0.38], [0.05, 0.39]], m.light],
    [[[0.27, 0.13], [0.73, 0.13], [0.64, 0.38], [0.36, 0.38]], m.shine],
    [[[0.73, 0.13], [0.95, 0.39], [0.64, 0.38]], m.base],
    [[[0.05, 0.39], [0.36, 0.38], [0.5, 0.92]], m.base],
    [[[0.36, 0.38], [0.64, 0.38], [0.5, 0.92]], m.light],
    [[[0.64, 0.38], [0.95, 0.39], [0.5, 0.92]], m.shade],
  ];
  for (const [pts, color] of faces) {
    flat(g, poly(pts), color);
    line(g, poly(pts), m.dark, 0.018);
  }
  line(g, (c) => { c.moveTo(0.14, 0.37); c.lineTo(0.3, 0.18); c.lineTo(0.52, 0.18); }, '#ffffff', 0.03);
  sparkle(g, 0.3, 0.27, 0.13);
  sparkle(g, 0.74, 0.55, 0.075);
}
