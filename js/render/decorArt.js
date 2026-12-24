/**
 * Pictures for the decorations, in unit coordinates (one tile = 1). They never
 * move, so they go into the ground cache. The second argument is the variant
 * from decorVariant.
 */
import { BLOCK, COLORS, isLeaves, oakOf } from '../content/blocks.js';
import { WOOD, TONES, ART } from './woodTones.js';
import { getTile } from '../world/index.js';
import { potItem } from '../interact/decor.js';
import { EAST_PAINTERS, eastVariant } from './eastArt.js';

const OUT = '#3a2418';
const STONE = { light: '#d3d8e0', base: '#b4bbc6', shade: '#868f9f' };
const LEAF = ['#3d8c3a', '#5cae3c', '#86c95a'];

/** An outlined rounded box. */
function box(g, x, y, w, h, r, fill, line = 0.035) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (!line) return;
  g.strokeStyle = OUT;
  g.lineWidth = line;
  g.stroke();
}

function bar(g, x, y, w, h, fill) {
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
}

function disc(g, x, y, rx, fill, line = 0.03, ry = rx) {
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (!line) return;
  g.strokeStyle = OUT;
  g.lineWidth = line;
  g.stroke();
}

function line(g, pts, color, width) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.strokeStyle = color;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke();
}

/** A stem or leg with a dark edge. */
function stem(g, pts, color, width) {
  line(g, pts, OUT, width + 0.05);
  line(g, pts, color, width);
}

// The top sits at the top of the tile, where his feet land.
function table(g) {
  for (const x of [0.14, 0.73]) box(g, x, 0.14, 0.13, 0.85, 0.03, WOOD.shade);
  box(g, 0.2, 0.2, 0.6, 0.1, 0.02, WOOD.shade);
  box(g, 0.02, 0.02, 0.96, 0.17, 0.05, WOOD.base);
  bar(g, 0.07, 0.05, 0.86, 0.035, WOOD.light);
}

function chair(g) {
  box(g, 0.2, 0.08, 0.13, 0.9, 0.04, WOOD.base);
  box(g, 0.26, 0.16, 0.14, 0.12, 0.03, WOOD.light);
  box(g, 0.26, 0.34, 0.14, 0.1, 0.03, WOOD.light);
  box(g, 0.66, 0.6, 0.12, 0.38, 0.03, WOOD.shade);
  box(g, 0.18, 0.54, 0.64, 0.14, 0.05, WOOD.base);
  bar(g, 0.34, 0.57, 0.42, 0.03, WOOD.light);
}

function wallLamp(g) {
  box(g, 0.4, 0.16, 0.2, 0.68, 0.05, '#5a4634');
  stem(g, [[0.5, 0.7], [0.5, 0.64]], '#8a6a42', 0.06);
  disc(g, 0.5, 0.42, 0.25, 'rgba(255,200,90,0.35)', 0);
  box(g, 0.34, 0.28, 0.32, 0.34, 0.09, '#ffd66e');
  disc(g, 0.5, 0.47, 0.07, '#fff6cc', 0, 0.11);
  box(g, 0.29, 0.2, 0.42, 0.1, 0.03, '#8a6a42');
  box(g, 0.32, 0.6, 0.36, 0.08, 0.03, '#8a6a42');
}

function candle(g) {
  disc(g, 0.5, 0.45, 0.17, 'rgba(255,200,90,0.35)', 0, 0.22);
  box(g, 0.28, 0.91, 0.44, 0.08, 0.03, '#b8923a');
  box(g, 0.41, 0.57, 0.18, 0.35, 0.03, '#f4ecd4');
  bar(g, 0.44, 0.61, 0.04, 0.26, '#ffffff');
  line(g, [[0.5, 0.57], [0.5, 0.52]], OUT, 0.025);
  disc(g, 0.5, 0.43, 0.065, '#ffa030', 0.02, 0.11);
  disc(g, 0.5, 0.46, 0.028, '#fff6cc', 0, 0.055);
}

