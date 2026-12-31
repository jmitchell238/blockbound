/**
 * A world with every block he can carry standing in it, chests holding every
 * item, one of each creature that is kept and something on every part of him:
 * saved, loaded and saved again, nothing is different.
 */
import { load, world, arena, run, section, finish, ok, disk, W, Save, GC, Inv, BLOCK, input } from './lib/arena.mjs';

const { BLOCK_META, footOf, isBed } = await load('js/content/blocks.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { TOOLS, ARMOUR_PIECES, isArmour, isTool } = await load('js/content/tools.js');
const { SPAWN_EGGS } = await load('js/content/spawneggs.js');
const { hatch } = await load('js/entities/spawn.js');
const { serializeEntities, spawnDrop } = await load('js/entities/mobs.js');
const { getChest, setTurned, setSignText, setTorchFacing, setLanternMode } = await load('js/interact/meta.js');
const { setPot } = await load('js/interact/decor.js');
const { WALL_TYPES } = await load('js/content/walls.js');
const { tileKey } = await load('js/content/items.js');
const { saveSession } = await load('js/systems/autosave.js');
const { grantOwned } = await load('js/interact/milestones.js');

/** Blocks a block cannot be left standing as, and why. */
const { readWorldText } = await load('js/save/worldStore.js');
const NOT_KEPT = {};

const s = await world('normal', 'Sweep');
const id = Save.activeWorldId;
const catalog = creativeCatalog();
const blocks = catalog.filter(x => typeof x === 'number');
const items = catalog.filter(x => typeof x === 'string');

await section('a full world', async () => {
  const { floor, x } = arena(s, 40);
  const wd = s.world;
  const meta = wd.meta;
  // One row of blocks every fifth line, each on stone with room beside it.
  blocks.forEach((b, i) => {
    const cx = x - 100 + (i % 50) * 4;
    const cy = 8 + Math.floor(i / 50) * 5;
    for (let dx = 0; dx < 4; dx++) W.setTile(wd, cx + dx, cy + 1, BLOCK.STONE);
    W.setTile(wd, cx, cy, b);
    if (isBed(b)) W.setTile(wd, cx + 1, cy, footOf(b));
  });
  // What a block remembers about itself.
  setTurned(meta, x, 38, true);
  setSignText(meta, x + 1, 38, 'Home');
  setTorchFacing(meta, x + 2, 38, 'left');
  setLanternMode(meta, x + 3, 38, 'floor');
  W.setTile(wd, x + 4, floor - 1, BLOCK.PLANT_POT);
  setPot(wd, x + 4, floor - 1, 'wheat');
  meta.openDoors[tileKey(x + 5, 38)] = true;
  Object.values(WALL_TYPES).forEach((_, i) => W.setWall(wd, x - 15 + i, 34, Number(Object.keys(WALL_TYPES)[i])));

  const all = [...items, ...blocks];
  for (let i = 0; i < all.length; i += 16) {
    const cx = x - 100 + (i / 16) * 2;
    W.setTile(wd, cx, 37, BLOCK.CHEST);
    const slots = getChest(meta, cx, 37);
    all.slice(i, i + 16).forEach((item, j) => {
      slots[j] = isTool(item) ? { id: item, count: 1, durability: Math.max(1, (TOOLS[item].durability || 9) - 2) }
        : { id: item, count: 3, ...(j % 5 ? {} : { fav: true }) };
    });
  }

  s.inv.hotbar.fill(null);
  s.inv.bag.fill(null);
  s.inv.hotbar[0] = { id: 'iron_pick', count: 1, durability: 11 };
  s.inv.hotbar[1] = { id: BLOCK.PLANKS, count: 99, fav: true };
  s.inv.bag[23] = { id: 'bucket_water', count: 1 };
  s.inv.selected = 1;
  ARMOUR_PIECES.forEach((_, slot) => {
    const piece = items.find(i => isArmour(i) && TOOLS[i].armour.slot === slot);
    s.inv.worn[slot] = { id: piece, count: 1, durability: 7 };
  });

  // One of each creature: eggs, and every animal as a friend too.
  Object.assign(s.player, { x: x + 0.5, y: floor });
  s.ents.animals.length = s.ents.critters.length = s.ents.hostiles.length = 0;
  s.ents.fish = [];
  for (let dx = 28; dx < 34; dx++) for (let y = floor; y < floor + 3; y++) W.setTile(wd, x + dx, y, BLOCK.WATER);
  const missed = [];
  Object.entries(SPAWN_EGGS).forEach(([egg, e], i) => {
    const r = hatch(s.ents, wd, egg, e.family === 'fish' ? x + 30 : x - 20 + i * 3, e.family === 'fish' ? floor + 1 : floor - 1);
    if (!r.ok) missed.push(`${e.called}: ${r.msg}`);
    if (e.family === 'animal') {
      hatch(s.ents, wd, egg, x - 20 + i * 3, floor - 1);
      const a = s.ents.animals.at(-1);
      a.tame = true;
      delete a.egg;
      if (e.kind === 'redpanda') a.name = 'Momo';
    }
  });
  // Night mobs that came by themselves are kept too.
  for (const h of s.ents.hostiles) h.egg = false;
  spawnDrop(s.ents, x, floor - 2, BLOCK.PORTAL, 1);
  spawnDrop(s.ents, x + 1, floor - 2, 'gold_pick', 1);
  s.ents.drops.at(-1).durability = 5;
  ok(!missed.length, 'each creature could be put in' + (missed.length ? ': ' + missed.join(', ') : ''));
  const stands = new Set(wd.tiles);
  const gone = blocks.filter(b => !stands.has(b) && !NOT_KEPT[BLOCK_META[b].name]);
  ok(!gone.length, `all ${blocks.length} blocks stand in it` + (gone.length ? ': not ' + gone.join(', ') : ''));
});

/** Everything a save must bring back, as plain data. */
function snapshot(g) {
  const w = g.world;
  const meta = { ...w.meta };
  // Kept apart from the rest of meta, or worked out as he plays.
  for (const k of ['explored', 'clock']) delete meta[k];
  return JSON.parse(JSON.stringify({
    meta,
    inv: Inv.serializeInv(g.inv),
    ents: serializeEntities(g.ents),
    player: { x: g.player.x, y: g.player.y, hp: g.player.hp, hunger: g.player.hunger, energy: g.player.energy },
    time: g.timeOfDay,
  }));
}
const differs = (a, b) => Object.keys({ ...a, ...b }).filter(k => JSON.stringify(sorted(a[k])) !== JSON.stringify(sorted(b[k])));
/** The same things in another order of keys are the same. */
function sorted(v) {
  if (Array.isArray(v)) return v.map(sorted);
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted(v[k])]));
}
const cellsOff = (a, b) => {
  const bad = new Set();
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) bad.add(`${a[i]} became ${b[i]}`);
  return [...bad].slice(0, 8).join(', ');
};
const open = () => {
  Save.loadWorldData(id);
  return GC.enterPlay(true, { input });
};

