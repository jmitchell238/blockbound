/** Pure parts of the painted renderer: resolution maths, tile sampling, neighbours. */
import { computeBacking, MAX_PIXELS } from '../js/render/scale.js';
import { patchCell, neighbourMask, seededRng, mod, N, E, S, WEST, PATCH } from '../js/render/tiles.js';
import { WORLD_SIZE_PRESETS } from '../js/core/worldSize.js';
import { skyColors } from '../js/render/index.js';

let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
console.log('Graphics tests\n');

// The bug behind "it looks grainy": a 400px-tall canvas stretched over a monitor.
for (const [w, h, d] of [[1920, 1080, 1], [1180, 820, 2], [390, 844, 3], [1366, 768, 1.25]]) {
  const b = computeBacking(w, h, d);
  const want = Math.min(d, 2);
  ok(Math.abs(b.width - w * want) <= 1 && Math.abs(b.height - h * want) <= 1 || b.width * b.height > MAX_PIXELS * 0.99,
    `${w}x${h} at dpr ${d} draws one pixel per screen pixel (${b.width}x${b.height})`);
}
const big = computeBacking(3840, 2160, 2);
ok(big.width * big.height <= MAX_PIXELS, 'a 4K retina screen stays under the pixel cap');
ok(Math.abs(big.width / big.height - 16 / 9) < 0.01, 'the cap keeps the aspect ratio');
for (const bad of [0, NaN, undefined, -1]) ok(computeBacking(800, 600, bad).width === 800, `dpr ${bad} falls back to 1`);

// Patches repeat every PATCH tiles, so world widths must divide evenly or the
// ground shows a cut line where the world wraps.
const widths = Object.values(WORLD_SIZE_PRESETS).map((p) => p.w ?? p.width ?? p);
ok(widths.length > 0 && widths.every((w) => Number.isInteger(w) && w % PATCH === 0), `ground art is seamless across the wrap (${widths.join(', ')})`);
for (const w of widths) {
  const a = patchCell(-1, 5);
  const b = patchCell(w - 1, 5);
  ok(a.u === b.u && a.v === b.v, `tile -1 and tile ${w - 1} sample the same art`);
}
ok(mod(-1, 4) === 3, 'mod is never negative');

// Neighbour masks mark the EXPOSED sides.
const solid = new Set(['0,0', '1,0', '0,1']);
const get = (x, y) => (solid.has(x + ',' + y) ? 1 : 0);
ok(neighbourMask(get, 0, 0, (id) => id === 1) === (N | WEST), 'a corner tile is exposed up and left only');
ok(neighbourMask(get, 1, 0, (id) => id === 1) === (N | E | S), 'an end tile is exposed on three sides');
ok(neighbourMask(() => 1, 0, 0, (id) => id === 1) === 0, 'buried tiles have no exposed side');

const r1 = seededRng(7);
const r2 = seededRng(7);
ok([1, 2, 3, 4].every(() => r1() === r2()), 'art is painted the same way every load');

for (let t = 0; t < 1; t += 0.05) {
  const s = skyColors(t, 0);
  ok([s.top, s.mid, s.bot].every((c) => /^#[0-9a-f]{6}$/i.test(c)), `sky colours are valid at ${t.toFixed(2)}`);
}

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log('\nAll graphics tests passed');
