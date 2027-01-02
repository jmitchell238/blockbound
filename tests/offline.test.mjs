/**
 * Opened once online, the game opens and plays with no connection (bb-11j).
 * Updating a saved copy is tested in offline-update.test.mjs.
 */
import fs from 'fs';
import path from 'path';
import { assetsOf, build, device, finish, newWorld, ok, playSavedWorld, saved, section, site, until, visit } from './lib/offlineSite.mjs';
import { leaveWorld } from './lib/leave.mjs';

const V = '9.0.001';
const dir = build(V);
const server = await site(dir);

await section('every address the game is opened by works with no connection', async () => {
  const phone = await device();
  const first = await visit(phone, server);
  await saved(first, server, V);
  await first.close();
  server.down = true;
  // An old home-screen icon keeps the version it was added with; Arcade Hub adds from=hub.
  for (const address of ['', 'index.html', '?v=1.9.100', '?from=hub', `?v=${V}`]) {
    try {
      const page = await visit(phone, server, address);
      const styled = await page.evaluate(() => getComputedStyle(document.getElementById('stage')).position !== 'static');
      ok(styled, `opens offline at ./${address}, with its style`);
      await page.close();
    } catch (e) {
      ok(false, `opens offline at ./${address}: ${e.message.split('\n')[0]}`);
    }
  }
});

await section('a whole game is played, saved and found again with no connection', async () => {
  const phone = await device();
  const first = await visit(phone, server);
  await saved(first, server, V);
  await first.close();
  server.down = true;

  let page = await visit(phone, server, '?from=hub');
  await newWorld(page);
  const settle = () => until(page, () => {
    const { cam, player } = window.__t.s;
    const prev = window.__cam;
    window.__cam = { x: cam.x, y: cam.y };
    return prev && player.onGround && Math.abs(player.vx) < 0.01 && Math.abs(prev.x - cam.x) < 0.002 && Math.abs(prev.y - cam.y) < 0.002;
  });
  await settle();
  const target = await page.evaluate(() => {
    const { s, World, BLOCK } = window.__t;
    for (const dx of [2, -2, 3, -3]) {
      const tx = World.wrapX(Math.floor(s.player.x) + dx);
      for (let ty = Math.floor(s.player.y) - 2; ty <= Math.floor(s.player.y) + 1; ty++) {
        const id = World.getTile(s.world, tx, ty);
        if (id === BLOCK.AIR) continue;
        if ([BLOCK.GRASS, BLOCK.DIRT, BLOCK.SAND, BLOCK.SNOW].includes(id)) return { tx, ty, id };
        break;
      }
    }
    return null;
  });
  const point = () => page.evaluate(({ tx, ty }) => {
    const { s, C, World } = window.__t;
    const ts = C.TILE * (s.cam.zoom || 1);
    const rect = document.getElementById('cv').getBoundingClientRect();
    const x = C.W / 2 + World.wrapDeltaX(s.cam.x, tx + 0.5) * ts;
    const y = C.H / 2 + (ty + 0.5 - s.cam.y) * ts;
    return { x: rect.left + x / C.W * rect.width, y: rect.top + y / C.H * rect.height };
  }, target);
  let p = await point();
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await until(page, t => window.__t.World.getTile(window.__t.s.world, t.tx, t.ty) !== t.id, target).finally(() => page.mouse.up());
  ok(true, 'digs a block offline');
  const slot = await page.evaluate(() => window.__t.s.inv.hotbar.findIndex(x => x && x.id === window.__t.BLOCK.WOOD));
  await page.keyboard.press(String(slot + 1));
  await until(page, i => window.__t.s.inv.selected === i, slot);
  await settle();
  // A tap on an animal is not a tap on the ground, so none may wander into the hole.
  const alone = () => page.evaluate(() => { const e = window.__t.s.ents; e.critters.length = e.animals.length = e.hostiles.length = 0; });
  // A click can begin and end between two frames of a busy computer: then click again, as he would.
  const placed = () => page.evaluate(t => window.__t.World.getTile(window.__t.s.world, t.tx, t.ty) === window.__t.BLOCK.WOOD, target);
  for (let i = 0; i < 20 && !(await placed()); i++) {
    await alone();
    p = await point();
    await page.mouse.click(p.x, p.y);
    for (let k = 0; k < 40 && !(await placed()); k++) await page.waitForTimeout(50);
  }
  ok(await placed(), 'places a block offline');
  await leaveWorld(s => page.click(s));
  await page.waitForSelector('#screenWorlds:not(.hidden)');
  await page.close();

  page = await visit(phone, server);
  await playSavedWorld(page);
  ok(await page.evaluate(t => window.__t.World.getTile(window.__t.s.world, t.tx, t.ty) === window.__t.BLOCK.WOOD, target),
    'closed and opened again offline, the world is as it was left');
  ok(phone.errors.length === 0, `no errors (${phone.errors.join(' | ') || 'none'})`);
});

