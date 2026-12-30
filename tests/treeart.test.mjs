// How a tree is drawn: joined to its leaves, branched inside them, and nothing else changed by it.
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

/** The scenes, built the same way in Node and in the page. */
async function setup(load) {
  const W = await load('js/world/index.js');
  const S = await load('js/core/worldSize.js');
  const F = await load('js/world/flora.js');
  const T = await load('js/world/trees.js');
  const L = await load('js/render/treeLimbs.js');
  const B = await load('js/content/blocks.js');
  const { BLOCK, isLeaves } = B;
  S.applyWorldSize(1024);
  const G = 80;
  const flat = () => {
    const world = W.makeWorld(1);
    world.surface.fill(G - 1);
    for (let x = 0; x < 1024; x++) W.setTile(world, x, G, BLOCK.GRASS);
    return world;
  };
  /** As flora.plant makes it: leaves only into air. */
  const tree = (world, x, kind, high) => {
    const t = F.TREES[kind];
    for (let y = G - 1; y >= G - high; y--) W.setTile(world, x, y, t.log || BLOCK.WOOD);
    for (const [dx, dy] of F.canopy(kind)) {
      const y = G - 1 - high + dy;
      if (W.getTile(world, x + dx, y) === BLOCK.AIR) W.setTile(world, x + dx, y, t.leaf);
    }
  };
  const getOf = (world) => (x, y) => W.getTile(world, W.wrapX(x), y);
  const find = (world, x) => L.findTrees(world, getOf(world), x - 6, G - 14, 13, 16);
  return { W, F, T, L, BLOCK, isLeaves, G, flat, tree, getOf, find };
}

// ── The shapes, in Node ──
globalThis.window = globalThis;
console.warn = () => {};
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
const k = await setup(load);
const KINDS = Object.keys(k.F.TREES);

console.log('\nBranches');
{
  const few = [];
  const out = [];
  let checked = 0;
  for (const kind of KINDS) {
    const [lo, hi] = k.F.TREES[kind].trunk;
    for (let high = lo; high <= hi; high++) {
      for (const x of [20, 71, 312, 640, 0, 1023]) {
        for (const dug of [false, true]) {
          const world = k.flat();
          k.tree(world, x, kind, high);
          if (dug) {
            // Every third leaf dug away.
            let n = 0;
            for (let y = k.G - 14; y < k.G; y++) {
              for (let dx = -4; dx <= 4; dx++) if (k.isLeaves(k.W.getTile(world, x + dx, y)) && n++ % 3 === 0) k.W.setTile(world, x + dx, y, k.BLOCK.AIR);
            }
          }
          const found = k.find(world, x).trees.filter(t => k.W.wrapX(t.tx) === x);
          if (dug) { if (!found.length) continue; }
          else if (found.length !== 1) { few.push(`${kind} ${high} at ${x}: ${found.length} trees`); continue; }
          const t = found[0];
          const { limbs, fronds } = t.shape;
          const count = limbs.length + fronds.length;
          if (!dug && count < 2) few.push(`${kind} ${high} at ${x}: ${count} branches`);
          const get = k.getOf(world);
          for (const pts of limbs.concat(fronds)) {
            for (const [px, py] of pts) {
              checked++;
              const cx = Math.floor(px);
              const cy = Math.floor(py);
              if (!k.isLeaves(get(cx, cy)) && !(cx === t.tx && cy >= t.top && cy <= t.bottom)) out.push(`${kind} at ${x}: ${px - t.tx},${py - t.top}`);
            }
          }
        }
      }
    }
  }
  ok(!few.length, `every kind of tree branches ${few.slice(0, 3).join('; ')}`);
  ok(checked > 1000 && !out.length, `no branch runs out past its leaves, whole or half dug (${checked} points) ${out.slice(0, 3).join('; ')}`);
}

console.log('\nWhat is not a tree');
{
  const world = k.flat();
  const { BLOCK, G, W, T } = k;
  for (let x = 30; x <= 33; x++) for (let y = G - 3; y < G; y++) { W.setTile(world, x, y, BLOCK.WOOD); T.notePlacedLog(world, x, y); }
  for (let y = G - 3; y < G; y++) { W.setTile(world, 40, y, BLOCK.WOOD); T.notePlacedLog(world, 40, y); }
  W.setTile(world, 40, G - 4, BLOCK.LEAVES);
  W.setTile(world, 39, G - 4, BLOCK.LEAVES);
  for (let y = G - 3; y < G; y++) { W.setTile(world, 50, y, BLOCK.BIRCH_WOOD); W.setWall(world, 50, y, 1); }
  W.setTile(world, 50, G - 4, BLOCK.BIRCH_LEAVES);
  for (let x = 30; x <= 50; x += 10) {
    const r = k.find(world, x);
    ok(!r.trees.length && !r.broken.size, `placed, walled or stacked logs at ${x} get no branches and no broken end`);
  }
}