/** A shelf holding a candle keeps the rest of its things off. */
function shelf(g, bare) {
  // a jar, two books and a little pot on the plank
  if (!bare) {
    box(g, 0.14, 0.34, 0.2, 0.28, 0.07, '#8fc8e0');
    bar(g, 0.18, 0.4, 0.04, 0.16, '#d8f0fa');
    box(g, 0.43, 0.26, 0.1, 0.36, 0.02, '#c4544a');
    box(g, 0.53, 0.31, 0.1, 0.31, 0.02, '#4f86c4');
    disc(g, 0.77, 0.42, 0.11, LEAF[1]);
    box(g, 0.69, 0.47, 0.17, 0.15, 0.03, '#c0704a');
  }
  for (const x of [0.12, 0.76]) {
    stem(g, [[x, 0.72], [x, 0.9], [x + 0.12, 0.72]], WOOD.shade, 0.045);
  }
  box(g, 0.02, 0.62, 0.96, 0.12, 0.03, WOOD.base);
  bar(g, 0.06, 0.645, 0.88, 0.03, WOOD.light);
}

function plant(g, item) {
  const stalk = (x, top) => stem(g, [[0.5, 0.66], [x, top]], LEAF[1], 0.035);
  if (item === 'seed_carrot' || item === 'carrot') {
    for (const [x, y] of [[0.3, 0.2], [0.5, 0.1], [0.7, 0.2]]) stalk(x, y);
    disc(g, 0.5, 0.58, 0.11, '#e8862e');
  } else if (item === 'seed_wheat' || item === 'wheat') {
    for (const [x, y] of [[0.3, 0.2], [0.44, 0.08], [0.6, 0.12], [0.72, 0.24]]) {
      stalk(x, y);
      disc(g, x, y, 0.05, '#e8c552', 0.025, 0.11);
    }
  } else if (item === 'seed_pumpkin' || item === 'pumpkin') {
    disc(g, 0.3, 0.45, 0.14, LEAF[1]);
    disc(g, 0.55, 0.46, 0.23, '#e8862e', 0.035, 0.19);
    line(g, [[0.55, 0.3], [0.55, 0.62]], '#b8601c', 0.03);
    stem(g, [[0.55, 0.28], [0.6, 0.18]], LEAF[0], 0.045);
  } else if (String(item).startsWith('sapling_')) {
    const { conifer, frond, leaf, lit, bark } = ART[item.slice(8)].leaf;
    stem(g, [[0.5, 0.66], [0.5, 0.38]], bark, 0.07);
    if (conifer) {
      for (const [y, rx] of [[0.46, 0.2], [0.3, 0.14], [0.17, 0.08]]) disc(g, 0.5, y, rx, lit, 0.025, 0.09);
    } else if (frond) {
      for (const [x, y] of [[0.3, 0.36], [0.7, 0.36]]) disc(g, x, y, 0.2, leaf, 0.025, 0.06);
      for (const x of [0.38, 0.62]) disc(g, x, 0.23, 0.15, lit, 0.025, 0.06);
    } else {
      for (const [x, y, c] of [[0.36, 0.34, leaf], [0.64, 0.34, leaf], [0.5, 0.2, lit]]) disc(g, x, y, 0.17, c);
    }
  } else if (item === 'sapling') {
    stem(g, [[0.5, 0.66], [0.5, 0.36]], '#8b5a2b', 0.07);
    for (const [x, y, c] of [[0.36, 0.34, 0], [0.64, 0.34, 0], [0.5, 0.2, 1]]) disc(g, x, y, 0.17, LEAF[c]);
  } else {
    // a bush; berries and apples show their fruit, seeds and leaves a flower
    for (const [x, y, c] of [[0.32, 0.48, 0], [0.68, 0.48, 0], [0.5, 0.3, 1]]) disc(g, x, y, 0.2, LEAF[c]);
    const fruit = item === 'apple' ? '#d8453a' : item === 'berries' || item === 'seed_berry' ? '#8a63b8' : '';
    if (fruit) for (const [x, y] of [[0.34, 0.45], [0.56, 0.26], [0.66, 0.5]]) disc(g, x, y, 0.07, fruit);
    else if (!isLeaves(item) || item === BLOCK.BLOSSOM_LEAVES) disc(g, 0.5, 0.24, 0.09, '#f48ab0');
  }
}

