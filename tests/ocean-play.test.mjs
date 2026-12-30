/**
 * A sea played as a child plays it: down the beach, into the boat, over to the
 * island and the far shore, down to the sunken ship and its chest and up again,
 * once with fingers and once with keys. Then what the water looks like (bb-836).
 */
import path from 'path';
import { section, finish, SHOTS } from './lib/gamePage.mjs';
import { start, ok } from './lib/play.mjs';

const t = await start();
const { page, context, button, clean } = t;
const get = (fn, arg) => page.evaluate(fn, arg);
const cdp = await context.newCDPSession(page);
const picture = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };

await get(() => {
  const s = window.__s();
  const w = s.world;
  const o = w.land.oceans[0];
  const WID = w.w;
  window.__sea = { o, left: o.x - o.half, right: o.x + o.half, isle: o.islands[0], wreck: o.wreck };
  /** Put him somewhere far off, to save the walk. */
  window.__put = (x, y) => {
    Object.assign(s.player, { x, y, vx: 0, vy: 0, fallDist: 0, inBoat: false });
    s.cam.x = x;
    s.cam.y = y - 1;
    s.input.moveTarget = null;
    s.input.kidsQueue = [];
    window.__run(20);
  };
  /** The height he stands at on the ground of column x. */
  window.__ground = (x) => w.surface[((Math.floor(x) % WID) + WID) % WID] + 1;
  /**
   * Turn frames until `test` is true or he has not moved for `still` of them.
   * Noon all the way, so nothing comes out to bother him.
   */
  window.__until = (test, max, still = 90) => {
    const done = new Function('s', 'p', 'return ' + test);
    const p = s.player;
    let at = [p.x, p.y];
    let same = 0;
    for (let i = 0; i < max; i++) {
      s.timeOfDay = 0.5;
      s.ents.hostiles.length = 0;
      if (done(s, p)) return true;
      window.__run(1);
      if (Math.hypot(p.x - at[0], p.y - at[1]) > 0.3) { at = [p.x, p.y]; same = 0; } else if (++same > still) return false;
    }
    return !!done(s, p);
  };
});
const sea = await get(() => window.__sea);
const until = (test, max = 900, still) => get(([test, max, still]) => window.__until(test, max, still), [test, max, still]);
const where = () => get(() => {
  const p = window.__s().player;
  return `(${p.x.toFixed(1)}, ${p.y.toFixed(1)}${p.inBoat ? ' aboard' : ''}${p.onGround ? ' standing' : ''})`;
});

// ---------------------------------------------------------- the two ways to play

/** Where a finger goes on the picture for the stick and the JUMP pad. */
const pads = () => get(() => {
  const { C, hud } = window.__m;
  return {
    stick: window.__client(70, C.H - 160, false),
    reach: window.__client(70 + 48, C.H - 160, false).x - window.__client(70, C.H - 160, false).x,
    jump: window.__client(C.W - 70, C.H - 160, false),
  };
});

let thumbs = [];
const touch = {
  name: 'touch',
  /** Hold the stick `dir` (-1, 0, 1) and, with `jump`, the JUMP pad. */
  async hold(dir, jump) {
    await touch.release();
    const at = await pads();
    if (dir) thumbs.push({ id: 1, x: at.stick.x, y: at.stick.y, to: at.stick.x + dir * at.reach });
    if (jump) thumbs.push({ id: 2, x: at.jump.x, y: at.jump.y });
    if (!thumbs.length) return;
    const points = (moved) => thumbs.map(p => ({ id: p.id, x: moved && p.to ? p.to : p.x, y: p.y }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(false) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(true) });
  },
  async release() {
    if (!thumbs.length) return;
    thumbs = [];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await get(() => window.__run(1));
  },
  /** The action button: Launch, Leave or Chest. */
  async act() {
    await button('#btnTouchAct', 3);
  },
};

