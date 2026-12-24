/**
 * The limits of the rescue guard in index.html: it cannot loop, and a healthy
 * start never trips it.
 */
import fs from 'fs';
import path from 'path';
import { build, device, finish, ok, poll, running, section, site } from './lib/offlineSite.mjs';
import { BOX, meetBroken, player, sameWorlds } from './lib/rescue.mjs';

const spoil = (dir) => fs.appendFileSync(path.join(dir, 'js/main.js'), '\n)(\n');
const GOOD = '9.0.001';
const good = build(GOOD);
const broken = build('9.0.002', { spoil });
const stillBroken = build('9.0.006', { spoil });
const fixed = build('9.0.008');
const server = await site(good);

await section('one broken release after another cannot make it loop', async () => {
  const { phone, worlds } = await player(server, { dir: good, version: GOOD });
  const page = await meetBroken(server, phone, broken);
  server.dir = stillBroken;
  await page.clock.runFor(61000);
  await poll(page, () => window.__BB_BUILD === '9.0.006' && !!document.querySelector('#bbRescue'));
  ok(true, 'it moves on to the newer release by itself, once');
  const loads = page.loads;
  server.dir = fixed;
  await page.clock.runFor(61000);
  await poll(page, async () => !(await caches.has('blockbound-9.0.006')));
  ok(page.loads === loads && await page.locator(BOX).count() === 1, `after that only the box, no more restarts (${page.loads} loads)`);
  await page.click(BOX + ' button');
  await running(page, '9.0.008');
  ok(true, 'and tapping it gets the good release');
  await sameWorlds(page, worlds);
});

await section('a slow but healthy start is left alone', async () => {
  server.dir = good;
  server.hold.add('js/world/index.js');
  const phone = await device(null, { clock: true });
  const page = await phone.newPage();
  let loads = 0;
  page.on('load', () => loads++);
  await page.goto(server.url, { waitUntil: 'commit' });
  await page.waitForSelector('#screenTitle', { state: 'attached' });
  await page.clock.runFor(13000);
  ok(await page.locator(BOX).count() === 0, 'nothing after 13 s of waiting');
  server.release();
  await running(page, GOOD);
  await page.waitForLoadState('load');
  await page.clock.runFor(70000);
  ok(await page.locator(BOX).count() === 0 && loads === 1, `no box and no restart once it is up (${loads} load)`);
});

await finish('offline-guard');
