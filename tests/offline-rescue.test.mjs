/**
 * A release that cannot start does not strand anyone: a guard in index.html
 * fetches the next one.
 */
import fs from 'fs';
import path from 'path';
import { build, finish, ok, running, section, site } from './lib/offlineSite.mjs';
import { BOX, meetBroken, player, sameWorlds } from './lib/rescue.mjs';

const add = (file, text) => (dir) => fs.appendFileSync(path.join(dir, file), text);
const GOOD = '9.0.001';
const good = build(GOOD);
const broken = {
  'a syntax error in main.js': build('9.0.002', { spoil: add('js/main.js', '\n)(\n') }),
  'an import that throws': build('9.0.003', { spoil: add('js/systems/offline.js', "\nthrow new Error('boom');\n") }),
  'a module that is missing': build('9.0.004', { spoil: add('js/main.js', "\nimport './systems/gone.js';\n") }),
};
const fixed = build('9.0.008');
const server = await site(good);

for (const [what, dir] of Object.entries(broken)) {
  await section(`a release with ${what}`, async () => {
    const { phone, worlds } = await player(server, { dir: good, version: GOOD });
    const page = await meetBroken(server, phone, dir);
    const text = await page.textContent(BOX);
    ok(text.includes('The game could not start. Tap to fix it.'), 'says so at once, with a way to fix it');
    ok(!text.includes('internet'), 'and does not blame the internet while there is one');
    server.dir = fixed;
    await page.clock.runFor(61000);
    await running(page, '9.0.008');
    ok(await page.locator(BOX).count() === 0, 'a good release shipped while the box was up arrives by itself');
    await sameWorlds(page, worlds);
  });
}

await section('the next opening after a fix, and no internet', async () => {
  const { phone, worlds } = await player(server, { dir: good, version: GOOD });
  const first = await meetBroken(server, phone, broken['an import that throws']);
  await first.close();
  server.down = true;
  const offline = await phone.newPage();
  await offline.goto(server.url);
  await offline.waitForSelector(BOX);
  await offline.waitForFunction(sel => document.querySelector(sel).textContent.includes('internet'), BOX);
  ok(true, 'offline the box says it needs the internet');
  await offline.close();
  server.down = false;
  server.dir = fixed;
  const page = await phone.newPage();
  await page.goto(server.url);
  await running(page, '9.0.008');
  ok(true, 'the next opening gets the good release');
  await sameWorlds(page, worlds);
});

await finish('offline-rescue');
