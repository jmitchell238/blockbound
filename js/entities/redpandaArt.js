/**
 * The painted red panda sheet (art/redpanda.webp, packed by
 * docs/art-src/redpanda) and smooth pre-shrunk copies of its pictures.
 */
export const SHEET = [1024, 1539];
/** name -> [x, y, w, h] on the sheet. Everything faces +x. */
export const BOXES = {
  rear: [2, 2, 248, 316], rearShut: [254, 2, 248, 316], rearHappy: [506, 2, 248, 316],
  tail: [2, 322, 286, 304], hindleg: [292, 322, 180, 272], headShut: [476, 322, 301, 270],
  head: [2, 630, 301, 269], headOpen: [307, 630, 301, 269], foreleg: [612, 630, 150, 269],
  rise: [766, 630, 253, 248], forelegBent: [2, 903, 174, 229], sitShut: [180, 903, 170, 222],
  sit: [354, 903, 172, 221], petted: [530, 903, 158, 221], munch: [692, 903, 192, 219],
  munchShut: [2, 1136, 187, 219], body: [193, 1136, 310, 217], back: [507, 1136, 216, 216],
  leap: [727, 1136, 247, 179], nap: [2, 1359, 230, 178], tailLevel: [236, 1359, 311, 160],
};

let art = null;

function sheet() {
  if (!art && typeof Image !== 'undefined') {
    art = new Image();
    art.src = 'art/redpanda.webp';
  }
  return art && art.complete && art.naturalWidth ? art : null;
}

export const pandaArtReady = () => !!sheet();
/** Run `then` once the sheet arrives, for a picture drawn only once. The last asker wins. */
export function afterPandaArt(then) {
  if (!sheet() && art) art.onload = then;
}
/** For tests and tools: stand something else in for the sheet. */
export function useSheet(img) { art = img; COPIES.clear(); }

const COPIES = new Map();
export const MAX_COPIES = 96;
export const copyCount = () => COPIES.size;
// 'far' is the legs on the other side; 'hurt' is the white flash.
const TINT = { far: 'rgba(24,8,6,0.34)', hurt: '#ffffff', softhurt: '#ffffff' };
// 'soft' (and its flash) is a near leg, its top melting into the body: gone at the first share
// of its height, whole at the second.
const SOFT = { foreleg: [0.04, 0.4], forelegBent: [0.04, 0.4], hindleg: [0.06, 0.48] };

function surface(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function smoothInto(c, src, sx, sy, sw, sh) {
  const g = c && c.getContext('2d');
  if (!g) return null;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

/** Halved step by step, so fine fur and outlines do not break up. */
function shrink(img, [x, y, w, h], W, H, tint, soft) {
  let c = smoothInto(surface(w, h), img, x, y, w, h);
  while (c && c.width / 2 >= W) {
    c = smoothInto(surface(Math.ceil(c.width / 2), Math.ceil(c.height / 2)), c, 0, 0, c.width, c.height);
  }
  if (c && c.width !== W) c = smoothInto(surface(W, H), c, 0, 0, c.width, c.height);
  if (c && tint) {
    const g = c.getContext('2d');
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = tint;
    g.fillRect(0, 0, c.width, c.height);
  }
  if (c && soft) {
    const g = c.getContext('2d');
    const fade = g.createLinearGradient(0, soft[0] * c.height, 0, soft[1] * c.height);
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      fade.addColorStop(t, `rgba(0,0,0,${t * t * (3 - 2 * t)})`);
    }
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = fade;
    g.fillRect(0, 0, c.width, c.height);
  }
  return c;
}

/** Sizes go up in steps of about an eighth, so a zoom never fills the store. */
export function copyScale(res) {
  return res > 0 ? Math.min(1, 2 ** (Math.ceil(Math.log2(res) * 6 - 1e-6) / 6)) : 1;
}

function copy(img, name, res, variant) {
  const q = copyScale(res);
  const key = name + variant + q;
  let c = COPIES.get(key);
  if (c) {
    COPIES.delete(key);              // re-insert: the map's order is the age
  } else {
    const box = BOXES[name];
    c = shrink(img, box, Math.max(1, Math.round(box[2] * q)), Math.max(1, Math.round(box[3] * q)), TINT[variant], variant.startsWith('soft') && SOFT[name]);
    if (!c) return null;
    if (COPIES.size >= MAX_COPIES) COPIES.delete(COPIES.keys().next().value);
  }
  COPIES.set(key, c);
  return c;
}

/**
 * A picture with its top left at (x, y), one unit to a sheet pixel. `res` is
 * how many screen pixels one sheet pixel covers; `from`..`to` picks a band of rows.
 */
export function blit(ctx, name, x, y, res, variant = '', from = 0, to = 0) {
  const img = sheet();
  if (!img) return;
  const [bx, by, w, h] = BOXES[name];
  const end = to || h;
  const c = copy(img, name, res, variant);
  if (c) {
    const k = c.height / h;
    ctx.drawImage(c, 0, from * k, c.width, (end - from) * k, x, y + from, w, end - from);
  } else if (!variant.endsWith('hurt')) {
    ctx.drawImage(img, bx, by + from, w, end - from, x, y + from, w, end - from);
  }
}
