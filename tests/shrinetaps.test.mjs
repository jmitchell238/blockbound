/**
 * The staff by real fingers and a real mouse, in Chrome: a tap may be slow, a
 * little shaky and a little beside the sprout, and it still lights it.
 */
import { open, touchDevice, handFrames, ok, section, finish } from './lib/gamePage.mjs';
import { setup } from './lib/play.mjs';

async function game(device, mode) {
  const { context, page, errors } = await open(device, { before: (p) => p.addInitScript(handFrames) });
  await setup(page);
  await page.waitForFunction(() => window.__held() > 0, null, { polling: 20 });
  await page.evaluate(async (mode) => {
    (await import('/js/save/save.js')).setControlMode(mode);
    window.__shrine = await import('/js/shrine/session.js');
    window.__shrine.enterShrine('forest', 0);
    window.__run(20);
  }, mode);
  const step = (n = 3) => page.evaluate((n) => window.__run(n), n);
  /** The room as it was built, with the staff in hand. */
  const fresh = async (room = 0, col = null) => {
    await page.evaluate(([room, col]) => {
      const s = window.__s();
      s.shrine.goto(room);
      s.shrine.engine.staff = true;
      if (col != null) s.player.x = s.shrine.rooms[room].x0 + col;
      s.input.moveTarget = null;
    }, [room, col]);
    await step(10);
  };
  /** Where a part's middle is on the screen, and how wide a tile is there. */
  const part = (id) => page.evaluate((id) => {
    const { engine } = window.__s().shrine;
    const p = [...engine.sprouts, ...engine.crystals].find(q => q.id === id);
    const at = window.__client(p.x + 0.5, p.y + 0.5, true);
    return { ...at, tile: window.__client(p.x + 1.5, p.y + 0.5, true).x - at.x };
  }, id);
  const state = () => page.evaluate(() => {
    const s = window.__s();
    return { lit: s.shrine.engine.lit.join(), walks: !!s.input.moveTarget, x: s.player.x, zoom: s.cam.zoom };
  });
  return { context, page, errors, step, fresh, part, state };
}

/** One press: `secs` long, wandering `slide` pixels and back before it is let go. */
function finger(g, cdp) {
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints, modifiers: 0 });
  return async (p, { secs = 0.05, slide = 0 } = {}) => {
    await send('touchStart', [{ id: 1, x: p.x, y: p.y }]);
    await g.step(1);
    if (slide) await send('touchMove', [{ id: 1, x: p.x + slide, y: p.y }]);
    await g.step(Math.ceil(secs * 60));
    await send('touchEnd', []);
    await g.step(4);
  };
}
function mouse(g) {
  return async (p, { secs = 0.05, slide = 0 } = {}) => {
    await g.page.mouse.move(p.x, p.y);
    await g.page.mouse.down();
    if (slide) await g.page.mouse.move(p.x + slide, p.y);
    await g.step(Math.ceil(secs * 60));
    await g.page.mouse.up();
    await g.step(4);
  };
}

const DEVICES = [
  ['iPad', touchDevice(1180, 820)], ['phone', touchDevice(390, 664)], ['computer', { viewport: { width: 1280, height: 800 } }],
];

for (const [name, device] of DEVICES) {
  for (const mode of ['kids', 'classic']) {
    await section(`${name}, ${mode}`, async () => {
      const g = await game(device, mode);
      const press = device.hasTouch ? finger(g, await g.context.newCDPSession(g.page)) : mouse(g);
      const lights = async (what, dx, dy, how) => {
        await g.fresh();
        const v = await g.part('vine');
        await press({ x: v.x + dx * v.tile, y: v.y + dy * v.tile }, how);
        const s = await g.state();
        ok(s.lit === 'vine' && !s.walks, `${what}: lit`);
      };
      await lights('a quick tap', 0, 0);
      await lights('a slow press', 0, 0, { secs: 1.2 });
      await lights('a shaky press', 0, 0, { secs: 0.4, slide: 18 });
      await lights('a slow press beside it', 1.3, 0, { secs: 0.7 });
      await lights('nearly two tiles to the left', -1.8, 0);
      await lights('nearly two tiles above', 0, -1.8);

      await press(await g.part('vine'), { secs: 0.8 });
      ok((await g.state()).lit === '', 'a slow press again takes the light back');

      // Lit, only a tap close to it counts, so walking past does not put it out.
      await g.fresh();
      const v = await g.part('vine');
      await press(v);
      await press({ x: v.x - 1.8 * v.tile, y: v.y });
      ok((await g.state()).lit === 'vine', 'a tap farther off does not take it back');

      await g.fresh();
      await press(v, { slide: 150 });
      ok((await g.state()).lit === '', 'a long swipe is no tap');
      await press({ x: v.x - 4 * v.tile, y: v.y }, { secs: 0.8 });
      const s = await g.state();
      ok(s.lit === '' && s.walks === (mode === 'kids'), mode === 'kids' ? 'a slow press on the floor walks there' : 'nor is the floor');

      // Every sprout and crystal that can be tapped from the start, in every room.
      let bad = '';
      const rooms = await g.page.evaluate(() => window.__s().shrine.rooms.length);
      for (let i = 0; i < rooms; i++) {
        await g.fresh(i);
        const ids = await g.page.evaluate(async () => {
          const E = await import('/js/shrine/engine.js');
          const s = window.__s();
          const { engine } = s.shrine;
          const eye = window.__shrine.staffEye(s.player);
          return [
            ...engine.sprouts.filter(p => !engine.lit.includes(p.id) && E.clearLine(s.world, eye, E.sproutPoint(p), E.plantCells(p))),
            ...engine.crystals.filter(p => E.clearLine(s.world, eye, { x: p.x + 0.5, y: p.y + 0.5 }, [p])),
          ].map(p => p.id);
        });
        for (const id of ids) {
          await g.fresh(i);
          await press(await g.part(id), { secs: 0.6 });
          const on = await g.page.evaluate(async (id) => (await import('/js/shrine/engine.js')).isOn(window.__s().shrine.engine, id), id);
          if (!on) bad += ` room ${i + 1} ${id}`;
        }
      }
      ok(!bad, 'every part in view from the start of its room answers a slow press' + bad);

      // Outside again a hold digs, as ever.
      const flags = await g.page.evaluate(() => { window.__shrine.leaveShrine(); window.__run(5); return window.__s().input._tapsOnly; });
      ok(flags === false, 'outside, a hold is a hold again');
      ok(!g.errors.length, 'nothing complained ' + g.errors.join(' | '));
      await g.context.close();
    });
  }
}

await finish('shrinetaps');
