/** Backing up and bringing in on the real page, with a mouse, a keyboard and an iPad. */
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { leaveWorld } from './lib/leave.mjs';
import { GAME_NAME } from '../js/core/constants.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

let chromium;
try { ({ chromium } = await import('playwright-core')); } catch { console.log('  (skipped: no playwright-core)'); process.exit(0); }

const types = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(root, name === '/' ? 'index.html' : name);
  fs.readFile(file, (err, data) => {
    res.writeHead(err ? 404 : 200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(err ? '' : data);
  });
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const watchdog = setTimeout(() => { console.error('  ✗ ran past 100 s'); process.exit(1); }, 100000);

const IPAD = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
/** A share sheet that records what it was given and does as told. */
function fakeShare() {
  window.shared = [];
  window.sheet = 'save';
  navigator.canShare = d => !!d.files?.length;
  navigator.share = d => {
    const f = d.files[0];
    window.shared.push({ name: f.name, type: f.type, keys: Object.keys(d).join(), size: f.size });
    if (window.sheet === 'close') return Promise.reject(new DOMException('closed', 'AbortError'));
    if (window.sheet === 'break') return Promise.reject(new DOMException('no', 'NotAllowedError'));
    return Promise.resolve();
  };
}

async function open(options, init) {
  const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true, ...options });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(url);
  return { context, page, errors };
}

const lib = (page) => page.evaluate(() => JSON.parse(localStorage['blockbound-library-v1']));
const stored = (page, name) => page.evaluate(async (name) => {
  const w = JSON.parse(localStorage['blockbound-library-v1']).worlds.find(x => x.name === name);
  const { readWorldText } = await import('/js/save/worldStore.js');
  return w && readWorldText(w.id);
}, name);
const seed = (text) => JSON.parse(text).world.seed;
async function makeWorld(page, name) {
  await page.click('.create-label');
  await page.fill('#inputWorldName', name);
  await page.click('[data-size="tour"]');
  await page.click('#btnCreatePlay');
  await page.waitForSelector('#btnMenu:not(.hidden)');
}
/** The Menu button ignores a second press within 350 ms, faster than a person. */
async function menu(page) {
  await page.waitForTimeout(400);
  await leaveWorld(s => page.click(s));
}
const panelText = (page) => page.locator('#backupPanel .menu-card').innerText();
const ready = (page) => page.waitForSelector('#backupPanel .backup-big');
async function downloaded(page, click) {
  const [d] = await Promise.all([page.waitForEvent('download'), click()]);
  return { name: d.suggestedFilename(), text: fs.readFileSync(await d.path(), 'utf8') };
}
async function choose(page, name, text) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#btnBringIn')]);
  await chooser.setFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });
}
/** Panel buttons that are off the screen or too small to tap. */
const badButtons = (page) => page.evaluate(() => [...document.querySelectorAll('#backupPanel button, #screenWorlds:not(.hidden) .menu-foot button, #screenEdit:not(.hidden) .menu-foot button')]
  .filter(e => e.offsetParent).filter(e => {
    const r = e.getBoundingClientRect();
    return r.height < 43.5 || r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5;
  }).map(e => e.id || e.textContent));

