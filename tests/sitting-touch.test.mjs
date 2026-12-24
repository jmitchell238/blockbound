/** Sitting with real fingers in a real Chrome: taps, the big button, and what is drawn. */
import { section, finish } from './lib/gamePage.mjs';
import { start, arena, ok } from './lib/play.mjs';

const t = await start();
const { page, step, tapTile, button, run, clean } = t;
const get = (fn, arg) => page.evaluate(fn, arg);
const seat = () => get(() => {
  const s = window.__s();
  return { sit: !!s.player.sit, x: s.player.x - window.__at.x, toast: s.ui.toast, act: s.ui.touchAct && s.ui.touchAct.label };
});
const chair = (dx, mode) => get(async ([dx, mode]) => {
  (await import('/js/save/save.js')).setControlMode(mode);
  window.__set(dx, 1, window.__m.B.CHAIR);
  window.__run(30);
}, [dx, mode]);

for (const mode of ['kids', 'classic']) {
  await section(`${mode}: a finger on a chair`, async () => {
    await arena(page);
    await chair(2, mode);
    await tapTile(2, 1);
    ok(await run(() => !!window.__s().player.sit, 300), 'a tap on the chair sits him down');
    await step(200);
    ok((await seat()).sit, 'and he stays sitting');
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ingame-${mode}.png` });
    await tapTile(-3, 1);
    ok(!(await seat()).sit, 'a tap away gets him up');
    await clean(mode);
  });
  await section(`${mode}: the big button`, async () => {
    await arena(page);
    await chair(1, mode);
    ok((await seat()).act === 'Sit', 'beside a chair the button says Sit');
    await button('#btnTouchAct', 40);
    let now = await seat();
    ok(now.sit && now.act === 'Get up' && /^Get up$/i.test((await page.locator('#btnTouchAct').innerText()).trim()),
      'pressed, he sits and the button says Get up');
    await button('#btnTouchAct', 10);
    now = await seat();
    ok(!now.sit, 'pressed again, he is up');
    await clean(mode + ' button');
  });
}

await finish('sitting by touch');
