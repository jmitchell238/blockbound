/** Still and moving pictures of a look, on a small canvas of their own. */
import { drawHero } from '../render/hero/draw.js';
import { heroGear } from '../render/hero/gear.js';

export const makeModel = () => ({ x: 0, y: 0, vx: 0, vy: 0, w: 0.6, h: 1.55, facing: 1, onGround: true });

/** Match the backing store to the size on screen; null when it is not shown. */
function fit(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return null;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1) * (rect.width / w || 1);
  const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return { g, w, h };
}

/**
 * @param {'body'|'head'|'hair'} crop how much of them to show
 */
export function paintLook(canvas, look, crop = 'body', model = makeModel(), dt = 0) {
  const c = fit(canvas);
  if (!c) return;
  const { g, w, h } = c;
  const s = Math.min(w, h);
  let tall, x = w / 2, y;
  if (crop === 'body') {
    tall = Math.min(h / 1.2, w / 0.8);
    y = h / 2 + tall * 0.55;
  } else {
    tall = s * (crop === 'head' ? 1.85 : 1.35);
    x += tall * (crop === 'head' ? 0.01 : 0.035);
    // His head is this far above his feet.
    y = h * (crop === 'head' ? 0.54 : 0.44) + tall * 0.775;
  }
  drawHero(g, model, { x, y, h: tall, dt, gear: heroGear(look, null) });
}
