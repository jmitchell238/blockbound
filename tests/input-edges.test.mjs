/**
 * The awkward ends of fingers, mouse and keys, in a real Chrome: a touch the
 * system takes away, a lift somewhere else, a second finger, the window losing
 * the keys, the page hidden, the screen turned. Afterwards nothing is still
 * moving, digging or pressed, and the next tap and key work as ever.
 */
import { open, touchDevice, handFrames, ok, section, finish } from './lib/gamePage.mjs';
import { setup, arena } from './lib/play.mjs';

/** A game with frames turned by hand, on a flat place, in `mode` controls. */
async function game(device, { mode = 'classic' } = {}) {
  const { context, page, errors } = await open(device, { before: (p) => p.addInitScript(handFrames) });
  await setup(page);
  const step = (n = 3) => page.evaluate((n) => window.__run(n), n);
  const fresh = async () => {
    await page.evaluate(async (mode) => {
      (await import('/js/save/save.js')).setControlMode(mode);
      const s = window.__s();
      s.ui.controlMode = s.input.controlMode = mode;
      s.ui.hideHud = false;
      s.ui.zoom = s.cam.zoom = 1;
    }, mode);
    await arena(page);
    await page.evaluate(() => {
      const s = window.__s();
      s.input.lastPointerType = null;
      s.input.pinching = false;
      window.__give(0, window.__m.B.DIRT, 20);
    });
    await step(30);
  };
  /** A tile's middle, `dx` along and `up` above the floor. */
  const tile = (dx, up) => page.evaluate(([dx, up]) => window.__client(window.__at.x + dx + 0.5, window.__at.floor - up + 0.5, true), [dx, up]);
  const stage = (x, y) => page.evaluate(([x, y]) => window.__client(x, y, false), [x, y]);
  const state = () => page.evaluate(() => {
    const s = window.__s();
    const i = s.input;
    return {
      x: s.player.x, y: s.player.y, pointerDown: i.pointerDown, holdMining: i.holdMining, stickX: i.stickX, stickY: i.stickY,
      jump: !!(i._touchJump || i._touchFlyUp), attack: !!i._touchAttack, pinching: i.pinching, zoom: s.cam.zoom,
      keys: Object.keys(i.keys).filter(k => i.keys[k]), walking: !!(i.left || i.right), mining: !!s.player.mining,
      queue: (i.kidsQueue || []).length, bag: s.ui.bagOpen, craft: s.ui.craftOpen, playing: document.body.classList.contains('is-playing'),
      ground: window.__tile(2, 0), air: window.__tile(2, 1), selected: s.inv.selected,
    };
  });
  const still = (s) => !s.pointerDown && !s.holdMining && !s.stickX && !s.stickY && !s.jump && !s.attack && !s.pinching && !s.keys.length && !s.walking && !s.mining;
  const atRest = async (name) => {
    await step(5);
    const s = await state();
    ok(still(s), `${name}: nothing is still pressed, moving or digging${still(s) ? '' : ' ' + JSON.stringify(s)}`);
    const before = s.x;
    await step(20);
    ok(Math.abs((await state()).x - before) < 0.3, `${name}: he stays where he is`);
  };
  const clean = async (name) => {
    const bad = await page.evaluate(() => document.getElementById('bbFatal')?.textContent || '');
    const all = errors.splice(0).concat(bad || []);
    ok(!all.length, `${name}: nothing complained${all.length ? ' | ' + all.join(' | ').slice(0, 500) : ''}`);
  };
  return { context, page, step, fresh, tile, stage, state, still, atRest, clean };
}

/** Fingers the test holds down itself, so they can be moved, canceled or left. */
async function fingers(t) {
  const cdp = await t.context.newCDPSession(t.page);
  const down = new Map();
  const send = async (type, changed) => {
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...down.entries()].map(([id, p]) => ({ id, x: p.x, y: p.y })), modifiers: 0 });
    await t.step(2);
  };
  return {
    async down(id, p) { down.set(id, p); await send('touchStart'); },
    async move(id, p) { down.set(id, p); await send('touchMove'); },
    // Chrome takes a touchEnd for all of them; one of several is lifted by leaving it out of a move.
    async up(id) { down.delete(id); await send(down.size ? 'touchMove' : 'touchEnd'); },
    /** The system takes every finger away. */
    async cancel() { down.clear(); await send('touchCancel'); },
  };
}