function pot(g, item) {
  if (item) plant(g, item);
  else disc(g, 0.5, 0.65, 0.22, '#5c3d26', 0, 0.05);
  g.beginPath();
  g.moveTo(0.26, 0.68);
  g.lineTo(0.74, 0.68);
  g.lineTo(0.66, 0.98);
  g.lineTo(0.34, 0.98);
  g.closePath();
  g.fillStyle = '#c0704a';
  g.fill();
  g.strokeStyle = OUT;
  g.lineWidth = 0.035;
  g.stroke();
  box(g, 0.21, 0.62, 0.58, 0.11, 0.03, '#d98a5e');
}

function banner(g) {
  stem(g, [[0.12, 0.08], [0.88, 0.08]], WOOD.base, 0.07);
  g.beginPath();
  g.moveTo(0.22, 0.12);
  g.lineTo(0.78, 0.12);
  g.lineTo(0.78, 0.96);
  g.lineTo(0.5, 0.76);
  g.lineTo(0.22, 0.96);
  g.closePath();
  g.fillStyle = '#b8434a';
  g.fill();
  g.strokeStyle = OUT;
  g.lineWidth = 0.035;
  g.stroke();
  bar(g, 0.27, 0.17, 0.07, 0.66, '#d96a66');
  disc(g, 0.52, 0.4, 0.15, '#ffd85a');
}

function picture(g) {
  box(g, 0.08, 0.14, 0.84, 0.72, 0.05, '#d8a83c');
  box(g, 0.18, 0.24, 0.64, 0.52, 0.02, '#a8dcf4', 0.025);
  disc(g, 0.66, 0.37, 0.08, '#ffe27a', 0);
  g.fillStyle = LEAF[1];
  g.beginPath();
  g.moveTo(0.19, 0.75);
  g.quadraticCurveTo(0.34, 0.38, 0.55, 0.64);
  g.quadraticCurveTo(0.68, 0.52, 0.81, 0.7);
  g.lineTo(0.81, 0.75);
  g.fill();
}

/** `joins`: 1 = rug on the left, 2 = on the right; 4 = the rolled-out icon. */
function rug(g, joins) {
  if (joins & 4) {
    box(g, 0.08, 0.3, 0.84, 0.42, 0.04, '#9c4f6a');
    box(g, 0.2, 0.4, 0.6, 0.22, 0.02, '#e8b86a', 0.02);
    box(g, 0.34, 0.46, 0.32, 0.1, 0.02, '#9c4f6a', 0);
    return;
  }
  const x0 = joins & 1 ? 0 : 0.04;
  const x1 = joins & 2 ? 1 : 0.96;
  box(g, x0, 0.9, x1 - x0, 0.095, 0, '#9c4f6a', 0);
  bar(g, x0, 0.93, x1 - x0, 0.03, '#e8b86a');
  line(g, [[x0, 0.9], [x1, 0.9]], OUT, 0.03);
  if (!(joins & 1)) for (const y of [0.92, 0.96]) line(g, [[0, y], [0.05, y]], '#e8d8b0', 0.02);
  if (!(joins & 2)) for (const y of [0.92, 0.96]) line(g, [[0.95, y], [1, y]], '#e8d8b0', 0.02);
}

const ROPE = '#e3c588';
const BAND = '#6a7486';

/**
 * A crank beam with a rope and a wooden bucket. `v`: 1 a well post to the left,
 * 2 one to the right, where the beam runs on to meet it.
 */
