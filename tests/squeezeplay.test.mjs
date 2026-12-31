/**
 * A new world is saved squeezed by the real worker in a real Chrome, keeps what
 * was done just before the page was left, and does the same with no connection.
 */
import { build, device, finish, newWorld, ok, playSavedWorld, saved, section, site, until, visit } from './lib/offlineSite.mjs';

const V = '9.0.001';
const dir = build(V);
const server = await site(dir);

/** Notes what every worker the page makes answers. */
const listen = () => {
  window.__answers = [];
  window.Worker = class extends window.Worker {
    constructor(...args) {
      super(...args);
      this.addEventListener('message', e => window.__answers.push(e.data));
    }
  };
};

const tools = (page) => page.evaluate(async () => {
  const [Save, Store, Auto] = await Promise.all(['save/save', 'save/worldStore', 'systems/autosave']
    .map(m => import(`./js/${m}.js`)));
  window.__w = {
    raw: () => Store.readRawWorld(Save.activeWorldId),
    planks: () => JSON.parse(Store.readWorldText(Save.activeWorldId)).inv.hotbar[0]?.count,
    hold(n) { window.__t.s.inv.hotbar[0] = { id: window.__t.BLOCK.PLANKS, count: n }; },
    due() { window.__t.s.saveTimer = 13; },
    regular: () => Auto.saveSession(window.__t.s, true),
  };
});

/** `open` gives a fresh page on the device. */
async function play(open) {
  let page = await open();
  await newWorld(page);
  await tools(page);
  await page.evaluate(() => window.__w.due());
  await until(page, () => window.__w.raw()?.startsWith('Z1.'));
  ok(await page.evaluate(() => window.__answers.length === 0), 'the first save is made on the spot, squeezed');

  await page.evaluate(() => { window.__w.hold(5); window.__w.due(); });
  await until(page, () => window.__answers.length > 0 && window.__w.planks() === 5);
  ok(await page.evaluate(() => window.__w.raw() === window.__answers.at(-1).small), 'the regular save is what the real worker sent back');

  const left = await page.evaluate(() => {
    window.__w.hold(6);
    window.__w.regular();
    const waiting = window.__w.planks();
    window.__w.hold(9);
    dispatchEvent(new PageTransitionEvent('pagehide'));
    return { waiting, now: window.__w.planks(), answers: window.__answers.length };
  });
  ok(left.waiting === 5 && left.now === 9, `leaving saves the newest at once (${JSON.stringify(left)})`);
  await until(page, n => window.__answers.length > n, left.answers);
  ok(await page.evaluate(() => window.__w.planks() === 9 && window.__w.raw().startsWith('Z1.')), 'and the late answer does not undo it');
  await page.close();

  page = await open();
  await playSavedWorld(page);
  ok(await page.evaluate(() => window.__t.s.inv.hotbar[0]?.count === 9), 'opened again, the world has it');
  await page.close();
}

await section('with a connection', async () => {
  const phone = await device(listen);
  await play(() => visit(phone, server));
  ok(phone.errors.length === 0, `no errors (${phone.errors.join(' | ') || 'none'})`);
});

await section('with no connection', async () => {
  const phone = await device(listen);
  const first = await visit(phone, server);
  await saved(first, server, V);
  await first.close();
  server.down = true;
  await play(() => visit(phone, server));
  ok(phone.errors.length === 0, `no errors (${phone.errors.join(' | ') || 'none'})`);
});

await finish('squeezeplay');
