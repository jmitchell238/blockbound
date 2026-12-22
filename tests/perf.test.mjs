/** Render speed-up: the change watcher behind the caches, and Auto graphics. */
import { makeRegionWatch, makeQualityGovernor } from '../js/render/perf.js';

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
ok(run(g, 30, 2.1, 2) === 1 && g.cap === 1.25, 'still slow, another step');
ok(run(g, 30, 20, 2) === 1 && g.cap === 1, 'never below 1');
ok(run(g, 16.7, 20, 2) === 0, 'a short good spell does not step back up');
ok(run(g, 16.7, 20, 2) === 1 && g.cap === 1.25, 'long headroom steps up once');
ok(run(g, 16.7, 120, 2) === 0, 'and only once');
g.reset();
run(g, 30, 2.1, 2);
ok(g.cap === 1 && run(g, 16.7, 120, 2) === 0, 'after falling again it stays down');

const low = makeQualityGovernor();
ok(run(low, 30, 30, 1) === 0, 'a 1x screen has nothing to lower');
const gap = makeQualityGovernor();
for (let i = 0; i < 20; i++) gap.frame(1000, 2);
ok(gap.cap === Infinity, 'long gaps (hidden tab) are ignored');

if (failed) { console.error('perf tests failed: ' + failed); process.exit(1); }
console.log('perf tests passed');
