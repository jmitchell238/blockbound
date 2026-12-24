/** Moss and every tree's leaves come back as themselves, and any leaves do as Leaves. */
import { load, ok, section, finish, world as newWorld, arena, run, input, W, GC, Inv, BLOCK } from './lib/arena.mjs';

const B = await load('js/content/blocks.js');
const { RECIPES } = await load('js/content/recipes.js');
const C = await load('js/interact/crafting.js');
const Q = await load('js/interact/craftQueue.js');
const U = await load('js/interact/unlocks.js');
const V = await load('js/interact/villagers.js');
const { everyTrade, VILLAGERS } = await load('js/content/villagers.js');
const D = await load('js/interact/decor.js');

const { LEAVES } = BLOCK;
const KINDS = Object.values(BLOCK).filter((id) => B.isLeaves(id));
const SPECIAL = KINDS.filter((id) => id !== LEAVES);
const name = (id) => B.BLOCK_META[id].name;
/** Every recipe that asks for plain Leaves, in any wood. */
const ASK = RECIPES.filter((r) => r.in.some(([id]) => id === LEAVES));
const needOf = (r) => r.in.find(([id]) => id === LEAVES)[1];

const empty = () => Inv.makeInventory();
const tally = (slots) => slots.reduce((t, s) => { if (s) t[s.id] = (t[s.id] || 0) + s.count; return t; }, {});
const carried = (inv) => tally(inv.hotbar.concat(inv.bag));
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

/** The other things a recipe takes, plenty of each, in the bag. */
function others(inv, r) {
  r.in.filter(([id]) => id !== LEAVES).forEach(([id, n], i) => { inv.bag[i] = { id, count: n }; });
}

await section('What digging gives', async () => {
  ok(SPECIAL.length >= 8, 'there are special leaves: ' + SPECIAL.map(name).join(', '));
  const s = await newWorld('normal', 'Leaves');
  for (const [id, gives] of [...KINDS.map((k) => [k, k]), [BLOCK.MOSS, BLOCK.MOSS], [BLOCK.GRASS, BLOCK.DIRT]]) {
    const { floor, x } = arena(s);
    s.inv.hotbar.fill(null);
    s.inv.bag.fill(null);
    // Beside him at head height, so nothing is underfoot.
    const tx = x + 2, ty = floor - 2;
    W.setTile(s.world, tx, ty, id);
    Object.assign(input, { holdMining: true, pointerDown: true, mineTx: tx, mineTy: ty });
    for (let i = 0; i < 100 && W.getTile(s.world, tx, ty) === id; i++) run(s, 0.05);
    Object.assign(input, { holdMining: false, pointerDown: false, mineTx: null, mineTy: null });
    run(s, 1.5);
    const got = carried(s.inv);
    for (const d of s.ents.drops) got[d.id] = (got[d.id] || 0) + d.count;
    ok(W.getTile(s.world, tx, ty) === BLOCK.AIR && got[gives] === 1 && (gives === id || !got[id]),
      name(id) + ' gives ' + name(gives));
  }
  ok(B.isGrassy(BLOCK.MOSS), 'moss is still turf that things grow on');
});

await section('Dirt is still under the moss', async () => {
  const s = await newWorld('normal', 'Moss');
  const { world } = s;
  let moss = 0, dirt = 0;
  for (let x = 0; x < world.w; x++) {
    for (let y = 2; y < world.h - 4; y++) {
      if (W.getTile(world, x, y) !== BLOCK.MOSS || W.getTile(world, x, y - 1) === BLOCK.MOSS) continue;
      moss++;
      if ([1, 2, 3].some((d) => W.getTile(world, x, y + d) === BLOCK.DIRT)) dirt++;
      break;
    }
  }
  ok(moss > 0 && dirt > moss * 0.8, `mossy land has dirt below (${dirt} of ${moss} columns)`);
});

