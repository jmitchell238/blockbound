/** Decorations: placing, saving, digging, pots, vines, bodies and recipes. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

globalThis.window = globalThis;

const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const C = await load('js/content/blocks.js');
const M = await load('js/interact/meta.js');
const D = await load('js/interact/decor.js');
const P = await load('js/player/index.js');
const H = await load('js/world/shelter.js');
const T = await load('js/world/trees.js');
const { RECIPES, SMELTS } = await load('js/content/recipes.js');
const { CROPS } = await load('js/content/crops.js');
const { recipeTabId } = await load('js/interact/stations.js');
const { creativeGroup } = await load('js/content/catalog.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { itemInfo } = await load('js/interact/bagOps.js');
const { toolKindFor } = await load('js/interact/autoTool.js');
const { FURNITURE_IDS } = await load('js/render/furniture.js');
const { BLOCK, BLOCK_META, COLORS, isDecor, isThin } = C;

S.applyWorldSize(1024);
const IDS = Object.keys(BLOCK_META).map(Number).filter(isDecor).filter(id => id !== BLOCK.HOUSE_SIGN && id < 100); // the sign is a Home thing; 100 up is bench-made
const FLOOR = 60;

/** A stone floor with open sky above, around column 100. */
function room(clearWalls = true) {
  const world = W.makeWorld(7);
  world.meta = M.makeWorldMeta();
  world.surface.fill(FLOOR);
  for (let x = 70; x <= 130; x++) {
    for (let y = 1; y < W.WORLD_H || y < FLOOR + 8; y++) {
      if (y >= FLOOR + 8) break;
      W.setTile(world, x, y, y >= FLOOR ? BLOCK.STONE : BLOCK.AIR, { silent: true });
      if (clearWalls) W.setWall(world, x, y, 0);
    }
  }
  return world;
}
const man = (x = 100) => {
  const p = P.makePlayer(x, FLOOR);
  p.godMode = true;
  return p;
};
const idle = { left: false, right: false, up: false, down: false, jump: false, stickX: 0, stickY: 0 };

console.log('The set');
ok(IDS.length === 27 && IDS.every(id => id >= 64 && id < 128), 'twenty seven blocks, ids 64 to 127');
ok(IDS.every(id => BLOCK_META[id].drops === id && FURNITURE_IDS.includes(id)), 'each drops itself and has a picture');
ok(IDS.every(id => RECIPES.filter(r => r.out[0] === id).length === 1), 'one recipe each');
ok(IDS.every(id => recipeTabId(RECIPES.find(r => r.out[0] === id)) === 'decor' && creativeGroup(id) === 'decor'
  && creativeCatalog().includes(id)), 'Decor group in Craft and Creative');
ok(IDS.every(id => itemInfo({ id }).length > 5), 'a line of info');
ok(toolKindFor(BLOCK.TABLE) === 'axe' && toolKindFor(BLOCK.PILLAR) === 'pick' && toolKindFor(BLOCK.BLUE_TILE) === 'pick', 'auto tool');
ok(COLORS.length === 8 && BLOCK_META[BLOCK.BLACK_TILE].name === 'Black Tile', 'eight colors');

console.log('Recipes can be reached');
{
  // What the world itself hands out, then whatever can be made from that.
  const have = new Set([BLOCK.WOOD, BLOCK.STONE, BLOCK.CLAY, BLOCK.COAL, BLOCK.COPPER, BLOCK.IRON, BLOCK.GOLD,
    BLOCK.SAND, BLOCK.SNOW, BLOCK.LEAVES, 'apple', 'wool', 'egg']);
  for (const c of Object.values(CROPS)) { have.add(c.seed); for (const [id] of c.gives || []) have.add(id); }
  for (let grew = true; grew;) {
    grew = false;
    for (const r of RECIPES) if (!have.has(r.out[0]) && r.in.every(([i]) => have.has(i))) { have.add(r.out[0]); grew = true; }
  }
  ok(SMELTS.length > 0 && IDS.every(id => have.has(id)), 'every ingredient can be got');
}