const keys = {
  name: 'keys',
  async hold(dir, jump) {
    await keys.release();
    if (dir) await page.keyboard.down(dir > 0 ? 'd' : 'a');
    if (jump) await page.keyboard.down('Space');
  },
  async release() {
    for (const k of ['d', 'a', 'Space']) await page.keyboard.up(k);
    await get(() => window.__run(1));
  },
  async act() {
    await get(() => window.__run(30));
    await page.keyboard.press('f');
    await get(() => window.__run(3));
  },
};

/**
 * Hold on toward column `x`, jumping when something is in the way, as a child
 * does. False if he stops getting nearer.
 */
async function go(how, dir, test, max = 2400) {
  await how.hold(dir);
  let tries = 0;
  for (;;) {
    if (await until(test, max, 45)) break;
    if (++tries > 6) { await how.release(); return false; }
    await how.hold(dir, true);
    await until(test, 40, 1000);
    await how.hold(dir);
  }
  await how.release();
  return true;
}

async function journey(how) {
  const { left, right, isle, wreck, o } = sea;
  await get(() => {
    const s = window.__s();
    s.inv.hotbar.fill(null);
    s.inv.hotbar[0] = { id: 'boat', count: 1 };
    s.inv.selected = 0;
    s.player.hp = s.player.maxHp;
  });

  // Down the beach on foot.
  await get((x) => window.__put(x + 0.5, window.__ground(x)), left - 8);
  ok(await go(how, 1, `p.x > ${left + 0.5}`), `${how.name}: walks down the beach to the water ${await where()}`);
  await picture(how.name + '-beach');

  // Into the boat.
  await get(() => window.__run(30));
  if (how === touch) {
    const label = await page.textContent('#btnTouchAct .lbl');
    ok(label === 'Launch' || label === 'Leave', `touch: the button offers the boat (${label})`);
  }
  if (!await get(() => window.__s().player.inBoat)) await how.act();
  ok(await get(() => window.__s().player.inBoat), `${how.name}: the boat is launched ${await where()}`);

  // Over to the island.
  ok(await go(how, 1, `p.x > ${isle.x - isle.half - 4} || !p.inBoat`), `${how.name}: sails to the island ${await where()}`);
  await picture(how.name + '-island');
  if (await get(() => window.__s().player.inBoat)) await how.act();
  ok(await go(how, 1, `p.onGround && !p.inBoat && p.x > ${isle.x - 1} && p.y <= ${o.top}`),
    `${how.name}: gets out and walks up onto the island ${await where()}`);

  // Across it, afloat again, and on to the far shore.
  ok(await go(how, 1, `p.x > ${isle.x + isle.half + 1.5} && p.y >= ${o.top}`), `${how.name}: walks down the other side ${await where()}`);
  await get(() => window.__run(30));
  if (!await get(() => window.__s().player.inBoat)) await how.act();
  ok(await get(() => window.__s().player.inBoat), `${how.name}: launches again from the island ${await where()}`);
  ok(await go(how, 1, `p.x > ${right - 6} || !p.inBoat`), `${how.name}: sails to the far shore ${await where()}`);
  if (await get(() => window.__s().player.inBoat)) await how.act();
  ok(await go(how, 1, `p.onGround && !p.inBoat && p.x > ${right + 2} && p.y <= ${o.top}`),
    `${how.name}: walks up out of the sea ${await where()}`);
  ok(await get(() => window.__s().inv.hotbar.some(q => q && q.id === 'boat')), `${how.name}: and still has his boat`);

  // Down to the ship: in from the side its bow is broken open.
  const chest = await get(() => {
    const w = window.__s().world;
    const { wreck } = window.__sea;
    for (let y = wreck.y - wreck.high; y <= wreck.y; y++) {
      for (let x = wreck.x; x < wreck.x + wreck.wide; x++) if (w.tiles[x + y * w.w] === window.__m.B.CHEST) return { x, y };
    }
    return null;
  });
  const side = chest.x - wreck.x < wreck.wide / 2 ? 1 : -1; // which side is open
  const outside = side > 0 ? wreck.x + wreck.wide + 1.5 : wreck.x - 1.5;
  await get(([x, y]) => window.__put(x, y), [outside, o.top + 0.6]);
  ok(await until(`p.y > ${wreck.y + 0.9}`, 1500), `${how.name}: sinks to the sea bed ${await where()}`);
  ok(await go(how, -side, `Math.abs(p.x - ${chest.x + 0.5}) < 1.6 && p.y > ${wreck.y - 1.5}`),
    `${how.name}: swims into the ship to the chest ${await where()}`);
  await picture(how.name + '-wreck');
  if (how === touch) {
    await get(() => window.__run(30));
    const at = await get(([x, y]) => window.__client(x + 0.5, y + 0.5, true), [chest.x, chest.y]);
    await page.touchscreen.tap(at.x, at.y);
    await get(() => window.__run(10));
  } else {
    await how.act();
  }
  ok(await until('!!s.ui.chestOpen', 300), `${how.name}: opens the chest`);
  ok(await get(() => !!window.__s().ui.chestOpen && window.__s().ui.chestOpen.slots.some(Boolean)), `${how.name}: and there is something in it`);
  await picture(how.name + '-chest');
  if (how === touch) {
    await get(() => { window.__s().ui.chestOpen = null; window.__run(30); });
  } else {
    await page.keyboard.press('Escape');
    await get(() => window.__run(10));
  }
  ok(await get(() => !window.__s().ui.chestOpen), `${how.name}: and shuts it`);

  // Out of the ship and up.
  ok(await go(how, side, side > 0 ? `p.x > ${outside}` : `p.x < ${outside}`), `${how.name}: swims back out of the ship ${await where()}`);
  await how.hold(0, true);
  ok(await until(`p.y < ${o.top + 1.2}`, 2400), `${how.name}: swims to the top ${await where()}`);
  await how.release();
  await picture(how.name + '-surface');

  // To the near beach and out.
  await get((x) => window.__put(x + 0.5, window.__sea.o.top + 0.6), left + 8);
  await how.hold(-1, true);
  const out = await until(`p.onGround && p.x < ${left - 1} && p.y <= ${o.top + 0.01}`, 900, 120);
  await how.release();
  ok(out, `${how.name}: swims to the beach and gets out ${await where()}`);
  const hp = await get(() => [window.__s().player.hp, window.__s().player.maxHp, window.__s().player.hunger]);
  ok(hp[0] >= hp[1], `${how.name}: nothing hurt him (${hp})`);
}

