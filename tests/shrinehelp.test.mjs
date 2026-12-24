/** The help light: when it comes, what it says, what it points at, and tapping it. */
import { load, ok, section, failures, GC, input, release } from './lib/arena.mjs';
import { E, S, SHRINES, frame, until, enter, outsideWorld, col } from './lib/shrine.mjs';

const H = await load('js/shrine/help.js');
const K = await load('js/input/keys.js');
const { BLOCK_META } = await load('js/content/blocks.js');
const isSolid = (world, x, y) => BLOCK_META[world.tiles[y * world.w + x]].solid;
const T = await load('js/session/debugTools.js');

const ROOMS = SHRINES.forest.rooms.length;
const wait = (s, secs) => until(s, () => false, secs);
const press = (s) => { input.helpPressed = true; frame(); return H.words(s.shrine.help, s.shrine.rooms[s.shrine.room]); };

await outsideWorld();

await section('It comes after four minutes in one room, and not before', () => {
  ok(H.HELP_AFTER === 240, 'four minutes');
  const s = enter('classic', 1);
  const sh = s.shrine;
  ok(!sh.help.ready && press(s) === '', 'asked early, by key: nothing');
  until(s, () => false, 100);
  input.pauseToggle = true;
  wait(s, 200);
  input.pauseToggle = true;
  frame();
  ok(!sh.help.ready && sh.roomT < 101, `a pause does not count (${sh.roomT.toFixed(1)} s)`);
  sh.roomT = H.HELP_AFTER - 1;
  sh.reset();
  wait(s, 0.5);
  ok(!sh.help.ready && sh.roomT > H.HELP_AFTER - 1, 'Reset does not start the wait over');
  wait(s, 0.6);
  ok(sh.help.ready && sh.help.step === 0 && H.words(sh.help, sh.rooms[1]) === '', 'there, and quiet until asked');
  sh.goto(2);
  ok(!sh.help.ready && sh.roomT === 0, 'another room starts over');
  sh.goto(1);
  ok(!sh.help.ready, 'and so does coming back');
  S.leaveShrine();
});

await section('Three helps, then the third again', () => {
  const s = enter('classic', 1);
  const sh = s.shrine;
  sh.helpNow();
  frame();
  const room = sh.rooms[1];
  const said = [press(s), press(s), press(s), press(s), press(s)];
  ok(said[0] === room.hints[0] && said[1] === room.hints[1] && said[2] === room.hints[2] && said[3] === said[2] && said[4] === said[2], said.slice(0, 3).join(' / '));
  wait(s, H.SAY_SECS + 0.5);
  ok(H.words(sh.help, room) === '' && sh.help.ready, 'the words go; the light stays');
  ok(press(s) === room.hints[2], 'asked again: the third');
  sh.reset();
  ok(H.words(sh.help, room) === '' && sh.help.step === 3 && sh.help.ready, 'Reset quiets it and keeps the count');
  S.leaveShrine();
});

await section('Every room has its three, and everything it points at is there', () => {
  const s = enter('classic', 0);
  for (let i = 0; i < ROOMS; i++) {
    s.shrine.goto(i);
    const room = s.shrine.rooms[i];
    const { engine } = s.shrine;
    const words = [...room.hints, ...room.show.slice(1).map(q => q.say)];
    ok(room.hints.length === 3 && words.every(w => typeof w === 'string' && w.length > 8 && w.length <= 70), `${room.id}: three hints, short`);
    const real = room.show.every((step) => {
      if (step.stand) {
        const x = room.x0 + step.stand[0];
        const y = room.y0 + step.stand[1];
        return step.stand[0] > 0 && step.stand[0] < room.w - 1 && step.stand[1] < room.h - 1
          // A push is shown where the log is or must go.
          && (step.log != null || (!isSolid(s.world, x, y) && isSolid(s.world, x, y + 1)));
      }
      return step.part === 'staff' ? !!engine.pedestal : !!(E.sproutById(engine, step.part) || E.crystalById(engine, step.part));
    });
    ok(room.show.length > 0 && real, `${room.id}: ${room.show.map(q => q.part ?? 'spot ' + q.stand).join(', ')}`);
  }
  S.leaveShrine();
});

