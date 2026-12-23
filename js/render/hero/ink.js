/** The pen the hero's parts are drawn with. */
import { HEAD_R } from './pose.js';

export const R = HEAD_R;
export const OUT = '#3a2418';
export const LINE = 0.0175;         // outline: heavy enough to read at 48 px
export const TAU = Math.PI * 2;

/** Outline, then fill over it so only the outer half of the line shows. */
export function paint(ctx, path, base, line = LINE) {
  if (line) {
    ctx.strokeStyle = OUT;
    ctx.lineWidth = line * 2;
    ctx.stroke(path);
  }
  ctx.fillStyle = base;
  ctx.fill(path);
}

export function ell(path, x, y, rx, ry, a = 0) {
  path.moveTo(x + Math.cos(a) * rx, y + Math.sin(a) * rx);
  path.ellipse(x, y, rx, ry, a, 0, TAU);
}

/** A closed path given in head units. */
export function headShape(build) {
  const p = new Path2D();
  build(
    (x, y) => p.moveTo(x * R, y * R),
    (a, b, x, y) => p.quadraticCurveTo(a * R, b * R, x * R, y * R),
    (a, b, c, d, x, y) => p.bezierCurveTo(a * R, b * R, c * R, d * R, x * R, y * R),
  );
  p.closePath();
  return p;
}

export function headLine(ctx, color, width, build) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  build((x, y) => ctx.moveTo(x * R, y * R), (a, b, x, y) => ctx.quadraticCurveTo(a * R, b * R, x * R, y * R));
  ctx.stroke();
}