function wellBucket(g, v) {
  const x0 = v & 1 ? 0 : 0.06;
  const x1 = v & 2 ? 1 : 0.86;
  box(g, x0, 0.09, x1 - x0, 0.13, v & 3 ? 0 : 0.03, '#a8763f', 0);
  bar(g, x0, 0.11, x1 - x0, 0.03, '#d9a865');
  line(g, [[x0, 0.09], [x1, 0.09]], OUT, 0.035);
  line(g, [[x0, 0.22], [x1, 0.22]], OUT, 0.035);
  if (!(v & 1)) line(g, [[x0, 0.09], [x0, 0.22]], OUT, 0.035);
  if (!(v & 2)) {
    // on its own it carries its own handle
    line(g, [[x1, 0.09], [x1, 0.22]], OUT, 0.035);
    stem(g, [[0.86, 0.155], [0.95, 0.155], [0.95, 0.38]], '#9aa6bd', 0.045);
    disc(g, 0.95, 0.41, 0.045, '#c4544a', 0.025);
  }
  // the rope wound round the beam, and down to the handle
  box(g, 0.34, 0.06, 0.32, 0.19, 0.05, ROPE);
  for (const x of [0.42, 0.5, 0.58]) line(g, [[x, 0.08], [x - 0.02, 0.23]], '#a8884e', 0.025);
  stem(g, [[0.5, 0.25], [0.5, 0.45]], ROPE, 0.035);
  g.beginPath();
  g.moveTo(0.23, 0.62);
  g.quadraticCurveTo(0.5, 0.27, 0.77, 0.62);
  g.strokeStyle = OUT;
  g.lineWidth = 0.065;
  g.stroke();
  g.strokeStyle = '#c9d0dc';
  g.lineWidth = 0.03;
  g.stroke();
  g.beginPath();
  g.moveTo(0.19, 0.58);
  g.lineTo(0.81, 0.58);
  g.lineTo(0.73, 0.97);
  g.lineTo(0.27, 0.97);
  g.closePath();
  g.fillStyle = '#b5813f';
  g.fill();
  g.strokeStyle = OUT;
  g.lineWidth = 0.045;
  g.stroke();
  for (const x of [0.36, 0.5, 0.64]) line(g, [[x, 0.62], [x + (0.5 - x) * 0.18, 0.95]], '#7a5128', 0.025);
  bar(g, 0.25, 0.64, 0.08, 0.3, '#d9a865');
  for (const [y, half] of [[0.66, 0.295], [0.86, 0.255]]) bar(g, 0.5 - half, y, half * 2, 0.065, BAND);
  box(g, 0.17, 0.54, 0.66, 0.08, 0.03, '#cf9c58', 0.035);
}

/** A stout square post. `v`: 1 a bucket to the left, 2 one to the right. */
function wellPost(g, v) {
  for (const [bit, a, b] of [[1, 0, 0.5], [2, 0.5, 1]]) {
    if (!(v & bit)) continue;
    bar(g, a, 0.09, b - a, 0.13, '#a8763f');
    bar(g, a, 0.11, b - a, 0.03, '#d9a865');
    line(g, [[a, 0.09], [b, 0.09]], OUT, 0.035);
    line(g, [[a, 0.22], [b, 0.22]], OUT, 0.035);
  }
  bar(g, 0.28, 0, 0.44, 1, '#8a5c30');
  bar(g, 0.33, 0, 0.1, 1, '#b5813f');
  bar(g, 0.6, 0, 0.12, 1, '#653d22');
  line(g, [[0.52, 0.3], [0.5, 0.62]], '#653d22', 0.025);
  line(g, [[0.47, 0.72], [0.48, 0.92]], '#653d22', 0.025);
  for (const x of [0.28, 0.72]) line(g, [[x, 0], [x, 1]], OUT, 0.04);
  // the beam's end, pegged through; the post on the right of a bucket turns it
  if (v & 3) disc(g, 0.5, 0.155, 0.085, '#c9d0dc', 0.03);
  if (v & 1) {
    stem(g, [[0.5, 0.155], [0.86, 0.155], [0.86, 0.46]], '#9aa6bd', 0.055);
    box(g, 0.78, 0.44, 0.17, 0.1, 0.04, '#c4544a', 0.03);
  }
}

