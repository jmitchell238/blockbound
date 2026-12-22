/**
 * Portals: placing, breaking, saving, the Home portal, safe arrival, travel in
 * the real game loop, and every way one could be lost or doubled.
 */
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

const store = {};
globalThis.localStorage ||= {
  getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
};
globalThis.window ||= {};

const { BLOCK, isPortal } = await load('js/content/blocks.js');
const { RECIPES } = await load('js/content/recipes.js');
const W = await load('js/world/index.js');
const P = await load('js/interact/portals.js');
const U = await load('js/interact/unlocks.js');
const I = await load('js/inventory/inventory.js');
const In = await load('js/input/input.js');
const Pl = await load('js/player/index.js');
const Pf = await load('js/world/prefab.js');
const E = await load('js/entities/mobs.js');
const L = await load('js/render/portalLayout.js');
const { getPrefab, PREFABS } = await load('js/content/prefabs.js');
const { applyWorldSize } = await load('js/core/worldSize.js');

/** An empty world with a stone floor at row 40. */
function flat() {
  applyWorldSize(1024);
  const world = W.makeWorld(1);
  world.surface.fill(39);
  for (let x = 0; x < 1024; x++) for (let y = 40; y < 126; y++) W.setTile(world, x, y, BLOCK.STONE);
  return world;
}
const cells = (world, x, y) => {
  const out = [];
  for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 2; dx++) out.push(W.getTile(world, x + dx, y - dy));
  return out;
};
const whole = (world, x, y) => cells(world, x, y).every((id, i) => id === BLOCK.PORTAL + i);
const empty = (world, x, y) => cells(world, x, y).every(id => id === BLOCK.AIR);

await section('Recipe', () => {
  const r = RECIPES.find(x => x.id === 'portal');
  ok(r.station === 'workbench' && r.in[0][0] === 'gold_ingot', 'made at a workbench, gold listed first');
  const need = Object.fromEntries(r.in);
  ok(need.gold_ingot === 2 && need[BLOCK.STONE] === 8 && need[BLOCK.GLASS] === 2, '2 gold ingots, 8 stone, 2 glass');
  ok(!U.recipeUnlocked(r, { [BLOCK.STONE]: 1, [BLOCK.GLASS]: 1 }), 'stone and glass alone do not show it');
  ok(U.recipeUnlocked(r, { gold_ingot: 1 }), 'the first gold ingot does');
  for (let i = 0; i < 6; i++) ok(isPortal(BLOCK.PORTAL + i) && !W.isSolid({ tiles: Uint8Array.of(BLOCK.PORTAL + i), meta: null }, 0, 0), 'part ' + i + ' is walk-through');
});

await section('Placing', () => {
  const world = flat();
  ok(P.placePortal(world, 10, 39) && whole(world, 10, 39), 'six cells, bottom-left first');
  ok(P.listPortals(world).length === 1 && /portal/.test(P.listPortals(world)[0].name), 'it is listed with a default name');
  ok(cells(world, 10, 39).every((_, i) => {
    const b = P.portalBase(world, 10 + (i % 2), 39 - (i >> 1));
    return b.x === 10 && b.y === 39;
  }), 'every cell knows the bottom-left');
  ok(!P.placePortal(world, 11, 39) && whole(world, 10, 39), 'never on top of another');
  ok(P.placePortal(world, 21, 37) && whole(world, 21, 39), 'a tap two above the floor lands on it');
  ok(!P.placePortal(world, 40, 30), 'not in mid air');
  W.setTile(world, 51, 37, BLOCK.STONE);
  W.setTile(world, 49, 37, BLOCK.STONE);
  ok(!P.placePortal(world, 50, 39) && !isPortal(W.getTile(world, 50, 39)) && !isPortal(W.getTile(world, 50, 38)), 'needs the full 2 x 3, and writes nothing otherwise');
  ok(P.placePortal(world, 1023, 39) && whole(world, 1023, 39) && W.getTile(world, 0, 39) === BLOCK.PORTAL + 1, 'works across the seam');
  for (let i = 0; i < 30; i++) P.placePortal(world, 100 + i * 4, 39);
  ok(P.listPortals(world).length === P.PORTAL_LIMIT, 'no more than 12');
  ok(/12 portals/.test(P.portalProblem(world, 300, 39)), 'and it says why');
});

