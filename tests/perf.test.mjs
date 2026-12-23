/** Render speed-up: the change watcher behind the caches, and Auto graphics. */
import { cropFor, makeRegionWatch, makeQualityGovernor, scrollRegions, warmCells } from '../js/render/perf.js';
import { stripBand } from '../js/render/sky.js';

let failed = 0;
function ok(cond, msg) {
  if (cond) console.log('  ok', msg);
  else { failed++; console.error('  FAIL', msg); }
}

// ── Watcher ──
const W = 64;
const data = new Uint8Array(W * 32);
const changed = makeRegionWatch();
const look = (x0 = -5) => changed(data, W, x0, 0, 20, 40);
ok(look(), 'first look counts as a change');
ok(!look(), 'nothing changed');
data[W * 3 + 2] = 7;
ok(look(), 'a tile inside the region is noticed');
data[W * 3 + 62] = 7;
ok(look(), 'a tile across the wrap seam is noticed');
data[W * 3 + 40] = 7;
ok(!look(), 'a tile outside the region is ignored');
ok(look(-4), 'moving the region counts as a change');
ok(changed(new Uint8Array(W * 32), W, -4, 0, 20, 40), 'another world with the same view counts as a change');

// ── Painting only what changed ──
const flow = (a, b) => a < 2 && b < 2; // 0 air, 1 water
const soft = makeRegionWatch(flow);
const cells = new Uint8Array(W * 32);
const see = () => soft(cells, W, -5, 0, 20, 40);
see();
ok(!soft.soft, 'a first look is not a small change');
cells[W * 3 + 2] = 1;
cells[W * 6 + 9] = 1;
ok(see() && soft.soft && soft.box.join() === '7,3,14,6', 'water is a small change, with a box round it');
cells[W * 3 + 2] = 0;
cells[W * 4 + 4] = 7;
ok(see() && !soft.soft, 'water and a block together is not');
ok(!see() && !soft.soft, 'the answer is not kept');

// Every cell the old cache did not hold, and the old rim beside it, is painted.
let missed = 0;
for (const dx of [-3, -1, 0, 2, 5]) {
  for (const dy of [-4, 0, 1, 3]) {
    const from = { ox: 10, oy: 20 };
    const to = { ox: 10 + dx, oy: 20 + dy };
    const regions = scrollRegions(from, to, 24, 18);
    for (let x = to.ox; x < to.ox + 24; x++) {
      for (let y = to.oy; y < to.oy + 18; y++) {
        const fresh = x < from.ox || x >= from.ox + 24 || y < from.oy || y >= from.oy + 18;
        if (fresh && !regions.some(([a, b, c, d]) => x >= a && x < c && y >= b && y < d)) missed++;
      }
    }
  }
}
ok(missed === 0, 'a moved cache repaints every newly uncovered tile');
ok(!scrollRegions({ ox: 1, oy: 1 }, { ox: 1, oy: 1 }, 24, 18).length, 'a cache that did not move repaints nothing');

// ── Keeping the ground cache from being sized again ──
let had = null;
let sized = 0;
let cut = true;
for (const needed of [640, 672, 608, 640, 704, 672, 640]) {
  const next = cropFor(needed, had, 32);
  if (next > needed) cut = false;
  if (next !== had) sized++;
  had = next;
}
ok(cut, 'the sky cut off never reaches into the ground');
ok(sized === 1, 'hills that rise and fall a little keep the same canvas');
ok(cropFor(2000, had, 32) > had && cropFor(0, had, 32) === 0, 'a big rise or fall sizes it again');

// ── Making ground pictures ahead ──
const warm = warmCells(10, 20, 6, 4, 2, 3, 0);
ok(warm.length === 10 * 8 - 6 * 4, 'every cell of the rings round the cache, and none inside');
ok(warm[warm.length - 1][0] >= 16, 'the side he is heading for is made first');
ok(warmCells(10, 20, 6, 4, 2, -3, 0).pop()[0] < 10, 'whichever side that is');

const band = stripBand('hill', 0, 8000, 30, 832, 0, 36, 300);
ok(band[0] >= 0 && band[1] <= 300 && band[1] > band[0], 'a scenery strip keeps inside its full height');

