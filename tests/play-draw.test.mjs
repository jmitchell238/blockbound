/**
 * Things a child sees in normal play that no other test draws. Each is drawn in
 * the real game, and its own pixels must appear where it is, compared with the
 * same frame without it.
 */
import { section, finish } from './lib/gamePage.mjs';
import { start, arena, ok } from './lib/play.mjs';

const t = await start();
const { page, step, button, tapStage, run, clean, changed } = t;
const get = (fn, arg) => page.evaluate(fn, arg);
/** `least` stage pixels must change. */
const drawn = async (name, area, on, off, arg, least = 20) => {
  const n = await changed(area, on, off, arg);
  ok(n >= least, `${name} is drawn (${n} pixels)`);
};
const box = (dx, up, w, h) => get(([dx, up, w, h]) => window.__box(dx, up, w, h), [dx, up, w, h]);
const sky = { x: 250, y: 0, w: 340, h: 250 };

await arena(page);
await get(() => { window.__s().ui.hideHud = true; window.__s().ui.weather = 0; });

await section('the same frame twice is the same picture', async () => {
  ok(await changed({ x: 0, y: 0, w: 844, h: 400 }, () => {}, () => {}) === 0, 'nothing changes by itself');
});

await section('fish of every kind', async () => {
  for (const kind of ['silver', 'orange', 'blue']) {
    await drawn(`a ${kind} fish`, await box(2, 3, 2, 2), (kind) => {
      window.__s().ents.fish = [{ kind, x: window.__at.x + 3, y: window.__at.floor - 2, dir: 1, t: 1 }];
    }, () => { window.__s().ents.fish = []; }, kind, 40);
  }
  await clean('fish');
});

await section('saplings of every wood and every crop, at every stage', async () => {
  const ids = await get(() => {
    const { blocks } = window.__m;
    window.__set(2, 0, window.__m.B.DIRT);
    const crops = ['CARROT_CROP', 'WHEAT_CROP', 'BERRY_CROP', 'PUMPKIN_CROP'].map(n => [n, window.__m.B[n]]);
    return [...crops, ...blocks.WOODS.map(w => [w + ' sapling', blocks.SAPLING_OF[w]])];
  });
  const { CROPS, STAGES } = await import('../js/content/crops.js');
  const area = await box(2, 1);
  const plant = ([id, secs, stage]) => {
    const s = window.__s();
    window.__set(2, 1, id);
    s.world.meta.crops = { [window.__m.items.tileKey(window.__at.x + 2, window.__at.floor - 1)]: [secs * stage / 3 + 0.5, s.world.meta.clock || 0, 0] };
  };
  const bare = () => { window.__set(2, 1, window.__m.B.AIR); window.__s().world.meta.crops = {}; };
  const faint = [];
  const same = [];
  for (const [name, id] of ids) {
    let last = null;
    for (let stage = 0; stage < STAGES; stage++) {
      const arg = [id, CROPS[id].secs, stage];
      if (await changed(area, plant, bare, arg) < 15) faint.push(`${name} ${stage}`);
      if (last) {
        await get(plant, last);
        if (await changed(area, plant, () => {}, arg) < 8) same.push(`${name} ${stage}`);
        await get(bare);
      }
      last = arg;
    }
  }
  ok(!faint.length, `${ids.length} plants show at each of ${STAGES} stages${faint.length ? ': not ' + faint.join(', ') : ''}`);
  ok(!same.length, `and each stage looks unlike the one before${same.length ? ': not ' + same.join(', ') : ''}`);
  await clean('plants');
});

await section('lava and magma glow', async () => {
  for (const name of ['LAVA', 'MAGMA']) {
    const area = await box(3, 2);
    await drawn(name.toLowerCase(), area, (name) => window.__set(3, 2, window.__m.B[name]),
      () => window.__set(3, 2, window.__m.B.AIR), name, 300);
    await get((name) => window.__set(3, 2, window.__m.B[name]), name);
    // The pulse takes 3.9 s. Half of it later can look the same (on the way up, then
    // down); a quarter later cannot too, so one of the two always differs.
    const pulse = [];
    for (const ms of [980, 1960]) pulse.push(await changed(area, (ms) => { window.__now += ms; }, (ms) => { window.__now -= ms; }, ms));
    ok(Math.max(...pulse) >= 60, `${name.toLowerCase()} glows and dims (${pulse.join(', ')} pixels)`);
    await get(() => window.__set(3, 2, window.__m.B.AIR));
  }
  await clean('lava and magma');
});

