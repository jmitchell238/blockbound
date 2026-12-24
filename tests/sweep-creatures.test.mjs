/**
 * Every creature there is a spawn egg for: hatched, left to live by day, by
 * night and in water, drawn facing both ways, and the ridable ones ridden.
 * Feeding and fighting are in sweep-creatures-use.
 */
import { section, finish } from './lib/gamePage.mjs';
import { sweep, leftOut, ok } from './lib/sweep.mjs';
import { creaturePage } from './lib/sweepCreatures.mjs';

const t = await sweep();
const { page, report, clean } = t;

/** Living things with no spawn egg, and why they are not swept here. */
const NO_EGG = { villagers: 'people, not creatures: they move in by House Signs (villagers.test)' };

let eggs;

await section('every kind has an egg', async () => {
  const got = await page.evaluate(async () => {
    const load = (p) => import('/js/' + p);
    const { SPAWN_EGGS } = await load('content/spawneggs.js');
    const { ANIMALS } = await load('entities/animals.js');
    const { MOB } = await load('entities/mobs.js');
    const { FISH } = await load('entities/fish.js');
    const has = new Set(Object.values(SPAWN_EGGS).map(e => e.kind));
    const { VILLAGERS } = await load('content/villagers.js');
    return {
      eggs: Object.keys(SPAWN_EGGS),
      without: [...Object.keys(ANIMALS), ...Object.keys(MOB), ...Object.keys(FISH)].filter(k => !has.has(k)),
      villagers: !!VILLAGERS,
    };
  });
  eggs = got.eggs;
  ok(!got.without.length, 'every creature has a spawn egg' + (got.without.length ? ': not ' + got.without.join(', ') : ''));
  leftOut('creature', NO_EGG, () => got.villagers);
  console.log(`  ${eggs.length} kinds`);
});

await creaturePage(page);

await section('lives by day, by night and in water, and is drawn both ways', async () => {
  const bad = await page.evaluate((eggs) => {
    const { W, B } = window.__m;
    const s = window.__s();
    const at = window.__at;
    const bad = { hatch: [], life: [], draw: [], errors: [] };
    for (const egg of eggs) {
      const name = window.__eggs[egg].called;
      const family = window.__eggs[egg].family;
      try {
        const c = window.__hatch(egg);
        if (typeof c === 'string') { bad.hatch.push([name, c]); continue; }
        const home = { x: c.x, y: c.y };
        const area = () => window.__shot(at.x, at.floor - 3, 6, 6);
        const pictures = [];
        for (const way of [-1, 1]) {
          Object.assign(c, home);
          if (family === 'fish') c.dir = way; else c.facing = way;
          s.particles.list.length = 0;
          const list = window.__listOf(c);
          const there = area();
          const i = list.indexOf(c);
          list.splice(i, 1);
          const n = window.__differ(there, area());
          list.splice(i, 0, c);
          if (n < 20) bad.draw.push([name, `facing ${way}: ${n} pixels`]);
          pictures.push(there);
        }
        if (window.__differ(pictures[0], pictures[1]) < 4) bad.draw.push([name, 'looks the same both ways']);
        const live = (when, ticks) => {
          for (let i = 0; i < ticks; i++) {
            window.__tick(1);
            s.player.hp = s.player.maxHp;
            if (i % 10) continue;
            if (!window.__listOf(c)) { bad.life.push([name, `gone ${when}`]); return false; }
            if (!window.__sound(c)) { bad.life.push([name, `at ${c.x},${c.y} ${when}`]); return false; }
          }
          window.__render();
          return true;
        };
        s.timeOfDay = 0.5;
        if (!live('by day', 300)) continue;
        s.timeOfDay = 0;
        if (!live('by night', 300)) continue;
        s.timeOfDay = 0.5;
        if (family !== 'fish') {
          for (let dx = -6; dx <= 6; dx++) for (let y = at.floor - 2; y < at.floor; y++) W.setTile(s.world, at.x + dx, y, B.WATER);
          Object.assign(c, { x: home.x, y: at.floor });
          live('in water', 300);
        }
      } catch (e) { bad.errors.push([name, e.message]); }
      for (const e of window.__errors()) bad.errors.push([name, e]);
    }
    return bad;
  }, eggs);
  const n = eggs.length;
  report('each hatches', n, bad.hatch);
  report('each lives on, somewhere sensible', n, bad.life);
  report('each is drawn facing each way', n, bad.draw);
  report('nothing complained', n, bad.errors);
  await clean('living');
});

