/** The BlockBound logo, cut out of the game's own dirt, grass and stone. */
import { BLOCK } from '../content/blocks.js';
import { getPatch } from './tiles.js';

/**
 * Letters as polygons in a box 10 wide and 11 tall. The first ring is the
 * outline, the rest are holes. Corners are cut differently on purpose: that is
 * what tells a D from an O and a B from an 8 in letters this heavy.
 */
const GLYPHS = {
  B: [[0, 0, 7.6, 0, 9.4, 1.8, 9.4, 4.2, 8.4, 5.4, 10, 6.8, 10, 9.2, 8.2, 11, 0, 11],
    [3.4, 2.6, 6, 2.6, 6, 4.2, 3.4, 4.2], [3.4, 6.7, 6.4, 6.7, 6.4, 8.4, 3.4, 8.4]],
  L: [[0, 0, 3.6, 0, 3.6, 7.8, 9, 7.8, 9, 11, 0, 11]],
  O: [[2.6, 0, 7.4, 0, 10, 2.6, 10, 8.4, 7.4, 11, 2.6, 11, 0, 8.4, 0, 2.6],
    [4, 3, 6, 3, 6.6, 3.6, 6.6, 7.4, 6, 8, 4, 8, 3.4, 7.4, 3.4, 3.6]],
  C: [[2.6, 0, 7.4, 0, 9.8, 2.4, 9.8, 4.2, 6.5, 4.2, 6.5, 3.5, 6, 3, 4, 3, 3.4, 3.6, 3.4, 7.4, 4, 8, 6, 8,
    6.5, 7.5, 6.5, 6.8, 9.8, 6.8, 9.8, 8.6, 7.4, 11, 2.6, 11, 0, 8.4, 0, 2.6]],
  K: [[0, 0, 3.4, 0, 3.4, 3.9, 6.1, 0, 10, 0, 6.4, 5.2, 10.2, 11, 6.2, 11, 3.4, 6.7, 3.4, 11, 0, 11]],
  U: [[0, 0, 3.4, 0, 3.4, 7.3, 4, 8, 6, 8, 6.6, 7.3, 6.6, 0, 10, 0, 10, 8.4, 7.4, 11, 2.6, 11, 0, 8.4]],
  N: [[0, 0, 3.4, 0, 6.8, 5.4, 6.8, 0, 10, 0, 10, 11, 6.7, 11, 3.2, 5.5, 3.2, 11, 0, 11]],
  D: [[0, 0, 6.6, 0, 10, 3.4, 10, 7.6, 6.6, 11, 0, 11], [3.4, 3, 5.4, 3, 6.6, 4.2, 6.6, 6.8, 5.4, 8, 3.4, 8]],
};
const LINES = ['BLOCK', 'BOUND'];
const STEP = 11.7;  // letter to letter
const LINE = 14.3;  // line to line
const PAD = 1.8;    // room for the outline and shadow
const DEPTH = 1.1;  // how thick the letters are

const COLS = STEP * 4 + 10 + PAD * 2;
const ROWS = LINE + 11 + DEPTH + PAD * 2;
/** Height for a given width. */
export const LOGO_ASPECT = ROWS / COLS;

function wordPath(word, line) {
  const p = new Path2D();
  [...word].forEach((ch, i) => {
    for (const ring of GLYPHS[ch]) {
      for (let k = 0; k < ring.length; k += 2) {
        const x = PAD + i * STEP + ring[k];
        const y = PAD + line * LINE + ring[k + 1];
        if (k) p.lineTo(x, y);
        else p.moveTo(x, y);
      }
      p.closePath();
    }
  });
  return p;
}

/** Draw the logo filling `w` pixels across, from the origin. */
export function drawLogo(ctx, w) {
  ctx.save();
  ctx.scale(w / COLS, w / COLS);
  ctx.lineJoin = 'round';
  LINES.forEach((word, line) => {
    const stone = line === 1;
    const path = wordPath(word, line);
    const top = PAD + line * LINE;

    // Thickness: the outline and side colour smeared downward.
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#20162a';
    ctx.save();
    ctx.shadowColor = 'rgba(12, 8, 24, 0.5)';
    ctx.shadowBlur = w / COLS * 1.6;
    ctx.translate(0, DEPTH);
    ctx.stroke(path);
    ctx.restore();
    ctx.stroke(path);
    ctx.fillStyle = stone ? '#525a70' : '#5a3420';
    for (let d = DEPTH; d > 0; d -= 0.1) {
      ctx.save();
      ctx.translate(0, d);
      ctx.fill(path, 'evenodd');
      ctx.restore();
    }

    ctx.save();
    ctx.clip(path, 'evenodd');
    ctx.fillStyle = stone ? '#b4bccd' : '#ab6c3e';
    ctx.fillRect(0, top - 1, COLS, 13);
    const patch = getPatch(stone ? BLOCK.STONE : BLOCK.DIRT);
    if (patch) {
      ctx.globalAlpha = stone ? 0.5 : 0.8;
      for (let x = 0; x < COLS; x += 20) ctx.drawImage(patch, x, top - 2, 20, 20);
      ctx.globalAlpha = 1;
    }
    // Lit from the upper left: the inside edge, light then dark.
    ctx.lineWidth = 0.9;
    ctx.strokeStyle = 'rgba(40, 18, 40, 0.3)';
    ctx.stroke(path);
    ctx.translate(0.3, 0.35);
    ctx.lineWidth = 0.55;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.stroke(path);
    ctx.translate(-0.3, -0.35);
    if (!stone) {
      // Turf along the top of the word, hanging over in uneven tufts.
      ctx.fillStyle = '#4f9f38';
      ctx.beginPath();
      ctx.moveTo(0, top - 1);
      ctx.lineTo(0, top + 1.6);
      for (let x = 0, n = 0; x < COLS; x += 1.3, n++) {
        ctx.quadraticCurveTo(x + 0.65, top + 2.7 + ((n * 7) % 5) * 0.34, x + 1.3, top + 1.6);
      }
      ctx.lineTo(COLS, top - 1);
      ctx.fill();
      ctx.fillStyle = '#93df58';
      ctx.fillRect(0, top - 1, COLS, 1.85);
    }
    ctx.restore();
  });
  ctx.restore();
}