try {
  console.log('On a computer');
  const pc = await open({ viewport: { width: 640, height: 400 } }, fakeShare);
  const { page } = pc;
  await page.click('#btnSingleplayer');
  ok(await page.isDisabled('#btnBackupAll') && await page.isEnabled('#btnBringIn'), 'no worlds yet: bring in is ready, nothing to back up');
  ok((await badButtons(page)).length === 0, 'the list buttons fit at 640x400');
  await makeWorld(page, 'Alpha');
  await menu(page);
  await makeWorld(page, 'Beta');
  await menu(page);
  ok((await page.locator('.world-card-backup').allInnerTexts()).every(t => t === 'Never backed up'), 'cards say never backed up');

  // Picking another world after Menu must not write the last one played over it.
  const alpha = await stored(page, 'Alpha');
  await page.click('.world-card:has-text("Alpha")');
  await page.click('#btnWorldsBack');
  ok(await stored(page, 'Alpha') === alpha, 'pick another world and go Back: it is not written over');
  await page.click('#btnSingleplayer');

  await page.click('.world-card:has-text("Alpha") .world-card-edit');
  ok(await page.innerText('#editBackupLine') === 'Backed up: never', 'the edit screen says never');
  ok((await badButtons(page)).length === 0, 'the edit buttons fit at 640x400');
  await page.click('#btnEditBackup');
  await ready(page);
  ok((await badButtons(page)).length === 0, 'the save panel fits');
  const one = await downloaded(page, () => page.click('.backup-big'));
  ok(new RegExp('^' + GAME_NAME.toLowerCase() + '-Alpha-\\d{4}-\\d\\d-\\d\\d\\.txt$').test(one.name), 'downloaded as ' + one.name);
  ok((await panelText(page)).includes('Downloads') && await page.evaluate(() => window.shared.length) === 0, 'a computer downloads and says where to look');
  await page.keyboard.press('Escape');
  ok(await page.locator('#backupPanel').isHidden() && await page.innerText('#editBackupLine') === 'Backed up: today', 'Esc closes; now backed up today');
  await page.click('#btnEditBack');

  await choose(page, 'anything.bin', one.text);
  await page.waitForSelector('#backupPanel .backup-world');
  ok(/Alpha[\s\S]*Tour size · Normal · played today/.test(await panelText(page)), 'the preview says what is in it');
  await page.click('#backupPanel .menu-foot .primary');
  await page.waitForSelector('text=Your world is in the list');
  await page.click('#backupPanel .menu-foot .primary');
  ok(await page.innerText('.world-card.selected .world-card-name') === 'Alpha (2)', 'it is in the list as Alpha (2), picked');
  ok(await stored(page, 'Alpha (2)') === alpha && await stored(page, 'Alpha') === alpha, 'the same world, and the first untouched');
  await page.click('#btnPlayWorld');
  await page.waitForSelector('#btnMenu:not(.hidden)');
  const played = await page.evaluate(async () => {
    const s = (await import('/js/session/GameController.js')).getSession();
    return { seed: s.world.seed, name: s.worldName };
  });
  ok(played.seed === seed(alpha) && played.name === 'Alpha (2)', 'and it plays');

  // The pause window, by keyboard.
  await page.keyboard.press('p');
  await page.waitForSelector('#btnPauseBackup:not(.hidden)');
  const before = await page.evaluate(() => JSON.stringify(localStorage));
  await page.keyboard.press('Tab');
  for (let i = 0; i < 8 && await page.evaluate(() => document.activeElement.id) !== 'btnPauseBackup'; i++) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await ready(page);
  ok(await page.evaluate(() => JSON.stringify(localStorage)) === before, 'backing up from the pause window saves over nothing');
  await page.keyboard.press('Escape');
  const paused = () => page.evaluate(async () => (await import('/js/session/GameController.js')).getSession().paused);
  ok(await paused() && await page.locator('#btnPauseBackup').isVisible(), 'Esc closes the panel and leaves the game paused');
  await page.click('#btnPauseBackup');
  await ready(page);
  const fromPause = await downloaded(page, () => page.click('.backup-big'));
  ok(fromPause.name.includes('Alpha-2'), 'the open world from the pause window');
  await page.click('#backupPanel .menu-foot .primary');
  await page.keyboard.press('Escape');
  await menu(page);

  console.log('Names are only ever text');
  const evil = await page.evaluate(async (text) => {
    const B = await import('/js/save/backup.js');
    const r = await B.readBackup(text);
    const w = r.worlds[0];
    const meta = { ...w.meta, name: '<img src=x onerror=window.pwned=1>' };
    const made = await B.packBackup([{ meta, save: w.save }, { meta: { ...meta, name: 'Two' }, save: w.save }], w.players);
    return made.text;
  }, one.text);
  await choose(page, 'two.txt', evil);
  await page.waitForSelector('#backupPanel input[type=checkbox]');
  ok(await page.locator('#backupPanel input:checked').count() === 2, 'several worlds: tick boxes, all on');
  await page.locator('#backupPanel input[type=checkbox]').nth(1).uncheck();
  await page.click('#backupPanel .menu-foot .primary');
  await page.waitForSelector('text=Your world is in the list');
  ok(await page.evaluate(() => !window.pwned && !document.querySelector('#stage img')), 'a name with markup is shown, not run');
  ok(!(await lib(page)).worlds.some(w => w.name === 'Two'), 'an unticked world stays out');
  await page.click('#backupPanel .menu-foot .primary');

  const count = (await lib(page)).worlds.length;
  await choose(page, 'photo.txt', 'not a world');
  await page.waitForSelector('text=is not a world backup');
  ok((await panelText(page)).includes('Nothing on this device was changed') && (await lib(page)).worlds.length === count, 'a wrong file says so and changes nothing');
  await page.click('#backupPanel .menu-foot .primary');
  await page.click('#btnBackupAll');
  await ready(page);
  const all = await downloaded(page, () => page.click('.backup-big'));
  ok(all.name.includes('All-Worlds') && (await panelText(page)).includes('Saved'), 'all worlds in one file');
  ok(pc.errors.length === 0, 'no page errors ' + pc.errors.join('; '));
  await pc.context.close();

  console.log('On an iPad');
  const ipad = await open({ viewport: { width: 390, height: 600 }, hasTouch: true, isMobile: true, userAgent: IPAD }, fakeShare);
  const t = ipad.page;
  await t.tap('#btnSingleplayer');
  ok((await badButtons(t)).length === 0, 'the list buttons fit at 390x600');
  await choose(t, 'mine.txt', one.text);
  await t.waitForSelector('#backupPanel .backup-world');
  ok((await badButtons(t)).length === 0, 'the preview fits');
  await t.tap('#backupPanel .menu-foot .primary');
  await t.waitForSelector('text=Your world is in the list');
  await t.tap('#backupPanel .menu-foot .primary');
  ok(await stored(t, 'Alpha') === alpha, 'a new iPad gets the world exactly');
  ok(await t.getAttribute('#backupFile', 'accept') === null, 'the picker greys nothing out');
  await t.tap('.world-card-edit');
  ok((await badButtons(t)).length === 0, 'the edit buttons fit');
  await t.tap('#btnEditBackup');
  await ready(t);
  ok((await panelText(t)).includes('Save to Files'), 'it says to pick Save to Files');
  await t.evaluate(() => { window.sheet = 'close'; });
  await t.tap('.backup-big');
  await t.waitForSelector('text=Not saved yet');
  ok((await lib(t)).worlds[0].backedUpAt === undefined, 'a closed share sheet is not counted');
  await t.evaluate(() => { window.sheet = 'save'; });
  await t.tap('.backup-big');
  await t.waitForSelector('text=Saved!');
  const sent = await t.evaluate(() => window.shared[window.shared.length - 1]);
  ok(sent.type === 'text/plain' && sent.name.endsWith('.txt') && sent.keys === 'files', 'one text file is shared, nothing else');
  ok((await lib(t)).worlds[0].backedUpAt > 0, 'and now it counts');
  await t.tap('#backupPanel .menu-foot .primary');

  await t.evaluate(() => { window.sheet = 'break'; });
  await t.tap('#btnEditBackup');
  await ready(t);
  const fell = await downloaded(t, () => t.tap('.backup-big'));
  ok(fell.text.length > 1000, 'sharing that fails falls back to a download');
  await t.tap('#backupPanel .menu-foot .primary');

  await t.evaluate(() => { delete navigator.share; delete navigator.canShare; navigator.__proto__.share = undefined; });
  await t.tap('#btnEditBackup');
  await ready(t);
  const without = await downloaded(t, () => t.tap('.backup-big'));
  ok(without.text.length > 1000 && (await panelText(t)).includes('Downloads'), 'with no share at all it downloads');
  ok(ipad.errors.length === 0, 'no page errors ' + ipad.errors.join('; '));
  await ipad.context.close();
} catch (e) {
  ok(false, e.stack || e.message);
} finally {
  clearTimeout(watchdog);
  await browser.close();
  server.close();
}
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