console.log('Place, save, load, dig');
{
  let placed = 0, kept = 0, dug = 0;
  for (const id of IDS) {
    const world = room();
    // a block beside and a ceiling above give every piece something to hold
    W.setTile(world, 103, FLOOR - 1, BLOCK.STONE);
    W.setTile(world, 102, FLOOR - 2, BLOCK.STONE);
    const ty = id === BLOCK.VINE || id === BLOCK.BANNER ? FLOOR - 1 : FLOOR - 1;
    const p = man(100);
    const at = P.tryPlace(p, world, 102, ty, id);
    if (at && W.getTile(world, at.tx, at.ty) === id) placed++; else continue;
    const tiles = W.serializeWorld(world);
    const back = W.deserializeWorld(JSON.parse(JSON.stringify(tiles)));
    if (W.getTile(back, at.tx, at.ty) === id) kept++;
    let mined = null;
    for (let i = 0; i < 600 && !mined; i++) {
      mined = P.updatePlayer(p, world, { ...idle, mineTx: at.tx, mineTy: at.ty }, 1 / 60, 1).mined;
    }
    if (mined && mined.id === id && mined.drop === id && W.getTile(world, at.tx, at.ty) === BLOCK.AIR) dug++;
  }
  ok(placed === IDS.length, 'all place: ' + placed);
  ok(kept === IDS.length, 'all save and load: ' + kept);
  ok(dug === IDS.length, 'all dig back to one of themselves: ' + dug);
}

console.log('Holding up');
{
  const world = room();
  const y = FLOOR - 5;
  for (const id of [BLOCK.TABLE, BLOCK.CHAIR, BLOCK.SHELF, BLOCK.PLANT_POT, BLOCK.BANNER, BLOCK.PICTURE, BLOCK.RUG, BLOCK.VINE]) {
    ok(!D.decorSupported(world, id, 90, y), BLOCK_META[id].name + ' cannot float');
  }
  W.setWall(world, 90, y, 1);
  ok(D.decorSupported(world, BLOCK.SHELF, 90, y) && D.decorSupported(world, BLOCK.PICTURE, 90, y)
    && D.decorSupported(world, BLOCK.BANNER, 90, y), 'wall pieces hang on a back wall');
}

console.log('Vines');
{
  const world = room();
  W.setTile(world, 100, FLOOR - 4, BLOCK.STONE);
  W.setTile(world, 99, FLOOR - 4, BLOCK.STONE);
  const p = man(98);
  const tap = () => { p.placeCooldown = 0; return P.tryPlace(p, world, 100, FLOOR - 4, BLOCK.VINE); };
  ok(tap() && tap() && tap(), 'tapping the ceiling grows it downward');
  ok([3, 2, 1].every(d => W.getTile(world, 100, FLOOR - d) === BLOCK.VINE), 'three long');
  ok(W.isClimbable(world, 100, FLOOR - 2), 'climbable');
  ok(D.dropVines(world, 100, FLOOR - 4).length === 0, 'stays while held');
  W.setTile(world, 100, FLOOR - 4, BLOCK.AIR);
  ok(D.dropVines(world, 100, FLOOR - 4).length === 3 && W.getTile(world, 100, FLOOR - 1) === BLOCK.AIR, 'all fall, three items');
}

console.log('Plant pot');
{
  const world = room();
  W.setTile(world, 100, FLOOR - 1, BLOCK.PLANT_POT);
  ok(D.canPot('sapling') && D.canPot('seed_wheat') && D.canPot(BLOCK.LEAVES) && !D.canPot('wood_pick') && !D.canPot(null), 'what goes in');
  D.setPot(world, 100, FLOOR - 1, 'sapling');
  const meta = M.deserializeMeta(JSON.parse(JSON.stringify(M.serializeMeta(world.meta))));
  ok(D.potItem({ meta }, 100, FLOOR - 1) === 'sapling', 'saved and loaded');
  D.setPot(world, 100, FLOOR - 1, null);
  ok(!D.potItem(world, 100, FLOOR - 1) && M.serializeMeta(world.meta).pots === undefined, 'taken out, save left as before');
  const G = (await import('fs')).readFileSync(path.join(root, 'js/session/GameController.js'), 'utf8');
  ok(/mined\.id === BLOCK\.PLANT_POT[\s\S]{0,200}spawnDrop\(ents[^\n]*has, 1\)/.test(G), 'breaking a full pot drops the plant too');
}

