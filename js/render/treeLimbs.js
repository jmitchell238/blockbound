/**
 * The wood inside a tree's crown: the trunk carried on to a tip, its branches,
 * and the odd twig. Drawing only. Everything is worked out from the tiles and
 * the tree's wrapped place in the world, so it is the same on every repaint.
 * Painted over the leaves at the back and under the clumps in front.
 */
import { BLOCK, LOG_OF, isLeaves, isLog } from '../content/blocks.js';
import { isTreeTrunk, isPlacedLog, barkOf } from '../world/trees.js';
import { wrapX } from '../world/index.js';
import { ART } from './woodTones.js';
import { getPatch, leafColors, makeCanvas, patchCell } from './tiles.js';

/** How far a tree's wood reaches from its trunk, in tiles. */
export const REACH_X = 4;
const REACH_UP = 5;
const TALLEST = 8;
/** Half the width of a lone trunk, as a share of its tile. */
const HALF = 0.43;
/** How far a low twig reaches from the bark. */
const TWIG = 0.36;

const cellKey = (wx, ty) => ty * 65536 + wx;

/** Trunks seen as trees, so one stripped of its leaves or felled shows a broken end. */
const stood = new WeakMap();

export function treeHash(a, b, c = 0) {
  let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 7, 668265263) ^ Math.imul(c + 3, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

function roller(seed) {
  let s = seed || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const HABIT = {
  [BLOCK.BIRCH_LEAVES]: 'birch', [BLOCK.BLOSSOM_LEAVES]: 'cherry', [BLOCK.PINE_LEAVES]: 'pine',
  [BLOCK.SPRUCE_LEAVES]: 'spruce', [BLOCK.SNOWY_SPRUCE_LEAVES]: 'spruce', [BLOCK.PALM_LEAVES]: 'palm',
};

/**
 * The trees that can show in a box of tiles. `crown` holds the trunk cells that
 * lie inside the leaves (cell key to leaf id), and `broken` those whose top is
 * a ragged end.
 */
export function findTrees(world, get, x0, y0, cols, rows) {
  const trees = [];
  const crown = new Map();
  const broken = new Set();
  let seen = stood.get(world);
  if (!seen) stood.set(world, (seen = new Set()));
  const leaf = (tx, ty) => isLeaves(get(tx, ty));

  for (let tx = x0 - REACH_X; tx < x0 + cols + REACH_X; tx++) {
    const wx = wrapX(tx);
    for (let ty = y0 - TALLEST; ty < y0 + rows + REACH_UP; ty++) {
      if (!isLog(get(tx, ty))) {
        if (seen.size) seen.delete(cellKey(wx, ty));
        continue;
      }
      if (isLog(get(tx, ty - 1))) continue;
      let bottom = ty;
      while (bottom - ty < TALLEST && isLog(get(tx, bottom + 1))) bottom++;
      let placed = false;
      for (let y = ty; y <= bottom; y++) placed = placed || isPlacedLog(world, wx, y);
      if (placed) continue;
      const lone = !isLog(get(tx - 1, ty)) && !isLog(get(tx + 1, ty));
      if (!isTreeTrunk(world, wx, ty)) {
        if (lone && seen.has(cellKey(wx, ty)) && get(tx, ty - 1) === BLOCK.AIR) broken.add(cellKey(wx, ty));
        continue;
      }
      for (let y = ty; y <= bottom; y++) seen.add(cellKey(wx, y));

      let up = 0;
      while (up < REACH_UP && leaf(tx, ty - 1 - up)) up++;
      if (!up && lone && get(tx, ty - 1) === BLOCK.AIR) broken.add(cellKey(wx, ty));

      let inside = 0;
      for (let y = ty; y <= bottom; y++) {
        const left = leaf(tx - 1, y);
        const right = leaf(tx + 1, y);
        const above = y === ty ? up > 0 : crown.has(cellKey(wx, y - 1));
        if (!((left && right && (above || y > ty)) || (above && (left || right)))) continue;
        const id = y === ty ? get(tx, ty - 1) : left ? get(tx - 1, y) : get(tx + 1, y);
        crown.set(cellKey(wx, y), id);
      }

      // The leaves over it say which tree it is; failing that, those beside.
      let id = up ? get(tx, ty - 1) : 0;
      for (const d of [-1, 1]) if (!id && leaf(tx + d, ty)) id = get(tx + d, ty);
      for (const d of [-1, 1]) if (!id && leaf(tx + d, ty - 1)) id = get(tx + d, ty - 1);
      if (!id) continue;
      const tree = { tx, wx, top: ty, bottom, up, leaf: id, half: lone ? HALF : 0.5, bark: barkOf(world, wx, ty) };
      tree.shape = limbsOf(get, tree);
      trees.push(tree);
    }
  }
  // Where wood runs through the crown the clumps in front draw in, so it shows.
  const open = new Map();
  for (const tree of trees) {
    const { habit, limbs, fronds } = tree.shape;
    const size = habit === 'pine' || habit === 'spruce' ? 0.86 : habit === 'palm' ? 0.64 : 0.8;
    for (const pts of limbs.concat(fronds)) {
      for (let i = 2; i < pts.length - 2; i++) {
        const [x, y] = pts[i];
        if (isLeaves(get(Math.floor(x), Math.floor(y)))) open.set(cellKey(wrapX(Math.floor(x)), Math.floor(y)), size);
      }
    }
  }
  return { trees, crown, broken, open };
}

/** Is (x, y), in tiles, among this tree's leaves or on its own trunk? */
function within(get, tree, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return isLeaves(get(tx, ty)) || (tx === tree.tx && ty >= tree.top && ty <= tree.bottom);
}

/**
 * A limb as points [x, y, half width] in tiles, cut short where the leaves end
 * so that nothing hangs out in open sky.
 */
function limb(get, tree, from, bend, to, thick, thin, kink = 0) {
  const pts = [];
  const STEPS = 14;
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const u = 1 - t;
    const jog = kink * 0.55 * Math.sin(t * Math.PI * 2);
    const x = u * u * from[0] + 2 * u * t * bend[0] + t * t * to[0];
    const y = u * u * from[1] + 2 * u * t * bend[1] + t * t * to[1] + jog;
    const half = thin + (thick - thin) * Math.pow(u, 1.15);
    const edge = half + 0.06;
    if (i && !(within(get, tree, x, y) && within(get, tree, x - edge, y)
      && within(get, tree, x + edge, y) && within(get, tree, x, y - edge) && within(get, tree, x, y + edge))) break;
    pts.push([x, y, half]);
  }
  const n = pts.length;
  if (n < 4) return null;
  if (n <= STEPS) pts.forEach((p, i) => { p[2] = thin + (p[2] - thin) * (1 - (i / (n - 1)) ** 2 * 0.8); });
  return pts;
}

/** The branches of one tree, and the places leaves should hang over them. */
export function limbsOf(get, tree) {
  const { tx, wx, top, bottom, up, leaf } = tree;
  const habit = HABIT[leaf] || 'broad';
  const rnd = roller(treeHash(wx, bottom, leaf));
  const span = (a, b) => a + rnd() * (b - a);
  const cx = tx + 0.5;
  const flip = rnd() < 0.5 ? -1 : 1;
  const limbs = [];
  const tips = [];
  const add = (pts, tip = true) => {
    if (!pts) return null;
    limbs.push(pts);
    if (tip) tips.push(pts[pts.length - 1]);
    return pts;
  };
  /** A short side shoot from the middle of a limb. */
  const shoot = (pts, dx, dy) => {
    if (!pts || pts.length < 8) return;
    const [x, y, half] = pts[Math.floor(pts.length * 0.55)];
    add(limb(get, tree, [x, y], [x + dx * 0.4, y + dy * 0.3], [x + dx, y + dy], half * 0.7, 0.025), false);
  };
  const fork = (side, sy, ex, ey, thick, thin, kink = 0, lift = 0.25) => {
    const from = [cx + side * 0.08, top + sy];
    const to = [cx + side * ex, top + ey];
    const bend = [cx + side * ex * span(0.35, 0.55), top + sy + (ey - sy) * lift];
    return add(limb(get, tree, from, bend, to, thick, thin, kink));
  };

  if (habit === 'broad') {
    const a = fork(flip, span(0.35, 0.65), span(1.7, 2.4), span(-0.75, -0.2), 0.25, 0.04);
    shoot(a, flip * 0.3, -span(0.6, 0.9));
    const b = fork(-flip, span(-0.15, 0.2), span(1.3, 2), span(-1.6, -1), 0.23, 0.04, 0, 0.45);
    shoot(b, -flip * span(0.6, 0.9), -0.1);
    if (rnd() < 0.6) fork(flip, -span(0.45, 0.8), span(0.6, 1), -span(1.7, 2.2), 0.14, 0.03, 0, 0.6);
  } else if (habit === 'birch') {
    fork(flip, span(0.45, 0.75), span(0.95, 1.35), -span(0.6, 1), 0.14, 0.03, 0, 0.6);
    fork(-flip, span(0, 0.3), span(0.8, 1.2), -span(1.2, 1.7), 0.13, 0.03, 0, 0.65);
    fork(flip, -span(0.6, 0.9), span(0.45, 0.8), -span(1.9, 2.4), 0.09, 0.025, 0, 0.65);
  } else if (habit === 'cherry') {
    const a = fork(flip, span(0.3, 0.55), span(1.9, 2.5), span(-0.6, -0.1), 0.25, 0.035, 0.34);
    shoot(a, -flip * 0.1, -span(0.7, 1));
    const b = fork(-flip, span(-0.1, 0.15), span(1.4, 2), -span(0.9, 1.4), 0.22, 0.035, -0.38);
    shoot(b, -flip * span(0.6, 0.8), span(0, 0.3));
    if (rnd() < 0.5) fork(flip, -0.5, span(0.6, 1.1), -span(1.5, 1.9), 0.12, 0.03, 0.3, 0.6);
  } else if (habit === 'pine' || habit === 'spruce') {
    // Short tiers, shorter toward the point.
    const droop = habit === 'spruce' ? 0.32 : -0.22;
    let side = flip;
    for (let y = Math.min(tree.bottom - top, 2) + 0.35; y > -up + 0.8; y -= span(0.75, 0.95)) {
      const reach = Math.max(0.55, Math.min(1.7, 0.55 + (y + up) * 0.3)) * span(0.85, 1.15);
      for (const s of [side, -side]) {
        const sy = y + (s === side ? 0 : span(0.15, 0.35));
        add(limb(get, tree, [cx, top + sy], [cx + s * reach * 0.5, top + sy - 0.15],
          [cx + s * reach, top + sy + droop], 0.13, 0.025), false);
      }
      side = -side;
    }
  }

  // The trunk carries on, narrowing to a tip.
  let lead = null;
  if (up) {
    const high = habit === 'pine' || habit === 'spruce' ? up - 0.15
      : Math.min(up - 0.35, habit === 'birch' ? 2.5 : habit === 'palm' ? 1.05 : habit === 'cherry' ? 1.4 : 1.8);
    const sway = habit === 'cherry' ? flip * 0.28 : habit === 'birch' || habit === 'broad' ? flip * 0.1 : 0;
    const tip = habit === 'pine' || habit === 'spruce' ? 0.012 : habit === 'palm' ? 0.22 : 0.035;
    lead = { high, sway, tip };
  }

  // Now and then a twig with a few leaves low on the bare trunk.
  let twig = null;
  if ((habit === 'broad' || habit === 'birch' || habit === 'cherry') && bottom - top >= 2 && rnd() < 0.3) {
    const y = top + 1 + Math.floor(rnd() * (bottom - top - 1));
    const side = rnd() < 0.5 ? -1 : 1;
    if (!isLeaves(get(tx + side, y)) && get(tx + side, y) === BLOCK.AIR) {
      twig = { x: cx + side * (tree.half - 0.05), y: y + span(0.35, 0.65), side, rise: span(0.14, 0.28) };
    }
  }

  const fronds = [];
  if (habit === 'palm' && lead) {
    const head = [cx, top - lead.high];
    for (const [ex, ey, rise] of [[-3, 0.6, 1.5], [3, 0.6, 1.5], [-2.3, -0.7, 0.9], [2.3, -0.7, 0.9], [-0.8, -1.25, 0.3], [0.9, -1.2, 0.3]]) {
      const to = [cx + ex * span(0.9, 1.05), head[1] + ey + span(-0.15, 0.15)];
      const pts = limb(get, tree, head, [cx + ex * 0.45, head[1] - rise], to, 0.085, 0.015);
      if (pts) fronds.push(pts);
    }
  }

  return { limbs, lead, twig, fronds, tips, habit, seed: treeHash(wx, bottom) };
}

/** The wood a bark belongs to. */
const woodOfLog = (id) => Object.keys(LOG_OF).find(w => LOG_OF[w] === id) || 'oak';

function paintLimb(ctx, pts, px, py, unit, colors, style, seed) {
  const n = pts.length;
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const [x, y, half] = pts[i];
    const [ax, ay] = pts[Math.max(0, i - 1)];
    const [bx, by] = pts[Math.min(n - 1, i + 1)];
    let dx = px(bx) - px(ax);
    let dy = py(by) - py(ay);
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    // `left` is always the side the light falls on: up, or to the left.
    let ox = -dy;
    let oy = dx;
    if (ox + oy * 2 > 0) { ox = -ox; oy = -oy; }
    const r = half * unit;
    left.push([px(x) + ox * r, py(y) + oy * r]);
    right.push([px(x) - ox * r, py(y) - oy * r]);
  }
  const [tipX, tipY] = pts[n - 1];
  ctx.beginPath();
  for (const [x, y] of left) ctx.lineTo(x, y);
  ctx.quadraticCurveTo(px(tipX) + (px(tipX) - px(pts[n - 2][0])) * 0.8, py(tipY) + (py(tipY) - py(pts[n - 2][1])) * 0.8,
    right[n - 1][0], right[n - 1][1]);
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  ctx.fillStyle = colors[0];
  ctx.fill();
  // The same light and shade the trunk is painted with, as bands down each side.
  // No clip: on a tablet one for every branch is slow to paint.
  const band = (side, color, share) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const [x, y] of side) ctx.lineTo(x, y);
    for (let i = n - 1; i >= 0; i--) {
      const mx = (left[i][0] + right[i][0]) / 2;
      const my = (left[i][1] + right[i][1]) / 2;
      ctx.lineTo(side[i][0] + (mx - side[i][0]) * share, side[i][1] + (my - side[i][1]) * share);
    }
    ctx.fill();
  };
  band(right, 'rgba(36,18,24,0.42)', 0.8);
  band(left, 'rgba(255,214,160,0.2)', 0.6);
  band(right, 'rgba(36,18,24,0.3)', 0.3);
  const marks = style === 'birch' ? colors[3] : style === 'smooth' ? colors[3] : colors[1];
  ctx.strokeStyle = marks;
  ctx.lineCap = 'round';
  for (let i = 2 + (seed % 3); i < n - 2; i += 4) {
    const [x, y, half] = pts[i];
    ctx.lineWidth = Math.max(1, unit * 0.035);
    ctx.beginPath();
    ctx.moveTo(px(x), py(y));
    ctx.lineTo(px(x) + (left[i][0] - right[i][0]) * 0.35, py(y) + (left[i][1] - right[i][1]) * 0.35 + half * unit * 0.1);
    ctx.stroke();
  }
}