await section('Doing only what the light shows finishes every room', () => {
  for (let i = 0; i < ROOMS; i++) {
    const s = enter('kids', i);
    const sh = s.shrine;
    sh.helpNow();
    frame();
    press(s);
    press(s);
    const done = () => sh.room !== i || !!sh.ending;
    const did = [];
    for (let go = 0; go < 30 && !done(); go++) {
      press(s);
      const at = H.pointAt(sh.help, sh.engine);
      const to = at.ring || at.spot;
      const tile = { tx: Math.floor(to.x), ty: Math.floor(at.ring ? to.y : to.y - 1) };
      // A bud on a lip is pointed at just above its own cell.
      const part = at.ring && E.targetAt(sh.engine, tile.tx, tile.ty);
      input.tapPlace = tile;
      did.push(at.ring ? 'tap ' + (part?.id ?? '?') : 'go ' + (tile.tx - sh.rooms[i].x0));
      const was = sh.help.at;
      frame();
      until(s, () => done() || sh.help.at > was, at.ring ? 2 : 8);
      wait(s, 1.5);
    }
    ok(done(), `${SHRINES.forest.rooms[i].id}: ${did.join(', ')}${done() ? '' : ' (stuck at column ' + col(s).toFixed(1) + ')'}`);
  }
});

await section('The key, and the debug menu', async () => {
  const map = K.defaultKeys();
  ok(map.help === 'l' && K.actionFor(map, 'l') === 'help' && new Set(Object.values(map)).size === K.ACTIONS.length, 'L, which did nothing before');
  const mine = K.keyMap({ jump: 'l' });
  ok(mine.jump === 'l' && mine.help !== 'l' && new Set(Object.values(mine)).size === K.ACTIONS.length, `keys saved with L taken keep it (help: ${mine.help})`);
  const s = enter('classic', 0);
  release();
  const r = await T.runDebug(s, 'helpNow', true);
  frame();
  ok(r.ok && s.shrine.help.ready, 'Show the help light now');
  S.leaveShrine();
  ok((await T.runDebug(GC.getSession(), 'helpNow', true)).msg === 'Only in a shrine', 'only in a shrine');
});

// ── In the real game ────────────────────────────────────────────────────────