await section('saved, loaded and saved again', async () => {
  // Awards for what he already has, given as the game would in play.
  grantOwned(s.world.meta, s.stats, null, s);
  const was = snapshot(s);
  const tiles = s.world.tiles.slice();
  const walls = s.world.walls.slice();
  ok(saveSession(s), 'it saves');
  const first = readWorldText(id);

  const g = await open();
  ok(g.world !== s.world, 'and loads as a new world');
  ok(!cellsOff(tiles, g.world.tiles), 'every tile is as it was' + (cellsOff(tiles, g.world.tiles) && ': ' + cellsOff(tiles, g.world.tiles)));
  ok(!cellsOff(walls, g.world.walls), 'every back wall too');
  const now = snapshot(g);
  for (const part of ['meta', 'inv', 'ents', 'player']) {
    const off = differs(was[part], now[part]);
    ok(!off.length, `${part} comes back the same` + (off.length ? ': not ' + off.join(', ') : ''));
  }
  ok(Math.abs(was.time - now.time) < 1e-9, 'and the time of day');

  ok(saveSession(g), 'it saves again');
  const a = JSON.parse(first);
  const b = JSON.parse(readWorldText(id));
  const off = differs(a, b);
  ok(!off.length, 'the second save is the same as the first' + (off.length ? ': not ' + off.join(', ') : ''));
});

// A save made underground must not put him somewhere else.
await section('loaded in a low passage, he stays in it', async () => {
  for (const high of [2, 3]) {
    const g = await open();
    const { floor, x } = arena(g, 60);
    for (let dx = -10; dx <= 10; dx++) for (let y = 30; y < floor - high; y++) W.setTile(g.world, x + dx, y, BLOCK.STONE);
    run(g, 1);
    saveSession(g);
    const now = await open();
    run(now, 1);
    ok(Math.abs(now.player.y - floor) < 0.1, `${high} tiles high: feet at ${now.player.y}, floor at ${floor}`);
  }
});

finish('saving sweep');