/** Add one pointed leaf from (x, y), in pixels, to the path. */
function blade(path, x, y, angle, long, wide) {
  const dx = Math.cos(angle) * long;
  const dy = Math.sin(angle) * long;
  path.moveTo(x, y);
  path.quadraticCurveTo(x + dx * 0.5 - dy * wide, y + dy * 0.5 + dx * wide, x + dx, y + dy);
  path.quadraticCurveTo(x + dx * 0.5 + dy * wide, y + dy * 0.5 - dx * wide, x, y);
}

/** A palm's leaf stalk, with leaflets hanging along it. */
function paintFrond(ctx, pts, px, py, unit, leaf) {
  const [back, body, , pale, mid, deep] = leafColors(leaf);
  const n = pts.length;
  const paths = new Map([mid, body, deep].map(color => [color, new Path2D()]));
  for (let i = 2; i < n; i++) {
    const [x, y] = pts[i];
    const [ax, ay] = pts[i - 1];
    const along = Math.atan2(py(y) - py(ay), px(x) - px(ax));
    const long = unit * (0.62 - 0.3 * (i / n));
    for (const s of [-1, 1]) blade(paths.get(s < 0 ? mid : i % 2 ? body : deep), px(x), py(y), along + s * 0.85, long, 0.14);
  }
  for (const [color, path] of paths) {
    ctx.fillStyle = color;
    ctx.fill(path);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [color, share] of [[back, 0.12], [pale, 0.05]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, unit * share);
    ctx.beginPath();
    for (const [x, y] of pts) ctx.lineTo(px(x), py(y));
    ctx.stroke();
  }
}