/** `joins`: 1 = pillar above, 2 = pillar below. */
function pillar(g, joins) {
  const top = joins & 1 ? 0 : 0.16;
  const end = joins & 2 ? 1 : 0.84;
  bar(g, 0.22, top, 0.56, end - top, STONE.base);
  bar(g, 0.3, top, 0.08, end - top, STONE.light);
  bar(g, 0.62, top, 0.09, end - top, STONE.shade);
  bar(g, 0.48, top, 0.035, end - top, STONE.shade);
  for (const x of [0.22, 0.78]) line(g, [[x, top], [x, end]], OUT, 0.035);
  if (!(joins & 1)) {
    box(g, 0.08, 0.005, 0.84, 0.11, 0.03, STONE.light);
    box(g, 0.15, 0.1, 0.7, 0.08, 0.02, STONE.base);
  }
  if (!(joins & 2)) {
    box(g, 0.15, 0.82, 0.7, 0.08, 0.02, STONE.base);
    box(g, 0.08, 0.885, 0.84, 0.11, 0.03, STONE.shade);
  }
}

/** `tail`: 1 = nothing hangs below. */
function vine(g, tail) {
  const end = tail ? 0.8 : 1;
  const pts = [[0.5, 0], [0.4, 0.25], [0.55, 0.5], [0.45, 0.75], [0.5, end]];
  stem(g, pts, LEAF[0], 0.05);
  const leaves = [[0.3, 0.14, 1], [0.66, 0.34, 2], [0.32, 0.6, 2], [0.64, 0.72, 1]];
  for (const [x, y, c] of leaves) disc(g, x, y, 0.13, LEAF[c], 0.03, 0.085);
  if (tail) disc(g, 0.5, 0.86, 0.09, LEAF[2], 0.03, 0.11);
}

/** Stalk, two leaves and a head, a little to one side of the tile. */
function stalk(g, x, top) {
  stem(g, [[x, 1], [x - 0.03, (1 + top) / 2], [x, top]], LEAF[0], 0.045);
  disc(g, x - 0.12, 0.86, 0.1, LEAF[1], 0.025, 0.055);
  disc(g, x + 0.1, 0.78, 0.09, LEAF[2], 0.025, 0.05);
}

function daisy(g) {
  for (const [x, y, r] of [[0.36, 0.5, 0.085], [0.72, 0.68, 0.065]]) {
    stalk(g, x, y);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      disc(g, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.66, '#fbf8ec', 0.02);
    }
    disc(g, x, y, r * 0.7, '#f2bc30', 0.02);
  }
}

function poppy(g) {
  for (const [x, y, r] of [[0.6, 0.48, 0.15], [0.28, 0.7, 0.1]]) {
    stalk(g, x, y);
    disc(g, x - r * 0.45, y, r * 0.75, '#e0483c');
    disc(g, x + r * 0.45, y, r * 0.75, '#e0483c');
    disc(g, x, y + r * 0.2, r * 0.8, '#f2604a', 0.02);
    disc(g, x, y - r * 0.15, r * 0.3, '#3a2418', 0);
  }
}

function bluebell(g) {
  stem(g, [[0.42, 1], [0.38, 0.6], [0.48, 0.36], [0.68, 0.34]], LEAF[0], 0.045);
  disc(g, 0.28, 0.84, 0.13, LEAF[1], 0.025, 0.055);
  disc(g, 0.56, 0.82, 0.12, LEAF[2], 0.025, 0.055);
  for (const [x, y] of [[0.3, 0.55], [0.52, 0.46], [0.7, 0.47]]) {
    disc(g, x, y, 0.085, '#6a82e0', 0.03, 0.11);
    disc(g, x, y + 0.085, 0.085, '#8ea4f2', 0.02, 0.04);
  }
}

function mushroom(g) {
  for (const [x, y, r] of [[0.4, 0.66, 0.23], [0.74, 0.82, 0.13]]) {
    box(g, x - r * 0.35, y, r * 0.7, 1 - y, 0.04, '#f4e8c8', 0.03);
    g.beginPath();
    g.ellipse(x, y + 0.02, r, r * 0.9, 0, Math.PI, Math.PI * 2);
    g.closePath();
    g.fillStyle = '#d0443a';
    g.fill();
    g.strokeStyle = OUT;
    g.lineWidth = 0.035;
    g.stroke();
    disc(g, x - r * 0.4, y - r * 0.4, r * 0.18, '#fbf8ec', 0);
    disc(g, x + r * 0.3, y - r * 0.55, r * 0.14, '#fbf8ec', 0);
    disc(g, x + r * 0.55, y - r * 0.18, r * 0.11, '#fbf8ec', 0);
  }
}