await section('Recipes take any leaves', () => {
  ok(ASK.length > 3, 'recipes asking for Leaves: ' + ASK.map((r) => r.id).join(', '));
  const wrong = [];
  for (const r of ASK) {
    const n = needOf(r);
    for (const kind of KINDS) {
      const inv = empty();
      others(inv, r);
      inv.hotbar[0] = { id: kind, count: n + 2 };
      if (C.missingFor(inv, [], r).length || !C.craftBatches(inv, [], r, 1)
          || Inv.countItem(inv, kind) !== 2) wrong.push(r.id + ' from ' + name(kind));
    }
  }
  ok(!wrong.length, 'each kind makes each of them, taking just enough ' + wrong.join('; '));

  const r = RECIPES.find((q) => q.id === 'vine');
  const n = needOf(r);
  // Every kind short on its own, in two stacks of each, in pockets and a chest.
  const inv = empty();
  SPECIAL.slice(0, n).forEach((id, i) => { inv.hotbar[i] = { id, count: 1 }; });
  ok(C.materialBatches(inv, [], r) === 1 && C.craftBatches(inv, [], r) && KINDS.every((id) => !Inv.countItem(inv, id)), 'a mix does');
  const short = empty();
  short.hotbar[0] = { id: SPECIAL[0], count: n - 1 };
  const miss = C.missingFor(short, [], r)[0];
  ok(miss && miss.need === n && miss.have === n - 1 && !C.craftBatches(short, [], r)
    && Inv.countItem(short, SPECIAL[0]) === n - 1, 'and too few is too few');

  const twice = empty();
  twice.hotbar[0] = { id: SPECIAL[0], count: 2 };
  twice.hotbar[1] = { id: SPECIAL[0], count: 2 };
  twice.hotbar[2] = { id: SPECIAL[1], count: 2 };
  C.takeMaterials(twice, [], { in: [[LEAVES, 5]] });
  ok(Inv.countItem(twice, SPECIAL[0]) + Inv.countItem(twice, SPECIAL[1]) === 1, 'split stacks pay in full');

  const plain = empty();
  plain.hotbar[0] = { id: SPECIAL[0], count: 9 };
  plain.bag[0] = { id: LEAVES, count: 1 };
  C.craftBatches(plain, [], r);
  ok(!Inv.countItem(plain, LEAVES) && Inv.countItem(plain, SPECIAL[0]) === 9 - (n - 1), 'plain Leaves go first');
  const chest = [{ id: LEAVES, count: n }, { id: SPECIAL[0], count: n }, null];
  C.craftBatches(empty(), [chest], r);
  ok(!chest[0] && chest[1].count === n, 'from a chest too');

  const logs = empty();
  logs.hotbar[0] = { id: BLOCK.PINE_WOOD, count: 9 };
  logs.hotbar[1] = { id: 'sapling', count: 9 };
  ok(C.missingFor(logs, [], r).length === 1 && !Inv.takes(LEAVES, BLOCK.SHRINE_LEAVES), 'nothing else passes for Leaves');

  const known = Object.create(null);
  U.learnFromInventory({ known }, { hotbar: [{ id: SPECIAL[0], count: 1 }], bag: [], worn: [] });
  ok(U.recipeUnlocked(r, known), 'finding special leaves shows the Leaves recipes');
});

await section('Stopping a job gives back the same kinds', async () => {
  const s = await newWorld('normal', 'Stop');
  const r = RECIPES.find((q) => q.id === 'vine');
  const n = needOf(r);
  const inv = s.inv;
  inv.hotbar.fill(null);
  inv.bag.fill(null);
  SPECIAL.slice(0, n - 1).forEach((id, i) => { inv.hotbar[i] = { id, count: 1 }; });
  inv.bag[3] = { id: LEAVES, count: 1 };
  const before = JSON.stringify([inv.hotbar, inv.bag]);
  const ctx = { world: s.world, player: s.player, inv, busy: false, drop: () => ok(false, 'nothing falls') };
  const q = Q.makeQueue();
  Q.addJob(q, ctx, r, 1);
  Q.stepQueue(q, 0.05, ctx);
  ok(KINDS.every((id) => !Inv.countItem(inv, id)), 'taken while he works');
  Q.cancelJob(q, 0, ctx);
  ok(JSON.stringify([inv.hotbar, inv.bag]) === before, 'all back where it was');
});

await section('Trades and pots', async () => {
  const trades = VILLAGERS.flatMap((v) => everyTrade(v.trades)).filter((t) => t.give[0] === LEAVES);
  ok(trades.length > 0, 'a villager trades for Leaves');
  const [t] = trades;
  const n = t.give[1];
  const inv = empty();
  inv.hotbar[0] = { id: SPECIAL[0], count: n };
  inv.hotbar[1] = { id: SPECIAL[1], count: 3, fav: true };
  inv.bag[0] = { id: LEAVES, count: 1 };
  ok(V.spareCount(inv, LEAVES) === n + 1 && V.doTrade(inv, t, name) === ''
    && !Inv.countItem(inv, LEAVES) && Inv.countItem(inv, SPECIAL[0]) === 1
    && Inv.countItem(inv, SPECIAL[1]) === 3, 'any leaves pay, plain first, starred ones stay');

  const s = await newWorld('normal', 'Pots');
  for (const kind of KINDS) {
    const { floor, x } = arena(s);
    s.inv.hotbar.fill(null);
    s.inv.bag.fill(null);
    s.inv.hotbar[0] = { id: kind, count: 2 };
    s.inv.selected = 0;
    W.setTile(s.world, x + 2, floor - 1, BLOCK.PLANT_POT);
    input.tapPlace = { tx: x + 2, ty: floor - 1 };
    GC.gameUpdate(0.05);
    const inPot = D.potItem(s.world, x + 2, floor - 1);
    s.inv.hotbar[0] = null;
    input.tapPlace = { tx: x + 2, ty: floor - 1 };
    GC.gameUpdate(0.05);
    ok(inPot === kind && !D.potItem(s.world, x + 2, floor - 1) && Inv.countItem(s.inv, kind) === 1,
      'a pot takes ' + name(kind) + ' and gives it back');
  }
});

finish('leaves');
