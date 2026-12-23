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

/** How close to look: [height per canvas side, shift right, where the feet go]. */
const CROPS = {
  hair: [1.35, 0.035, 0.44, 0.775],
  // The head with room for ears and hats, down past the neck: what most tiles
  // show.
  bust: [1.38, 0.03, 0.53, 0.775],
  // The same size, looking a little lower for what goes round the neck.
  neck: [1.38, 0.03, 0.47, 0.73],
  // Far enough out for wings, packs and capes.
  back: [1.0, 0.06, 0.52, 0.54],
  head: [1.85, 0.01, 0.54, 0.775],
  torso: [1.75, 0, 0.5, 0.5],
  legs: [1.75, -0.01, 0.5, 0.27],
  feet: [3.1, -0.02, 0.56, 0.07],
};

/** @param {string} [crop] 'body', or one of CROPS */
export function paintLook(canvas, look, crop = 'body', model = makeModel(), dt = 0) {
  const c = fit(canvas);
  if (!c) return;
  const { g, w, h } = c;
  let tall, x = w / 2, y;
  if (!CROPS[crop]) {
    tall = Math.min(h / 1.2, w / 0.8);
    y = h / 2 + tall * 0.55;
  } else {
    const [k, dx, mid, up] = CROPS[crop];
    tall = Math.min(w, h) * k;
    x += tall * dx;
    // The part wanted is this far above his feet.
    y = h * mid + tall * up;
  }
  drawHero(g, model, { x, y, h: tall, dt, gear: heroGear(look, null) });
}