/** Two or three jointed canes. `v` 1 is the top, with its spray of leaves. */
function bamboo(g, v) {
  const head = v === 1 || !v;
  const canes = [[0.3, 0.13, '#8cbc48', 0.62, 0.12], [0.68, 0.1, '#6fa03c', 0.28, 0.3]];
  for (const [x, wide, color, joint, top] of canes) {
    const y = head ? top : 0;
    bar(g, x - wide / 2 - 0.015, y, wide + 0.03, 1 - y, '#3f6a2a');
    bar(g, x - wide / 2, y, wide, 1 - y, color);
    bar(g, x - wide / 2 + 0.02, y, wide * 0.25, 1 - y, '#c4e27a');
    const at = head ? Math.max(joint, top + 0.3) : joint;
    bar(g, x - wide / 2 - 0.02, at, wide + 0.04, 0.05, '#3f6a2a');
    bar(g, x - wide / 2 - 0.02, at - 0.025, wide + 0.04, 0.025, '#d6ec94');
  }
  const leaf = (x, y, a, color) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    disc(g, 0.15, 0, 0.17, color, 0.02, 0.045);
    g.restore();
  };
  if (head) {
    leaf(0.3, 0.14, -2.5, '#5c9a38');
    leaf(0.3, 0.16, -0.5, '#86c04c');
    leaf(0.32, 0.3, 2.6, '#6fae40');
    leaf(0.68, 0.32, -2.2, '#86c04c');
    leaf(0.66, 0.34, -0.2, '#5c9a38');
    leaf(0.66, 0.46, 0.5, '#9ccc58');
  } else if (v === 2) leaf(0.7, 0.3, -0.5, '#6fae40');
  else if (v === 3) leaf(0.28, 0.62, 3.4, '#86c04c');
}

/** A ribbed green column with spines; see decorVariant for what `v` says. */
function cactus(g, v) {
  const head = !v || (v & 1);
  const limb = (x, y, w, h, round) => {
    box(g, x, y, w, h, round, '#3f9a48', 0.04);
    bar(g, x + w * 0.22, y + 0.05, w * 0.12, h - 0.08, '#63bc5a');
    bar(g, x + w * 0.66, y + 0.05, w * 0.12, h - 0.08, '#2f7c3c');
  };
  for (const [bit, side] of [[2, -1], [4, 1]]) {
    if (!(v & bit) && !(v === 0 && side > 0)) continue;
    box(g, side < 0 ? 0.08 : 0.62, 0.56, 0.3, 0.2, 0.08, '#3f9a48', 0.04);
    limb(side < 0 ? 0.0 : 0.77, 0.04, 0.23, 0.72, 0.11);
  }
  limb(0.24, head ? 0.14 : -0.02, 0.52, head ? 0.88 : 1.04, head ? 0.25 : 0.02);
  g.beginPath();
  for (let y = head ? 0.36 : 0.16; y < 0.96; y += 0.24) {
    for (const [x, dx] of [[0.24, -0.08], [0.76, 0.08], [0.5, 0.05]]) {
      g.moveTo(x, y);
      g.lineTo(x + dx, y - 0.05);
    }
  }
  g.strokeStyle = '#f4f0c8';
  g.lineWidth = 0.028;
  g.stroke();
  if (v & 8) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      disc(g, 0.5 + Math.cos(a) * 0.1, 0.13 + Math.sin(a) * 0.08, 0.085, '#f47ab4', 0.02);
    }
    disc(g, 0.5, 0.13, 0.06, '#ffd85a', 0.02);
  }
}