await section('everything the game asks for is in the saved list', async () => {
  const phone = await device();
  const page = await visit(phone, server);
  await saved(page, server, V);
  await newWorld(page);
  await leaveWorld(s => page.click(s));
  await page.waitForSelector('#screenWorlds:not(.hidden)');
  const listed = new Set(assetsOf(dir).map(a => a.slice(2) || 'index.html'));
  const asked = [...new Set(phone.requests.map(u => new URL(u)))].filter(u => u.protocol.startsWith('http'));
  const foreign = asked.filter(u => u.origin !== server.origin).map(String);
  ok(foreign.length === 0, `nothing comes from another site (${foreign.join(', ') || 'none'})`);
  const extra = asked.map(u => u.pathname.replace('/blockbound/', '') || 'index.html').filter(f => !listed.has(f) && f !== 'sw-bb.js' && !f.startsWith('assets/music/'));  // songs are kept by the page, not the worker
  ok(extra.length === 0, `every file asked for is saved (${[...new Set(extra)].join(', ') || 'all'})`);
  // Files a long play asks for late (the debug menu, a shrine, pictures) may not have
  // been asked for above, so ask offline for everything the game ships.
  const all = ['css', 'js', 'art', 'icons'].flatMap(d => fs.readdirSync(path.join(dir, d), { recursive: true })
    .map(f => `${d}/${String(f).split(path.sep).join('/')}`))
    // art/hero and art/props are drawing aids the game never loads.
    .filter(f => /\.\w+$/.test(f) && !/^art\/(hero|props)\//.test(f));
  server.down = true;
  const missing = await page.evaluate(async files => {
    const out = [];
    for (const f of files) {
      try { if (!(await fetch(f)).ok) out.push(f); } catch (_) { out.push(f); }
    }
    return out;
  }, all);
  ok(missing.length === 0, `all ${all.length} game files are there offline (missing: ${missing.join(', ') || 'none'})`);
});

await section('the page can ask how much is saved, and save what is missing', async () => {
  const phone = await device();
  const page = await visit(phone, server);
  await saved(page, server, V);
  const ask = (fn) => page.evaluate(async (fn) => (await import('./js/systems/offline.js'))[fn](), fn);
  const total = assetsOf(dir).length;
  let s = await ask('offlineStatus');
  ok(s && s.complete === true && s.saved === total && s.total === total && s.version === V,
    `complete: ${JSON.stringify(s)}`);
  await page.evaluate(async v => (await caches.open('blockden-' + v)).delete('./art/cover.jpg'), V);
  s = await ask('offlineStatus');
  ok(s && s.complete === false && s.saved === total - 1, `one file gone is noticed: ${JSON.stringify(s)}`);
  server.fail.add('art/cover.jpg');
  s = await ask('saveForOffline');
  ok(s && s.complete === false, 'it cannot be fetched, so the copy still says incomplete');
  server.fail.clear();
  s = await ask('saveForOffline');
  ok(s && s.complete === true && s.saved === total, 'saving again fills it in');
  // Another app of the same site wiping every saved file is repaired at the next opening.
  await page.evaluate(async () => { for (const k of await caches.keys()) await caches.delete(k); });
  await page.close();
  const again = await visit(phone, server);
  await saved(again, server, V);
  ok(true, 'files wiped by another app are saved again at the next opening online');
});

await section('the browser is asked to keep the storage', async () => {
  const phone = await device(() => {
    if (navigator.storage) navigator.storage.persist = async () => { window.__asked = true; return false; };
  });
  const page = await visit(phone, server);
  await page.waitForFunction(() => window.__asked === true, null, { timeout: 60000 });
  ok(true, 'navigator.storage.persist() is called');
  const bare = await device(() => Object.defineProperty(Navigator.prototype, 'storage', { get: () => undefined }));
  const other = await visit(bare, server);
  await saved(other, server, V);
  ok(bare.errors.length === 0, `without it, no error (${bare.errors.join(' | ') || 'none'})`);
});

await finish('offline');
