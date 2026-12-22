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

if (failed) { console.error('perf tests failed: ' + failed); process.exit(1); }
console.log('perf tests passed');