for (const how of [touch, keys]) {
  await section('a voyage with ' + how.name, () => journey(how));
  await how.release();
  await clean(how.name);
}

// ------------------------------------------------------------- what it looks like

/**
 * A pool of our own out in the deep, with things standing in it. Columns are
 * counted from the sea's middle, rows from its top.
 */
await get(() => {
  const s = window.__s();
  const { W, B, C } = window.__m;
  const { o } = window.__sea;
  const x0 = o.x;
  const set = (dx, dy, id) => W.setTile(s.world, x0 + dx, o.top + dy, id);
  for (let dx = -14; dx <= 14; dx++) {
    for (let dy = -9; dy <= 20; dy++) set(dx, dy, dy < 0 ? B.AIR : dy < 14 ? B.WATER : B.STONE);
  }
  set(-6, 13, B.CHEST);
  set(-4, 0, B.PLATFORM); // half in the water, at the surface
  set(-2, 6, B.PLATFORM);
  for (let dx = 1; dx <= 3; dx++) set(dx, 5, B.PLANKS);
  set(8, -1, B.PLATFORM); // above the water, and must stay dry
  s.ui.hideHud = true;
  Object.assign(s.ents, { animals: [], hostiles: [], critters: [], drops: [], fish: [] });
  s.ui.fishT = 1e9;
  window.__look = (dx, dy, rain = 0, day = 0.5) => {
    s.ents.fish = [];
    s.ui.weather = rain;
    s.ui.precip = 'rain';
    s.timeOfDay = day;
    s.player.x = x0 + 20.5;
    s.player.y = o.top;
    s.cam.x = x0 + dx + 0.5;
    s.cam.y = o.top + dy + 0.5;
    s.ui.toast = '';
  };
  /** The colour a part (fx, fy) of the way across and down a cell of the pool. */
  window.__dot = (dx, dy, fx = 0.5, fy = 0.5) => {
    const ts = C.TILE * (s.cam.zoom || 1);
    const x = C.W / 2 + W.wrapDeltaX(s.cam.x, x0 + dx + fx) * ts;
    const y = C.H / 2 + (o.top + dy + fy - s.cam.y) * ts;
    return Array.from(window.__picture({ x, y, w: 1, h: 1 }).data.slice(0, 3));
  };
  window.__gap = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  window.__run(120);
});