await section('Placing by hand', () => {
  const world = flat();
  const p = Pl.makePlayer(10, 40);
  ok(!Pl.tryPlace(p, world, 30, 39, BLOCK.PORTAL), 'not out of reach');
  const at = Pl.tryPlace(p, world, 10, 39, BLOCK.PORTAL);
  ok(at && whole(world, at.tx, at.ty), 'even round his own feet, since he can walk through it');
  ok(!Pl.isAttachableBlock(BLOCK.PORTAL), 'it does not hang on walls like a torch');
  p.placeCooldown = 0;
  Pl.tryPlace(p, world, at.tx, at.ty, BLOCK.TORCH);
  Pl.tryPlace(p, world, at.tx, at.ty, BLOCK.DIRT);
  ok(whole(world, at.tx, at.ty), 'nothing else can be put in it');
});

await section('Breaking', () => {
  for (let i = 0; i < 6; i++) {
    const world = flat();
    P.placePortal(world, 10, 39);
    P.placePortal(world, 12, 39);
    const x = 10 + (i % 2), y = 39 - (i >> 1);
    const id = W.getTile(world, x, y);
    W.setTile(world, x, y, BLOCK.AIR);
    P.breakPortal(world, x, y, id);
    ok(empty(world, 10, 39) && whole(world, 12, 39) && P.listPortals(world).length === 1, `cell ${i} takes this one only`);
  }
});

await section('Builds and undo never destroy a portal', () => {
  const world = flat();
  P.placePortal(world, 100, 39);
  let kept = 0;
  const all = PREFABS ? (Array.isArray(PREFABS) ? PREFABS : Object.values(PREFABS)) : [];
  for (const prefab of all) {
    const res = Pf.placePrefab(world, prefab, 100, 39, { growDir: 1 });
    if (res.ok) Pf.undoPrefab(world, res.undo);
    if (whole(world, 100, 39)) kept++;
  }
  ok(all.length > 0 && kept === all.length, `every build goes round it (${kept}/${all.length})`);
  const fresh = flat();
  const res = Pf.placePrefab(fresh, all[0], 100, 39, { growDir: 1 });
  const spot = res.undo.find(u => P.portalPlace(fresh, u.x, u.y));
  if (spot) {
    const at = P.placePortal(fresh, spot.x, spot.y);
    Pf.undoPrefab(fresh, res.undo);
    ok(whole(fresh, at.x, at.y), 'a portal stood inside a build survives undoing it');
  }
});

await section('Saving', () => {
  const world = flat();
  P.placePortal(world, 10, 39);
  P.setPortalName(world, 10, 39, '  My   very long castle name that goes on  ');
  const back = W.deserializeWorld(JSON.parse(JSON.stringify(W.serializeWorld(world))));
  ok(whole(back, 10, 39), 'the blocks come back');
  ok(P.listPortals(back)[0].name === 'My very long castle name', 'and the tidied, shortened name');
  P.setPortalName(back, 10, 39, '');
  ok(/portal/.test(P.listPortals(back)[0].name), 'an emptied name falls back to a usual one');
  const data = W.serializeWorld(flat());
  delete data.meta.portals;
  const old = W.deserializeWorld(JSON.parse(JSON.stringify(data)));
  ok(old && P.listPortals(old).length === 0 && !old.tiles.some(isPortal), 'an old save loads with none, and none are added');
  W.setTile(back, 10, 39, BLOCK.AIR);
  ok(P.listPortals(back).length === 0 && !Object.keys(back.meta.portals).length, 'an entry whose blocks are gone is pruned');
});

