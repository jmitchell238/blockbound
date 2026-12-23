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
