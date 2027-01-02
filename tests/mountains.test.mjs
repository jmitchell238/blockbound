/**
 * The very tall mountains of a new world (bb-li0, part 3). Every one is walked
 * both ways with the game's own movement: nobody is ever trapped on a mountain,
 * and no fall on the way hurts.
 */
import { load, ok, section, finish, BLOCK, W } from './lib/arena.mjs';

const S = await load('js/core/worldSize.js');
const C = await load('js/core/constants.js');
const M = await load('js/world/mountains.js');
const { updatePlayer, makePlayer } = await load('js/player/index.js');
const { makeInput } = await load('js/input/input.js');
const { tileKey } = await load('js/content/items.js');
const { RARE } = await load('js/content/loot.js');
const V = await load('js/render/mapView.js');
const E = await load('js/interact/explored.js');
const Nav = await load('js/systems/nav.js');
const Sky = await load('js/render/sky.js');
const { updateCamera } = await load('js/systems/camera.js');

const DT = 1 / 60;
const GROUND = 228;

const make = (width, seed) => {
  S.applyWorldSize(width, { height: 320 });
  return W.generateWorld(seed);
};
const wrap = (world, x) => ((x % world.w) + world.w) % world.w;
const gap = (world, a, b) => Math.abs(W.wrapDeltaX(a, b));

/** A body standing at column x, feet on the floor at row y. */
function stand(x, y) {
  const p = makePlayer(Math.floor(x), y);
  p.y = y;
  p.onGround = true;
  return p;
}

/**
 * Holds a direction until `far` columns are covered. Answers what hurt, how high
 * he got and whether he stopped getting anywhere.
 */
function walk(world, p, dir, far, { sprint = false, hop = false } = {}) {
  const input = makeInput();
  input[dir > 0 ? 'right' : 'left'] = true;
  input.sprint = sprint;
  let gone = 0;
  let best = 0;
  let since = 0;
  let high = p.y;
  let hurt = 0;
  let deepest = 0;
  for (let n = 0; gone < far; n++) {
    input.jump = hop && n % 40 < 4;
    p.energy = p.maxEnergy;
    const was = p.x;
    const res = updatePlayer(p, world, input, DT);
    gone += W.wrapDeltaX(was, p.x) * dir;
    if (p.onGround && p.y < high) high = p.y;
    hurt += res.hurt;
    deepest = Math.max(deepest, p.fallDist || 0);
    if (gone > best + 0.5) { best = gone; since = n; }
    if (n - since > 240) return { stuck: `at ${p.x.toFixed(1)},${p.y.toFixed(1)}`, hurt, high, deepest };
  }
  return { stuck: null, hurt, high, deepest };
}

/** Both ways over one mountain, foot to foot, by way of the top. */
function overAndBack(world, m, how) {
  // Hopping is only tried going up: a hop off a slope going down is a long fall
  // anywhere in the game.
  const right = m.cols.length - m.summit - 16;
  const far = m.cols.length - 4;
  const summit = GROUND - m.rise + 1;
  const ways = how.hop
    ? [[1, 'up from the left', 2, m.summit + 2], [-1, 'up from the right', m.cols.length - 3, right + 1]]
    : [[1, 'left to right', 2], [-1, 'right to left']];
  let p;
  for (const [dir, name, from, up] of ways) {
    if (from !== undefined) p = stand(wrap(world, m.x0 + from) + 0.5, GROUND + 1);
    const r = walk(world, p, dir, up || far, how);
    if (r.stuck) return `${name}: stuck ${r.stuck}`;
    if (r.hurt) return `${name}: hurt ${r.hurt}`;
    if (r.high > summit + 0.01) return `${name}: only got to row ${r.high.toFixed(1)}, the top is ${summit}`;
    if (!how.hop && Math.abs(p.y - (GROUND + 1)) > 1.5) return `${name}: ended at row ${p.y.toFixed(1)}`;
    if (p.hp < p.maxHp) return `${name}: hp ${p.hp}`;
  }
  return null;
}

const WORLDS = [
  ...[1, 2, 3, 7, 42, 99, 2026, 31337].map(s => [1024, s]),
  ...[1, 2, 7, 42, 2026, 31337].map(s => [4096, s]),
  [8192, 3], [8192, 42],
  [16384, 7],
];
const COUNT = { 1024: 1, 4096: 1, 8192: 2, 16384: 4 };

await section('Every mountain can be walked up and down from both sides', () => {
  for (const [width, seed] of WORLDS) {
    const world = make(width, seed);
    const list = world.land.mountains;
    ok(list.length === COUNT[width], `${width}, seed ${seed}: ${list.length} of ${COUNT[width]}`);
    const ways = [['walking', {}]];
    // Running and hopping are tried where it is quickest to make a world.
    if (width < 8192) ways.push(['running', { sprint: true }], ['hopping', { hop: true }]);
    const bad = [];
    list.forEach((m, n) => {
      for (const [name, how] of ways) {
        const why = overAndBack(world, m, how);
        if (why) bad.push(`#${n} ${name} ${why}`);
      }
    });
    ok(!bad.length, `${width}, seed ${seed}: there and back ${ways.map(w => w[0]).join(', ')}${bad.length ? ' — ' + bad.join('; ') : ''}`);
  }
});

