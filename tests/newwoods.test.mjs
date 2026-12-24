// Birch, palm, maple and cherry: their ids, their trees, and the oak trunks old worlds grew under them.
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
async function section(name, fn) {
  console.log('\n' + name);
  try { await fn(); } catch (e) { ok(false, `${name}: ${e.stack || e.message}`); }
}
console.warn = () => {};

globalThis.window = globalThis;
globalThis.performance = globalThis.performance || { now: () => Date.now() };
const store = {};
globalThis.localStorage = {
  getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
};

const B = await load('js/content/blocks.js');
const { BLOCK, BLOCK_META, TIMBER, WOODS, WOODEN, LOG_OF, SAPLING_OF, inWood, saplingItem } = B;
const { WALL } = await load('js/content/walls.js');
const { RECIPES } = await load('js/content/recipes.js');
const { itemName } = await load('js/content/items.js');
const { familyOfItem } = await load('js/content/families.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { cropFor } = await load('js/content/crops.js');
const { ART } = await load('js/render/woodTones.js');
const { LOOT } = await load('js/content/loot.js');
const { FURNITURE_IDS } = await load('js/render/furniture.js');
const { hasItemArt } = await load('js/render/items.js');
const S = await load('js/core/worldSize.js');
const W = await load('js/world/index.js');
const Villages = await load('js/world/villages.js');
const F = await load('js/world/flora.js');
const T = await load('js/world/trees.js');
const Farm = await load('js/interact/farming.js');
const Turn = await load('js/interact/turn.js');
const Save = await load('js/save/save.js');
const Back = await load('js/save/backup.js');

const NEW = ['birch', 'palm', 'maple', 'cherry'];
/** Every kind of tree, and the wood it is of. */
const TREE_WOOD = { oak: 'oak', bushy: 'oak', birch: 'birch', pine: 'pine', spruce: 'spruce', snowspruce: 'spruce',
  palm: 'palm', maple: 'oak', redwood: 'oak', blossom: 'cherry', redmaple: 'maple' };

/** A flat stone floor with grass at y = 80 in open air. */
function flat() {
  S.applyWorldSize(1024);
  const world = W.makeWorld(1);
  world.surface.fill(79);
  for (let x = 0; x < 1024; x++) W.setTile(world, x, 80, BLOCK.GRASS);
  return world;
}

/** A tree standing on row 79, its trunk of `log`. */
function tree(world, x, kind, high, log) {
  const top = 80 - high;
  for (let y = 79; y >= top; y--) W.setTile(world, x, y, log);
  for (const [dx, dy] of F.canopy(kind)) {
    if (W.getTile(world, x + dx, top - 1 + dy + 0) === BLOCK.AIR) W.setTile(world, x + dx, top - 1 + dy, F.TREES[kind].leaf);
  }
}

await section('Ids that saves rely on', () => {
  // Never change a number here: it is written into saved worlds.
  const kept = { WOOD: 5, LEAVES: 6, PLANKS: 18, DOOR: 22, SIGN: 31, SAPLING: 54, PINE_WOOD: 137, SPRUCE_WOOD: 138,
    PINE_PLANKS: 160, PINE_SIGN: 175, SPRUCE_PLANKS: 180, SPRUCE_SIGN: 195, SHRINE_LEAVES: 200,
    BIRCH_WOOD: 201, BIRCH_PLANKS: 202, BIRCH_SIGN: 217, BIRCH_SAPLING: 218, PALM_WOOD: 219, PALM_SAPLING: 236,
    MAPLE_WOOD: 237, MAPLE_SAPLING: 254, CHERRY_WOOD: 255, CHERRY_SIGN: 271, CHERRY_SAPLING: 272 };
  const moved = Object.entries(kept).filter(([k, id]) => BLOCK[k] !== id);
  ok(!moved.length, `block ids are where saves expect them ${moved.map(([k]) => k)}`);
  const walls = { WOOD: 1, PINE: 7, SPRUCE: 8, TIMBER: 11, MOON: 12, BIRCH: 13, PALM: 14, MAPLE: 15, CHERRY: 16 };
  ok(Object.entries(walls).every(([k, n]) => WALL[k] === n), 'and the wall numbers');
  ok(new Set(Object.values(BLOCK)).size === Object.keys(BLOCK).length, 'no two blocks share an id');
  ok(new Set(Object.values(WALL)).size === Object.keys(WALL).length, 'no two walls share a number');
});

await section('Every wood has every thing', () => {
  const things = WOODEN.filter(id => id !== BLOCK.DOOR_TOP && id !== BLOCK.SLOPE_WOOD_L && id !== BLOCK.STEPS_L);
  const catalog = creativeCatalog();
  for (const w of WOODS) {
    const name = TIMBER[w].name;
    const items = [LOG_OF[w], ...things.map(id => inWood(id, w)), saplingItem(w), w === 'oak' ? 'wall_wood' : 'wall_' + w];
    ok(items.every(id => catalog.includes(id)), `${w}: all in Creative`);
    ok(things.concat(BLOCK.WOOD).every((oak) => {
      const id = oak === BLOCK.WOOD ? LOG_OF[w] : inWood(oak, w);
      return familyOfItem(id) && familyOfItem(id) === familyOfItem(oak);
    }), `${w}: each in the family the oak one is in`);
    if (w !== 'oak') ok(items.every(id => itemName(id).startsWith(name + ' ')), `${w}: named for its wood`);
    ok(things.concat(LOG_OF[w]).every(oak => BLOCK_META[inWood(oak, w)].drops != null), `${w}: each digs up as something`);
    ok(BLOCK_META[LOG_OF[w]].drops === LOG_OF[w], `${w}: a log gives its own log`);
    ok(cropFor(saplingItem(w)) === SAPLING_OF[w] && B.isSapling(SAPLING_OF[w]), `${w}: its sapling plants`);
    const made = (id) => RECIPES.some(r => r.out[0] === id);
    ok([...things.map(id => inWood(id, w)), w === 'oak' ? 'wall_wood' : 'wall_' + w].every(made), `${w}: each has a recipe`);
    // Pictures: the blocks by their colors, furniture and items by a painter.
    const art = ART[w];
    ok(art && art.tones && art.planks && art.bark && art.edge && art.wall, `${w}: has its colors`);
    ok(things.filter(id => FURNITURE_IDS.includes(id)).every(id => FURNITURE_IDS.includes(inWood(id, w)))
      && FURNITURE_IDS.includes(SAPLING_OF[w]), `${w}: furniture and sapling are drawn`);
    ok(hasItemArt(saplingItem(w)) && hasItemArt(w === 'oak' ? 'wall_wood' : 'wall_' + w), `${w}: sapling and wall pictures`);
  }
  for (const key of ['tones', 'planks', 'bark', 'wall']) {
    ok(new Set(WOODS.map(w => JSON.stringify(ART[w][key]))).size === WOODS.length, `no two woods share their ${key}`);
  }
});

await section('A new tree is of its own log', () => {
  ok(Object.entries(TREE_WOOD).every(([kind, w]) => (F.TREES[kind].log || BLOCK.WOOD) === LOG_OF[w]), 'each kind of tree grows its wood');
  for (const w of WOODS) {
    const world = flat();
    world.meta.land = 2;
    world.meta.crops = { '40,79': [0, 0, 0] };
    W.setTile(world, 40, 79, SAPLING_OF[w]);
    world.meta.clock = 1e5;
    Farm.tendCrops(world, 40, true);
    const logs = new Set([...world.tiles].filter(B.isLog));
    const grown = w === 'oak' ? null : LOG_OF[w];
    ok(grown ? logs.size === 1 && logs.has(grown) : logs.size === 1, `the ${w} sapling grows a tree of one log (${[...logs]})`);
    const leaves = [...world.tiles].filter(B.isLeaves);
    if (w !== 'oak') ok(leaves.every(id => B.woodOfLeaves(id) === w), `${w}: under its own leaves`);
    ok(Farm.seedDrops(leaves[0], false, () => 0.01)[0] === saplingItem(w), `${w}: its leaves drop its sapling`);
  }
});

await section('Old worlds: an oak trunk says what its crown is', () => {
  for (const [kind, w] of Object.entries(TREE_WOOD)) {
    if (F.TREES[kind].log && ['pine', 'spruce'].includes(w)) continue; // those never had oak trunks
    const [lo, hi] = F.TREES[kind].trunk;
    let right = true;
    for (let high = lo; high <= hi; high++) {
      const world = flat();
      tree(world, 40, kind, high, BLOCK.WOOD);
      for (let y = 79; y > 79 - high; y--) right = right && T.trunkGives(world, 40, y) === LOG_OF[w] && T.barkOf(world, 40, y) === LOG_OF[w];
      right = right && W.getTile(world, 40, 79) === BLOCK.WOOD;
    }
    ok(right, `${kind}: every log of it, at every height, is ${w}; the saved tile stays oak`);
  }
  const world = flat();
  tree(world, 40, 'birch', 4, BLOCK.WOOD);
  let n = 0;
  for (let x = 37; x <= 43; x++) {
    for (let y = 68; y < 79; y++) if (B.isLeaves(W.getTile(world, x, y)) && n++ % 2) W.setTile(world, x, y, BLOCK.AIR);
  }
  ok(T.trunkGives(world, 40, 79) === LOG_OF.birch, 'with half its leaves gone it is still birch');
  for (let x = 37; x <= 43; x++) for (let y = 68; y < 80; y++) if (B.isLeaves(W.getTile(world, x, y))) W.setTile(world, x, y, BLOCK.AIR);
  ok(T.trunkGives(world, 40, 79) === BLOCK.WOOD, 'with no crown left it is oak');

  const built = flat();
  tree(built, 40, 'blossom', 3, BLOCK.WOOD);
  built.walls[40 + 79 * built.w] = WALL.WOOD;
  ok(T.trunkGives(built, 40, 79) === BLOCK.WOOD, 'wood with a wall behind it was built, so it is oak');
  const placed = flat();
  tree(placed, 40, 'blossom', 3, BLOCK.WOOD);
  T.notePlacedLog(placed, 40, 79);
  ok(T.barkOf(placed, 40, 79) === BLOCK.WOOD && T.barkOf(placed, 40, 78) === LOG_OF.cherry, 'a log he placed keeps oak bark');
});

await section('Old worlds as they were made', () => {
  // Make worlds, put oak back in every new trunk, and ask which tree each was.
  let trunks = 0;
  const wrong = [];
  for (const [size, seed] of [[4096, 777], [8192, 42], [4096, 9]]) {
    S.applyWorldSize(size);
    const world = W.generateWorld(seed);
    const was = new Map();
    for (const w of NEW) {
      world.tiles.forEach((t, i) => { if (t === LOG_OF[w]) { was.set(i, t); world.tiles[i] = BLOCK.WOOD; } });
    }
    world.tiles.forEach((t, i) => {
      if (t !== BLOCK.WOOD) return;
      const x = i % world.w;
      const y = (i / world.w) | 0;
      if (!T.isTreeTrunk(world, x, y)) return;
      trunks++;
      const want = was.get(i) ?? BLOCK.WOOD;
      if (T.trunkGives(world, x, y) !== want) wrong.push([seed, x, y, want]);
    });
  }
  ok(trunks > 500 && !wrong.length, `${trunks - wrong.length} of ${trunks} old logs told right`);
});

await section('The same seed gives the same world but for the logs', () => {
  const make = () => {
    S.applyWorldSize(4096);
    const w = W.generateWorld(777);
    return { tiles: w.tiles.map(t => (B.isLog(t) ? BLOCK.WOOD : t)), walls: w.walls, surface: w.surface, biome: w.biome };
  };
  const now = make();
  const kept = Object.fromEntries(Object.entries(F.TREES).map(([k, t]) => [k, t.log]));
  for (const w of NEW) for (const t of Object.values(F.TREES)) if (t.log === LOG_OF[w]) delete t.log;
  const before = make();
  for (const [k, log] of Object.entries(kept)) if (log) F.TREES[k].log = log;
  for (const part of ['tiles', 'walls', 'surface', 'biome']) {
    ok(now[part].every((v, i) => v === before[part][i]), `the same ${part}`);
  }
  ok(Villages.villageSwitch.on, 'with villages in it');
  // Chests are filled from the seed: a longer list would give every old seed other chests.
  ok(LOOT.flat().every(([id]) => !NEW.some(w => id === saplingItem(w) || id === LOG_OF[w])), 'no new thing is in the chest lists');
});

await section('Turning, saving and backup', async () => {
  for (const w of NEW) {
    const world = flat();
    W.setTile(world, 20, 79, inWood(BLOCK.CHAIR, w));
    W.setTile(world, 22, 79, inWood(BLOCK.BED, w));
    W.setTile(world, 24, 79, inWood(BLOCK.SLOPE_WOOD, w));
    ok([20, 22, 24].every(x => Turn.turnPlaced(world, x, 79) === 'turned' && Turn.isFacingLeft(world, x, 79))
      && W.getTile(world, 24, 79) === inWood(BLOCK.SLOPE_WOOD_L, w), `${w}: chair, bed and slope turn`);
  }
  const plain = flat();
  ok(!('placedLogs' in JSON.parse(JSON.stringify(W.serializeWorld(plain))).meta), 'a save with no placed logs gains nothing');
  T.notePlacedLog(plain, 9, 79);
  const back = W.deserializeWorld(JSON.parse(JSON.stringify(W.serializeWorld(plain))));
  ok(T.isPlacedLog(back, 9, 79) && !T.isPlacedLog(back, 10, 79), 'placed logs are remembered');

  Save.loadSave();
  const meta = Save.createWorldEntry({ name: 'Seven', worldSizeId: 'tour', difficultyId: 'normal', seedInput: 5 });
  const world = flat();
  let x = 10;
  for (const w of NEW) for (const id of [LOG_OF[w], SAPLING_OF[w], ...WOODEN.map(oak => inWood(oak, w))]) W.setTile(world, x++, 60, id);
  const { makeInventory } = await load('js/inventory/inventory.js');
  const { makeEntityState } = await load('js/entities/state.js');
  const inv = makeInventory();
  inv.bag[0] = { id: 'sapling_cherry', count: 3 };
  inv.bag[1] = { id: LOG_OF.maple, count: 9 };
  Save.persistSession(world, { x: 5.5, y: 20, hp: 80, energy: 90, hunger: 70, spawnX: 5, spawnY: 20 },
    inv, 0.4, null, makeEntityState(), 'normal');
  const made = await Back.packBackup([{ id: meta.id, ...Save.worldForBackup(meta.id) }], Save.library.players);
  const read = await Back.readBackup(made.text);
  const brought = read.ok && Back.bringIn(read.worlds[0]);
  ok(brought && brought.ok && store['blockbound-w-' + brought.id] === store['blockbound-w-' + meta.id], 'a backup brings the new woods back exactly');
});

await section('Chopping in the running game', async () => {
  const GC = await load('js/session/GameController.js');
  const I = await load('js/inventory/inventory.js');
  const { makeInput } = await load('js/input/input.js');
  Save.save.controlMode = 'classic';
  const input = makeInput();
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input });
  const { world, player, inv, ents } = s;
  for (let i = 0; i < 90; i++) GC.gameUpdate(1 / 60);
  const px = Math.floor(player.x);
  const feet = Math.floor(player.y - 0.01);
  const calm = () => { for (const k of ['hostiles', 'critters', 'animals']) if (ents[k]) ents[k].length = 0; };
  const stand = (kind, log) => {
    for (let x = px - 8; x <= px + 8; x++) {
      for (let y = feet - 9; y <= feet; y++) W.setTile(world, x, y, BLOCK.AIR);
      W.setTile(world, x, feet + 1, BLOCK.STONE);
    }
    ents.drops.length = 0;
    inv.hotbar.fill(null); inv.bag.fill(null);
    player.x = px + 0.5;
    for (let y = feet; y > feet - 4; y--) W.setTile(world, px + 2, y, log);
    for (const [dx, dy] of F.canopy(kind)) {
      const y = feet - 4 + dy;
      if (W.getTile(world, px + 2 + dx, y) === BLOCK.AIR) W.setTile(world, px + 2 + dx, y, F.TREES[kind].leaf);
    }
  };
  const dig = (x, y) => {
    for (let i = 0; i < 400 && W.getTile(world, x, y) !== BLOCK.AIR; i++) {
      calm();
      input.mineTx = x; input.mineTy = y; input.holdMining = true; input.pointerDown = true;
      GC.gameUpdate(1 / 60);
    }
    input.holdMining = false; input.pointerDown = false; input.mineTx = null;
  };
  const got = () => {
    const n = {};
    for (const w of WOODS) {
      const c = I.countItem(inv, LOG_OF[w]) + ents.drops.filter(d => d.id === LOG_OF[w]).reduce((t, d) => t + (d.count || 1), 0);
      if (c) n[w] = c;
    }
    return JSON.stringify(n);
  };
  for (const [kind, w] of [['birch', 'birch'], ['palm', 'palm'], ['redmaple', 'maple'], ['blossom', 'cherry'], ['maple', 'oak']]) {
    stand(kind, BLOCK.WOOD);
    dig(px + 2, feet);
    ok(got() === JSON.stringify({ [w]: 4 }), `chopping an old ${kind} tree gives four ${w} logs (${got()})`);
  }
  stand('birch', LOG_OF.cherry);
  dig(px + 2, feet);
  ok(got() === '{"cherry":4}', 'a log that is not oak is only ever itself');

  stand('birch', BLOCK.WOOD);
  W.setTile(world, px + 2, feet, BLOCK.AIR);
  inv.hotbar[0] = { id: BLOCK.WOOD, count: 1 };
  inv.selected = 0;
  const P = await load('js/player/index.js');
  player.placeCooldown = 0;
  ok(P.tryPlace(player, world, px + 2, feet, BLOCK.WOOD), 'he puts an oak log under the old birch');
  inv.hotbar[0] = null;
  dig(px + 2, feet);
  ok(got() === '{"oak":1,"birch":3}', `his own log comes back oak, the tree above birch (${got()})`);
  ok(!T.isPlacedLog(world, px + 2, feet), 'and it is forgotten once dug');
});

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log('\nAll new wood checks passed');
process.exit(0);
