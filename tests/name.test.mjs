/**
 * The game's name: what players see, what stays stored under the first name,
 * and the logo that spells it.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GAME_NAME, SAVE_KEY, LIBRARY_KEY, worldDataKey } from '../js/core/constants.js';
import { MARK } from '../js/save/backup.js';
import { GLYPHS, LINES, LOGO_ASPECT, drawLogo } from '../js/render/logo.js';
import { BOXES, useSheet } from '../js/entities/redpandaArt.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

// The game was first called BlockBound, and these still say so. NEVER CHANGE
// THEM: children's worlds are saved under these names, old saved copies of the
// game are found and cleared by their cache prefix, a home screen icon with
// another id or address is a different app, and a backup is known by its mark.
const STORED = {
  save: 'blockbound-save-v4',
  library: 'blockbound-library-v1',
  world: 'blockbound-w-',
  copies: 'blockbound-copies',
  buildTab: 'blockbound-build-tab',
};
const CACHE_PREFIX = 'blockbound-';   // releases up to 1.9.178 saved under it
const NEW_PREFIX = 'blockden-';       // and releases since under this
const BRIDGE_CACHE = 'blockbound-legacy-bridge-042';
const APP_ID = '/blockbound/';
const SCOPE = './';
const START = './?v=';
const BACKUP_MARK = 'world-backup-k7q2';
const ADDRESS = 'https://jmitchell238.github.io/blockbound/';
const CONSOLE_TAG = '[blockbound]';   // for grown-ups with a console, and the tests

console.log('\nStored names');
ok(GAME_NAME === 'BlockDen', 'the game is called BlockDen');
ok(SAVE_KEY === STORED.save && LIBRARY_KEY === STORED.library && worldDataKey('x') === STORED.world + 'x', 'save names');
ok(read('js/save/copies.js').includes(`const DB = '${STORED.copies}';`), 'the database of spare copies');
ok(read('js/ui/buildMenu.js').includes(`const TAB_KEY = '${STORED.buildTab}';`), 'the build tab');
const sw = read('sw-bb.js');
ok(new RegExp(`const CACHE = '${NEW_PREFIX}\\d+\\.\\d+\\.\\d+';`).test(sw) && sw.includes(`const PREFIX = '${NEW_PREFIX}';`)
  && sw.includes(`const FIRST_PREFIX = '${CACHE_PREFIX}';`), 'the saved copy of a release, and of older ones');
ok(read('sw.js').includes(`'${BRIDGE_CACHE}'`) && [read('sw.js'), read('update.html')].every(s => [CACHE_PREFIX, NEW_PREFIX].every(p => s.includes(`indexOf('${p}') === 0`))), 'old copies are cleared by both prefixes');
ok(read('index.html').includes('sw-bb.js'), 'the worker keeps its file name');
const man = JSON.parse(read('manifest.webmanifest'));
ok(man.id === APP_ID && man.scope === SCOPE && man.start_url.startsWith(START), 'the installed app is the same app');
ok(MARK === BACKUP_MARK, 'the backup file mark');
ok(['README.md', 'LICENSE'].every(f => read(f).includes(ADDRESS)), 'the official address');

console.log('\nWhat players see');
ok(man.name === GAME_NAME && man.short_name === GAME_NAME, 'installed name');
const html = read('index.html');
ok(html.includes(`<title>${GAME_NAME}</title>`) && html.includes(`name="apple-mobile-web-app-title" content="${GAME_NAME}"`)
  && html.includes(`aria-label="${GAME_NAME}"`), 'page title, icon label and logo label');
// Every file a player is sent, with only the names above taken out: comments
// and markup too, so that nothing has to guess which words reach the screen.
const shipped = [...new Set([...sw.matchAll(/'\.\/([^']+\.(?:js|mjs|html|css|webmanifest|json))'/g)].map(m => m[1])
  .concat('index.html', 'update.html', 'manifest.webmanifest', 'sw.js', 'sw-bb.js'))];
const kept = [...Object.values(STORED), BRIDGE_CACHE, APP_ID, CONSOLE_TAG, `'${CACHE_PREFIX}'`];
const old = /block(?:\s|-|&nbsp;|<[^>]*>)*bound/i;
const found = shipped.filter((f) => {
  let text = read(f);
  for (const k of kept) text = text.split(k).join('');
  return old.test(text);
});
ok(shipped.length > 50 && !found.length, `the first name is shown nowhere (${shipped.length} files${found.length ? ': ' + found : ''})`);

console.log('\nThe logo');
ok(LINES.join('') === GAME_NAME.toUpperCase(), 'it spells the name');
ok([...GAME_NAME.toUpperCase()].every(ch => GLYPHS[ch]?.length), 'every letter it needs is drawn');

/** Just enough of a canvas to know where on it things land. */
function recorder() {
  let m = [1, 1, 0, 0];   // scale x, scale y, move x, move y
  const stack = [];
  const points = [];
  let images = 0;
  const at = (x, y) => points.push([x * m[0] + m[2], y * m[1] + m[3]]);
  const corners = (x, y, w, h) => { at(x, y); at(x + w, y + h); };
  const ctx = {
    save: () => stack.push([...m]),
    restore: () => { m = stack.pop(); },
    scale: (x, y) => { m = [m[0] * x, m[1] * y, m[2], m[3]]; },
    translate: (x, y) => { m = [m[0], m[1], m[2] + x * m[0], m[3] + y * m[1]]; },
    stroke: (p) => p?.points.forEach(q => at(...q)),
    fill: (p) => p?.points.forEach(q => at(...q)),
    clip() {}, beginPath() {}, closePath() {}, quadraticCurveTo() {}, fillRect() {},
    moveTo: at, lineTo: at, rect: corners,
    drawImage: (img, sx, sy, sw, sh, x, y, w, h) => { if (h !== undefined) { images++; corners(x, y, w, h); } },
    createRadialGradient: () => ({ addColorStop() {} }),
  };
  return { ctx, points, images: () => images };
}
globalThis.Path2D = class {
  points = [];
  moveTo(x, y) { this.points.push([x, y]); }
  lineTo(x, y) { this.points.push([x, y]); }
  closePath() {}
};
const warn = console.warn;
console.warn = () => {};   // there is no canvas here to paint the dirt on
useSheet({ complete: true, naturalWidth: 1024 });
ok(!!BOXES.nap, 'the sleeping panda is on the sheet');
for (const w of [120, 232, 300, 600, 1200]) {
  const r = recorder();
  drawLogo(r.ctx, w);
  const h = w * LOGO_ASPECT;
  const out = r.points.filter(([x, y]) => x < 0 || x > w || y < 0 || y > h);
  ok(r.points.length > 100 && !out.length && r.images() === 1, `at ${w} wide all of it is inside its box`);
}
console.warn = warn;

console.log(failed ? `\n${failed} name checks failed` : '\nAll name tests passed');
process.exit(failed ? 1 : 0);
