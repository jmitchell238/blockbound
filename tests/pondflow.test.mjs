/**
 * Still ponds spread: water stacked on water is not a falling column.
 * Worlds here are explicit stone boxes, so no chance terrain gets a say.
 */
import { load, ok, section, finish, BLOCK as B, W } from './lib/arena.mjs';

const L = await load('js/world/liquid.js');
const S = await load('js/core/worldSize.js');
S.applyWorldSize(1024);

/** A stone world with a pond `depth` deep, x = x0 .. x0 + 9, its surface at row 40. */
function box(depth, x0 = 100) {
  const w = W.makeWorld(1);
  for (let x = x0 - 40; x < x0 + 50; x++) for (let y = 30; y < 70; y++) w.tiles[W.idx(x, y)] = B.STONE;
  fill(w, x0, x0 + 9, 40, 39 + depth, B.WATER);
  w.meta = { liquid: Object.create(null) };
  return w;
}
const fill = (w, ax, bx, ay, by, id) => {
  for (let x = ax; x <= bx; x++) for (let y = ay; y <= by; y++) w.tiles[W.idx(x, y)] = id;
};
/** Digs through setTile, which is what wakes the water. */
const dig = (w, ax, bx, ay, by, id = B.AIR) => {
  for (let x = ax; x <= bx; x++) for (let y = ay; y <= by; y++) W.setTile(w, x, y, id);
};
function settle(w, steps = 600) {
  for (let i = 0; i < steps && w._liquidQueue?.size; i++) L.tickLiquids(w, 0.2, W);
  return w._liquidQueue?.size || 0;
}
const water = (w, x, y) => W.getTile(w, x, y) === B.WATER;
/** Water cells of a rectangle, and how many cells it has. */
function count(w, ax, bx, ay, by) {
  let n = 0;
  for (let x = ax; x <= bx; x++) for (let y = ay; y <= by; y++) if (water(w, x, y)) n++;
  return [n, (bx - ax + 1) * (by - ay + 1)];
}
const full = (w, ...r) => { const [n, all] = count(w, ...r); return n === all; };
const dry = (w, ...r) => count(w, ...r)[0] === 0;
const snapshot = (w) => w.tiles.join();

await section('a block mined from the bank fills', () => {
  for (const depth of [1, 2, 3, 6]) {
    for (const [side, x0, bank] of [['left', 100, 99], ['right', 100, 110], ['seam, left', 0, -1], ['seam, right', 1014, 1024]]) {
      const w = box(depth, x0);
      dig(w, bank, bank, 40, 40);
      const left = settle(w);
      ok(water(w, bank, 40) && L.getLevel(w, bank, 40, W.getTile) === L.MAX_LEVEL - 1, `depth ${depth}, ${side}`);
      ok(left === 0, `depth ${depth}, ${side}: queue empties`);
    }
  }
});

await section('trenches joined to the pond fill, top row too', () => {
  for (const pond of [1, 2, 3, 6]) {
    // Two or more below the pond's floor there is nothing to tell the trench from a fall.
    for (const deep of [2, 3].filter(d => d <= pond + 1)) {
      for (const [side, ax, bx] of [['left', 96, 99], ['right', 110, 113]]) {
        const w = box(pond);
        dig(w, ax, bx, 40, 39 + deep);
        const left = settle(w);
        ok(full(w, ax, bx, 40, 39 + deep), `pond ${pond}, trench 4 x ${deep}, ${side}`);
        ok(left === 0, `pond ${pond}, trench 4 x ${deep}, ${side}: queue empties`);
      }
    }
  }
  const w = box(3, 0);
  dig(w, -6, -1, 40, 42);
  settle(w);
  ok(full(w, -6, -1, 40, 42), 'a trench across the seam');
});

await section('the order of digging does not matter', () => {
  const cells = [];
  for (let x = 93; x <= 99; x++) for (let y = 40; y <= 43; y++) cells.push([x, y]);
  const orders = {
    'all at once': cells,
    'far end first': cells,
    'top first': [...cells].sort((a, b) => a[1] - b[1]),
    'bottom first': [...cells].sort((a, b) => b[1] - a[1]),
    shuffled: cells.map((c, i) => [(i * 17) % cells.length, c]).sort((a, b) => a[0] - b[0]).map(p => p[1]),
  };
  for (const [name, order] of Object.entries(orders)) {
    const w = box(3);
    for (const [x, y] of order) { W.setTile(w, x, y, B.AIR); if (name !== 'all at once') settle(w); }
    settle(w);
    ok(full(w, 93, 99, 40, 43), name);
  }
});