await section('From anywhere on it, either way is safe', () => {
  for (const [width, seed] of [[1024, 42], [4096, 7]]) {
    const world = make(width, seed);
    for (const m of world.land.mountains) {
      const bad = [];
      // Every column's ground, and the floor of every ramp. Going one way he may
      // meet a cliff; the other way has to take him off, and neither may hurt.
      m.cols.forEach((c, i) => {
        if (i < 40 || i > m.cols.length - 40 || c.ledge) return;
        const x = wrap(world, m.x0 + i) + 0.5;
        for (const level of c.part === 'cliff' ? [c.top, c.floor] : [c.top]) {
          let way = 0;
          for (const dir of [-1, 1]) {
            const p = stand(x, GROUND - level + 1);
            const r = walk(world, p, dir, 60, { sprint: i % 2 === 0 });
            if (r.hurt) bad.push(`column ${i} level ${level} ${dir > 0 ? 'right' : 'left'}: hurt ${r.hurt}`);
            if (!r.stuck) way++;
          }
          if (!way) bad.push(`column ${i} level ${level}: no way off`);
        }
      });
      ok(!bad.length, `${width}, seed ${seed}: no trap and no hurt${bad.length ? ' — ' + bad.slice(0, 6).join('; ') + ` (${bad.length})` : ''}`);
    }
  }
});

await section('How it is built', () => {
  for (const [width, seed] of [[1024, 1], [4096, 7], [8192, 3]]) {
    const world = make(width, seed);
    const rise = width < 2048 ? 90 : 200;
    for (const m of world.land.mountains) {
      const name = `${width}, seed ${seed}`;
      ok(GROUND - world.surface[m.x] === rise, `${name}: ${rise} rows high`);
      for (const side of [-1, 1]) {
        const cols = m.cols.filter(c => c.side === side);
        ok(cols.some(c => c.part === 'slope') && cols.filter(c => c.part === 'cliff').length > 5, `${name}: slopes and cliffs on side ${side}`);
      }
      const chests = [];
      let wool = 0;
      let harm = 0;
      let dark = 0;
      let loose = 0;
      m.cols.forEach((c, i) => {
        const x = wrap(world, m.x0 + i);
        for (let y = 0; y <= GROUND; y++) {
          const t = world.tiles[x + y * world.w];
          if (t === BLOCK.CHEST) chests.push({ x, y, level: GROUND - y, c });
          if (t === BLOCK.RED_WOOL) wool++;
          if (t === BLOCK.WATER || t === BLOCK.LAVA || t === BLOCK.MAGMA) harm++;
        }
        if (c.part !== 'cliff') return;
        for (let up = 0; up < c.air; up++) if (W.getLight(world, x, GROUND - c.floor - up) < 7) dark++;
        const roof = world.tiles[x + (GROUND - c.floor - c.air) * world.w];
        if (roof === BLOCK.SAND || roof === BLOCK.SNOW) loose++;
      });
      ok(chests.length === 2, `${name}: two chests`);
      const [low, high] = chests.sort((a, b) => a.level - b.level);
      ok(low.c.cave && Math.abs(low.level - rise / 2) < rise * 0.22 && low.c.air >= 5, `${name}: one in a cave about halfway (level ${low.level})`);
      const slots = world.meta.chests[tileKey(high.x, high.y)] || [];
      ok(high.level === rise && slots.some(s => s && RARE.includes(s.id)), `${name}: the better one on top, with a gadget`);
      ok(chests.every(k => world.meta.treasure[tileKey(k.x, k.y)]), `${name}: both kept off the map until opened`);
      ok(wool >= 15, `${name}: a flag on top`);
      ok(!harm, `${name}: no water or magma on it`);
      ok(!dark, `${name}: ramps and cave are lit (${dark} dark)`);
      ok(!loose, `${name}: nothing loose over a ramp`);
    }
  }
});

await section('It keeps clear of everything else', () => {
  for (const [width, seed] of WORLDS.filter(w => w[0] < 16384)) {
    const world = make(width, seed);
    const name = `${width}, seed ${seed}`;
    for (const m of world.land.mountains) {
      const near = (x, pad = 0) => gap(world, m.x, x) <= m.half + pad;
      const clear = gap(world, m.x, world.w >> 1) - m.half >= 40
        && !world.land.oceans.some(o => gap(world, m.x, o.x) <= m.half + o.half)
        && !world.land.lakes.some(l => gap(world, m.x, l.x) <= m.half + l.half)
        && !world.land.regions.some(r => gap(world, m.x, r.x) <= m.half + r.half)
        && !(world.meta.villages || []).some(v => near(v.cx, v.half))
        && !world.land.mouths.some(k => near(k.x))
        && !near(world.meta.added['forest-stone'].at[0][0]);
      ok(clear, `${name}: clear of the start, seas, lakes, villages, stone and cave mouths`);
    }
    ok((world.meta.villages || []).length >= 1 && world.meta.added['forest-stone'].n === 1 && world.land.oceans.length >= 1,
      `${name}: still a village, the Forest Stone and a sea`);
    let steps = 0;
    for (let x = 0; x < world.w; x++) {
      const on = M.onMountain(world, x);
      if (!on && M.onMountain(world, x, 1)) steps = Math.max(steps, Math.abs(world.surface[x] - GROUND));
    }
    ok(steps <= 1, `${name}: the foot meets the land around it`);
  }
});