// ── Auto graphics ──
const run = (g, ms, seconds, dpr) => {
  let n = 0;
  for (let t = 0; t < seconds * 1000; t += ms) if (g.frame(ms, Math.min(dpr, g.cap))) n++;
  return n;
};
const g = makeQualityGovernor();
ok(run(g, 16.7, 60, 2) === 0 && g.cap === Infinity, 'a fast device is left alone');
g.reset();
ok(run(g, 30, 2.1, 2) === 1 && g.cap === 1.5, 'slow frames drop one step');
ok(run(g, 26, 2.1, 2) === 1 && g.cap === 1.25, 'quicker but still slow, another step');
ok(run(g, 24.5, 20, 2) === 1 && g.cap === 1.5, 'a step that did not help is undone');
ok(run(g, 40, 60, 2) === 0, 'and then left alone');
const up = makeQualityGovernor();
run(up, 40, 2.1, 2);
run(up, 33, 2.1, 2);
run(up, 27, 2.1, 2);
ok(up.cap === 1 && run(up, 20, 10, 2) === 0, 'steps that help go down to 1 and no lower');
ok(run(up, 16.7, 20, 2) === 0, 'a short good spell does not step back up');
ok(run(up, 16.7, 20, 2) === 1 && up.cap === 1.25, 'long headroom steps up once');
ok(run(up, 16.7, 120, 2) === 0, 'and only once');
const capped = makeQualityGovernor();
run(capped, 33.3, 30, 2);
ok(capped.cap === Infinity, 'a screen held to 30 frames a second keeps its sharpness');

const low = makeQualityGovernor();
ok(run(low, 30, 30, 1) === 0, 'a 1x screen has nothing to lower');
const gap = makeQualityGovernor();
for (let i = 0; i < 20; i++) gap.frame(1000, 2);
ok(gap.cap === Infinity, 'long gaps (hidden tab) are ignored');

// ── Animal pictures ──
let made = 0;
let scaleX = 1.5;
const fake = () => new Proxy({ getTransform: () => ({ a: scaleX, b: 0, c: 0, d: Math.abs(scaleX) }) },
  { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });
globalThis.OffscreenCanvas = class { constructor(w, h) { made++; this.width = w; this.height = h; } getContext() { return fake(); } };
const A = await import('../js/entities/animalDraw.js');
const beast = (o) => ({ w: 0.9, h: 0.9, anim: 0, facing: 1, tame: true, state: 'idle', ...o });
const all = () => {
  for (const d of [A.drawSheep, A.drawChicken, A.drawCow, A.drawDonkey]) d(fake(), beast(), 40);
};
const realNow = performance.now.bind(performance);
performance.now = () => 1000000;
const herd = beast();
A.drawCow(fake(), herd, 40);
const first = made;
A.drawCow(fake(), herd, 40);
ok(first > 0 && made === first, 'a second look at an animal paints nothing again');
scaleX = -1.5;
A.drawCow(fake(), herd, 40);
ok(made > first, 'facing the other way has its own pictures');
let before = made;
A.drawSheep(fake(), herd, 40);
const woolly = made - before;
before = made;
A.drawSheep(fake(), Object.assign(herd, { shorn: true }), 40);
ok(woolly > 0 && made > before, 'a shorn sheep is not shown from the woolly picture');
for (let z = 1; z < 8; z += 0.3) { scaleX = z; all(); }
ok(A.chunkCacheSize() <= A.MAX_CHUNKS, `picture store stays bounded (${A.chunkCacheSize()})`);
performance.now = realNow;
delete globalThis.OffscreenCanvas;

// ── World making ──
const { valueNoise2D, noiseField2D } = await import('../js/core/rng.js');
let same = true;
for (const [seed, scale] of [[57, 6], [4294967295 + 200, 10], [-5 + 300, 5]]) {
  const field = noiseField2D(seed, scale, 301, 128);
  for (let x = 0; x < 301; x++) {
    for (let y = 0; y < 128; y++) if (field(x, y) !== valueNoise2D(x, y, seed, scale)) same = false;
  }
}
ok(same, 'the cached noise gives exactly the plain noise');

const World = await import('../js/world/index.js');
const { applyWorldSize } = await import('../js/core/worldSize.js');
applyWorldSize(1024);
const land = World.generateWorld(11);
World.recomputeSkyLight(land);
const rows = land.light.slice();
land.light.fill(0);
for (let x = 0; x < land.w; x++) World.fillSkyColumn(land, x);
ok(rows.every((v, i) => v === land.light[i]), 'sky light for the whole map is the sky light of every column');

applyWorldSize(4096);
let frames = 0;
globalThis.requestAnimationFrame = (f) => { frames++; setImmediate(f); };
const shown = [];
await World.generateWorldAsync(11, (p) => shown.push(p));
delete globalThis.requestAnimationFrame;
ok(frames > 2 && shown.length > 2, `a big world lets the screen paint while it is made (${frames} times)`);
ok(shown[shown.length - 1] === 1 && shown.every((p, i) => !i || p >= shown[i - 1]), 'and the progress bar only moves forward, to full');

if (failed) { console.error('perf tests failed: ' + failed); process.exit(1); }
console.log('perf tests passed');