await section('a heart crystal in the ground', async () => {
  const area = await box(3, 1);
  await drawn('the crystal', area, () => window.__set(3, 1, window.__m.B.HEART_CRYSTAL), () => window.__set(3, 1, window.__m.B.AIR), null, 100);
  await get(() => window.__set(3, 1, window.__m.B.HEART_CRYSTAL));
  // It pulses, so at its dimmest fewer pixels show it.
  await drawn('its glow, beyond its own tile', await box(2, 2, 1, 2), () => window.__set(3, 1, window.__m.B.AIR),
    () => window.__set(3, 1, window.__m.B.HEART_CRYSTAL), null, 30);
  await get(() => window.__set(3, 1, window.__m.B.AIR));
  await clean('heart crystal');
});

await section('the marker where he is going', async () => {
  await drawn('the marker', await box(3, 2, 2, 3), () => {
    const u = window.__s().ui;
    u.kidsQueue = null;
    u.moveMarker = { x: window.__at.x + 4, y: window.__at.floor - 0.5 };
  }, () => { window.__s().ui.moveMarker = null; }, null, 60);
  await clean('move marker');
});

await section('red panda poses', async () => {
  const area = await box(1, 2, 4, 2);
  const pose = (state) => {
    const s = window.__s();
    const a = window.__m.animals.makeAnimal('redpanda', window.__at.x + 3, window.__at.floor);
    Object.assign(a, { state, facing: 1, anim: 1, eatT: state === 'eat' ? 0.5 : 0, moving: state === 'walk' });
    s.ents.animals = [a];
  };
  const none = () => { window.__s().ents.animals = []; };
  for (const state of ['idle', 'walk', 'sit', 'munch', 'nap', 'rear', 'eat']) {
    await drawn(`a red panda: ${state}`, area, pose, none, state, 200);
    if (state !== 'idle') {
      await get(pose, 'idle');
      await drawn(`${state} unlike standing`, area, pose, () => {}, state, state === 'walk' ? 10 : 40);
      await get(none);
    }
  }
  await clean('red panda');
});

// ------------------------------------------------------------------ the sky

/** Leave out one kind of drawing call, to see what it put there. */
const leaveOut = () => {
  const protos = [CanvasRenderingContext2D.prototype, OffscreenCanvasRenderingContext2D.prototype];
  window.__real = protos.map(p => ({ p, drawImage: p.drawImage, fill: p.fill }));
  window.__out = (test) => {
    for (const r of window.__real) {
      r.p.drawImage = function (...a) { if (!test.image?.(a)) r.drawImage.apply(this, a); };
      r.p.fill = function (...a) { if (!test.fill?.(this)) r.fill.apply(this, a); };
    }
  };
  window.__back = () => { for (const r of window.__real) Object.assign(r.p, { drawImage: r.drawImage, fill: r.fill }); };
};
await get(leaveOut);

await section('the moon and the dark round the edges', async () => {
  await get(() => { window.__s().timeOfDay = 0; });
  await drawn('the moon', sky, () => window.__out({ image: (a) => a[3] === 80 && a[4] === 80 }), () => window.__back(), null, 800);
  await drawn('the night shade in a corner', { x: 0, y: 0, w: 120, h: 120 },
    () => window.__out({ image: (a) => a[3] > window.__m.C.W && a[3] === a[4] }), () => window.__back(), null, 2000);
  await get(() => { window.__s().timeOfDay = 0.5; });
  await clean('night');
});

await section('rain and snow', async () => {
  for (const precip of ['rain', 'snow']) {
    await get(() => { Object.assign(window.__s().ui, { weather: 0.9, precip: 'none' }); });
    await drawn(precip, sky, (p) => { window.__s().ui.precip = p; }, () => { window.__s().ui.precip = 'none'; }, precip, 100);
    // Under a roof it stays dry.
    await get(() => { for (let dx = -4; dx <= 4; dx++) window.__set(dx, 5, window.__m.B.STONE); });
    const under = await box(-3, 4, 6, 3);
    const n = await changed(under, (p) => { window.__s().ui.precip = p; }, () => { window.__s().ui.precip = 'none'; }, precip);
    ok(n < 40, `no ${precip} under a roof (${n} pixels)`);
    await get(() => { for (let dx = -4; dx <= 4; dx++) window.__set(dx, 5, window.__m.B.AIR); });
  }
  await get(() => { window.__s().ui.weather = 0; });
  await clean('weather');
});