await section('the ridable ones, on and off in awkward places', async () => {
  const got = await page.evaluate(async (eggs) => {
    const { blocksWay } = await import('/js/world/trees.js');
    const { W, B, animals } = window.__m;
    const s = window.__s();
    const at = window.__at;
    const bad = { on: [], inside: [], errors: [] };
    const fill = (x0, x1, up0, up1, id) => {
      for (let dx = x0; dx <= x1; dx++) for (let up = up0; up <= up1; up++) W.setTile(s.world, at.x + dx, at.floor - up, id);
    };
    const places = {
      'open ground': () => {},
      'under a low roof': () => fill(-6, 6, 4, 4, B.STONE),
      'between walls': () => { fill(-2, -2, 1, 6, B.STONE); fill(4, 4, 1, 6, B.STONE); },
      'by a step': () => fill(3, 6, 1, 1, B.STONE),
      'in shallow water': () => fill(-3, 4, 0, 0, B.WATER),
      'by deep water': () => fill(2, 7, -2, 0, B.WATER),
    };
    /** Is any part of him in a solid tile? */
    const buried = () => {
      const p = s.player;
      for (let y = Math.floor(p.y - p.h + 0.05); y <= Math.floor(p.y - 0.05); y++) {
        for (let x = Math.floor(p.x - p.w / 2 + 0.02); x <= Math.floor(p.x + p.w / 2 - 0.02); x++) {
          if (blocksWay(s.world, x, y)) return `${x - at.x},${at.floor - y}`;
        }
      }
      return null;
    };
    const ridable = [];
    let rides = 0;
    for (const egg of eggs) {
      const name = window.__eggs[egg].called;
      try {
        const c = window.__hatch(egg);
        if (typeof c === 'string' || !s.ents.animals.includes(c)) continue;
        c.tame = true;
        if (animals.animalVerb(c, s.inv, 0) !== 'Ride') continue;
        ridable.push(name);
        for (const [place, make] of Object.entries(places)) {
          for (const moves of [[], ['right'], ['left'], ['right', 'jump']]) {
            window.__reset();
            s.ents.animals.push(c);
            make();
            Object.assign(c, { x: at.x + 1.5, y: at.floor, tame: true, ridden: false, timer: 1e9, state: 'idle' });
            window.__tick(2);
            const where = `${name} ${place} ${moves.join('+') || 'still'}`;
            s.input.usePressed = true;
            window.__tick(2);
            if (s.player.ride !== c) { bad.on.push([where, `not mounted (${s.ui.toast})`]); continue; }
            rides++;
            for (const k of moves) s.input.keys[k === 'right' ? 'd' : k === 'left' ? 'a' : ' '] = true;
            window.__tick(40);
            s.input.keys = {};
            window.__tick(20);
            window.__render();
            if (s.player.ride) { s.input.usePressed = true; window.__tick(20); }
            if (s.player.ride) bad.on.push([where, `could not get off (${s.ui.toast})`]);
            const in1 = buried();
            if (in1) bad.inside.push([where, `he is in the block at ${in1}`]);
            if (!window.__sound(c)) bad.inside.push([where, `it is at ${c.x},${c.y}`]);
          }
        }
      } catch (e) { bad.errors.push([name, e.message]); }
      for (const e of window.__errors()) bad.errors.push([name, e]);
    }
    return { bad, rides, ridable };
  }, eggs);
  console.log(`  ridable: ${got.ridable.join(', ')}`);
  report('each is got on and off', got.rides, got.bad.on);
  report('he is never left inside a block', got.rides, got.bad.inside);
  report('nothing complained', got.rides, got.bad.errors);
  await clean('riding');
});

finish('creature sweep');