await section('Safe arrival', () => {
  const world = flat();
  P.placePortal(world, 10, 39);
  let s = P.arrivalSpot(world, 10, 39);
  ok(s.x === 11 && Math.abs(s.y - 39.99) < 1e-9, 'in front of it, feet on the floor');
  // Floor gone under it: he is put beside it rather than dropped.
  for (let y = 40; y < 50; y++) { W.setTile(world, 10, y, BLOCK.AIR); W.setTile(world, 11, y, BLOCK.AIR); }
  s = P.arrivalSpot(world, 10, 39);
  ok(s && W.isSolid(world, Math.floor(s.x), Math.floor(s.y) + 1) && !W.isSolid(world, Math.floor(s.x), Math.floor(s.y)), 'floor mined away: nearest footing');
  // Nothing to stand on anywhere near.
  for (let x = 0; x < 30; x++) for (let y = 20; y < 60; y++) if (!isPortal(W.getTile(world, x, y))) W.setTile(world, x, y, BLOCK.AIR);
  ok(P.arrivalSpot(world, 10, 39) === null, 'floating over nothing: blocked');
  // Lava under it and no other way.
  for (let x = 0; x < 30; x++) W.setTile(world, x, 40, BLOCK.LAVA);
  ok(P.arrivalSpot(world, 10, 39) === null, 'never onto lava');
  // Sealed behind a wall: the space beyond does not count.
  const boxed = flat();
  P.placePortal(boxed, 10, 39);
  for (let y = 36; y <= 39; y++) { W.setTile(boxed, 9, y, BLOCK.STONE); W.setTile(boxed, 12, y, BLOCK.STONE); }
  W.setTile(boxed, 10, 36, BLOCK.STONE); W.setTile(boxed, 11, 36, BLOCK.STONE);
  W.setTile(boxed, 10, 40, BLOCK.AIR); W.setTile(boxed, 11, 40, BLOCK.AIR);
  W.setTile(boxed, 10, 41, BLOCK.LAVA); W.setTile(boxed, 11, 41, BLOCK.LAVA);
  W.setTile(boxed, 10, 40, BLOCK.LAVA); W.setTile(boxed, 11, 40, BLOCK.LAVA);
  ok(P.arrivalSpot(boxed, 10, 39) === null, 'does not jump through walls to find room');
  ok(P.portalWay(1020, 39, 4, 39).blocks === 8 && /right/.test(P.portalWay(1020, 39, 4, 39).words), 'distance takes the short way round');
});

await section('Home portal', () => {
  for (const seed of [1, 2, 3, 42, 99, 123, 777, 2024]) {
    applyWorldSize(1024);
    const world = W.generateWorld(seed);
    const spawn = Pl.findSpawn(world);
    const at = P.placeHomePortal(world, spawn);
    const s = P.arrivalSpot(world, at.x, at.y);
    const me = Pl.makePlayer(spawn.x, spawn.y);
    ok(whole(world, at.x, at.y) && P.listPortals(world)[0].name === 'Home'
      && W.isSolid(world, at.x, at.y + 1) && W.isSolid(world, at.x + 1, at.y + 1)
      && s && Math.abs(s.x - W.wrapX(at.x + 1)) < 0.01 && Math.abs(at.y - (spawn.y - 1)) <= 1
      && !W.isSolid(world, Math.floor(me.x), Math.floor(me.y)), `seed ${seed}: near spawn, on solid level ground, nobody buried`);
  }
});

await section('Portal on the ground', () => {
  const ents = E.makeEntityState();
  E.spawnDrop(ents, 1, 1, BLOCK.PORTAL, 1);
  E.spawnDrop(ents, 1, 1, BLOCK.DIRT, 1);
  ok(ents.drops[0].life > 1e8 && ents.drops[1].life === 60, 'does not time out');
  ok(E.deserializeEntities(JSON.parse(JSON.stringify(E.serializeEntities(ents)))).drops[0].life > 1e8, 'even after a save');
});