function wool(g, hex) {
  box(g, 0, 0, 1, 1, 0.06, hex, 0);
  g.globalAlpha = 0.22;
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      const x = 0.18 + i * 0.32;
      const y = 0.18 + j * 0.32;
      disc(g, x, y - 0.02, 0.13, '#ffffff', 0);
      disc(g, x + 0.02, y + 0.04, 0.11, '#000000', 0);
      disc(g, x, y, 0.11, hex, 0);
    }
  }
  g.globalAlpha = 1;
  line(g, [[0.02, 0.02], [0.98, 0.02], [0.98, 0.98], [0.02, 0.98], [0.02, 0.02]], 'rgba(20,12,8,0.45)', 0.035);
}

function tile(g, hex) {
  bar(g, 0, 0, 1, 1, '#e9e2d2');
  for (const x of [0.025, 0.515]) {
    for (const y of [0.025, 0.515]) {
      box(g, x, y, 0.46, 0.46, 0.05, hex, 0.025);
      bar(g, x + 0.06, y + 0.055, 0.22, 0.045, 'rgba(255,255,255,0.45)');
      bar(g, x + 0.06, y + 0.37, 0.34, 0.04, 'rgba(0,0,0,0.2)');
    }
  }
}

const IRON_POST = '#5a6478';

// In the world the post fills its cell; as an icon (no variant) both cells are squeezed into one.
function lampPost(g, inWorld) {
  if (!inWorld) {
    g.translate(0.25, 0);
    g.scale(0.5, 0.5);
    lampHead(g);
    g.translate(0, 1);
  }
  stem(g, [[0.5, 0], [0.5, 0.9]], IRON_POST, 0.14);
  line(g, [[0.46, 0.05], [0.46, 0.82]], '#9aa6bd', 0.035);
  box(g, 0.3, 0.84, 0.4, 0.14, 0.05, IRON_POST);
}

function lampHead(g) {
  stem(g, [[0.5, 0.72], [0.5, 1]], IRON_POST, 0.14);
  box(g, 0.24, 0.22, 0.52, 0.52, 0.09, '#ffd95e', 0.045);
  box(g, 0.34, 0.3, 0.16, 0.34, 0.05, '#fff6c8', 0);
  line(g, [[0.5, 0.24], [0.5, 0.72]], OUT, 0.035);
  g.beginPath();
  g.moveTo(0.14, 0.26); g.lineTo(0.5, 0.04); g.lineTo(0.86, 0.26);
  g.closePath();
  g.fillStyle = IRON_POST;
  g.fill();
  g.strokeStyle = OUT;
  g.lineWidth = 0.045;
  g.stroke();
  box(g, 0.28, 0.69, 0.44, 0.09, 0.03, IRON_POST);
}

// The mat sits near the top of the tile, where he lands.
function trampoline(g) {
  stem(g, [[0.16, 0.24], [0.06, 0.95]], '#9aa6bd', 0.08);
  stem(g, [[0.84, 0.24], [0.94, 0.95]], '#9aa6bd', 0.08);
  for (const x of [0.28, 0.46, 0.64]) line(g, [[x, 0.3], [x + 0.04, 0.4], [x + 0.08, 0.3]], '#c9d0dc', 0.035);
  box(g, 0.02, 0.06, 0.96, 0.22, 0.1, '#e8554a', 0.045);
  box(g, 0.13, 0.08, 0.74, 0.1, 0.05, '#3d4a63', 0.025);
  for (const x of [0.2, 0.5, 0.8]) disc(g, x, 0.22, 0.035, '#ffd23f', 0.015);
}

export const DECOR_PAINTERS = {
  ...EAST_PAINTERS,
  [BLOCK.LAMP_POST]: lampPost,
  [BLOCK.LAMP_TOP]: lampHead,
  [BLOCK.TRAMPOLINE]: trampoline,
  [BLOCK.TABLE]: table,
  [BLOCK.CHAIR]: chair,
  [BLOCK.SHELF]: shelf,
  [BLOCK.PLANT_POT]: pot,
  [BLOCK.BANNER]: banner,
  [BLOCK.PICTURE]: picture,
  [BLOCK.RUG]: rug,
  [BLOCK.PILLAR]: pillar,
  [BLOCK.WELL_BUCKET]: wellBucket,
  [BLOCK.WELL_POST]: wellPost,
  [BLOCK.VINE]: vine,
  [BLOCK.WALL_LAMP]: wallLamp,
  [BLOCK.CANDLE]: candle,
  [BLOCK.HOUSE_SIGN]: houseSign,
  [BLOCK.DAISY]: daisy,
  [BLOCK.POPPY]: poppy,
  [BLOCK.BLUEBELL]: bluebell,
  [BLOCK.MUSHROOM]: mushroom,
  [BLOCK.BAMBOO]: bamboo,
  [BLOCK.CACTUS]: cactus,
};
COLORS.forEach((c, i) => {
  DECOR_PAINTERS[BLOCK.RED_WOOL + i] = (g) => wool(g, c.hex);
  DECOR_PAINTERS[BLOCK.RED_TILE + i] = (g) => tile(g, c.hex);
});

