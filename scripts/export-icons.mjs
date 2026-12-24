// Renders the app icons and art/cover.jpg from the game's own drawing code, so
// they always match the game. Run: node scripts/export-icons.mjs [out folder]
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.resolve(process.argv[2] || root);

// Modules will not load from file://, so serve the repo to ourselves.
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (name === '/blank') {
    res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html>');
    return;
  }
  const file = path.join(root, name);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));

/** Runs in the page. Returns { file name: data URL }. */
async function draw() {
  const { BLOCK } = await import('/js/content/blocks.js');
  const { getPatch, getFringe, FRINGE_PAD, FRINGE_H } = await import('/js/render/tiles.js');
  const { paintHero } = await import('/js/render/hero/draw.js');
  const { samplePose, solve } = await import('/js/render/hero/pose.js');
  const { drawItemArt, itemGrip } = await import('/js/render/items.js');
  const { loadTextures } = await import('/js/textures/textures.js');
  const { applyViewport } = await import('/js/core/constants.js');
  const { setRenderScale } = await import('/js/render/scale.js');
  const { drawTitleScene } = await import('/js/render/titleScene.js');
  const { drawLogo, LOGO_ASPECT } = await import('/js/render/logo.js');

  await loadTextures();
  // The logo has the painted panda asleep in it.
  const { useSheet } = await import('/js/entities/redpandaArt.js');
  const panda = new Image();
  panda.src = '/art/redpanda.webp';
  await panda.decode();
  useSheet(panda);

  const canvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    return [c, ctx];
  };

  // Icon: him up close behind a grassy ledge. Kept inside the middle 80% because
  // Android crops the big one to a circle.
  const S = 1024;
  const [icon, c] = canvas(S, S);
  const sky = c.createLinearGradient(0, 0, 0, S * 0.8);
  sky.addColorStop(0, '#3f7fd0');
  sky.addColorStop(0.6, '#8fd0ee');
  sky.addColorStop(1, '#ffe6b0');
  c.fillStyle = sky;
  c.fillRect(0, 0, S, S);
  const glow = c.createRadialGradient(S * 0.5, S * 0.5, 0, S * 0.5, S * 0.5, S * 0.55);
  glow.addColorStop(0, 'rgba(255, 246, 214, 0.85)');
  glow.addColorStop(1, 'rgba(255, 246, 214, 0)');
  c.fillStyle = glow;
  c.fillRect(0, 0, S, S);

  const P = samplePose('idle', 0.1);
  P.naA = 1.2;
  P.naB = 0.9;
  P.toolA = 0.1;
  P.mouth = 0.7;
  const h = S;
  const grip = itemGrip('iron_pick');
  c.save();
  c.translate(S * 0.405, S * 1.23);
  c.scale(h, h);
  paintHero(c, solve(P), {
    h,
    cache: false,
    item: {
      draw: (k, size) => drawItemArt(k, 'iron_pick', 0, 0, size),
      gripX: grip.gx, gripY: grip.gy, size: h * 0.42, restAngle: 0.55, kind: 'tool',
    },
  });
  c.restore();

  const t = S / 4;
  const top = S * 0.76;
  const dirt = getPatch(BLOCK.DIRT);
  c.drawImage(dirt, 0, top, S, S);
  for (let i = 0; i < 4; i++) {
    c.drawImage(getFringe(BLOCK.GRASS, i, 0), (i - FRINGE_PAD) * t, top - FRINGE_PAD * t,
      t * (1 + FRINGE_PAD * 2), t * (FRINGE_H + FRINGE_PAD));
  }

  // Halve in steps: one big jump down to 180 would look rough.
  const shrink = (size) => {
    let from = icon;
    while (from.width / 2 >= size) {
      const [half, k] = canvas(from.width / 2, from.width / 2);
      k.drawImage(from, 0, 0, half.width, half.width);
      from = half;
    }
    const [to, k] = canvas(size, size);
    k.drawImage(from, 0, 0, size, size);
    return to.toDataURL('image/png');
  };

  // Cover: the title screen.
  const [cover, k] = canvas(900, 1200);
  const { W, H } = applyViewport(900, 1200);
  setRenderScale(900 / W, 1200 / H);
  k.setTransform(900 / W, 0, 0, 1200 / H, 0, 0);
  drawTitleScene(k, 0);
  k.setTransform(1, 0, 0, 1, 0, 0);
  const w = 680;
  k.translate((900 - w) / 2, 30);
  drawLogo(k, w);
  k.setTransform(1, 0, 0, 1, 0, 0);
  k.font = '800 40px "Trebuchet MS", sans-serif';
  k.textAlign = 'center';
  k.lineJoin = 'round';
  k.lineWidth = 11;
  k.strokeStyle = '#20162a';
  const y = 30 + w * LOGO_ASPECT + 44;
  k.strokeText('Mine, build, and explore', 450, y);
  k.fillStyle = '#fff6dc';
  k.fillText('Mine, build, and explore', 450, y);

  return {
    'icons/icon-512.png': shrink(512),
    'icons/icon-192.png': shrink(192),
    'icons/icon-180.png': shrink(180),
    'apple-touch-icon.png': shrink(180),
    'art/cover.jpg': cover.toDataURL('image/jpeg', 0.9),
  };
}

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/blank`);
  const files = await page.evaluate(draw);
  if (errors.length) throw new Error(errors.join('\n'));
  for (const [name, url] of Object.entries(files)) {
    const file = path.join(out, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log(`wrote ${name} (${Math.round(fs.statSync(file).size / 1024)} KB)`);
  }
} finally {
  await browser.close();
  server.close();
}