console.log('Old saves');
{
  const old = M.serializeMeta(M.deserializeMeta({ clock: 5, signText: { '1,2': 'hi' } }));
  ok(old.pots === undefined && old.signText['1,2'] === 'hi', 'no new field appears');
  const world = room();
  const data = JSON.stringify(W.serializeWorld(world));
  ok(JSON.stringify(W.serializeWorld(W.deserializeWorld(JSON.parse(data)))) === data, 'tiles written back unchanged');
}

console.log('Rain, roofs and light');
{
  const world = room();
  const thin = IDS.filter(isThin);
  ok(thin.length === 10 && thin.every(id => !H.isRoofSolidId(id) && W.isLightTransparent(id)), 'furniture makes no roof or shade');
  ok(H.isRoofSolidId(BLOCK.RED_WOOL) && H.isRoofSolidId(BLOCK.RED_TILE) && H.isRoofSolidId(BLOCK.PILLAR), 'wool, tile and pillar do');
}

console.log('Frame cost');
{
  // Still pictures: in the ground cache, and left out of the every-frame pass.
  const R = (await import('fs')).readFileSync(path.join(root, 'js/render/index.js'), 'utf8');
  ok(/function isLayerBlock\(id\) \{\s*return isDecor\(id\)/.test(R) && /c\.decor = vis\.filter\([^\n]*isDecor/.test(R), 'a room of decorations adds no per-frame drawing');
}

console.log('Bodies');
{
  const world = room();
  W.setTile(world, 102, FLOOR - 1, BLOCK.TABLE);
  W.setTile(world, 102, FLOOR - 2, BLOCK.TABLE);
  const p = man(102);
  for (let i = 0; i < 30; i++) P.updatePlayer(p, world, { ...idle }, 1 / 60, 1);
  ok(Math.abs(p.y - FLOOR) < 0.05, 'stacked furniture does not lift him');

  let seed = 3;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 160; i++) {
    const x = 80 + Math.floor(rand() * 40);
    const id = IDS[i % IDS.length];
    // full blocks stay low and single, or he would only be walled in
    const y = isThin(id) ? FLOOR - 1 - Math.floor(rand() * 5) : i % 7 ? FLOOR - 4 - Math.floor(rand() * 3) : FLOOR - 1;
    if (Math.abs(x - 100) > 1) W.setTile(world, x, y, id);
  }
  for (const x of [78, 122]) for (let y = FLOOR - 40; y < FLOOR; y++) W.setTile(world, x, y, BLOCK.STONE);
  const q = man(100);
  let input = { ...idle };
  let stuck = 0, wedged = 0, minX = q.x, maxX = q.x;
  for (let i = 0; i < 12000; i++) {
    if (i % 40 === 0) input = { ...idle, left: rand() < 0.45, right: rand() < 0.45, jump: rand() < 0.4, down: rand() < 0.1 };
    P.updatePlayer(q, world, { ...input }, 1 / 60, 1);
    const cx = Math.floor(q.x);
    if (T.blocksWay(world, cx, Math.floor(q.y - 0.05)) && T.blocksWay(world, cx, Math.floor(q.y - 1.4))) stuck++;
    if (q.y > FLOOR + 0.05) wedged++;
    minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x);
  }
  ok(!stuck && !wedged, 'long random walk: never inside a block (' + stuck + ', ' + wedged + ')');
  ok(maxX - minX > 8, 'and he got about: ' + (maxX - minX).toFixed(1) + ' tiles');
}

