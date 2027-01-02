/**
 * A saved copy is replaced by a new release only when the new one is whole, never
 * in the middle of play, and without touching worlds or other apps of the site.
 */
import { build, cacheOf, device, finish, newWorld, ok, playSavedWorld, poll, running, saved, section, site, visit, worldKeys } from './lib/offlineSite.mjs';
import { leaveWorld } from './lib/leave.mjs';

const OLD = '1.9.162';
const A = '9.0.001';
const B = '9.0.002';
const old = build(OLD, { oldWorker: true });
const a = build(A);
const b = build(B);
const server = await site(a);

// The songs' cache is the page's own and outlives every release, so it is not one of the copies counted here.
const names = (page) => page.evaluate(async () => (await caches.keys()).filter(n => n !== 'bd-blockden-music-v1').sort());
/** What Arcade Hub leaves on the device: saved files and a worker of its own. */
async function hub(phone) {
  const page = await phone.newPage();
  await page.goto(server.origin + '/arcade-hub/');
  await page.evaluate(async () => {
    await (await caches.open('arcade-hub-1.1.064')).put('/arcade-hub/', new Response('hub'));
    await navigator.serviceWorker.register('/arcade-hub/sw.js');
  });
  await page.close();
}
const hubKept = (page) => page.evaluate(async () => ({
  files: await caches.has('arcade-hub-1.1.064'),
  worker: (await navigator.serviceWorker.getRegistrations()).some(r => r.scope.endsWith('/arcade-hub/')),
}));
const checkHub = async (page, when) => {
  const k = await hubKept(page);
  ok(k.files && k.worker, `${when}, the other app keeps its files and worker (${JSON.stringify(k)})`);
};
/** A device that has played release `dir` and saved a world. */
async function player(dir, version) {
  server.dir = dir;
  const phone = await device();
  const page = await visit(phone, server);
  await saved(page, server, version);
  // Added once the game is there: 1.9.162 cleared other apps as it was first saved.
  await hub(phone);
  await newWorld(page);
  await leaveWorld(s => page.click(s));
  await page.waitForSelector('#screenWorlds:not(.hidden)');
  const worlds = await worldKeys(page);
  await page.close();
  return { phone, worlds };
}
async function opensOffline(phone, version, worlds) {
  server.down = true;
  const page = await visit(phone, server, `?v=${OLD}`);
  await running(page, version);
  const css = await page.evaluate(async () => (await (await fetch(document.querySelector('link[rel=stylesheet]').href)).text()));
  ok(css.includes(`release ${version} `), `offline it is release ${version}, style and code`);
  await playSavedWorld(page);
  ok(JSON.stringify((await worldKeys(page)).map(k => k.split(':')[0])) === JSON.stringify(worlds.map(k => k.split(':')[0])),
    'and the world is there to play');
  await page.close();
  server.down = false;
}

for (const [dir, version, label] of [[old, OLD, "today's worker (1.9.162)"], [a, A, 'this worker']]) {
  await section(`a new release replaces the copy saved by ${label}`, async () => {
    const { phone, worlds } = await player(dir, version);
    server.dir = b;
    const page = await visit(phone, server);
    await saved(page, server, B);
    await running(page, B);
    ok(true, 'the next opening online brings the new release by itself');
    await poll(page, v => caches.keys().then(k => !k.some(n => n.endsWith('-' + v))), version);
    ok(JSON.stringify(await names(page)) === JSON.stringify(['arcade-hub-1.1.064', 'blockden-' + B]),
      `one copy of the game is left, under its new name (${await names(page)})`);
    ok(JSON.stringify(await worldKeys(page)) === JSON.stringify(worlds), 'saved worlds are untouched');
    await checkHub(page, 'after the update');
    await page.close();
    await opensOffline(phone, B, worlds);
  });

  await section(`an interrupted update leaves the copy saved by ${label} working`, async () => {
    const { phone } = await player(dir, version);
    server.dir = b;
    server.fail.add('art/cover.jpg');
    server.log.length = 0;
    const page = await visit(phone, server);
    // Wait until the new worker has given up.
    const asked = () => server.log.filter(p => p.endsWith('art/cover.jpg')).length;
    while (asked() < 3) await page.waitForTimeout(50);
    await poll(page, async () => !(await navigator.serviceWorker.getRegistration()).installing);
    const tries = asked();
    ok(tries >= 3, `the failing file was tried again before giving up (${tries} times)`);
    ok((await names(page)).includes(cacheOf(dir)), 'the old saved copy is kept');
    await page.close();
    server.down = true;
    const offline = await visit(phone, server);
    await playSavedWorld(offline);
    ok(true, 'and it opens and plays offline');
    // With today's worker the online opening above already wrote new code into the
    // old copy; only releases saved by this worker are certain to stay as they were.
    if (version === A) {
      ok(await offline.evaluate(async () => (await import('./js/core/constants.js')).GAME_VERSION) === A,
        'still wholly the old release');
    }
    await offline.close();
    server.down = false;
    server.fail.clear();
    const later = await visit(phone, server);
    await saved(later, server, B);
    await running(later, B);
    ok(true, 'the download is tried again later and then succeeds');
  });
}