const hide = (page, hidden) => page.evaluate((hidden) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);
const blur = (page) => page.evaluate(() => window.dispatchEvent(new Event('blur')));
const middle = async (page, selector) => {
  const r = await page.evaluate((s) => document.querySelector(s).getBoundingClientRect().toJSON(), selector);
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
};
const slide = (p, dx, dy) => ({ x: p.x + dx, y: p.y + dy });

const touch = await game(touchDevice(844, 390));
const { page, step, fresh, tile, stage, state, atRest, clean } = touch;
const hand = await fingers(touch);
const STICK = () => stage(73, 400 - 100);

await section('A touch the system takes away', async () => {
  await fresh();
  await hand.down(1, await tile(2, 0));
  await step(30);
  ok((await state()).mining, 'a finger held on the ground digs');
  await hand.cancel();
  await atRest('canceled while digging');
  ok((await state()).ground !== 0, 'and the block is not dug');

  await fresh();
  await hand.down(1, await tile(2, 1));
  await hand.cancel();
  await step(10);
  ok((await state()).air === 0, 'canceled short of a tap, nothing is placed');

  await fresh();
  const s0 = await state();
  await hand.down(1, await STICK());
  await hand.move(1, slide(await STICK(), 60, 0));
  await step(15);
  ok((await state()).x > s0.x + 0.2, 'the stick walks him');
  await hand.cancel();
  await atRest('canceled on the stick');

  await fresh();
  await hand.down(1, await middle(page, '#btnBag'));
  await hand.cancel();
  ok(!(await state()).bag, 'canceled on the Bag button, it does not open');
  await hand.down(1, await middle(page, '#btnBag'));
  await hand.up(1);
  ok((await state()).bag, 'and a tap on it still does');

  // In a window: a drag along the list that is taken away is not a tap.
  await fresh();
  await page.evaluate(() => { const s = window.__s(); s.ui.craftOpen = true; s.ui.craftTab = 'all'; });
  await step(10);
  const row = await page.evaluate(() => {
    const h = window.__s().ui.craftHit.find(h => h.kind === 'select');
    return h && window.__client(h.x + h.w / 2, h.y + h.h / 2, false);
  });
  ok(!!row, 'there are recipes to swipe');
  await hand.down(1, row);
  await hand.move(1, slide(row, 0, -40));
  await hand.cancel();
  await step(40);
  ok(await page.evaluate(() => !window.__s().ui.craftSelected && window.__s().ui.craftOpen), 'canceled mid-swipe, no recipe is picked');
  await clean('canceled touches');
});

await section('A finger that leaves where it began', async () => {
  await fresh();
  const bag = await middle(page, '#btnBag');
  await hand.down(1, bag);
  await hand.move(1, slide(bag, -150, 90));
  await hand.up(1);
  ok(!(await state()).bag, 'down on the Bag button and lifted elsewhere: it does not open');

  await hand.down(1, await middle(page, '#btnBag'));
  // A window opens over the buttons (as a key or a second finger can) before the lift.
  await page.evaluate(() => { window.__s().ui.craftOpen = true; });
  await step(3);
  await hand.up(1);
  ok(!(await state()).bag && (await state()).craft, 'a button that has gone by the time the finger lifts does nothing');

  await fresh();
  await hand.down(1, await tile(2, 0));
  await hand.move(1, await middle(page, '#btnMenu'));
  await hand.up(1);
  ok((await state()).playing && await page.evaluate(() => !window.__s().paused), 'a finger from the world, lifted on Menu, stays in the world and does not pause');
  await atRest('lifted on a button');
  await clean('lifting elsewhere');
});

await section('Two fingers', async () => {
  // A window opened by one finger while another is on the world.
  for (const mode of ['classic', 'kids']) {
    await fresh();
    await page.evaluate((mode) => { window.__s().input.controlMode = window.__s().ui.controlMode = mode; }, mode);
    await hand.down(1, await tile(2, 0));
    await page.evaluate(() => { window.__s().ui.bagOpen = true; });
    await step(5);
    await hand.up(1);
    await page.evaluate(() => { window.__s().ui.bagOpen = false; });
    await step(30);
    await hand.down(1, await tile(2, 1));
    ok(!(await state()).pinching, `${mode}: after a lift over an open window, one finger is still one finger`);
    await hand.up(1);
    await step(30);
    ok((await state()).air !== 0 || (await state()).queue > 0, `${mode}: and its tap places a block`);
  }

  await fresh();
  const z = (await state()).zoom;
  const a = await stage(300, 180);
  await hand.down(1, a);
  await hand.move(1, slide(a, 30, 0));
  await hand.down(2, slide(a, 120, 0));
  await hand.move(2, slide(a, 260, 0));
  ok((await state()).zoom > z, 'a second finger while the first drags makes a pinch');
  await hand.up(1);
  await hand.up(2);
  await atRest('after a pinch');
  ok((await state()).air === 0, 'and neither finger placed anything');
  await clean('two fingers');
});

