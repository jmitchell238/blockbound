/**
 * The saved copy was called blockbound-<version> up to 1.9.178 and is
 * blockden-<version> since. An iPad coming from any older release ends with one
 * whole copy under the new name, and is never left without one on the way.
 */
import fs from 'fs';
import path from 'path';
import { assetsOf, build, cacheOf, device, finish, newWorld, ok, playSavedWorld, poll, running, saved, section, site, visit, worldKeys } from './lib/offlineSite.mjs';
import { leaveWorld } from './lib/leave.mjs';

const OLD = '1.9.178';
const NEW = '9.0.001';
const old = build(OLD, { oldWorker: OLD });
const next = build(NEW);
const missing = build('9.0.002', { spoil: (dir) => fs.rmSync(path.join(dir, 'art/redpanda.webp')) });
// The device has room for forty files and no more.
const full = build('9.0.003', {
  spoil: (dir) => fs.appendFileSync(path.join(dir, 'sw-bb.js'), `
let room = 40;
const put = Cache.prototype.put;
Cache.prototype.put = function (...a) {
  return room-- > 0 ? put.apply(this, a) : Promise.reject(new DOMException('full', 'QuotaExceededError'));
};
`),
});
const ancient = build('1.9.162', { oldWorker: true });
const later = build('9.0.009');
const server = await site(old);

const OTHERS = ['arcade-hub-1.1.064', 'bamboo-village-2.0.0'];
// The songs' cache is the page's own and outlives every release, so it is not one of the copies counted here.
const names = (page) => page.evaluate(async () => (await caches.keys()).filter(n => n !== 'bd-blockden-music-v1').sort());
const exactly = async (page, want, what) => {
  const got = await names(page);
  ok(JSON.stringify(got) === JSON.stringify([...want].sort()), `${what} (${got.join(', ')})`);
};
/** Saved files as other releases and other apps leave them. */
const seed = (page, list) => page.evaluate(async (list) => {
  for (const name of list) await (await caches.open(name)).put('/seed', new Response(name));
}, list);
const release = (page) => page.evaluate(async () => (await (await fetch('css/style.css')).text()).match(/release (\S+) /)[1]);
const count = (page, name) => page.evaluate(async (n) => (await (await caches.open(n)).keys()).length, name);
/** Pages note how each save of the game ended. */
const hearSaves = () => {
  window.__ended = [];
  navigator.serviceWorker?.addEventListener('message', (e) => {
    if (e.data?.type === 'BB_PROGRESS' && e.data.ended) window.__ended.push([e.data.version, e.data.ok]);
  });
};

/** A device that has played release `dir` and saved a world. */
async function player(dir, version) {
  server.dir = dir;
  const phone = await device(hearSaves);
  const page = await visit(phone, server);
  await saved(page, server, version);
  await seed(page, OTHERS);
  await newWorld(page);
  await leaveWorld(s => page.click(s));
  await page.waitForSelector('#screenWorlds:not(.hidden)');
  const worlds = await worldKeys(page);
  await page.close();
  return { phone, worlds };
}

async function opensOffline(phone, version, worlds) {
  server.down = true;
  const page = await visit(phone, server);
  await running(page, version);
  ok(await release(page) === version, `offline it opens as release ${version}`);
  ok(JSON.stringify(await worldKeys(page)) === JSON.stringify(worlds), 'saved worlds are exactly as they were');
  await playSavedWorld(page);
  ok(true, 'and the world plays');
  await page.close();
  server.down = false;
}