console.log('Losing its hold');
{
  const at = (world, dy, id, dx = 0) => W.setTile(world, 100 + dx, FLOOR + dy, id);
  const dig = (world, dy, dx = 0) => {
    at(world, dy, BLOCK.AIR, dx);
    return D.dropUnsupported(world, [{ x: 100 + dx, y: FLOOR + dy }]);
  };
  const items = (fell) => fell.flatMap(f => f.items);
  const loose = IDS.filter(id => isThin(id) && ![BLOCK.VINE, BLOCK.ARCH_STONE, BLOCK.ARCH_BRICK].includes(id));
  ok(loose.every(id => { const w = room(); at(w, -1, id); const got = items(dig(w, 0)); return W.getTile(w, 100, FLOOR - 1) === BLOCK.AIR && got[0] === BLOCK_META[id].drops; }),
    'every piece on a dug floor comes off as itself');

  let world = room();
  at(world, -1, BLOCK.TABLE);
  at(world, -2, BLOCK.CANDLE);
  let got = items(dig(world, 0));
  ok(got.length === 2 && got.includes(BLOCK.CANDLE), 'and so does what stood on it');

  world = room();
  at(world, -1, BLOCK.PLANT_POT);
  D.setPot(world, 100, FLOOR - 1, 'berries');
  got = items(dig(world, 0));
  ok(got.includes(BLOCK.PLANT_POT) && got.includes('berries') && !D.potItem(world, 100, FLOOR - 1), 'a pot gives back its plant');

  world = room();
  at(world, -1, BLOCK.LAMP_POST);
  at(world, -2, BLOCK.LAMP_TOP);
  got = items(dig(world, 0));
  ok(got.length === 1 && got[0] === BLOCK.LAMP_POST && W.getTile(world, 100, FLOOR - 2) === BLOCK.AIR, 'a whole lamp post is one item');

  world = room();
  at(world, -5, BLOCK.STONE);
  for (let dy = -4; dy <= -2; dy++) at(world, dy, BLOCK.VINE);
  ok(items(dig(world, -5)).length === 3, 'vines on vines all fall');

  world = room();
  at(world, -3, BLOCK.PICTURE);
  at(world, -3, BLOCK.STONE, 1);
  ok(dig(world, 0).length === 0 && items(dig(world, -3, 1))[0] === BLOCK.PICTURE, 'a picture stays until its side block goes');

  world = room();
  at(world, -3, BLOCK.PICTURE);
  at(world, -3, BLOCK.STONE, 1);
  W.setWall(world, 100, FLOOR - 3, 1);
  ok(dig(world, -3, 1).length === 0, 'a wall behind still holds it');

  world = room();
  const kept = [BLOCK.TORCH, BLOCK.LADDER, BLOCK.CHEST, BLOCK.BED, BLOCK.FURNACE, BLOCK.FENCE, BLOCK.SIGN, BLOCK.HOUSE_SIGN, BLOCK.DOOR, BLOCK.WORKBENCH];
  ok(kept.every((id) => { at(world, -1, id); const none = !dig(world, 0).length; at(world, 0, BLOCK.STONE); return none && W.getTile(world, 100, FLOOR - 1) === id; }),
    'torches, chests, beds, signs and the rest are left alone');

  world = room();
  at(world, -1, BLOCK.SAND);
  at(world, -2, BLOCK.RUG);
  at(world, 0, BLOCK.AIR);
  W.scheduleGravity(world, 100, FLOOR - 1);
  const vacated = [];
  W.tickGravity(world, vacated);
  ok(items(D.dropUnsupported(world, vacated))[0] === BLOCK.RUG, 'falling sand lets go of what was on it');

  world = room();
  at(world, -1, BLOCK.HALF_STONE);
  at(world, -2, BLOCK.LAMP_POST);
  at(world, -3, BLOCK.LAMP_POST);
  ok(dig(world, -4).length === 0, 'a well’s poles stay up');
}

process.exit(failed ? 1 : 0);