/** One bark column of a wood, at trunk-tile width, to fill shapes with. */
const columns = new WeakMap();

function barkColumn(patch, u, sw) {
  let by = columns.get(patch);
  if (!by) columns.set(patch, (by = new Map()));
  const at = u + ':' + sw;
  if (!by.has(at)) {
    const cv = makeCanvas(sw, patch.height);
    cv.getContext('2d').drawImage(patch, u, 0, sw, patch.height, 0, 0, sw, patch.height);
    by.set(at, cv);
  }
  return by.get(at);
}

/**
 * The trunk going on up, filled with the same bark as the trunk below so that
 * no join shows, narrowing to its tip.
 */
function paintLead(ctx, tree, lead, px, py, unit) {
  const patch = getPatch(tree.bark);
  if (!patch) return;
  const cell = patchCell(tree.wx, tree.top);
  const sw = tree.half < 0.5 ? 110 : 128;
  const column = barkColumn(patch, cell.u * 128 + (tree.half < 0.5 ? 9 : 0), sw);
  const base = py(tree.top);
  const end = py(tree.top - lead.high);
  const mid = px(tree.tx + 0.5);
  const left = [];
  const right = [];
  const STEPS = 12;
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS;
    const half = (lead.tip + (tree.half - lead.tip) * (lead.tip > 0.1 ? 1 - t * t : Math.pow(1 - t, 1.2))) * unit;
    const x = mid + lead.sway * unit * Math.sin(t * Math.PI * 0.9) * t;
    const y = base + (end - base) * t;
    left.push([x - half, y]);
    right.push([x + half, y]);
  }
  const bark = ctx.createPattern(column, 'repeat');
  if (!bark) return;
  const scale = unit / 128;
  bark.setTransform(new DOMMatrix([tree.half * 2 * unit / sw, 0, 0, scale, mid - tree.half * unit, base - cell.v * 128 * scale]));
  ctx.beginPath();
  for (const [x, y] of left) ctx.lineTo(x, y);
  for (let i = STEPS; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  ctx.fillStyle = bark;
  ctx.fill();
  // Narrowing cuts the bark's dark edge away, so shade the side again as it goes.
  const shade = ctx.createLinearGradient(0, base, 0, end);
  shade.addColorStop(0, 'rgba(36,18,24,0)');
  shade.addColorStop(0.5, 'rgba(36,18,24,0.45)');
  ctx.fillStyle = shade;
  ctx.beginPath();
  for (const [x, y] of right) ctx.lineTo(x, y);
  for (let i = STEPS; i >= 0; i--) ctx.lineTo(right[i][0] - (right[i][0] - left[i][0]) * 0.22, right[i][1]);
  ctx.fill();
}