await section('updating from 1.9.178: the old worker leaves the new copy alone until it takes over', async () => {
  const { phone, worlds } = await player(old, OLD);
  ok(cacheOf(old) === 'blockbound-' + OLD && cacheOf(next) === 'blockden-' + NEW, 'the two releases use the two names');
  const page = await visit(phone, server);
  await playSavedWorld(page);
  server.dir = next;
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await poll(page, async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
  await exactly(page, [...OTHERS, cacheOf(old), cacheOf(next)], 'while the new release waits, both copies are there');
  const files = assetsOf(next).length;
  ok(await release(page) === OLD, 'and the old worker serves only its own');
  // Asked to save every file again, with the server already on the new release.
  const status = await page.evaluate(async () => (await import('./js/systems/offline.js')).offlineStatus());
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    await new Promise((done) => {
      const c = new MessageChannel();
      c.port1.onmessage = done;
      reg.active.postMessage({ type: 'BB_SAVE', all: true }, [c.port2]);
    });
  });
  ok(status.version === OLD && status.complete, `it reports its own copy, complete (${JSON.stringify(status)})`);
  ok(await count(page, cacheOf(next)) === files && await count(page, cacheOf(old)) === files, 'and touches neither copy');
  await leaveWorld(s => page.click(s));
  await page.click('#btnWorldsBack');
  await running(page, NEW);
  await poll(page, v => caches.keys().then(k => !k.includes(v)), cacheOf(old));
  await exactly(page, [...OTHERS, cacheOf(next)], 'at the title one copy is left, under the new name');
  ok(await page.evaluate(() => caches.has('bd-blockden-music-v1')), 'and the songs saved so far are still there');
  ok(await count(page, cacheOf(next)) === files, 'with every file');
  await page.close();
  await opensOffline(phone, NEW, worlds);
});

const FAILURES = [
  ['the server goes away half way', next, () => {
    let asked = 0;
    server.holdIf = (rel) => {
      if (!rel.startsWith('js/') || ++asked < 40) return false;
      server.down = true;
      return false;
    };
  }],
  ['a file is missing from the server', missing, () => {}],
  ['the storage is full half way', full, () => {}],
];
for (const [what, dir, arrange] of FAILURES) {
  await section(`an update from 1.9.178 fails: ${what}`, async () => {
    const { phone, worlds } = await player(old, OLD);
    server.dir = dir;
    arrange();
    const page = await visit(phone, server);
    await poll(page, () => window.__ended.some(([v, good]) => v !== '1.9.178' && !good));
    await poll(page, async () => !(await navigator.serviceWorker.getRegistration()).installing);
    await exactly(page, [...OTHERS, cacheOf(old)], 'only the old copy is left, nothing half saved');
    ok(await count(page, cacheOf(old)) === assetsOf(old).length, 'and it is whole');
    await page.close();
    server.holdIf = null;
    server.down = false;
    await opensOffline(phone, OLD, worlds);
  });
}

await section('an iPad that skipped many versions, and a copy from a newer release', async () => {
  const { phone, worlds } = await player(ancient, '1.9.162');
  server.dir = later;
  server.down = true;
  let page = await visit(phone, server);
  await seed(page, ['blockbound-1.9.038', 'blockbound-legacy-bridge-042', 'blockden-9.0.000',
    'blockbound-9.0.009', 'blockbound-99.0.0', 'blockden-99.0.0']);
  await page.close();
  server.down = false;
  page = await visit(phone, server);
  await running(page, '9.0.009');
  await poll(page, () => caches.keys().then(k => !k.includes('blockbound-1.9.162') && !k.includes('blockbound-9.0.009')));
  await exactly(page, [...OTHERS, cacheOf(later), 'blockbound-99.0.0', 'blockden-99.0.0'],
    'every older copy is gone, this number under the old name too; newer copies and other apps stay');
  await page.close();
  await opensOffline(phone, '9.0.009', worlds);
});

const NEWER = ['blockbound-99.0.0', 'blockden-99.0.0'];
/** A device with saved files and no game open: the page is another app's. */
async function elsewhere() {
  server.dir = next;
  const phone = await device();
  const page = await phone.newPage();
  await page.goto(server.origin + '/arcade-hub/');
  await seed(page, [...OTHERS, ...NEWER]);
  return { phone, page };
}

await section('the fix page clears both names and nothing else', async () => {
  const { page } = await elsewhere();
  await page.goto(server.url + 'update.html?from=options');
  await page.waitForURL(/fresh=/);
  await saved(page, server, NEW);
  await exactly(page, [...OTHERS, cacheOf(next)], 'only the freshly saved game and the other apps are left');
});

await section('the bridge for very old iPads clears both names and nothing else', async () => {
  const { page } = await elsewhere();
  // No game page is open, so nothing but the bridge can be the one clearing.
  await page.evaluate(() => navigator.serviceWorker.register('/blockbound/sw.js?v=old'));
  await poll(page, () => caches.keys().then(k => !k.some(n => n.startsWith('block'))));
  await exactly(page, OTHERS, 'the other apps are left');
});

await finish('offline-rename');