await section('The page hidden with fingers down', async () => {
  await fresh();
  await hand.down(1, await STICK());
  await hand.move(1, slide(await STICK(), 60, 0));
  await hand.down(2, await stage(844 * 400 / 390 - 60, 400 - 160));
  await hide(page, true);
  await hide(page, false);
  await atRest('stick and JUMP held');
  await hand.cancel();

  await fresh();
  await hand.down(1, await tile(2, 0));
  await step(20);
  await hide(page, true);
  await hide(page, false);
  await atRest('a finger digging');
  await hand.cancel();
  await hand.down(1, await tile(2, 1));
  ok(!(await state()).pinching, 'the next finger is not taken for a second one');
  await hand.up(1);
  await step(30);
  ok((await state()).air !== 0, 'and taps work again');
  await clean('hidden with fingers down');
});

await section('The screen turned with a finger down', async () => {
  await fresh();
  await hand.down(1, await tile(2, 0));
  await step(15);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.body.classList.contains('portrait'), null, { polling: 50 });
  await step(5);
  await hand.up(1);
  await atRest('turned while digging');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => document.body.classList.contains('landscape'), null, { polling: 50 });
  await step(5);
  await clean('turning');
});

await touch.context.close();

// ── A computer ──────────────────────────────────────────────────────────────
const pc = await game({ viewport: { width: 1000, height: 640 } });
{
  const { page, step, fresh, tile, stage, state, atRest, clean } = pc;
  const at = async (p) => page.mouse.move(p.x, p.y);
  const mouseDown = async (p, button = 'left') => { await at(p); await page.mouse.down({ button }); await step(2); };
  const mouseUp = async (button = 'left') => { await page.mouse.up({ button }); await step(2); };

  await section('The mouse let go somewhere else', async () => {
    for (const [where, to] of [['on the Menu button', () => middle(page, '#btnMenu')], ['off the picture', async () => ({ x: 500, y: 2 })]]) {
      await fresh();
      await mouseDown(await tile(2, 0));
      await step(20);
      ok((await state()).mining, `held on the ground, he digs (then let go ${where})`);
      await at(await to());
      await mouseUp();
      ok((await state()).playing && await page.evaluate(() => !window.__s().paused), 'still in the world, not paused');
      await atRest('let go ' + where);
    }
    await fresh();
    await mouseDown(await tile(2, 1));
    await at(await middle(page, '#btnBag'));
    await mouseUp();
    ok(!(await state()).bag && (await state()).air === 0, 'a press on the world let go on Bag: no window, no block');

    await fresh();
    await mouseDown(await middle(page, '#btnBag'));
    await at(await tile(2, 1));
    await mouseUp();
    ok(!(await state()).bag && (await state()).air === 0, 'a press on Bag let go on the world does neither');
    await mouseDown(await middle(page, '#btnBag'));
    await mouseUp();
    ok((await state()).bag, 'and a click on Bag opens it');
    await clean('mouse let go elsewhere');
  });

  await section('Keys, repeated, and taken away', async () => {
    await fresh();
    await page.keyboard.down('d');
    await page.keyboard.down(' ');
    await step(10);
    ok((await state()).walking, 'd walks him');
    await blur(page);
    await atRest('the window lost the keys');
    await page.keyboard.up('d');
    await page.keyboard.up(' ');
    const x = (await state()).x;
    await page.keyboard.down('a');
    await step(15);
    await page.keyboard.up('a');
    ok((await state()).x < x - 0.3, 'and keys work on coming back');

    await fresh();
    await page.keyboard.down('d');
    await step(5);
    await hide(page, true);
    await hide(page, false);
    await atRest('the page hidden with a key down');
    await page.keyboard.up('d');

    await fresh();
    await page.keyboard.down('e');
    await step(3);
    for (let i = 0; i < 5; i++) { await page.keyboard.down('e'); await step(2); }
    ok((await state()).bag, 'a held Backpack key opens it once, without flicking');
    await page.keyboard.up('e');
    await page.keyboard.press('Escape');
    await step(3);
    ok(!(await state()).bag, 'Esc closes it');

    await fresh();
    await page.keyboard.down('d');
    await page.keyboard.down('a');
    await page.keyboard.up('d');
    await page.keyboard.up('a');
    await atRest('two keys let go out of order');
    await clean('keys');
  });

  await section('A key never puts one window on another', async () => {
    const things = ['CHEST', 'WORKBENCH', 'FURNACE', 'HOUSE_SIGN', 'PORTAL'];
    const openOnes = () => page.evaluate(() => ['bagOpen', 'craftOpen', 'creativeOpen', 'chestOpen', 'portalOpen', 'folkOpen', 'awardsOpen', 'mapOpen']
      .filter(k => window.__s().ui[k]));
    for (const first of ['bagOpen', 'craftOpen', 'awardsOpen']) {
      const two = [];
      for (const thing of things) {
        await fresh();
        await page.evaluate((thing) => {
          const s = window.__s();
          const { B, W } = window.__m;
          if (thing !== 'PORTAL') { window.__set(1, 1, B[thing]); return; }
          for (let dx = 1; dx <= 2; dx++) for (let up = 1; up <= 3; up++) window.__set(dx, up, B.AIR);
          import('/js/interact/portals.js').then(p => p.placePortal(s.world, W.wrapX(window.__at.x + 1), window.__at.floor - 1));
        }, thing);
        await step(5);
        await page.evaluate((first) => { window.__s().ui[first] = true; }, first);
        await step(5);
        await page.keyboard.press('f');
        await step(5);
        const open = await openOnes();
        if (open.length > 1) two.push(`${thing}: ${open}`);
        await page.evaluate(() => { const ui = window.__s().ui; ui.bagOpen = ui.craftOpen = ui.awardsOpen = false; ui.chestOpen = ui.portalOpen = ui.folkOpen = null; });
      }
      ok(!two.length, `F with ${first.replace('Open', '')} open, beside a thing to use: one window at most${two.length ? ' | ' + two.join('; ') : ''}`);
    }
    await fresh();
    await page.evaluate(() => { const s = window.__s(); s.difficultyId = 'creative'; s.ui.awardsOpen = true; });
    await step(3);
    await page.keyboard.press('g');
    await step(3);
    ok((await openOnes()).join() === 'creativeOpen', 'the Creative key over Achievements shows only the blocks');
    await page.evaluate(() => { const s = window.__s(); s.difficultyId = 'normal'; s.ui.creativeOpen = false; });
    await clean('one window');
  });

  await section('F3 with the builds list up', async () => {
    await fresh();
    await page.evaluate(async () => {
      (await import('/js/save/save.js')).setDebugEnabled(true);
      document.getElementById('prefabsPanel').classList.remove('hidden');
    });
    await page.keyboard.press('F3');
    await page.waitForSelector('#debugPanel:not(.hidden)');
    await step(3);
    ok(await page.evaluate(() => document.getElementById('prefabsPanel').classList.contains('hidden')), 'the debug menu takes its place, not behind it');
    await page.click('#btnDebugClose');
    await step(3);
    await page.evaluate(async () => (await import('/js/save/save.js')).setDebugEnabled(false));
    await clean('F3');
  });

  await section('The wheel', async () => {
    await fresh();
    await at(await stage(500, 385));
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(100);
    await step(3);
    ok((await state()).selected === 1, 'over the hotbar it steps one slot');
    await at(await tile(3, 3));
    await page.mouse.wheel(0, -100);
    await page.waitForTimeout(100);
    await step(3);
    ok((await state()).selected === 0, 'over the game it steps back');
    await page.evaluate(() => { window.__s().ui.awardsOpen = true; });
    await step(5);
    const scroll = () => page.evaluate(() => window.__s().ui.awardsScroll);
    await at(await stage(400, 200));
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(100);
    await step(20);
    ok(await scroll() > 0 && (await state()).selected === 0, 'over a window it scrolls the list and leaves the hotbar');
    await clean('wheel');
  });

  await section('The right button', async () => {
    await fresh();
    await mouseDown(await tile(2, 0), 'right');
    await step(20);
    await mouseUp('right');
    await atRest('a long right click');
    await mouseDown(await middle(page, '#btnBag'), 'right');
    await mouseUp('right');
    ok(!(await state()).bag, 'it does not press the screen buttons');
    ok(await page.evaluate(() => !document.getElementById('cv').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))),
      'no menu of the browser over the game');
    await clean('right click');
  });
}
await pc.context.close();

await finish('input edge');