await section('every skyline, with petals and mist over the bamboo', async () => {
  const spots = await get(() => {
    const w = window.__s().world;
    const seen = new Map();
    for (let x = 0; x < w.w; x++) if (!seen.has(w.biome[x])) seen.set(w.biome[x], x);
    window.__cam = { ...window.__s().cam };
    return [...seen].map(([biome, first]) => {
      let end = first;
      while (w.biome[end + 1] === biome) end++;
      return { biome, x: Math.floor((first + end) / 2) };
    });
  });
  const look = ([x]) => {
    const s = window.__s();
    Object.assign(s.cam, { x, y: s.world.surface[x] - 6 });
  };
  const wide = { x: 0, y: 0, w: 844, h: 390 };
  for (const spot of spots) {
    await get(look, [spot.x]);
    await get((area) => window.__picture(area), wide);
  }
  ok(spots.length >= 3, `${spots.length} kinds of land were drawn`);
  const bamboo = spots.find(s => s.biome === 6);
  ok(!!bamboo, 'this world has a Bamboo Forest');
  await get(look, [bamboo.x]);
  await drawn('a drift of petals', wide, () => window.__out({ fill: (ctx) => ctx.fillStyle === '#ffc6da' }), () => window.__back(), null, 60);
  // Mist is painted into a kept strip, so the strips are let go before each look.
  const mist = await get((area) => {
    const forget = () => {
      const s = window.__s();
      const at = { ...s.cam };
      window.__now += 20000;
      // Above the ground there, so that scenery is drawn (a mountain may stand on it).
      Object.assign(s.cam, { x: 0, y: s.world.surface[0] - 6 });
      window.__picture(area);
      window.__now -= 20000;
      Object.assign(s.cam, at);
    };
    forget();
    const before = window.__picture(area);
    const real = CanvasGradient.prototype.addColorStop;
    CanvasGradient.prototype.addColorStop = function (at, color) {
      real.call(this, at, String(color).startsWith('rgba(232,242,246') ? 'rgba(0,0,0,0)' : color);
    };
    forget();
    const after = window.__picture(area);
    CanvasGradient.prototype.addColorStop = real;
    forget();
    let n = 0;
    for (let i = 0; i < before.data.length; i += 4) if (Math.abs(before.data[i] - after.data[i]) > 6) n++;
    return Math.round(n / (before.k * before.k));
  }, wide);
  ok(mist > 500, `mist lies in the hollows (${mist} pixels)`);
  await get(() => { Object.assign(window.__s().cam, window.__cam); });
  await clean('skylines');
});

// ------------------------------------------------------------------ turning, travel, fireworks

await section('the faint picture of what is about to go down, and the frame round what turns', async () => {
  await arena(page);
  await get(() => { window.__s().ui.hideHud = false; window.__give(0, window.__m.B.CHAIR, 3); });
  await step(60);
  await t.tapTile(8, 1, 3);
  ok(await get(() => window.__s().ui.turnGhosts.length === 1), 'a chair tapped far off waits, with its picture');
  await drawn('the faint chair', await box(8, 1), () => { window.__ghosts = window.__s().ui.turnGhosts; window.__s().ui.turnGhosts = []; },
    () => { window.__s().ui.turnGhosts = window.__ghosts; }, null, 30);
  await get(() => { window.__s().input.kidsQueue = []; window.__s().input.moveTarget = null; });

  await arena(page);
  await get(() => window.__set(2, 1, window.__m.B.CHAIR));
  await t.tapTile(2, 1, 3);
  ok(await get(() => !!window.__s().ui.turnMark), 'a chair tapped is marked for Turn');
  await drawn('the frame round it', await box(1.8, 1.2, 1.4, 1.4), () => { window.__mark = window.__s().ui.turnMark; window.__s().ui.turnMark = null; },
    () => { window.__s().ui.turnMark = window.__mark; }, null, 30);
  const before = await get((a) => window.__picture(a).data.join(), await box(2, 1));
  await button('#btnTurn', 3);
  await get(() => { window.__s().ui.toastT = 0; });
  ok(await get((a) => window.__picture(a).data.join(), await box(2, 1)) !== before, 'the Turn button turns it round');

  await arena(page);
  await get(() => window.__give(0, window.__m.B.CHAIR, 3));
  await step(5);
  const icon = await get(() => window.__m.hud.hudLayout(window.__m.C.W, window.__m.C.H, 8).slots[0]);
  const plain = await get((a) => window.__picture(a).data.join(), icon);
  await button('#btnTurn', 5);
  ok(await get((a) => window.__picture(a).data.join(), icon) !== plain, 'with one in hand, Turn mirrors its picture in the bar');
  await clean('turning');
});