await section('water behind what does not fill its cell', async () => {
  const gaps = await get(() => {
    const beside = (dx, dy, fx, fy) => window.__gap(window.__dot(dx, dy, fx, fy), window.__dot(dx - 1, dy, fx, fy));
    window.__look(-5, 12);
    const chest = beside(-6, 13, 0.06, 0.08);
    window.__look(-2, 6);
    const platform = beside(-2, 6, 0.5, 0.75);
    const under = beside(-2, 7, 0.5, 0.2);
    window.__look(1, 7);
    const deck = beside(1, 6, 0.3, 0.3);
    window.__look(-4, 1);
    const top = beside(-4, 0, 0.5, 0.75);
    return { chest, platform, under, deck, top };
  });
  ok(gaps.chest < 24, `round a chest on the bed is water (${gaps.chest})`);
  ok(gaps.platform < 24, `and under a platform's boards (${gaps.platform})`);
  ok(gaps.under < 24, `the water below a platform is as deep as beside it (${gaps.under})`);
  ok(gaps.deck < 24, `and so is the water below a deck (${gaps.deck})`);
  ok(gaps.top < 40, `a platform half in the water has water behind it (${gaps.top})`);
  const line = await get(() => {
    window.__look(-4, 1);
    // The palest thing near the surface line, in the platform's cell and beside it.
    const pale = (dx) => Math.max(...Array.from({ length: 12 }, (_, i) => window.__dot(dx, 0, 0.5, 0.04 + i * 0.012)[0]));
    window.__look(8, 0);
    const high = window.__dot(8, -1, 0.5, 0.75);
    const sky = window.__dot(9, -1, 0.5, 0.75);
    window.__look(-4, 1);
    return { through: pale(-4), open: pale(-5), dry: window.__gap(high, sky) };
  });
  ok(line.through > 150 && line.open > 150, `the surface line runs through it (${line.through}, ${line.open})`);
  ok(line.dry < 40, `a platform above the water has none behind it (${line.dry})`);
  await get(() => window.__look(-2, 5));
  await get(() => window.__run(2));
  await picture('pool');
});

await section('deep water is one even blue', async () => {
  const step = await get(() => {
    window.__look(6, 9);
    let most = 0;
    let last = null;
    for (let i = 0; i < 120; i++) {
      const c = window.__dot(6, 7, 0.5, i / 24);
      if (last) most = Math.max(most, window.__gap(c, last));
      last = c;
    }
    return most;
  });
  ok(step <= 4, `no stripe from row to row (${step})`);
});

await section('rain, snow and the night sky stop at the top of the water', async () => {
  for (const [kind, rain, day] of [['rain', 1, 0.5], ['snow', 1, 0.5], ['stars and moon', 0, 0]]) {
    const n = await get(([kind, rain, day]) => {
      const { C } = window.__m;
      const area = { x: 0, y: 0, w: C.W, h: C.H };
      window.__look(6, 11, rain, day);
      if (kind === 'snow') window.__s().ui.precip = 'snow';
      const a = window.__picture(area).data;
      // Later on: everything that falls or twinkles has moved.
      window.__now += 1234;
      if (!rain) window.__s().timeOfDay = 0.02;
      const b = window.__picture(area).data;
      // The middle of the view, clear of the vignette's edge and of any fish.
      let n = 0;
      const wide = Math.sqrt(a.length / 4 * C.W / C.H) | 0;
      for (let i = 0; i < a.length; i += 4) {
        const x = (i / 4) % wide;
        if (x < wide * 0.3 || x > wide * 0.7) continue;
        if (window.__gap(a.subarray(i, i + 3), b.subarray(i, i + 3)) > 3) n++;
      }
      return n;
    }, [kind, rain, day]);
    ok(n < 40, `under the water no sign of ${kind} (${n} pixels changed)`);
  }
  const above = await get(() => {
    const { C } = window.__m;
    const area = { x: 0, y: 0, w: C.W, h: C.H / 3 };
    window.__look(6, -3, 1);
    const a = window.__picture(area).data;
    window.__now += 1234;
    const b = window.__picture(area).data;
    let n = 0;
    for (let i = 0; i < a.length; i += 4) if (window.__gap(a.subarray(i, i + 3), b.subarray(i, i + 3)) > 12) n++;
    return n;
  });
  ok(above > 300, `over it the rain still falls (${above})`);
});