const P = await import('./lib/gamePage.mjs');
const SHAPES = [[P.touchDevice(390, 600), '390x600'], [{ viewport: { width: 640, height: 400 } }, '640x400'], [P.touchDevice(1180, 820), '1180x820']];
for (const [shape, size] of SHAPES) {
  await P.section(`The light at ${size}`, async () => {
    const { context, page, errors, go } = await P.open(shape);
    const get = (f, a) => page.evaluate(f, a);
    await get(async () => (await import('/js/shrine/session.js')).enterShrine('forest', 0));
    await P.until(page, () => window.__s().shrine?.draw && window.__s().player.onGround);
    P.ok(await page.isHidden('#btnShrineHelp'), 'not there at first');
    await get(() => window.__s().shrine.helpNow());
    await page.waitForSelector('#btnShrineHelp', { state: 'visible' });

    // Where it is, and every set of words, in every room.
    const bad = await get(async () => {
      const C = await import('/js/core/constants.js');
      const L = await import('/js/render/hudLayout.js');
      const V = await import('/js/shrine/view.js');
      const D = await import('/js/render/shrineDraw.js');
      const H = await import('/js/shrine/help.js');
      const { BLOCK } = await import('/js/content/blocks.js');
      const { getTile } = await import('/js/world/index.js');
      const { W } = C;
      const Hh = C.H;
      const s = window.__s();
      const out = [];
      const cv = document.getElementById('cv').getBoundingClientRect();
      const k = cv.width / W;
      const b = document.getElementById('btnShrineHelp').getBoundingClientRect();
      const light = { x: (b.x - cv.x) / k, y: (b.y - cv.y) / k, w: b.width / k, h: b.height / k };
      if (Math.min(b.width, b.height) < 43.5) out.push('small: ' + b.width);
      const over = (a, r) => a.x < r.x + r.w - 0.5 && a.x + a.w > r.x + 0.5 && a.y < r.y + r.h - 0.5 && a.y + a.h > r.y + 0.5;
      const places = L.shrineButtons(W, Hh);
      for (const name of ['menu', 'debug', 'reset', 'leave']) if (over(light, places[name])) out.push('on ' + name);
      if (s.ui.showTouch) for (const c of [L.STICK, L.JUMP]) {
        const x = c === L.STICK ? L.STICK.x : W - L.JUMP.right;
        if (Math.hypot(light.x + light.w / 2 - x, light.y + light.h / 2 - (Hh - c.up)) < 52 + light.w / 2) out.push('on a pad');
      }
      // Over no open cell of any room, so it hides nothing to see or tap.
      for (const room of s.shrine.rooms) {
        const area = V.roomArea(room, !!s.ui.showTouch);
        const ts = C.TILE * area.zoom;
        const left = area.x + (area.w - room.w * ts) / 2;
        const top = area.y + (area.h - room.h * ts) / 2;
        for (let y = 0; y < room.h; y++) {
          for (let x = 0; x < room.w; x++) {
            const open = getTile(s.world, room.x0 + x, room.y0 + y) !== BLOCK.SHRINE_WALL;
            if (open && over(light, { x: left + x * ts, y: top + y * ts, w: ts, h: ts })) out.push(`over ${room.id} ${x},${y}`);
          }
        }
      }
      const ctx = document.createElement('canvas').getContext('2d');
      for (const room of s.shrine.rooms) {
        const all = [...room.hints, ...room.show.slice(1).map(q => q.say), H.AT_THE_DOOR];
        for (const text of all.flatMap(t => [t, t.replace('Tap', 'Click').replace(' tap ', ' click ')])) {
          for (const low of [false, true]) {
            const r = D.helpBubble(ctx, text, low);
            ctx.font = '800 17px system-ui';
            const fits = r.lines.length <= 3 && r.lines.every(line => ctx.measureText(line).width <= r.w - 20)
              && r.lines.join(' ') === text && r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= Hh && !over(r, light);
            if (!fits) out.push(`${room.id} "${text}"`);
          }
        }
      }
      return out;
    });
    P.ok(!bad.length, 'clear of everything, 44 px or more, and all words inside their box: ' + bad.slice(0, 5).join('; '));

    // A tap on it is only for it. The staff in hand, so a tap could shine.
    await get(() => { window.__s().shrine.goto(1); window.__s().shrine.helpNow(); });
    await P.until(page, () => window.__s().player.onGround);
    await page.waitForSelector('#btnShrineHelp', { state: 'visible' });
    const state = () => get(() => {
      const s = window.__s();
      return { x: s.player.x, y: s.player.y, lit: s.shrine.engine.lit.join(), move: !!s.input.moveTarget, step: s.shrine.help.step };
    });
    const was = await state();
    for (let n = 1; n <= 4; n++) {
      // A play button takes no second press within a third of a second.
      await page.waitForTimeout(400);
      await go('#btnShrineHelp');
      await P.until(page, (n) => window.__s().shrine.help.step === Math.min(3, n), n);
      await P.frames(page);
    }
    const now = await state();
    P.ok(now.x === was.x && now.y === was.y && now.lit === was.lit && !now.move && now.step === 3, 'it never walks or shines: ' + JSON.stringify(now));
    if (!shape.hasTouch) {
      await get(() => { window.__s().shrine.help.t = 0; });
      await page.keyboard.press('l');
      await P.until(page, () => window.__s().shrine.help.t > 0);
      P.ok(await page.textContent('#btnShrineHelp .key') === 'L' && await page.isVisible('#btnShrineHelp .key'), 'L asks too, and is shown on it');
    }
    await go('#btnLeaveShrine');
    await P.until(page, () => !window.__s().shrine);
    await P.frames(page);
    P.ok(await page.isHidden('#btnShrineHelp'), 'gone outside');

    // The one question at the door.
    await get(async () => {
      window.__s().world.meta.shrines = { forest: { room: 4, done: 1, best: 99 } };
      (await import('/js/ui/shrineDoor.js')).openShrineDoor('forest');
    });
    await page.waitForSelector('#shrinePanel', { state: 'visible' });
    const sizes = await get(() => ['btnShrineGoOn', 'btnShrineAgain', 'btnShrineNotNow'].map((id) => {
      const e = document.getElementById(id);
      const r = e.getBoundingClientRect();
      return { h: Math.min(r.height, r.width), in: r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, fits: e.scrollWidth <= e.clientWidth + 1 };
    }));
    P.ok(sizes.every(q => q.h >= 43.5 && q.in && q.fits) && await page.textContent('#btnShrineGoOn') === 'Go on from room 5', 'two big buttons and a Close, all on screen');
    const clock = () => get(() => window.__s().world.meta.clock);
    const held = await clock();
    await page.waitForTimeout(400);
    P.ok(await clock() === held, 'the game waits');
    if (shape.hasTouch) await go('#btnShrineNotNow');
    else await page.keyboard.press('Escape');
    P.ok(await page.isHidden('#shrinePanel') && await get(() => !window.__s().shrine && !window.__s().paused), 'closed, still outside');
    for (const [button, room] of [['#btnShrineGoOn', 4], ['#btnShrineAgain', 0]]) {
      await get(async () => {
        window.__s().world.meta.shrines = { forest: { room: 4, done: 1, best: 99 } };
        (await import('/js/ui/shrineDoor.js')).openShrineDoor('forest');
      });
      await go(button);
      await P.until(page, () => window.__s().shrine);
      P.ok(await get(() => window.__s().shrine.room) === room && await page.isHidden('#shrinePanel'), `${button}: room ${room + 1}`);
      // A play button takes no second press within a third of a second.
      await page.waitForTimeout(400);
      await go('#btnLeaveShrine');
      await P.until(page, () => !window.__s().shrine);
      await P.frames(page);
    }
    P.ok(!errors.length, 'no errors: ' + errors.join(' | '));
    await context.close();
  });
}
P.ok(!failures(), `no failures above (${failures()})`);
await P.finish('shrinehelp');