await section('a long trench has a finite reach', () => {
  const w = box(6);
  dig(w, 70, 99, 40, 40);
  ok(settle(w) === 0, 'queue empties');
  ok(full(w, 93, 99, 40, 40) && dry(w, 70, 92, 40, 40), 'seven tiles at surface level');

  for (const deep of [2, 3]) {
    const t = box(3);
    dig(t, 61, 99, 40, 39 + deep);
    ok(settle(t) === 0, `${deep} deep: queue empties`);
    ok(full(t, 93, 99, 40, 40) && dry(t, 61, 92, 40, 40), `${deep} deep: top row still seven`);
    ok(dry(t, 61, 99 - 7 * deep, 40, 39 + deep), `${deep} deep: no row runs on for ever`);
  }
});

await section('cutting off the pond drains all it fed', () => {
  for (const deep of [1, 2, 3, 6]) {
    const w = box(3);
    dig(w, 80, 99, 40, 39 + deep);
    settle(w);
    dig(w, 100, 100, 40, 39 + Math.max(deep, 3), B.STONE);
    ok(settle(w) === 0 && dry(w, 80, 99, 40, 39 + deep), `trench ${deep} deep drains, queue empties`);
  }
  // Only the top of the cut: lower rows stay joined, so the top fills again from them or not at all.
  const w = box(3);
  dig(w, 96, 99, 40, 42);
  settle(w);
  dig(w, 100, 100, 40, 40, B.STONE);
  ok(settle(w) === 0 && full(w, 96, 99, 41, 42), 'blocking the top row alone leaves the lower rows full');
});

await section('falling water does not fan out', () => {
  const shaft = box(1);
  dig(shaft, 70, 90, 45, 55);
  W.setTile(shaft, 80, 45, B.WATER);
  settle(shaft);
  ok(dry(shaft, 70, 79, 45, 54) && dry(shaft, 81, 90, 45, 54), 'one poured source: a single column in mid-air');
  ok(full(shaft, 80, 80, 45, 55), 'and it falls the whole way');

  const two = box(1);
  dig(two, 70, 90, 45, 55);
  W.setTile(two, 80, 45, B.WATER);
  W.setTile(two, 81, 45, B.WATER);
  settle(two);
  ok(dry(two, 70, 79, 45, 54) && dry(two, 82, 90, 45, 54), 'two sources side by side: two columns, nothing climbs');

  for (const depth of [1, 2, 3, 6]) {
    // Bank mined at the top row only, with a tall drop just past it.
    const w = box(depth);
    dig(w, 70, 98, 40, 55);
    dig(w, 99, 99, 40, 40);
    ok(settle(w) === 0, `breach, pond ${depth}: queue empties`);
    ok(water(w, 98, 55) && dry(w, 70, 97, 40, 54), `breach, pond ${depth}: one column wide`);

    // Two tiles of ledge gone at once, so the fall is wide.
    const wide = box(depth);
    dig(wide, 70, 98, 40, 55);
    dig(wide, 98, 99, 40, 40);
    dig(wide, 99, 99, 41, 55);
    settle(wide);
    ok(dry(wide, 70, 97, 40 + depth, 54), `breach, pond ${depth}: no curtain below the pond`);
  }

  // A shaft against the pond's side: the drop past the pond's floor stays narrow.
  const w = box(3);
  dig(w, 70, 99, 40, 55);
  settle(w);
  ok(dry(w, 70, 98, 43, 54), 'the whole bank gone to a deep floor: nothing hangs below the pond');
});

await section('magma is as it was', () => {
  for (const depth of [1, 2, 3]) {
    const w = box(depth);
    fill(w, 100, 109, 40, 39 + depth, B.LAVA);
    dig(w, 99, 99, 40, 40);
    settle(w);
    ok((W.getTile(w, 99, 40) === B.LAVA) === (depth === 1), `magma pond ${depth} deep`);
  }
});

await section('a still world does no work', () => {
  const w = box(3);
  ok(!w._liquidQueue?.size, 'an untouched pond queues nothing');
  dig(w, 120, 120, 50, 50);
  ok(settle(w) === 0, 'digging far off settles');
  const gen = W.generateWorld(7);
  settle(gen, 3000);
  const before = snapshot(gen);
  const left = gen._liquidQueue?.size || 0;
  const changed = L.tickLiquids(gen, 1, W);
  ok(changed === 0 && snapshot(gen) === before, `a new world left alone changes nothing (${left} cells still queued)`);
});

finish('pond flow');
