/**
 * The Play Offline screen (bb-11j): it says what is really saved, downloads,
 * and tells how to put the game on the home screen, in a real Chrome.
 */
import fs from 'fs';
import path from 'path';
import { leaveWorld } from './lib/leave.mjs';
import { offlineState, percent } from '../js/systems/offline.js';
import { deviceKind, HOME_STEPS, afterSteps } from '../js/systems/install.js';
import { GAME_VERSION } from '../js/core/constants.js';
import {
  assetsOf, build, device, finish, newWorld, ok, poll, root, running, saved, section, site, visit, worldKeys,
} from './lib/offlineSite.mjs';

const UA = {
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  ipadChrome: 'Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36',
  pc: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 Edg/124.0',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0',
};

await section('the rules', async () => {
  const whole = { complete: true, version: GAME_VERSION };
  const base = { able: true, online: true, status: null, busy: false, failed: false, asked: true };
  const is = (more, want) => ok(offlineState({ ...base, ...more }) === want, `${JSON.stringify(more)} is ${want}`);
  is({}, 'idle');
  is({ asked: false }, 'checking');
  is({ status: whole }, 'ready');
  is({ status: whole, online: false }, 'ready');
  is({ status: { complete: false, version: GAME_VERSION } }, 'idle');
  is({ status: { complete: true, version: '0.0.1' } }, 'other');
  is({ status: { complete: true, version: '0.0.1' }, online: false }, 'other');
  is({ status: { complete: false, version: '0.0.1' } }, 'idle');
  is({ busy: true }, 'saving');
  is({ failed: true }, 'failed');
  is({ online: false, failed: true }, 'nonet');
  is({ able: false, status: whole }, 'cannot');
  ok(percent(0, 200) === 0 && percent(199, 200) === 99 && percent(200, 200) === 99 && percent(1, 0) === 0, 'the bar never says 100 by itself');
  const kinds = [['ipad', 5, 'ipad'], ['ipad', 0, 'mac-safari'], ['iphone', 5, 'iphone'], ['ipadChrome', 5, 'apple-other'],
    ['android', 5, 'android'], ['pc', 0, 'desktop'], ['edge', 10, 'desktop'], ['firefox', 0, 'other']];
  for (const [ua, touch, want] of kinds) ok(deviceKind(UA[ua], touch) === want, `${ua} with ${touch} touch points is ${want}`);
  ok(Object.values(HOME_STEPS).every(s => s.length && s.every(t => t.length < 90)), 'every device has short steps');
  ok(afterSteps('ipad').join(' ').includes('may keep its worlds apart') && afterSteps('desktop').length === 1, 'only Apple devices are warned about worlds');
});