function paintTwig(ctx, twig, px, py, unit, colors) {
  const x = px(twig.x);
  const y = py(twig.y);
  const ex = px(twig.x + twig.side * TWIG);
  const ey = py(twig.y - twig.rise);
  ctx.strokeStyle = colors[0];
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, unit * 0.07);
  ctx.beginPath();
  ctx.moveTo(x - twig.side * unit * 0.08, y + unit * 0.04);
  ctx.quadraticCurveTo(x + twig.side * unit * 0.2, y, ex, ey);
  ctx.stroke();
}

/**
 * Paint the wood of these trees. `px` and `py` turn tile places into pixels,
 * and `trunk(tree, ty)` paints one of its trunk tiles again, over the leaves
 * at the back and the roots of its branches.
 */
export function drawTreeWood(ctx, get, trees, px, py, trunk) {
  if (!trees.length) return;
  const unit = px(1) - px(0);
  ctx.save();
  for (const tree of trees) {
    const { limbs, seed, twig } = tree.shape;
    const bark = ART[woodOfLog(tree.bark)].bark;
    for (const pts of limbs) paintLimb(ctx, pts, px, py, unit, bark.colors, bark.style, seed);
    if (twig) paintTwig(ctx, twig, px, py, unit, bark.colors);
  }
  for (const tree of trees) {
    const { lead, fronds } = tree.shape;
    for (let y = tree.top; y <= tree.bottom; y++) {
      const near = [-1, 0, 1].some(dx => isLeaves(get(tree.tx + dx, y - 1)) || isLeaves(get(tree.tx + dx, y)));
      if (near) trunk(tree, y);
    }
    if (lead) paintLead(ctx, tree, lead, px, py, unit);
    for (const pts of fronds) paintFrond(ctx, pts, px, py, unit, tree.leaf);
  }
  ctx.restore();
}

/** Small clumps that hang in front of the wood: [tile x, tile y, size, leaf, roll]. */
export function hangingLeaves(get, trees) {
  const out = [];
  for (const tree of trees) {
    const { lead, tips, habit, seed, twig } = tree.shape;
    if (habit === 'palm') continue;
    if (twig) out.push([twig.x + twig.side * TWIG, twig.y - twig.rise, 0.55, tree.leaf, seed >>> 2]);
    const put = (x, y, size, roll) => {
      if (isLeaves(get(Math.floor(x), Math.floor(y)))) out.push([x, y, size, tree.leaf, roll]);
    };
    if (lead) {
      put(tree.tx + 0.5 + lead.sway * 0.3, tree.top - lead.high - 0.05, 0.8, seed);
    }
    tips.forEach(([x, y], i) => { if (i < 2) put(x, y, 0.62, seed >>> (i + 3)); });
  }
  return out;
}