/** What about its neighbors changes a piece's picture. */
// A board with a little house on it.
function houseSign(g) {
  box(g, 0.08, 0.14, 0.84, 0.72, 0.1, WOOD.base);
  // Oak keeps its cream card; the others show their own board behind the house.
  box(g, 0.15, 0.21, 0.7, 0.58, 0.06, WOOD === TONES.oak ? '#f4e8c8' : WOOD.board, 0.02);
  g.beginPath();
  g.moveTo(0.23, 0.48); g.lineTo(0.5, 0.26); g.lineTo(0.77, 0.48);
  g.closePath();
  g.fillStyle = '#d9453a';
  g.fill();
  g.strokeStyle = OUT;
  g.lineWidth = 0.035;
  g.stroke();
  box(g, 0.3, 0.47, 0.4, 0.26, 0.02, '#7fbfe8', 0.03);
  bar(g, 0.45, 0.55, 0.11, 0.18, '#6e4520');
}

export function decorVariant(world, id, x, y) {
  if (!world) return id === BLOCK.VINE ? 1 : 0;
  if (id >= BLOCK.JADE_ROOF && id <= BLOCK.GARDEN_TREE) return eastVariant(world, id, x, y);
  // Cactus: 16 marks one in the world; 1 the top, 2 and 4 an arm, 8 a flower.
  if (id === BLOCK.CACTUS) {
    let below = 0;
    while (below < 6 && getTile(world, x, y + below + 1) === id) below++;
    const head = getTile(world, x, y - 1) !== id;
    let v = 16 + (head ? 1 : 0) + (head && (x * 11) % 3 === 0 ? 8 : 0);
    // Arms leave the second length up, on a cactus at least three tall.
    const second = below === 1 && !head;
    if (second && (x * 7) % 5 < 3) v += 2;
    if (second && (x * 13) % 5 < 2) v += 4;
    return v;
  }
  // 1 is the leafy head; 2 to 4 are lengths of stalk, mixed so a grove is not ruled.
  if (id === BLOCK.BAMBOO) return getTile(world, x, y - 1) !== id ? 1 : 2 + ((x * 5 + y * 3) % 3);
  if (id === BLOCK.LAMP_POST) return 1; // one cell of two, not the icon
  if (id === BLOCK.PLANT_POT) return potItem(world, x, y) || 0;
  if (oakOf(id) === BLOCK.SHELF) return getTile(world, x, y - 1) === BLOCK.CANDLE ? 1 : 0;
  if (id === BLOCK.PILLAR) {
    return (getTile(world, x, y - 1) === id ? 1 : 0) | (getTile(world, x, y + 1) === id ? 2 : 0);
  }
  if (id === BLOCK.RUG) {
    return (getTile(world, x - 1, y) === id ? 1 : 0) | (getTile(world, x + 1, y) === id ? 2 : 0);
  }
  if (id === BLOCK.WELL_BUCKET || id === BLOCK.WELL_POST) {
    const other = id === BLOCK.WELL_POST ? BLOCK.WELL_BUCKET : BLOCK.WELL_POST;
    return 16 | (getTile(world, x - 1, y) === other ? 1 : 0) | (getTile(world, x + 1, y) === other ? 2 : 0);
  }
  return id === BLOCK.VINE && getTile(world, x, y + 1) !== id ? 1 : 0;
}