await section('In the game', async () => {
  const GC = await load('js/session/GameController.js');
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input: In.makeInput() });
  const { world, inv, input, ui, player } = s;
  const frame = (n = 1) => { for (let i = 0; i < n; i++) GC.gameUpdate(1 / 30); };
  const home = P.listPortals(world)[0];
  ok(home && home.name === 'Home', 'a new world has a Home portal');
  s.ents.hostiles.length = 0;

  // A second one, far off and across the seam, on a floor of its own.
  const farX = W.wrapX(home.x + 700), farY = 20;
  for (let x = farX - 3; x < farX + 5; x++) {
    for (let y = farY - 4; y <= farY; y++) W.setTile(world, x, y, BLOCK.AIR);
    W.setTile(world, x, farY + 1, BLOCK.STONE);
  }
  P.placePortal(world, farX, farY);
  const click = (kind, to) => {
    const h = { x: 10, y: 10, w: 40, h: 40, kind, x0: to.x, y0: to.y };
    ui.panelRect = { x: 0, y: 0, w: 640, h: 400 };
    ui.portalHit = [h];
    GC.gameUiPointer(20, 20, 'down');
    GC.gameUiPointer(20, 20, 'up');
  };
  const openHome = () => {
    player.x = home.x + 1; player.y = home.y + 0.99; player.vy = 0;
    input.usePressed = true; frame();
  };

  openHome();
  ok(ui.portalOpen && ui.portalOpen.x === home.x, 'F beside it opens the window');
  player.inBoat = true;
  click('go', { x: farX, y: farY });
  ok(!ui.travel && /boat/.test(ui.toast), 'not from a boat, and it says so');
  player.inBoat = false; s._hadBoat = false;

  const hp = player.hp;
  player.fallDist = 30; player.vy = 9;
  click('go', { x: farX, y: farY });
  ok(ui.travel && !ui.portalOpen, 'Go starts the swirl');
  const before = player.x;
  input.right = true; input.usePressed = true; input.bagToggle = true;
  frame(5);
  ok(player.x === before && !ui.bagOpen, 'nothing else happens while travelling');
  input.right = false;
  frame(30);
  ok(!ui.travel && Math.abs(player.x - W.wrapX(farX + 1)) < 0.01 && Math.abs(player.y - (farY + 0.99)) < 0.02, 'he arrives in front of the far one');
  ok(player.hp === hp, 'with no fall damage');
  ok(W.getLight(world, farX, farY) >= 9, 'and the place is lit');

  input.usePressed = true; frame();
  click('go', home);
  frame(40);
  ok(Math.abs(player.x - (home.x + 1)) < 0.01, 'and back again');

  // Reduced motion: no swirl, he is simply there.
  globalThis.window.matchMedia = () => ({ matches: true });
  openHome();
  click('go', { x: farX, y: farY });
  ok(!ui.travel && Math.abs(player.x - W.wrapX(farX + 1)) < 0.01, 'reduced motion travels at once, without the swirl');
  delete globalThis.window.matchMedia;

  // Exit blocked: stay put.
  openHome();
  for (let x = farX - 8; x < farX + 10; x++) for (let y = farY + 1; y < farY + 8; y++) W.setTile(world, x, y, BLOCK.AIR);
  for (let x = farX - 8; x < farX + 10; x++) for (let y = farY - 8; y <= farY; y++) if (!isPortal(W.getTile(world, x, y))) W.setTile(world, x, y, BLOCK.AIR);
  click('go', { x: farX, y: farY });
  ok(!ui.travel && /blocked/.test(ui.toast) && Math.abs(player.x - (home.x + 1)) < 0.01, 'a blocked exit leaves him where he is');
  input.pauseToggle = true; frame();
  ok(!ui.portalOpen && !s.paused, 'Esc closes the window without pausing');

  // Dig one out: exactly one comes back, and it is never doubled.
  inv.hotbar.fill(null); inv.bag.fill(null); I.syncEquippedTool(inv);
  s.ents.drops.length = 0;
  player.x = home.x - 0.5; player.y = home.y + 0.99;
  ui.controlMode = 'classic';
  const count = () => inv.hotbar.concat(inv.bag).reduce((n, v) => n + (v && v.id === BLOCK.PORTAL ? v.count : 0), 0)
    + s.ents.drops.reduce((n, d) => n + (d.id === BLOCK.PORTAL ? d.count : 0), 0);
  input.holdMining = true; input.mineTx = input.placeTx = home.x; input.mineTy = input.placeTy = home.y - 1;
  input.pointerDown = true;
  frame(90);
  input.holdMining = false; input.pointerDown = false; input.mineTx = input.placeTx = null;
  frame(30);
  ok(empty(world, home.x, home.y) && P.listPortals(world).length === 1, 'digging one cell removes the whole portal');
  ok(count() === 1, `exactly one portal comes back (${count()})`);
});

await section('Window layout', () => {
  for (const [w, h] of [[640, 400], [866, 400], [1100, 400], [390, 600], [390, 844], [390, 920]]) {
    const l = L.portalLayout(w, h);
    const all = [l.close, l.hereRename, l.up, l.down, ...l.cards.flatMap(c => [c.go, c.rename])];
    const inside = [l.win, ...all, ...l.cards].every(r => r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h);
    ok(inside && all.every(r => r.w >= 34 && r.h >= 34) && l.cards.every(c => c.y + c.h <= l.up.y) && l.cards.length >= 4,
      `${w}x${h}: on screen, big buttons, ${l.cards.length} cards`);
  }
});

console.log(failed ? `\n${failed} failed` : '\nAll portal tests passed');
process.exit(failed ? 1 : 0);