await section('the sunken ship, saved and opened again', async () => {
  /** How bright the middle of each cell of the hull is drawn. */
  const hull = () => get(() => {
    const s = window.__s();
    const { C, W } = window.__m;
    const k = s.world.land ? s.world.land.oceans[0].wreck : window.__wreck;
    window.__wreck = k;
    Object.assign(s.ents, { animals: [], hostiles: [], critters: [], drops: [], fish: [] });
    s.ui.weather = 0;
    s.timeOfDay = 0.5;
    s.player.x = k.x + k.wide + 12;
    s.player.y = k.y + 1;
    s.cam.x = k.x + k.wide / 2;
    s.cam.y = k.y - 3;
    const ts = C.TILE * (s.cam.zoom || 1);
    const out = [];
    for (let y = k.y - 3; y <= k.y; y++) {
      for (let x = k.x + 1; x < k.x + k.wide - 1; x++) {
        const d = window.__picture({
          x: C.W / 2 + W.wrapDeltaX(s.cam.x, x + 0.5) * ts, y: C.H / 2 + (y + 0.5 - s.cam.y) * ts, w: 1, h: 1,
        }).data;
        out.push(d[0] + d[1] + d[2]);
      }
    }
    return out;
  });
  const before = await hull();
  await picture('hull-before');
  const seas = await get(async () => {
    const { serializeWorld, deserializeWorld } = await import('/js/world/index.js');
    const s = window.__s();
    s.world = deserializeWorld(JSON.parse(JSON.stringify(serializeWorld(s.world))));
    window.__run(120);
    return !s.world.land && s.world.meta.seas;
  });
  ok(!!seas, `the world opened again knows its sea ${JSON.stringify(seas)}`);
  const after = await hull();
  await picture('hull-after');
  const most = Math.max(...before.map((v, i) => Math.abs(v - after[i])));
  ok(before.length > 40 && most <= 8, `every cell of the hull is as bright as before (most different by ${most})`);
});

await section('a sea takes no longer to draw than land', async () => {
  const ms = await get(() => {
    const s = window.__s();
    const { o } = window.__sea;
    const ctx = document.getElementById('cv').getContext('2d');
    s.ui.weather = 0;
    s.timeOfDay = 0.5;
    const round = (x, y) => {
      s.player.x = x;
      s.player.y = y;
      s.cam.x = x;
      s.cam.y = y - 1;
      window.__m.G.gameRender(ctx);
      const from = Date.now();
      for (let i = 0; i < 90; i++) window.__m.G.gameRender(ctx);
      ctx.getImageData(0, 0, 1, 1);
      return (Date.now() - from) / 90;
    };
    const land = [];
    const water = [];
    for (let n = 0; n < 5; n++) {
      land.push(round(o.x - o.half - 60, window.__ground(o.x - o.half - 60)));
      water.push(round(o.x + 30.5, o.top + 9));
    }
    const mid = (a) => a.sort((p, q) => p - q)[2];
    return { land: mid(land), water: mid(water) };
  });
  const ratio = ms.water / ms.land;
  ok(ratio <= 1.2, `a frame: land ${ms.land.toFixed(2)} ms, sea ${ms.water.toFixed(2)} ms (${ratio.toFixed(2)} times)`);
});
await clean('looks');

await finish('ocean-play');