await section('Only a tall world has one, and a seed always gives the same', () => {
  S.applyWorldSize(4096);
  ok(W.generateWorld(7).land.mountains.length === 0, 'none at 128');
  const a = make(4096, 7);
  const b = make(4096, 7);
  ok(a.tiles.every((v, i) => v === b.tiles[i]), 'the same again');
});

await section('Tapping to walk takes him there and back too', () => {
  for (const [width, seed] of [[1024, 42], [4096, 7]]) {
    const world = make(width, seed);
    for (const m of world.land.mountains) {
      const p = stand(wrap(world, m.x0 + 2) + 0.5, GROUND + 1);
      const input = makeInput();
      let hurt = 0;
      let stuck = null;
      let high = p.y;
      for (const dir of [1, -1]) {
        const end = dir > 0 ? m.cols.length - 3 : 2;
        const along = () => wrap(world, Math.floor(p.x) - m.x0);
        // A tap a few columns on, on the floor he will walk, again and again.
        for (let taps = 0; !stuck && (end - along()) * dir > 1; taps++) {
          const i = along() + dir * Math.min(6, (end - along()) * dir);
          const c = m.cols[i];
          Nav.clearKidsQueue(input);
          Nav.setMoveTarget(input, wrap(world, m.x0 + i), GROUND - (c.part === 'cliff' ? c.floor : c.top));
          for (let n = 0; n < 240 && input.kidsQueue.length; n++) {
            Object.assign(input, { left: false, right: false, up: false, down: false, jump: false });
            Nav.applyKidsNav(p, world, input, DT);
            p.energy = p.maxEnergy;
            hurt += updatePlayer(p, world, input, DT).hurt;
            if (p.onGround && p.y < high) high = p.y;
          }
          if (taps > m.cols.length) stuck = `column ${along()} row ${p.y.toFixed(1)}`;
        }
      }
      const name = `${width}, seed ${seed}`;
      ok(!stuck && !hurt && high <= GROUND - m.rise + 1.01 && Math.abs(p.y - GROUND - 1) < 1.5,
        `${name}: up, over and back${stuck ? ' — stuck at ' + stuck : ''}${hurt ? ' — hurt ' + hurt : ''} (highest row ${high.toFixed(0)}, ended ${p.y.toFixed(0)})`);
    }
  }
});

await section('The scenery falls away up there', () => {
  S.applyWorldSize(1024);
  ok(Sky.scenerySink(2) === 0 && Sky.scenerySink(36) === 0, 'never in a 128 world');
  S.applyWorldSize(1024, { height: 320 });
  ok(Sky.scenerySink(GROUND) === 0 && Sky.scenerySink(GROUND - 14) === 0, 'not at ground height');
  ok(Sky.scenerySink(GROUND - 90) > 0.4 && Sky.scenerySink(28) === 1, 'half gone halfway, all gone at 200 up');
});

await section('The big map can show a whole mountain', () => {
  for (const area of [{ x: 0, y: 0, w: 320, h: 240 }, { x: 0, y: 0, w: 600, h: 260 }, { x: 0, y: 0, w: 340, h: 680 }]) {
    S.applyWorldSize(4096, { height: 320 });
    const exp = E.makeExplored(4096);
    E.markRect(exp, 2040, 220, 2060, 240);
    const view = V.makeView(exp, { x: 2048, y: 229 }, area);
    const far = view.steps[0];
    view.zoom = far;
    const rows = area.h / V.tallOn(view, area);
    ok(far <= 0.5 && rows >= 320 - 0.01, `${area.w}x${area.h}: zoomed out to ${far}, ${Math.round(rows)} rows fit`);
  }
  S.applyWorldSize(4096);
  ok(V.tallOn({ zoom: 0.5 }, { h: 100 }) === V.tall(0.5), 'a 128 map is as it was');
});

await section('Walking up, the view stays with him', () => {
  S.applyWorldSize(1024, { height: 320 });
  const s = {
    player: { x: 100, y: 120, vx: 5.5, vy: 0, onGround: true }, cam: { x: 100, y: 124, zoom: 1 },
    ui: { controlMode: 'kids', zoom: 1 }, input: {},
  };
  for (let n = 0; n < 600; n++) {
    s.player.x += 5.5 / 60;
    s.player.y -= 3.7 / 60;
    updateCamera(s, 1 / 60);
  }
  const halfH = C.H / 2 / 28;
  ok(Math.abs(s.player.y - 0.8 - s.cam.y) < halfH * 0.35, `near the middle (${(s.player.y - 0.8 - s.cam.y).toFixed(1)} rows off)`);
});

finish('mountain');
