/**
 * A release that cannot be saved (a file missing, a server still on the old one)
 * is not fetched over and over.
 */
import fs from 'fs';
import path from 'path';
import { build, device, finish, ok, poll, saved, section, site, visit } from './lib/offlineSite.mjs';

const GOOD = '9.0.001';
const good = build(GOOD);
const fixed = build('9.0.008');
const server = await site(good);

const asked = (file) => server.log.filter(p => p.endsWith('/' + file)).length;
const failures = (page) => poll(page, async () => {
  const r = await navigator.serviceWorker.getRegistration();
  return !r.installing;
});

await section('a release that cannot be saved is not fetched over and over', async () => {
  server.dir = good;
  const phone = await device(null, { clock: true });
  const page = await visit(phone, server);
  await saved(page, server, GOOD);
  server.dir = fixed;
  server.fail.add('art/cover.jpg');
  server.log.length = 0;
  const tried = async (n, what) => {
    const end = Date.now() + 60000;
    while (asked('art/cover.jpg') < n && Date.now() < end) await new Promise(r => setTimeout(r, 50));
    await failures(page);
    ok(asked('art/cover.jpg') === n, `${what} (${asked('art/cover.jpg')} requests, wanted ${n})`);
  };
  /** Time goes by and the player comes back to the game. */
  const later = async (ms) => {
    await page.clock.fastForward(ms);
    await page.evaluate(() => { window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')); });
    await page.evaluate(() => fetch('?_=1').then(() => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); })));
  };
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await tried(3, 'the first try asks for the file three times');
  await later(50000);
  await later(50000);
  await tried(3, 'not again within two minutes, focus or not');
  await later(30000);
  await tried(6, 'again after two minutes');
  await later(150000);
  await tried(6, 'then not for four minutes');
  await later(100000);
  await tried(9, 'and again after them');
});

await section('a server still on the older release costs two files, not all of them', async () => {
  const stale = build('9.0.009', { spoil: (dir) => fs.copyFileSync(path.join(good, 'js/core/constants.js'), path.join(dir, 'js/core/constants.js')) });
  server.dir = good;
  const phone = await device();
  const page = await visit(phone, server);
  await saved(page, server, GOOD);
  server.dir = stale;
  server.log.length = 0;
  await page.evaluate(async () => {
    const r = await navigator.serviceWorker.getRegistration();
    await r.update().catch(() => {});
  });
  await poll(page, () => true);
  const end = Date.now() + 60000;
  while (!asked('js/core/constants.js') && Date.now() < end) await new Promise(r => setTimeout(r, 50));
  await failures(page);
  ok(asked('art/cover.jpg') === 0 && asked('css/style.css') === 0,
    `nothing else is fetched (${server.log.length} requests: ${[...new Set(server.log)].join(' ')})`);
});

await finish('offline-retry');
