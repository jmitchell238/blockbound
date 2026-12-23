/**
 * East Asian building pieces: glazed tile roofs with upswept eaves, plaster and
 * timber, paper screens and lanterns, red posts, the garden bridge and the back
 * walls. Pure drawing, in unit coordinates (one tile = 1) unless said.
 */
import { BLOCK, BLOCK_META, oakOf } from '../content/blocks.js';
import { WALL } from '../content/walls.js';
import { getTile } from '../world/index.js';

const OUT = '#2a1c18';
const GLAZE = {
  jade: { base: '#2f8a70', light: '#67c3a2', dark: '#1d5c4d', deep: '#123b33' },
  slate: { base: '#46536a', light: '#7686a0', dark: '#2c3548', deep: '#1b2230' },
  ridge: { base: '#313c4e', light: '#66748c', dark: '#1f2734', deep: '#141a24' },
};
const GOLD = '#e8bd56';
const TIMBER = { base: '#7a4527', light: '#a0623a', dark: '#532c17' };
const PAPER = '#f8f0d8';
const RED = { base: '#c23b2e', light: '#ea6a52', dark: '#8c241d' };
const STONE = { base: '#aab1bc', light: '#d0d5dd', dark: '#7d8593' };

// ─── Little tools ───────────────────────────────────────────────────────────

function path(g, build, fill, line = 0, stroke = OUT) {
  g.beginPath();
  build(g);
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (line) {
    g.lineWidth = line;
    g.strokeStyle = stroke;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.stroke();
  }
}
const rect = (g, x, y, w, h, fill, line) => path(g, (c) => c.rect(x, y, w, h), fill, line);
const disc = (g, x, y, rx, fill, line = 0, ry = rx) => path(g, (c) => c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2), fill, line);

// ─── Roofs ──────────────────────────────────────────────────────────────────

/** Rows of barrel tiles seen from the front, filling the unit square. */
function tileField(g, c) {
  rect(g, -0.01, -0.01, 1.02, 1.02, c.dark);
  for (let i = 0; i < 3; i++) {
    const x = i / 3;
    rect(g, x + 0.05, -0.01, 0.23, 1.02, c.base);
    rect(g, x + 0.09, -0.01, 0.07, 1.02, c.light);
    // where one tile laps the next
    for (const y of [0.42, 0.92]) {
      path(g, (k) => { k.moveTo(x + 0.04, y); k.quadraticCurveTo(x + 0.165, y + 0.12, x + 0.29, y); }, null, 0.05, c.deep);
    }
  }
}

/** The round end caps along the bottom of a roof. */
function endCaps(g, c, y) {
  for (let i = 0; i < 3; i++) {
    const x = i / 3 + 0.165;
    disc(g, x, y, 0.135, c.base, 0.04);
    disc(g, x, y, 0.065, c.light);
    disc(g, x, y, 0.028, GOLD);
  }
}

/** A rounded rib of tile along a curve: the hip of a roof. */
function rib(g, c, build) {
  path(g, build, null, 0.2, OUT);
  path(g, build, null, 0.13, c.base);
  path(g, build, null, 0.045, c.light);
}

/** A slope, sagging a touch so the roof curves like a real one. */
function slope(g, c, rising) {
  g.save();
  if (!rising) { g.translate(1, 0); g.scale(-1, 1); }
  g.save();
  path(g, (k) => { k.moveTo(0, 1); k.quadraticCurveTo(0.62, 0.66, 1, 0); k.lineTo(1, 1); k.closePath(); });
  g.clip();
  tileField(g, c);
  g.restore();
  rib(g, c, (k) => { k.moveTo(0, 0.97); k.quadraticCurveTo(0.62, 0.66, 0.99, 0.04); });
  g.restore();
}

