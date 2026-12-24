/** Half blocks, slopes and arches, painted from the full block's own material. */
import { BLOCK_META, SHAPE_MATS } from '../content/blocks.js';
import { getPatch, patchCell, mipFor } from './tiles.js';
import { drawEastShape } from './eastArt.js';

/** Fill the current path with the material, lined up with its neighbours. */
function fillMaterial(g, mat, x, y, w, h, wx, ty) {
  g.save();
  g.clip();
  const patch = typeof document === 'undefined' ? null : getPatch(mat.from);
  if (patch) {
    const cell = patchCell(wx, ty);
    const m = mipFor(patch, w);
    g.drawImage(m.img, cell.u * m.size, cell.v * m.size, m.size, m.size, x, y, w, h);
  } else {
    g.fillStyle = mat.color;
    g.fillRect(x, y, w, h);
  }
  g.restore();
}

/** One curved corner under a ceiling; `dir` 1 hangs from the left, -1 the right. */
function corner(g, mat, box, side, width, dir) {
  const [x, y, w, h, wx, ty] = box;
  const far = side + dir * width;
  g.beginPath();
  g.moveTo(side, y);
  g.lineTo(far, y);
  g.quadraticCurveTo(side, y, side, y + h);
  g.closePath();
  fillMaterial(g, mat, x, y, w, h, wx, ty);
  g.strokeStyle = 'rgba(30,18,24,0.45)';
  g.lineWidth = Math.max(1, h * 0.05);
  g.beginPath();
  g.moveTo(far, y);
  g.quadraticCurveTo(side, y, side, y + h);
  g.stroke();
}

/**
 * Two treads, the high one on the side it rises to. Each has a pale nose and a
 * shadow under it, and the riser between is darker, so it never reads as a
 * slope or a half block.
 */
function drawSteps(g, mat, up, x, y, w, h, wx, ty) {
  const mid = x + w / 2;
  const half = y + h / 2;
  const b = y + h;
  g.save();
  // Drawn rising to the right; the other way is its mirror.
  const at = (px) => (up ? px : 2 * x + w - px);
  g.beginPath();
  for (const [i, [px, py]] of [[x, half], [mid, half], [mid, y], [x + w, y], [x + w, b], [x, b]].entries()) {
    if (i) g.lineTo(at(px), py);
    else g.moveTo(at(px), py);
  }
  g.closePath();
  fillMaterial(g, mat, x, y, w, h, wx, ty);
  const band = (from, to, top, tall, color) => {
    g.fillStyle = color;
    g.fillRect(Math.min(at(from), at(to)), top, Math.abs(to - from), tall);
  };
  for (const [from, to, top] of [[x, mid, half], [mid, x + w, y]]) {
    band(from, to, top, h * 0.11, mat.top);
    band(from, to, top, h * 0.035, 'rgba(255,255,255,0.55)');
    band(from, to, top + h * 0.11, h * 0.11, 'rgba(30,14,20,0.42)');
    // The joint under each tread.
    band(from, to, top + h * 0.45, Math.max(1, h * 0.035), 'rgba(30,14,20,0.28)');
  }
  // The riser faces out, in shade.
  band(mid, mid + w * 0.07, y + h * 0.11, h * 0.39, 'rgba(30,14,20,0.38)');
  band(mid, mid + Math.max(1, w * 0.025), y, h * 0.5, 'rgba(30,14,20,0.6)');
  g.restore();
}

/**
 * Paint shape `id` in the tile box. `held(dx)` says whether the tile to that
 * side holds an arch up.
 */
export function drawShape(g, id, x, y, w, h, wx = 0, ty = 0, held = null) {
  const meta = BLOCK_META[id];
  if (meta.roof || meta.bridge) return drawEastShape(g, meta, x, y, w, h, held);
  const mat = meta.material || SHAPE_MATS[meta.mat];
  if (meta.shape === 'arch') {
    const box = [x, y, w, h, wx, ty];
    const left = held ? held(-1) : true;
    const right = held ? held(1) : true;
    if (left && !right) corner(g, mat, box, x, w, 1);
    else if (right && !left) corner(g, mat, box, x + w, w, -1);
    else {
      corner(g, mat, box, x, w / 2, 1);
      corner(g, mat, box, x + w, w / 2, -1);
    }
    return;
  }
  if (meta.steps) return drawSteps(g, mat, meta.shape === 'up', x, y, w, h, wx, ty);
  const b = y + h;
  const top = meta.shape === 'half' ? [[x, y + h / 2], [x + w, y + h / 2]]
    : meta.shape === 'up' ? [[x, b], [x + w, y]] : [[x, y], [x + w, b]];
  g.beginPath();
  g.moveTo(...top[0]);
  g.lineTo(...top[1]);
  g.lineTo(x + w, b);
  g.lineTo(x, b);
  g.closePath();
  fillMaterial(g, mat, x, y, w, h, wx, ty);
  // A lit top edge, so the surface he walks on reads clearly.
  g.strokeStyle = mat.top;
  g.lineWidth = Math.max(1, h * 0.09);
  g.beginPath();
  g.moveTo(...top[0]);
  g.lineTo(...top[1]);
  g.stroke();
}