await section('the swirl while traveling', async () => {
  await arena(page);
  await get(async () => {
    const { B } = window.__m;
    const portals = await import('/js/interact/portals.js');
    const s = window.__s();
    s.world.meta.portals = {};
    for (const dx of [2, -8]) {
      for (let i = 0; i < 6; i++) window.__set(dx + i % 2, 1 + Math.floor(i / 2), B.PORTAL + i);
      portals.registerPortal(s.world, window.__at.x + dx, window.__at.floor - 1);
    }
  });
  await step(5);
  await t.tapTile(2, 1, 5);
  ok(await get(() => !!window.__s().ui.portalOpen), 'tapping a portal opens it');
  await t.press('portalHit', { kind: 'go' });
  await step(20);
  ok(await get(() => !!window.__s().ui.travel), 'Go starts the trip');
  await drawn('the swirl over the screen', { x: 0, y: 0, w: 844, h: 390 }, () => { window.__trip = window.__s().ui.travel; window.__s().ui.travel = null; },
    () => { window.__s().ui.travel = window.__trip; }, null, 100000);
  ok(await run(() => !window.__s().ui.travel, 600) && await get(() => Math.abs(window.__s().player.x - (window.__at.x - 7)) < 3),
    'and he comes out at the other one');
  await clean('travel');
});

await section('firework sparks', async () => {
  await arena(page);
  await get(() => window.__give(0, 'firework', 1));
  await step(5);
  await button('#btnTouchAct', 3);
  ok(await run(() => window.__s().ui.fireworks?.[0]?.t > 1.3, 300), 'it has burst');
  await get(() => { window.__s().ui.toastT = 0; });
  await drawn('a burst of sparks', { x: 200, y: 0, w: 450, h: 330 }, () => { window.__fw = window.__s().ui.fireworks; window.__s().ui.fireworks = null; },
    () => { window.__s().ui.fireworks = window.__fw; }, null, 100);
  await clean('sparks');
});

// ------------------------------------------------------------------ on him and on the screen

await section('armor: the shields, and the stone on a gem helmet', async () => {
  await arena(page);
  await get(() => window.__give(0, 'diamond_helmet', 1));
  await step(3);
  await t.tapTile(0, 1, 5);
  await get(() => { window.__s().ui.toastT = 0; });
  const shields = await get(() => window.__m.hud.hudLayout(window.__m.C.W, window.__m.C.H, 8).bars.shields);
  const off = () => { window.__worn = window.__s().inv.worn.slice(); window.__s().inv.worn.fill(null); };
  const on = () => { window.__worn.forEach((w, i) => { window.__s().inv.worn[i] = w; }); };
  await drawn('the shield count', { x: shields.x, y: shields.y - 2, w: shields.w, h: shields.h + 6 }, off, on, null, 30);
  await drawn('the helmet on him', await box(-0.5, 2.6, 2, 1.6), off, on, null, 40);
  await clean('armor');
});

await section('the first-day card and its arrow', async () => {
  await arena(page);
  await run(() => !!window.__s().ui.guideCard?.ask, 60);
  const yes = await get(async () => {
    const { guideLayout } = await import('/js/render/guideLayout.js');
    const r = guideLayout(window.__m.C.W, window.__m.C.H, window.__s().ui.guideCard.ask).yes;
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  });
  await tapStage(yes.x, yes.y, 5);
  ok(await get(() => !window.__s().world.meta.guide.ask), 'Show me starts it');
  await get(() => { const s = window.__s(); s.stats.distanceWalked += 20; window.__m.inv.addItem(s.inv, window.__m.B.WOOD, 12); });
  ok(await run(() => window.__s().ui.guideCard?.arrow?.recipe === 'planks', 600), 'with wood, it asks for Planks');
  const arrowGone = () => { window.__card = window.__s().ui.guideCard; window.__s().ui.guideCard = { ...window.__card, arrow: null }; };
  const arrowBack = () => { window.__s().ui.guideCard = window.__card; };
  const all = { x: 0, y: 0, w: 844, h: 390 };
  await step(300);
  await get(() => { window.__s().ui.toastT = 0; window.__s().ui.awardShown = null; });
  await drawn('an arrow at the Craft button', all, arrowGone, arrowBack, null, 150);
  await button('#btnCraft', 5);
  await get(() => { window.__s().ui.toastT = 0; });
  await drawn('and one at the thing to make', all, arrowGone, arrowBack, null, 150);
  await clean('guide');
});

finish('play-draw');