/** The end of a roof: it dips and then sweeps up to a point. `left` is the outer side. */
function eave(g, c, left) {
  g.save();
  if (!left) { g.translate(1, 0); g.scale(-1, 1); }
  // the wooden bracket under it
  path(g, (k) => { k.moveTo(1, 0.72); k.lineTo(0.58, 0.72); k.lineTo(0.84, 0.99); k.lineTo(1, 0.99); k.closePath(); }, TIMBER.base, 0.045);
  const shape = (k) => {
    k.moveTo(1.02, 0.02);
    k.bezierCurveTo(0.72, 0.4, 0.34, 0.46, 0.03, 0.03);
    k.bezierCurveTo(0.14, 0.62, 0.42, 0.8, 1.02, 0.8);
    k.closePath();
  };
  g.save();
  path(g, shape);
  g.clip();
  tileField(g, c);
  g.restore();
  path(g, (k) => { k.moveTo(1, 0.8); k.bezierCurveTo(0.42, 0.8, 0.14, 0.62, 0.03, 0.03); }, null, 0.07, OUT);
  rib(g, c, (k) => { k.moveTo(1, 0.08); k.bezierCurveTo(0.72, 0.42, 0.34, 0.48, 0.07, 0.11); });
  for (const [x, y] of [[0.84, 0.77], [0.55, 0.72]]) { disc(g, x, y, 0.105, c.base, 0.035); disc(g, x, y, 0.038, GOLD); }
  disc(g, 0.09, 0.1, 0.075, GOLD, 0.035);
  g.restore();
}

/** The beam along the top, its open ends curling up like a tail. */
function ridge(g, c, openLeft, openRight) {
  rect(g, 0, 0.62, 1, 0.38, c.base);
  for (let i = 0; i < 4; i++) rect(g, i / 4 + 0.09, 0.74, 0.07, 0.26, c.light);
  rect(g, 0, 0.55, 1, 0.14, c.dark);
  rect(g, 0, 0.56, 1, 0.04, c.light);
  path(g, (k) => { k.moveTo(0, 0.54); k.lineTo(1, 0.54); }, null, 0.045);
  path(g, (k) => { k.moveTo(0, 0.99); k.lineTo(1, 0.99); }, null, 0.04);
  for (const [open, flip] of [[openLeft, false], [openRight, true]]) {
    if (!open) continue;
    g.save();
    if (flip) { g.translate(1, 0); g.scale(-1, 1); }
    path(g, (k) => {
      k.moveTo(0.04, 0.99);
      k.bezierCurveTo(0, 0.5, 0.02, 0.14, 0.3, 0.05);
      k.bezierCurveTo(0.2, 0.2, 0.2, 0.42, 0.56, 0.56);
      k.lineTo(0.5, 0.99);
      k.closePath();
    }, c.dark, 0.055);
    path(g, (k) => { k.moveTo(0.14, 0.85); k.quadraticCurveTo(0.08, 0.42, 0.18, 0.22); }, null, 0.05, c.light);
    disc(g, 0.27, 0.72, 0.07, GOLD, 0.03);
    g.restore();
  }
}

/** A red deck with an arched belly and rail, across `len` tiles; this is tile `at`. */
function bridge(g, at, len) {
  const arch = (u) => Math.sin(Math.PI * ((at + u) / len));
  const N = 6;
  const curve = (k, fn, back) => {
    for (let i = 0; i <= N; i++) {
      const u = (back ? N - i : i) / N;
      k.lineTo(u, fn(u));
    }
  };
  path(g, (k) => { k.moveTo(0, 0.56); curve(k, () => 0.56); curve(k, (u) => 0.99 - 0.3 * arch(u), true); k.closePath(); }, RED.dark);
  path(g, (k) => { k.moveTo(0, 0.99 - 0.3 * arch(0)); curve(k, (u) => 0.99 - 0.3 * arch(u)); }, null, 0.055);
  rect(g, 0, 0.5, 1, 0.13, RED.base);
  rect(g, 0, 0.51, 1, 0.035, RED.light);
  path(g, (k) => { k.moveTo(0, 0.5); k.lineTo(1, 0.5); k.moveTo(0, 0.63); k.lineTo(1, 0.63); }, null, 0.035);
  for (const u of [0.25, 0.75]) rect(g, u - 0.015, 0.55, 0.03, 0.08, RED.dark);
  // the rail rises over the middle
  const rail = (u) => 0.3 - 0.24 * arch(u);
  const post = (u) => {
    rect(g, u - 0.05, rail(u) - 0.02, 0.1, 0.52 - rail(u), RED.base, 0.03);
    disc(g, u, rail(u) - 0.03, 0.065, GOLD, 0.025);
  };
  const line = (k) => { k.moveTo(0, rail(0)); curve(k, rail); };
  path(g, line, null, 0.12);
  path(g, line, null, 0.07, RED.base);
  path(g, line, null, 0.02, RED.light);
  post(0.5);
  if (at === 0) post(0.07);
  if (at === len - 1) post(0.93);
}

