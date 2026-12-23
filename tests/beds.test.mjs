/** Beds: three kinds, sleeping, the first dusk, waking after dying. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

globalThis.window = globalThis;

const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const { BLOCK, BLOCK_META, isBed } = await load('js/content/blocks.js');
const U = await load('js/interact/use.js');
const M = await load('js/interact/meta.js');
const P = await load('js/player/index.js');
const F = await load('js/interact/farming.js');
const { RECIPES } = await load('js/content/recipes.js');
const { rarityOf } = await load('js/content/rarity.js');
const { itemInfo } = await load('js/interact/bagOps.js').then(m => ({ itemInfo: m.itemInfo }));
const { recipeTabId } = await load('js/interact/stations.js');

S.applyWorldSize(1024);
const BEDS = [BLOCK.BED, BLOCK.SOFT_BED, BLOCK.GOLD_BED];
const NIGHT = 0.9;

console.log('Three beds');
ok(BLOCK.BED === 23 && BLOCK.SOFT_BED === 62 && BLOCK.GOLD_BED === 63, 'ids');
ok(BEDS.every(isBed) && !isBed(BLOCK.CHEST), 'isBed');
ok(BEDS.every(id => BLOCK_META[id].walkThrough && BLOCK_META[id].interact === 'bed' && BLOCK_META[id].drops === id), 'all behave as furniture and drop themselves');
const plain = RECIPES.find(r => r.id === 'bed');
ok(JSON.stringify(plain.in.map(([id, n]) => [id, n])) === JSON.stringify([[BLOCK.PLANKS, 3], [BLOCK.LEAVES, 3]]) && plain.out[0] === 23, 'old recipe unchanged');
for (const [id, needs] of [['soft_bed', ['wool', BLOCK.PLANKS]], ['gold_bed', ['gold_ingot', 'wool', BLOCK.PLANKS]]]) {
  const r = RECIPES.find(x => x.id === id);
  ok(r && needs.every(n => r.in.some(i => i[0] === n)) && recipeTabId(r) === 'home', id + ' recipe in Home');
}
ok(rarityOf(BLOCK.SOFT_BED).id === 'uncommon' && rarityOf(BLOCK.GOLD_BED).id === 'rare' && rarityOf(BLOCK.BED).id === 'common', 'rarity marks');

console.log('Sleeping');
const tired = () => ({ hp: 60, maxHp: 100, energy: 10, maxEnergy: 100, hunger: 20, maxHunger: 100 });
const food = { [BLOCK.BED]: 35, [BLOCK.SOFT_BED]: 60, [BLOCK.GOLD_BED]: 100 };
for (const id of BEDS) {
  const p = tired();
  const r = U.trySleep(p, null, NIGHT, { x: 5, y: 9 }, id);
  ok(r.ok && p.hp === 100 && p.energy === 100 && p.hunger === food[id], BLOCK_META[id].name + ' heals, food ' + food[id]);
  ok(r.msg.startsWith('Slept well. +4 hearts') && p.spawnX === 5 && p.spawnY === 9, 'message: ' + r.msg);
  const world = { meta: { clock: 100, crops: {} } };
  const gone = (r.timeOfDay - NIGHT + 1) % 1;
  F.advanceClock(world, gone * 600);
  ok(world.meta.clock > 100 + 0.3 * 600, 'the night counts on the world clock');
}
ok(U.trySleep(tired(), null, 0.4, null, BLOCK.BED).ok === false, 'no sleeping at midday');
ok(!U.trySleep(tired(), null, 0.72, null, BLOCK.BED).ok && !U.trySleep(tired(), null, 0.72, null, BLOCK.SOFT_BED).ok, 'dusk is too early for Bed and Soft Bed');
ok(U.trySleep(tired(), null, 0.72, null, BLOCK.GOLD_BED).ok, 'Gold Bed lets him sleep at dusk');
ok(!U.trySleep(tired(), null, 0.28, null, BLOCK.GOLD_BED).ok, 'but not in the morning');
const full = { ...tired(), hp: 100 };
ok(U.trySleep(full, null, NIGHT, null, BLOCK.BED).msg === 'Slept well.', 'no hearts to report when already full');

console.log('Dusk reminder');
const meta = M.makeWorldMeta();
ok(!('duskHint' in JSON.parse(JSON.stringify(M.serializeMeta(meta)))), 'left out when unset');
ok(U.duskReminder(M.deserializeMeta({}), 0.8, false, false) === null, 'old saves are never reminded');
meta.duskHint = 1;
ok(M.deserializeMeta(M.serializeMeta(meta)).duskHint === 1, 'survives a reload');
ok(U.duskReminder(meta, 0.4, false, false) === null && meta.duskHint === 1, 'not before dusk');
ok(U.duskReminder(meta, 0.7, false, false) === 'It is getting dark. Make a Bed or build a house.', 'first dusk');
ok(U.duskReminder(meta, 0.7, false, false) === null && !meta.duskHint, 'only once');
ok(U.duskReminder({ duskHint: 1 }, 0.7, false, true).includes('find your Bed'), 'other words with a bed');
const c = { duskHint: 1 };
ok(U.duskReminder(c, 0.7, true, false) === null && !c.duskHint, 'never in creative');

console.log('Waking after dying');
const world = W.generateWorld(5);
const X = 700, Y = 50;
for (let x = X - 4; x <= X + 4; x++) for (let y = Y - 4; y <= Y + 3; y++) W.setTile(world, x, y, y > Y ? BLOCK.STONE : BLOCK.AIR);
const me = { spawnX: X, spawnY: Y };
for (const id of BEDS) {
  W.setTile(world, X, Y, id);
  const s = P.findSpawn(world, me);
  ok(s.atBed && s.x === X && s.y === Y, 'wakes on the ' + BLOCK_META[id].name);
}
W.setTile(world, X, Y - 1, BLOCK.STONE);
let s = P.findSpawn(world, me);
ok(s.atBed && s.x === X - 1 && s.y === Y, 'built over: wakes beside it');
for (let x = X - 2; x <= X + 2; x++) W.setTile(world, x, Y - 2, BLOCK.STONE);
ok(P.findSpawn(world, me).atBed === false, 'walled in: world spawn');
for (let x = X - 2; x <= X + 2; x++) { W.setTile(world, x, Y - 2, BLOCK.AIR); W.setTile(world, x, Y - 1, BLOCK.AIR); }
W.setTile(world, X, Y, BLOCK.AIR);
ok(P.findSpawn(world, me).atBed === false, 'bed gone: world spawn');

console.log('Items and old saves');
const I = await load('js/inventory/inventory.js');
const inv = I.makeInventory();
I.addItem(inv, 'gold_ingot', 3); I.addItem(inv, 'wool', 4); I.addItem(inv, BLOCK.PLANKS, 5);
ok(I.craft(inv, RECIPES.find(r => r.id === 'gold_bed')), 'crafts a Gold Bed');
ok([['gold_ingot', 1], ['wool', 1], [BLOCK.PLANKS, 2], [BLOCK.GOLD_BED, 1]].every(([id, n]) => I.countItem(inv, id) === n), 'item totals are right');
ok(BEDS.every(id => itemInfo({ id, count: 1 })), 'each bed has an info line');
const old = JSON.stringify(M.serializeMeta(M.makeWorldMeta()));
ok(JSON.stringify(M.serializeMeta(M.deserializeMeta(JSON.parse(old)))) === old && !old.includes('duskHint'), 'an old save is written back unchanged');

process.exit(failed ? 1 : 0);
