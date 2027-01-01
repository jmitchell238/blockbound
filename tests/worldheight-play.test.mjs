/**
 * A 320-row world in the browser: it opens by tapping, draws without errors,
 * and the map and minimap work. With SHOTS set to a folder, pictures of the
 * ground, underground, high sky and map at both heights are saved there.
 */
import { open, hook, until, frames, ok, section, finish, touchDevice, SHOTS } from './lib/gamePage.mjs';

const { context, page, errors, go } = await open(touchDevice(1024, 768));
const drawFaults = [];
page.on('console', m => { if (m.type() === 'warning' && m.text().startsWith('[blockbound]')) drawFaults.push(m.text()); });

const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };
/** Long enough for the view, the light and the map to settle. */
const settle = () => page.waitForTimeout(1500);
const state = () => page.evaluate(() => {
  const s = window.__s();
  return { h: s.world.h, x: s.player.x, y: s.player.y, cam: s.cam.y };
});

async function lookAround(height) {
  const drop = height - 128;
  await settle();
  const start = await state();
  ok(start.h === height && start.y > 20 + drop && start.y < 60 + drop, `${height}: standing on the ground (y ${start.y.toFixed(1)})`);
  await shot(`${height}-1-ground`);

  await page.evaluate(async () => { await (await import('/js/session/debugTools.js')).runDebug(window.__s(), 'st_cave'); });
  await settle();
  const deep = await state();
  ok(deep.y > 55 + drop && deep.y < 128 + drop && Math.abs(deep.cam - deep.y) < 8, `${height}: deep underground, in view (y ${deep.y.toFixed(1)})`);
  await shot(`${height}-2-underground`);

  // A few planks to stand on, right under the sky ceiling.
  await page.evaluate(async () => {
    const A = await import('/js/session/debugActions.js');
    const W = await import('/js/world/index.js');
    const { BLOCK } = await import('/js/content/blocks.js');
    const s = window.__s();
    const x = Math.floor(s.world.w / 2);
    for (let dx = -3; dx <= 3; dx++) W.setTile(s.world, x + dx, 13, BLOCK.PLANKS);
    A.moveTo(s, x + 0.5, 13);
  });
  await settle();
  const sky = await state();
  ok(Math.abs(sky.y - 13) < 0.5 && sky.cam < 18, `${height}: high in the sky (y ${sky.y.toFixed(1)})`);
  await shot(`${height}-3-high-sky`);

  await page.evaluate(async () => {
    const A = await import('/js/session/debugActions.js');
    const E = await import('/js/interact/explored.js');
    const s = window.__s();
    s.player.flying = false;
    const x = Math.floor(s.world.w / 2);
    A.moveTo(s, x + 0.5, s.world.surface[x] + 1);
    E.exploredOf(s.world, s.player).cols.fill(0xffff);
  });
  await settle();
  await shot(`${height}-4-minimap`);
  await page.keyboard.press('m');
  await until(page, () => !!window.__s().ui.mapOpen);
  await settle();
  const map = await page.evaluate(() => window.__s().ui.mapOpen.view);
  ok(map.cy > drop && map.cy <= height, `${height}: the map opens on the land (row ${map.cy.toFixed(0)})`);
  await shot(`${height}-5-map`);
  // All the way down.
  await page.evaluate(() => { window.__s().ui.mapOpen.view.cy = 10000; });
  await frames(page);
  await settle();
  await shot(`${height}-6-map-bottom`);
  await page.keyboard.press('m');
  await until(page, () => !window.__s().ui.mapOpen);
}

await section('The test switch for a tall world shows only with the debug menu', async () => {
  const seen = await page.evaluate(async () => {
    const Save = await import('/js/save/save.js');
    return Save.getDebugEnabled();
  });
  ok(!seen && !(await page.isVisible('#btnTallWorld')), 'hidden, with the debug menu off');
});

await section('A 128 world', () => lookAround(128));

await section('A 320 world, opened by tapping', async () => {
  await page.evaluate(async () => {
    const Save = await import('/js/save/save.js');
    Save.createWorldEntry({ name: 'Tall one', worldSizeId: 'tour', seedInput: 'bluebell', worldHeight: 320 });
  });
  await page.reload();
  await hook(page);
  await go('#btnSingleplayer');
  await go('.world-card-name:text-is("Tall one")');
  await go('#btnPlayWorld');
  await until(page, () => window.__s() && window.__s().player.onGround);
  await lookAround(320);
});

await section('Opened again from its save', async () => {
  await page.reload();
  await hook(page);
  await go('#btnSingleplayer');
  await go('.world-card-name:text-is("Tall one")');
  await go('#btnPlayWorld');
  await until(page, () => window.__s() && window.__s().player.onGround);
  const s = await state();
  ok(s.h === 320 && s.y > 200, `still 320, and he is on the ground (y ${s.y.toFixed(1)})`);
});

await section('The test switch makes a tall world, once', async () => {
  await page.evaluate(async () => (await import('/js/save/save.js')).setDebugEnabled(true));
  await page.reload();
  await hook(page);
  await go('#btnSingleplayer');
  await go('.create-card-tile');
  await page.fill('#inputSeed', 'bluebell');
  await go('#sizeRow [data-size="tour"]');
  await go('#btnTallWorld');
  ok((await page.textContent('#btnTallWorld')).endsWith('On'), 'switched on');
  await go('#btnCreatePlay');
  await until(page, () => window.__s() && window.__s().player.onGround);
  ok((await state()).h === 320, 'the world is tall');
  await page.reload();
  await hook(page);
  await go('#btnSingleplayer');
  await go('.create-card-tile');
  ok((await page.textContent('#btnTallWorld')).endsWith('Off'), 'and it is off again next time');
  await page.evaluate(async () => (await import('/js/save/save.js')).setDebugEnabled(false));
});

ok(!errors.length, 'no errors: ' + errors.join(' | '));
ok(!drawFaults.length, 'nothing failed to draw: ' + drawFaults.join(' | '));
await context.close();
await finish('world height, played');