/** A roof piece or bridge in the tile box; `held(dx)` says whether that side is solid. */
export function drawEastShape(g, meta, x, y, w, h, held) {
  g.save();
  g.translate(x, y);
  g.scale(w, h);
  const c = GLAZE[meta.roof];
  if (meta.bridge) {
    let before = 0;
    let after = 0;
    while (held && before < 8 && held(-before - 1)) before++;
    while (held && after < 8 && held(after + 1)) after++;
    bridge(g, before, before + after + 1);
  } else if (meta.eave) eave(g, c, !held || !held(-1));
  else if (meta.roof === 'ridge') ridge(g, c, !held || !held(-1), !held || !held(1));
  else slope(g, c, meta.shape === 'up');
  g.restore();
}

// ─── Square pieces ──────────────────────────────────────────────────────────
// Each variant is 16 in the world plus what its neighbours are; 0 is the icon.

/** Tiles: 1 the bottom edge of the roof shows, 2 the top edge does. */
function roofTiles(g, c, v) {
  tileField(g, c);
  if (!v || v & 2) { rect(g, 0, 0, 1, 0.09, c.base); path(g, (k) => { k.moveTo(0, 0.09); k.lineTo(1, 0.09); }, null, 0.04); }
  if (!v || v & 1) {
    rect(g, 0, 0.9, 1, 0.1, c.deep);
    endCaps(g, c, 0.855);
  }
}

/** Plaster framed in timber where it meets something else: 1 left, 2 right, 4 top, 8 bottom. */
function plaster(g, v) {
  const bits = v ? v & 15 : 15;
  rect(g, 0, 0, 1, 1, '#efe4ca');
  for (const [x, y, r, c] of [[0.26, 0.34, 0.14, '#f6eeda'], [0.7, 0.66, 0.17, '#e6d9bc'], [0.64, 0.2, 0.08, '#e8dcc0']]) {
    disc(g, x, y, r, c, 0, r * 0.7);
  }
  const beam = (x, y, w, h) => {
    rect(g, x, y, w, h, TIMBER.base);
    rect(g, x, y, w > h ? w : 0.035, w > h ? 0.035 : h, TIMBER.light);
    rect(g, x, y, w, h, null, 0.03);
  };
  if (bits & 1) beam(0, 0, 0.14, 1);
  if (bits & 2) beam(0.86, 0, 0.14, 1);
  if (bits & 4) beam(0, 0, 1, 0.16);
  if (bits & 8) {
    // a low stone footing
    rect(g, 0, 0.82, 1, 0.18, STONE.base, 0.03);
    path(g, (k) => { k.moveTo(0.5, 0.82); k.lineTo(0.5, 1); }, null, 0.03, STONE.dark);
  }
}

function paperScreen(g) {
  rect(g, 0, 0, 1, 1, TIMBER.dark);
  rect(g, 0.08, 0.08, 0.84, 0.84, PAPER);
  disc(g, 0.33, 0.3, 0.18, '#fffaea', 0, 0.14);
  for (const x of [0.36, 0.64]) rect(g, x - 0.022, 0.08, 0.044, 0.84, TIMBER.base);
  for (const y of [0.36, 0.64]) rect(g, 0.08, y - 0.022, 0.84, 0.044, TIMBER.base);
  rect(g, 0.04, 0.04, 0.92, 0.92, null, 0.05);
}

function paperLantern(g) {
  path(g, (k) => { k.moveTo(0.5, 0); k.lineTo(0.5, 0.16); }, null, 0.05);
  // the tassel
  path(g, (k) => { k.moveTo(0.5, 0.78); k.lineTo(0.5, 0.86); }, null, 0.05, GOLD);
  path(g, (k) => { k.moveTo(0.46, 0.84); k.lineTo(0.54, 0.84); k.lineTo(0.58, 0.99); k.lineTo(0.42, 0.99); k.closePath(); }, '#f0a23c', 0.025);
  disc(g, 0.5, 0.46, 0.33, RED.base, 0.045, 0.28);
  disc(g, 0.5, 0.46, 0.19, '#ef7a3c', 0, 0.23);
  disc(g, 0.5, 0.46, 0.09, '#ffc461', 0, 0.16);
  for (const r of [0.12, 0.235]) disc(g, 0.5, 0.46, r, null, 0.018, 0.275);
  for (const y of [0.14, 0.71]) {
    rect(g, 0.35, y, 0.3, 0.09, '#3b2620', 0.03);
    rect(g, 0.37, y + 0.03, 0.26, 0.025, GOLD);
  }
}