await section('an update never reloads in the middle of play', async () => {
  server.dir = a;
  const phone = await device();
  const page = await visit(phone, server);
  await saved(page, server, A);
  await newWorld(page);
  await page.evaluate(() => { window.__stillHere = true; });
  server.dir = b;
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await poll(page, async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
  // Even told to take over (another tab does that), the page stays until the menu.
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).waiting.postMessage({ type: 'SKIP_WAITING' }));
  await poll(page, v => caches.keys().then(k => !k.includes('blockden-' + v)), A);
  await page.evaluate(() => new Promise(r => setTimeout(r, 1000)));
  ok(await page.evaluate(() => window.__stillHere === true && !!window.__t.s), 'still playing the same page');
  await leaveWorld(s => page.click(s));
  await page.click('#btnWorldsBack');
  await running(page, B);
  ok(true, 'back at the title it restarts into the new release');
});

await section('a window left open takes in every release, however many come', async () => {
  server.dir = a;
  const phone = await device();
  const page = await visit(phone, server);
  await saved(page, server, A);
  for (const v of ['9.0.003', '9.0.004', '9.0.005', '9.0.006']) {
    server.dir = build(v);
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); }).catch(() => {});
    await running(page, v);
    ok(true, 'on to ' + v + ' by itself');
  }
  await page.close();
});

await section('weak Wi-Fi does not hold up the opening', async () => {
  server.dir = a;
  const phone = await device();
  const first = await visit(phone, server);
  await saved(first, server, A);
  await first.close();
  server.hang = true;
  for (const address of ['', '?from=hub']) {
    const page = await phone.newPage();
    await page.goto(server.url + address, { timeout: 60000 });
    await page.waitForSelector('#screenTitle:not(.hidden) #btnSingleplayer', { timeout: 60000 });
    ok(true, `opens at once at ./${address} though nothing is answered`);
    await page.close();
  }
});

await section('the game and the fix page clear only what is theirs', async () => {
  server.dir = a;
  const phone = await device();
  await hub(phone);
  const page = await visit(phone, server);
  await saved(page, server, A);
  await checkHub(page, 'after the game is opened');
  for (const [state, label] of [[false, 'online'], [true, 'offline']]) {
    server.down = state;
    await page.goto(server.url + 'update.html?from=options');
    await page.waitForURL(/fresh=/);
    await page.waitForSelector('#screenTitle:not(.hidden) #btnSingleplayer');
    await checkHub(page, `after "fix game" ${label}`);
    ok((await names(page)).includes('blockden-' + A), `after "fix game" ${label} the saved game is still there`);
  }
  server.down = false;
  // The bridge for very old iPads.
  const before = page.url();
  await page.evaluate(() => { navigator.serviceWorker.register('./sw.js?v=old'); });
  // It may move twice on the way, which waitForURL takes for a failure.
  await poll(page, (before) => /fresh=/.test(location.href) && location.href !== before && window.__bbUp === true, before);
  await page.waitForSelector('#screenTitle:not(.hidden) #btnSingleplayer');
  await checkHub(page, 'after the old bridge worker ran');
});

await finish('offline-update');