await section('the game is good to install', async () => {
  const man = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
  ok(man.name && man.short_name && man.display === 'standalone' && man.scope === './', 'name, scope and its own window');
  ok(man.id === '/blockbound/' && man.start_url.startsWith('./'), 'the same app after an update');
  ok(man.orientation === 'any', 'turns with the device');
  const listed = assetsOf(root);
  for (const icon of man.icons) {
    const png = fs.readFileSync(path.join(root, icon.src));
    ok(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}` === icon.sizes && listed.includes('./' + icon.src), `${icon.src} is ${icon.sizes} and saved`);
  }
  ok(['192x192', '512x512'].every(s => man.icons.some(i => i.sizes === s)) && man.icons.some(i => /maskable/.test(i.purpose)), '192, 512 and maskable');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const names = [...fs.readFileSync(path.join(root, 'js/ui/offlinePanel.js'), 'utf8').matchAll(/\$\('(\w+)'\)\.addEventListener/g)];
  ok(names.every(([, id]) => html.includes(`id="${id}"`)), 'the screen is in the page');
  ok(['Back up all worlds', 'Bring in a world'].every(w => html.includes(w) && afterSteps('ipad').join(' ').includes(w)), 'the backup buttons are named as they are');
});

const V = '9.0.001';
const server = await site(build(V));
const total = assetsOf(server.dir).length;

const text = (page, sel) => page.textContent(sel);
const says = (page) => text(page, '#offlineSays');
const saying = (page, re) => poll(page, (src) => new RegExp(src).test(document.getElementById('offlineSays').textContent), re.source);
const openPanel = async (page) => {
  await page.click('#btnOffline');
  await page.waitForSelector('#screenOffline:not(.hidden)');
};
/** Note every value the bar and the words take from here on. */
const record = (page) => page.evaluate(() => {
  window.__bar = [];
  window.__said = [];
  const note = () => {
    const bar = document.getElementById('offlineBar');
    if (!bar.classList.contains('hidden')) window.__bar.push(Number(bar.getAttribute('aria-valuenow')));
    window.__said.push(document.getElementById('offlineSays').textContent);
  };
  new MutationObserver(note).observe(document.getElementById('screenOffline'), { subtree: true, attributes: true, childList: true, characterData: true });
  note();
});
/** The requests the worker makes to save files (past the browser's own cache). */
const fromWorker = (rel, req) => rel !== 'sw-bb.js' && req.headers['cache-control'] === 'no-cache';
/** Answer the held requests a few at a time until the screen says `re`. */
async function trickle(page, re) {
  const end = Date.now() + 90000;
  while (!re.test(await says(page))) {
    if (Date.now() > end) throw new Error('never said ' + re + ': ' + await says(page));
    for (const send of server.held.splice(0)) send();
    await page.waitForTimeout(40);
  }
}
const rises = async (page) => {
  const bar = await page.evaluate(() => window.__bar);
  const steps = [...new Set(bar)];
  ok(steps.length >= 4 && bar.every((v, i) => !i || v >= bar[i - 1]) && Math.max(...bar) <= 99,
    `the bar rose and never fell (${steps.length} steps, ${steps[0]} to ${steps.at(-1)})`);
};
const drop = (page, files) => page.evaluate(async ([name, files]) => {
  const cache = await caches.open(name);
  for (const f of files) await cache.delete(f);
}, ['blockden-' + V, files]);
/** A device with the whole game saved, on the title. */
async function savedDevice(before, options) {
  const phone = await device(before, options);
  const page = await visit(phone, server);
  await saved(page, server, V);
  return { phone, page };
}

await section('a first visit downloads, shows how far it is, and then plays with no connection', async () => {
  const phone = await device();
  server.holdIf = fromWorker;
  const page = await visit(phone, server);
  await openPanel(page);
  await saying(page, /Saving/);
  await record(page);
  ok(!(await page.isVisible('#btnOfflineGet')), 'already downloading, so there is no button to press');
  // Everything but one picture.
  const end = Date.now() + 90000;
  while (Date.now() < end) {
    for (const send of server.held.splice(0)) send();
    await page.waitForTimeout(40);
    if (await page.evaluate(() => Number(document.getElementById('offlineBar').getAttribute('aria-valuenow')) >= 60)) break;
  }
  while (!server.held.length && Date.now() < end) await page.waitForTimeout(20);
  const kept = server.held.splice(0, 1);
  ok(!/Ready/.test(await says(page)), `not ready while files are still coming (${await says(page)})`);
  for (const send of kept) send();
  await trickle(page, /Ready to play offline/);
  await rises(page);
  const have = await page.evaluate(async n => (await (await caches.open(n)).keys()).length, 'blockden-' + V);
  ok(have === total, `ready, with all ${total} files saved (${have})`);
  ok((await page.evaluate(() => window.__said)).every((s, i, all) => !/Ready/.test(s) || all.slice(i).every(t => /Ready/.test(t))), 'and stays ready');
  server.release();
  server.down = true;
  await page.reload();
  await page.waitForSelector('#screenTitle:not(.hidden) #btnSingleplayer');
  await newWorld(page);
  ok(true, 'with the network off it opens again and plays');
  ok(phone.errors.length === 0, `no errors (${phone.errors.join(' | ') || 'none'})`);
});

await section('Download fetches what is missing, asks to keep it, and leaves worlds alone', async () => {
  const { page } = await savedDevice(() => {
    window.__asked = 0;
    if (navigator.storage) navigator.storage.persist = async () => { window.__asked++; return false; };
  });
  await newWorld(page);
  await leaveWorld(s => page.click(s));
  await page.click('#btnWorldsBack');
  const worlds = await worldKeys(page);
  const files = assetsOf(server.dir).filter(f => f.startsWith('./js/content/'));
  await drop(page, files);
  await openPanel(page);
  await saying(page, /Not saved yet/);
  ok(await text(page, '#btnOfflineGet') === 'Download', 'files are gone, so it says so and offers Download');
  await record(page);
  server.holdIf = fromWorker;
  const before = await page.evaluate(() => window.__asked);
  await page.click('#btnOfflineGet');
  await saying(page, /Saving/);
  ok(await page.evaluate(b => window.__asked > b, before), 'the press asks the browser to keep the storage');
  await trickle(page, /Ready to play offline/);
  await rises(page);
  ok(/may still clear/.test(await text(page, '#offlineMore')), 'and no more is promised than the browser gave');
  ok((await worldKeys(page)).join() === worlds.join(), 'his worlds are as they were');
});

await section('a file that fails is said, and Try again works', async () => {
  server.fail.add('art/cover.jpg');
  const phone = await device();
  const page = await visit(phone, server);
  await openPanel(page);
  await saying(page, /Could not finish/);
  ok(await says(page) === 'Could not finish. Check the internet and try again.', 'in plain words');
  ok(await text(page, '#btnOfflineGet') === 'Try again' && !(await page.isVisible('#offlineBar')), 'with Try again and no bar');
  await page.click('#btnOfflineGet');
  await saying(page, /Could not finish/);
  ok(!(await page.evaluate(n => caches.has(n), 'blockden-' + V)), 'still failing, still not ready, nothing half saved');
  server.fail.clear();
  await page.click('#btnOfflineGet');
  await saying(page, /Ready to play offline/);
  ok((await page.evaluate(async n => (await (await caches.open(n)).keys()).length, 'blockden-' + V)) === total, 'Try again saves every file');

  // The same once a worker is already there.
  await drop(page, ['./art/cover.jpg']);
  server.fail.add('art/cover.jpg');
  await page.click('#btnOfflineBack');
  await openPanel(page);
  await saying(page, /Not saved yet|Could not finish/);
  await page.click('#btnOfflineGet');
  await saying(page, /Could not finish/);
  server.fail.clear();
  await page.click('#btnOfflineGet');
  await saying(page, /Ready to play offline/);
  ok(true, 'and again for one file gone later');
});

await section('pressed with no internet', async () => {
  const { phone, page } = await savedDevice();
  await openPanel(page);
  await saying(page, /Ready/);
  await phone.setOffline(true);
  await saying(page, /Ready/);
  ok(true, 'a saved game stays ready with no internet');
  await drop(page, ['./art/cover.jpg']);
  await saying(page, /No internet right now/);
  await page.click('#btnOfflineGet');
  ok(/No internet right now/.test(await says(page)), 'Download with no internet says so');
  await phone.setOffline(false);
  server.down = true;
  await saying(page, /Not saved yet|Could not finish/);
  await page.click('#btnOfflineGet');
  await saying(page, /Could not finish/);
  ok(true, 'a server that cannot be reached is a failure, not ready');
  server.down = false;
  await page.click('#btnOfflineGet');
  await saying(page, /Ready/);
  ok(true, 'and it works once the internet is back');
});

await section('an update waiting is said, and goes in at the title only', async () => {
  const B = '9.0.002';
  const a = server.dir;
  const next = build(B);
  const { page } = await savedDevice();
  await page.click('#btnOptions');
  await page.click('#btnOfflineOptions');
  await saying(page, /Ready/);
  await page.evaluate(() => { window.__same = true; });
  server.dir = next;
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await poll(page, () => /new version is waiting/.test(document.getElementById('offlineUpdate').textContent));
  ok(/Ready/.test(await says(page)) && await page.evaluate(() => window.__same), 'waiting is said, this release is still ready, no reload');
  await page.click('#btnOfflineBack');
  ok(await page.isVisible('#screenOptions'), 'Back goes where he came from');
  await page.click('#btnOptionsBack');
  await running(page, B);
  ok(true, 'and on the title it goes in');
  server.dir = a;
});

await section('a page left on an old release says what is saved, and opens it', async () => {
  const B = '9.0.002';
  const a = server.dir;
  const { page } = await savedDevice();
  server.dir = build(B);
  // It has reloaded itself as often as it may.
  await page.evaluate(v => sessionStorage.setItem('bb-sw-reloads', '2 ' + v), V);
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await poll(page, async v => !(await caches.keys()).some(k => k.endsWith('-' + v)), V);
  await openPanel(page);
  await saying(page, /The game is saved/);
  ok(await page.evaluate(() => window.__BB_BUILD) === V && await text(page, '#btnOfflineGet') === 'Open it', 'it does not ask to download what is already saved');
  server.down = true;
  await page.click('#btnOfflineGet');
  await running(page, B);
  server.down = false;
  await openPanel(page);
  await saying(page, /Ready to play offline/);
  ok(true, 'one press opens the saved release, even offline, and then it is ready');
  server.dir = a;
});

await section('where it cannot be done', async () => {
  const bare = await device(() => { delete Navigator.prototype.serviceWorker; });
  let page = await visit(bare, server);
  await openPanel(page);
  await saying(page, /cannot save/);
  ok(!(await page.isVisible('#btnOfflineGet')) && !(await page.isVisible('#offlineHome')), 'no worker: a plain sentence and no buttons');
  ok(bare.errors.length === 0, `no errors (${bare.errors.join(' | ') || 'none'})`);
  const barred = await device(() => {
    navigator.serviceWorker.register = () => Promise.reject(new DOMException('off', 'SecurityError'));
  });
  page = await visit(barred, server);
  await openPanel(page);
  await saying(page, /Not saved yet/);
  await page.click('#btnOfflineGet');
  await saying(page, /cannot save/);
  ok(true, 'switched off by the browser: found out at the press');
});

/** Added before the page: be another device. */
const pretend = ({ ua, touch, own }) => {
  Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => ua });
  Object.defineProperty(Navigator.prototype, 'maxTouchPoints', { get: () => touch });
  if (own) Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true });
};
const home = (page) => page.evaluate(() => ({
  title: document.getElementById('offlineHomeTitle').textContent,
  steps: [...document.querySelectorAll('#offlineSteps li')].map(li => li.textContent),
  after: document.getElementById('offlineAfter').textContent,
  share: !document.getElementById('offlineShare').classList.contains('hidden'),
  install: !document.getElementById('btnInstall').classList.contains('hidden'),
}));
async function as(ua, touch, own = false) {
  const phone = await device(pretend, { arg: { ua: UA[ua], touch, own } });
  const page = await visit(phone, server);
  await openPanel(page);
  return page;
}

await section('each device gets its own steps', async () => {
  for (const [ua, touch, word, share] of [['ipad', 5, 'Add to Home Screen', true], ['iphone', 5, 'Add to Home Screen', true],
    ['ipadChrome', 5, 'in Safari', true], ['android', 5, 'three dots', false], ['pc', 0, 'address bar', false], ['firefox', 0, 'menu', false]]) {
    const page = await as(ua, touch);
    const h = await home(page);
    ok(h.steps.join(' ').includes(word) && h.share === share && !h.install && /once from the new icon/.test(h.after), `${ua}: ${h.steps[0]}`);
    ok(/may keep its worlds apart/.test(h.after) === share, `${ua}: warned about worlds only on Apple`);
    await page.context().close();
  }
  const page = await as('pc', 0);
  await page.evaluate(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => { window.__prompted = true; return Promise.resolve(); };
    window.dispatchEvent(e);
  });
  let h = await home(page);
  ok(h.install && !h.steps.length, 'where the browser offers, a real Install button');
  await page.click('#btnInstall');
  h = await home(page);
  ok(await page.evaluate(() => window.__prompted) && !h.install && h.steps.length === 1, 'it asks the browser, once');
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  h = await home(page);
  ok(/Installed/.test(h.title) && !h.steps.length && /new icon/.test(h.after), 'then says Installed');
});

await section('opened from its own icon', async () => {
  const page = await as('ipad', 5, true);
  const h = await home(page);
  ok(/Installed/.test(h.title) && !h.steps.length && !h.share && !h.install && !h.after, 'says Installed, no steps');
  const other = await device(() => {
    const real = window.matchMedia.bind(window);
    window.matchMedia = (q) => (q === '(display-mode: standalone)' ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : real(q));
  });
  const p = await visit(other, server);
  await openPanel(p);
  ok(/Installed/.test((await home(p)).title), 'and the same for an installed app on a PC or phone');
});

await section('from the icon and from the Hub with no connection', async () => {
  const { phone, page } = await savedDevice();
  await page.close();
  server.down = true;
  for (const address of [`?v=${V}`, '?from=hub']) {
    const p = await visit(phone, server, address);
    await openPanel(p);
    await saying(p, /Ready/);
    ok(true, `./${address} opens offline and says ready`);
    await p.close();
  }
});

for (const [width, height] of [[640, 400], [390, 600]]) {
  await section(`every button by touch at ${width} by ${height}`, async () => {
    const phone = await device(pretend, { viewport: { width, height }, hasTouch: true, isMobile: true, arg: { ua: UA.ipad, touch: 5 } });
    const page = await visit(phone, server);
    await saved(page, server, V);
    /** Inside the screen and its card, big enough, and a finger lands on it. */
    const good = (sel) => page.evaluate((sel) => {
      const e = document.querySelector(sel);
      e.scrollIntoView({ block: 'nearest' });
      const r = e.getBoundingClientRect();
      const box = (e.closest('.menu-card') || document.getElementById('stage')).getBoundingClientRect();
      const unit = parseFloat(document.body.style.getPropertyValue('--u')) || 1;
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom
        && r.bottom <= innerHeight && r.height >= 34 * unit - 0.5 && e.scrollWidth <= e.clientWidth && (at === e || e.contains(at));
    }, sel);
    for (const sel of ['#btnOffline', '#btnHub', '#btnSingleplayer', '#btnOptions']) ok(await good(sel), `title: ${sel} fits and can be tapped`);
    await page.tap('#btnOptions');
    ok(await good('#btnOfflineOptions'), 'Options: the button is first and can be tapped');
    await page.tap('#btnOfflineOptions');
    ok(await good('#btnOfflineBack'), 'Back is on top');
    await page.tap('#btnOfflineBack');
    ok(await page.isVisible('#screenOptions'), 'and works');
    await page.tap('#btnOptionsBack');
    await drop(page, ['./art/cover.jpg']);
    await page.tap('#btnOffline');
    await saying(page, /Not saved yet/);
    ok(await good('#btnOfflineGet'), 'Download fits and can be tapped');
    await page.tap('#btnOfflineGet');
    await saying(page, /Ready/);
    await page.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true });
      e.prompt = () => Promise.resolve();
      window.dispatchEvent(e);
    });
    ok(await good('#btnInstall'), 'Install fits and can be tapped');
    await page.tap('#btnInstall');
    const end = await page.evaluate(() => {
      const body = document.querySelector('#screenOffline .menu-body');
      const long = body.scrollHeight > body.clientHeight + 4;
      body.scrollTop = 0;
      return new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => {
        const hint = !!document.querySelector('#screenOffline .scroll-hint:not(.hidden) [data-edge="down"]:not(.hidden)');
        body.scrollTop = body.scrollHeight;
        const last = document.getElementById('offlineAfter').getBoundingClientRect();
        done({ long, hint, seen: last.bottom <= body.getBoundingClientRect().bottom + 1, wide: body.scrollWidth - body.clientWidth });
      })));
    });
    ok(end.seen && end.wide <= 0 && (!end.long || end.hint), `scrolling reaches the last line (${JSON.stringify(end)})`);
    ok(await good('#btnOfflineBack'), 'Back stays on screen after scrolling');
    await page.tap('#btnOfflineBack');
    ok(await page.isVisible('#screenTitle'), 'and goes back to the title');
    ok(phone.errors.length === 0, `no errors (${phone.errors.join(' | ') || 'none'})`);
  });
}

await finish('download');