function stoneLantern(g) {
  const block = (x, y, w, h) => {
    rect(g, x, y, w, h, STONE.base, 0.035);
    rect(g, x + 0.03, y + 0.015, w - 0.06, 0.028, STONE.light);
  };
  block(0.2, 0.87, 0.6, 0.12);
  block(0.39, 0.64, 0.22, 0.23);
  block(0.24, 0.56, 0.52, 0.09);
  block(0.3, 0.33, 0.4, 0.23);
  rect(g, 0.39, 0.38, 0.22, 0.14, '#ffd766', 0.03);
  path(g, (k) => { k.moveTo(0.5, 0.38); k.lineTo(0.5, 0.52); }, null, 0.025);
  // the cap, its corners turned up
  path(g, (k) => {
    k.moveTo(0.04, 0.24);
    k.quadraticCurveTo(0.16, 0.38, 0.3, 0.36);
    k.lineTo(0.7, 0.36);
    k.quadraticCurveTo(0.84, 0.38, 0.96, 0.24);
    k.quadraticCurveTo(0.72, 0.26, 0.6, 0.13);
    k.lineTo(0.4, 0.13);
    k.quadraticCurveTo(0.28, 0.26, 0.04, 0.24);
  }, STONE.dark, 0.04);
  path(g, (k) => { k.moveTo(0.22, 0.29); k.quadraticCurveTo(0.36, 0.25, 0.42, 0.17); }, null, 0.035, STONE.light);
  disc(g, 0.5, 0.08, 0.065, STONE.base, 0.032);
}

/** 1 a post above, 2 a post below. */
function redPost(g, v) {
  const above = v & 1;
  const below = v & 2;
  rect(g, 0.35, -0.02, 0.3, 1.04, RED.base);
  rect(g, 0.39, -0.02, 0.07, 1.04, RED.light);
  rect(g, 0.56, -0.02, 0.09, 1.04, RED.dark);
  path(g, (k) => { k.moveTo(0.35, 0); k.lineTo(0.35, 1); k.moveTo(0.65, 0); k.lineTo(0.65, 1); }, null, 0.04);
  if (!v || !below) {
    path(g, (k) => { k.moveTo(0.24, 0.99); k.quadraticCurveTo(0.26, 0.82, 0.36, 0.82); k.lineTo(0.64, 0.82); k.quadraticCurveTo(0.74, 0.82, 0.76, 0.99); k.closePath(); }, STONE.base, 0.035);
    rect(g, 0.35, 0.76, 0.3, 0.06, GOLD, 0.025);
  }
  if (!v || !above) {
    // a bracket to carry the roof
    path(g, (k) => { k.moveTo(0.1, 0); k.lineTo(0.9, 0); k.lineTo(0.9, 0.08); k.quadraticCurveTo(0.72, 0.1, 0.66, 0.24); k.lineTo(0.34, 0.24); k.quadraticCurveTo(0.28, 0.1, 0.1, 0.08); k.closePath(); }, TIMBER.base, 0.04);
    rect(g, 0.33, 0.21, 0.34, 0.055, GOLD, 0.025);
  }
}

/** A crooked old trunk; 1 more trunk above, 2 more below. */
function gardenTree(g, v) {
  const above = v & 1;
  const limb = (build, w) => {
    path(g, build, null, w + 0.07);
    path(g, build, null, w, '#7a5542');
  };
  if (!above) {
    limb((k) => { k.moveTo(0.5, 0.6); k.quadraticCurveTo(0.4, 0.3, 0.08, 0.14); }, 0.12);
    limb((k) => { k.moveTo(0.52, 0.55); k.quadraticCurveTo(0.66, 0.24, 0.94, 0.1); }, 0.11);
    limb((k) => { k.moveTo(0.5, 0.56); k.lineTo(0.52, 0.02); }, 0.11);
  }
  const trunk = (k) => { k.moveTo(0.5, 1.02); k.bezierCurveTo(0.36, 0.72, 0.66, 0.34, 0.5, above ? -0.02 : 0.45); };
  limb(trunk, 0.26);
  path(g, (k) => { k.moveTo(0.46, 0.92); k.bezierCurveTo(0.36, 0.72, 0.58, 0.42, 0.5, 0.55); }, null, 0.05, '#a17862');
  if (!(v & 2)) limb((k) => { k.moveTo(0.26, 0.98); k.quadraticCurveTo(0.5, 0.82, 0.76, 0.98); }, 0.1);
}