console.log('\nThe world seam');
{
  for (const x of [0, 1023]) {
    const world = k.flat();
    k.tree(world, x, 'oak', 5);
    const a = k.find(world, x).trees;
    const b = k.find(world, x + 1024).trees;
    const rel = (t) => JSON.stringify(t.shape.limbs.map(p => p.map(([px, py]) => [(px - t.tx).toFixed(4), py.toFixed(4)])));
    ok(a.length === 1 && b.length === 1 && rel(a[0]) === rel(b[0]), `the tree at ${x} is the same seen from either side`);
    const sides = a[0].shape.limbs.flat().map(p => Math.sign(p[0] - a[0].tx - 0.5));
    ok(sides.includes(1) && sides.includes(-1), `and it has branches both ways across the seam at ${x}`);
  }
}

// ── The pictures, in real Chrome ──
let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {
  console.error('This test needs playwright-core. Run: npm ci');
  process.exit(1);
}
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (rel === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<!doctype html><link rel="icon" href="data:,">'); return; }
  fs.readFile(path.join(root, rel), (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(data);
  });
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const results = await page.evaluate(async (setupSource) => {
    const make = new Function(`return (${setupSource})`)();
    const k = await make((rel) => import('/' + rel));
    const R = await import('/js/render/index.js');
    const { W, F, BLOCK, G } = k;
    const out = [];
    const ok = (c, m) => out.push([!!c, m]);
    const TS = 40;
    /** The tree at x on a canvas of sky that nothing in the game is painted in. */
    const still = (world, x, x0 = x - 4) => {
      const cv = document.createElement('canvas');
      cv.width = 9 * TS;
      cv.height = 12 * TS;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#ff00ff';
      ctx.fillRect(0, 0, cv.width, cv.height);
      R.paintStill(ctx, world, { x0, y0: G - 11, w: 9, h: 12 }, TS);
      return ctx;
    };
    /** Sky pixels in a box given in tiles from the trunk's cell at (x, ty). */
    const sky = (ctx, ty, left, top, right, bottom) => {
      const px = (v) => Math.round((4 + v) * TS);
      const py = (v) => Math.round((ty - (G - 11) + v) * TS);
      const d = ctx.getImageData(px(left), py(top), px(right) - px(left), py(bottom) - py(top)).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 90 && d[i + 2] > 200) n++;
      return n;
    };

    const gaps = [];
    for (const kind of Object.keys(F.TREES)) {
      const [lo, hi] = F.TREES[kind].trunk;
      for (let high = lo; high <= hi; high++) {
        for (const x of [100, 203, 517]) {
          const world = k.flat();
          k.tree(world, x, kind, high);
          const ctx = still(world, x);
          const top = G - high;
          const beside = k.isLeaves(W.getTile(world, x - 1, top)) && k.isLeaves(W.getTile(world, x + 1, top));
          // Up into the crown the trunk's width is covered, and its whole cell where leaves close round it.
          let n = sky(ctx, top, 0.12, -0.5, 0.88, 1);
          if (beside) n += sky(ctx, top, -0.05, 0.05, 1.05, 0.7);
          if (n) gaps.push(`${kind} ${high} at ${x}: ${n}`);
        }
      }
    }
    ok(!gaps.length, `no sky shows where a trunk meets its leaves ${gaps.slice(0, 4).join('; ')}`);

    const url = (ctx) => ctx.canvas.toDataURL();
    const two = () => { const w = k.flat(); k.tree(w, 100, 'blossom', 4); return w; };
    ok(url(still(two(), 100)) === url(still(two(), 100)), 'the same tree is drawn the same twice');
    const seam = k.flat();
    k.tree(seam, 0, 'oak', 5);
    ok(url(still(seam, 0)) === url(still(seam, 0, 1020)), 'a tree over the world seam is whole, the same from either side');

    // Drawing reads the world and nothing more.
    const plain = two();
    const before = plain.tiles.slice();
    const meta = JSON.stringify(plain.meta);
    still(plain, 100);
    ok(before.every((v, i) => v === plain.tiles[i]) && JSON.stringify(plain.meta) === meta, 'drawing leaves the world as it was');

    // Placed logs with leaves on them keep their square end.
    const placed = k.flat();
    for (let y = G - 3; y < G; y++) { W.setTile(placed, 100, y, BLOCK.WOOD); k.T.notePlacedLog(placed, 100, y); }
    ok(sky(still(placed, 100), G - 3, 0.09, 0.02, 0.91, 0.98) === 0, 'a placed log is drawn square to its corners');

    // A grown trunk with its leaves dug away ends in splinters.
    const bare = k.flat();
    k.tree(bare, 100, 'oak', 4);
    still(bare, 100);
    for (let y = G - 9; y < G; y++) for (let dx = -3; dx <= 3; dx++) if (k.isLeaves(W.getTile(bare, 100 + dx, y))) W.setTile(bare, 100 + dx, y, BLOCK.AIR);
    const snapped = still(bare, 100);
    const ragged = sky(snapped, G - 4, 0.1, 0, 0.9, 0.3);
    ok(ragged > 60 && sky(snapped, G - 4, 0.1, 0.65, 0.9, 1) === 0, `a stripped trunk has a ragged top (${ragged} pixels of sky in it)`);

    // The cache: painting part of it again must give what painting all of it gives.
    const wood = () => {
      const w = k.flat();
      // Bare stone underfoot: grass hangs over into the cells above it.
      for (let x = 0; x < 1024; x++) W.setTile(w, x, G, BLOCK.STONE);
      for (const [i, kind] of ['oak', 'birch', 'pine', 'blossom', 'spruce', 'palm', 'redmaple'].entries()) k.tree(w, 100 + i * 5, kind, F.TREES[kind].trunk[1]);
      return w;
    };
    const cache = (world, ox) => {
      const cvs = document.createElement('canvas');
      cvs.width = 0;
      return { cvs, cctx: cvs.getContext('2d', { willReadFrequently: true }), world, ts: 32, ox, oy: G - 12, cols: 30, rows: 15, cropY: 0, sheltered: () => false };
    };
    const pixels = (c) => c.cctx.getImageData(0, 0, c.cvs.width, c.cvs.height).data;
    // A pixel is wrong when nothing beside it in the other picture is like it
    // either: Chrome rounds the edge of a clipped curve its own way.
    const differ = (a, b) => {
      const p = pixels(a);
      const q = pixels(b);
      if (p.length !== q.length) return -1;
      const w = a.cvs.width;
      const like = (i, j) => [0, 1, 2, 3].every(c => Math.abs(p[i + c] - q[j + c]) <= 24);
      let n = 0;
      for (let i = 0; i < p.length; i += 4) {
        if (like(i, i)) continue;
        if (![-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1].some(d => q[i + d * 4] !== undefined && like(i, i + d * 4))) n++;
      }
      return n;
    };
    /** A missing limb or clump is hundreds of pixels. */
    const FEW = 30;
    const full = (world, ox) => {
      const c = cache(world, ox);
      R.paintStaticLayer(c, world, k.getOf(world), null, null);
      return c;
    };
    const digs = [
      ['a leaf out of a crown', 117, G - 4, BLOCK.AIR],
      ['a leaf over a trunk', 100, G - 6, BLOCK.AIR],
      ['the top of a trunk', 105, G - 5, BLOCK.AIR],
    ];
    for (const [what, x, y, id] of digs) {
      const world = wood();
      const c = full(world, 94);
      const was = W.getTile(world, x, y);
      W.setTile(world, x, y, id);
      // Only the cells a tree that wide can reach from the hole.
      R.paintStaticLayer(c, world, k.getOf(world), null, [x - 8, y - 9, x + 9, y + 10]);
      const n = differ(c, full(world, 94));
      ok(was !== BLOCK.AIR && n >= 0 && n <= FEW, `digging ${what} and repainting round it matches a whole repaint (${n})`);
    }
    {
      // Water running beside a tree repaints a strip that leaves its trunk out.
      const world = wood();
      const c = full(world, 94);
      let n = 0;
      for (const [i, side] of [[0, 1], [1, -1], [2, 1], [3, -1], [4, 1], [6, -1]]) {
        const x = 100 + i * 5 + (side > 0 ? 2 : -3);
        R.paintStaticLayer(c, world, k.getOf(world), null, [x, G - 10, x + 2, G]);
        n = Math.max(n, differ(c, full(world, 94)));
      }
      ok(n >= 0 && n <= FEW, `repainting the side of a crown keeps the branches in it (${n})`);
    }
    for (const step of [3, -4]) {
      const world = wood();
      const c = full(world, 104);
      const from = { ox: c.ox, oy: c.oy };
      c.ox += step;
      R.paintStaticLayer(c, world, k.getOf(world), from, null);
      const n = differ(c, full(world, 104 + step));
      ok(n >= 0 && n <= FEW, `walking ${step} tiles keeps trees at the edge whole (${n})`);
    }
    {
      // Leaves behind him give their canvas back, and come back the same.
      const T = await import('/js/render/tiles.js');
      const dots = (cv) => cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data.join();
      const at = performance.now() + 1e6;
      T.releaseIdlePatches(at);
      const gone = T.getLeafPiece(1, 3, 2);
      const kept = T.getLeafPiece(0, 5, 1);
      const small = T.mipFor(gone, 20).img;
      const was = dots(gone);
      T.releaseIdlePatches(at + 5000);
      T.getLeafPiece(0, 5, 1);
      T.releaseIdlePatches(at + 9000);
      ok(T.leafPiecesKept() === 1 && T.getLeafPiece(0, 5, 1) === kept && kept.width > 0, 'leaves still being drawn are kept');
      ok(gone.width === 0 && small.width === 0, 'leaves not drawn for a while give their memory back');
      const again = T.getLeafPiece(1, 3, 2);
      ok(again !== gone && dots(again) === was, 'and are painted just the same when next seen');
    }
    return out;
  }, setup.toString());
  console.log('\nThe pictures');
  for (const [c, m] of results) ok(c, m);
  ok(!errors.length, `no page errors ${errors.join('; ')}`);
} finally {
  await browser.close();
  server.close();
}

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log('\nAll tree art tests passed');