export const EAST_PAINTERS = {
  [BLOCK.JADE_TILES]: (g, v) => roofTiles(g, GLAZE.jade, v),
  [BLOCK.SLATE_TILES]: (g, v) => roofTiles(g, GLAZE.slate, v),
  [BLOCK.PLASTER]: plaster,
  [BLOCK.PAPER_SCREEN]: paperScreen,
  [BLOCK.PAPER_LANTERN]: paperLantern,
  [BLOCK.STONE_LANTERN]: stoneLantern,
  [BLOCK.RED_POST]: redPost,
  [BLOCK.GARDEN_TREE]: gardenTree,
  // The bridge as a thing in the hand.
  [BLOCK.RED_BRIDGE]: (g) => { g.save(); g.translate(0, -0.12); bridge(g, 0, 1); g.restore(); },
};

const isRoof = (id) => !!(BLOCK_META[id] && BLOCK_META[id].roof);
const framed = (id) => id === BLOCK.PLASTER || id === BLOCK.PAPER_SCREEN
  || oakOf(id) === BLOCK.DOOR || oakOf(id) === BLOCK.DOOR_TOP;

export function eastVariant(world, id, x, y) {
  const at = (dx, dy) => getTile(world, x + dx, y + dy);
  if (id === BLOCK.PLASTER) {
    return 16 | (framed(at(-1, 0)) ? 0 : 1) | (framed(at(1, 0)) ? 0 : 2) | (framed(at(0, -1)) ? 0 : 4)
      | (BLOCK_META[at(0, 1)]?.solid && !framed(at(0, 1)) && !isRoof(at(0, 1)) ? 8 : 0);
  }
  if (id === BLOCK.JADE_TILES || id === BLOCK.SLATE_TILES) {
    return 16 | (isRoof(at(0, 1)) ? 0 : 1) | (isRoof(at(0, -1)) ? 0 : 2);
  }
  if (id === BLOCK.RED_POST || id === BLOCK.GARDEN_TREE) {
    return 16 | (at(0, -1) === id ? 1 : 0) | (at(0, 1) === id ? 2 : 0);
  }
  return 0;
}

// ─── Back walls, on a 64 px tile ────────────────────────────────────────────

export function paintEastWall(c, kind) {
  c.save();
  c.scale(64, 64);
  rect(c, 0, 0, 1, 1, '#d9cbaa');
  disc(c, 0.3, 0.3, 0.16, '#dfd3b4', 0, 0.11);
  disc(c, 0.72, 0.72, 0.18, '#d2c3a0', 0, 0.12);
  const wood = '#6d432a';
  if (kind === WALL.SCREEN) {
    rect(c, 0, 0, 1, 1, '#e6dcc0');
    for (const x of [0, 0.333, 0.667, 1]) rect(c, x - 0.025, 0, 0.05, 1, '#8a5e3c');
    for (const y of [0, 0.5, 1]) rect(c, 0, y - 0.025, 1, 0.05, '#8a5e3c');
  } else if (kind === WALL.TIMBER) {
    rect(c, 0.36, 0, 0.28, 1, wood);
    rect(c, 0.4, 0, 0.06, 1, '#8c5a38');
    rect(c, 0.36, 0, 0.035, 1, '#452616');
    rect(c, 0.605, 0, 0.035, 1, '#452616');
  } else if (kind === WALL.MOON) {
    disc(c, 0.5, 0.5, 0.43, wood);
    disc(c, 0.5, 0.5, 0.33, '#a8cbd6');
    c.save();
    path(c, (k) => k.arc(0.5, 0.5, 0.33, 0, Math.PI * 2));
    c.clip();
    for (const v of [0.36, 0.64]) {
      rect(c, v - 0.022, 0, 0.044, 1, wood);
      rect(c, 0, v - 0.022, 1, 0.044, wood);
    }
    c.restore();
    disc(c, 0.5, 0.5, 0.43, null, 0.03);
    disc(c, 0.5, 0.5, 0.33, null, 0.03);
  }
  c.restore();
}
