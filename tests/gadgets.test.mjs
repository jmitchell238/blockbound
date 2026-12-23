/** Grappling Hook, Cloud Boots and Glow Helmet. */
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

globalThis.window = globalThis;
globalThis.Path2D ||= class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || (() => {}) }); } };
const store = {};
globalThis.localStorage ||= {
  getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
};

const Wd = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const C = await load('js/core/constants.js');
const { BLOCK } = await load('js/content/blocks.js');
const { TOOLS } = await load('js/content/tools.js');
const { RECIPES } = await load('js/content/recipes.js');
const { rarityOf } = await load('js/content/rarity.js');
const { creativeGroup } = await load('js/content/catalog.js');
const { ACHIEVEMENTS } = await load('js/content/milestones.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const I = await load('js/inventory/inventory.js');
const Ops = await load('js/interact/bagOps.js');
const Auto = await load('js/interact/autoTool.js');
const Stations = await load('js/interact/stations.js');
const Wear = await load('js/interact/wear.js');
const G = await load('js/interact/grapple.js');
const P = await load('js/player/index.js');
const L = await load('js/content/loot.js');
const { heroGear } = await load('js/render/hero/gear.js');
const { hasItemArt } = await load('js/render/items.js');
const { makeRng } = await load('js/core/rng.js');

const GADGETS = ['grapple_hook', 'glow_helmet', 'cloud_boots'];
const DT = 1 / 60;
const piece = (id) => ({ id, count: 1, durability: TOOLS[id].durability });
const boots = () => [null, null, null, piece('cloud_boots')];
const still = (more) => ({ left: false, right: false, up: false, down: false, jump: false, stickX: 0, stickY: 0, ...more });

/** Flat stone ground with its top at y = 40, open sky above. */
function flat() {
  S.applyWorldSize(1024);
  const w = Wd.makeWorld(1);
  for (let x = 0; x < S.WORLD_W; x++) for (let y = 40; y < 60; y++) Wd.setTile(w, x, y, BLOCK.STONE);
  return w;
}
function hero(x, worn) {
  const p = P.makePlayer(0, 40);
  p.x = x + 0.5;
  p.y = 40 - 0.001;
  p.worn = worn || [null, null, null, null];
  return p;
}
function run(w, p, frames, input, each) {
  let puffs = 0;
  let hurt = 0;
  for (let i = 0; i < frames; i++) {
    const r = P.updatePlayer(p, w, typeof input === 'function' ? input(i) : input, DT, 1);
    if (r.puff) puffs++;
    if (r.hurt) hurt += r.hurt;
    if (each) each(i);
  }
  return { puffs, hurt };
}
const settle = (w, p) => run(w, p, 90, still());
const box = (w, p) => G.boxClear(w, p, p.x, p.y);

await section('The three things', () => {
  for (const id of GADGETS) {
    const r = RECIPES.find(x => x.id === id);
    ok(r && r.station === 'workbench' && creativeCatalog().includes(id) && hasItemArt(id) && !I.canStack(id)
      && Stations.recipeTabId(r) === 'tools' && ['rare', 'epic'].includes(rarityOf(id).id), id + ' has a recipe, art and a mark');
    ok(Ops.itemInfo(piece(id)).length > 8, id + ': ' + Ops.itemInfo(piece(id)));
  }
  ok(creativeGroup('cloud_boots') === 'wear' && creativeGroup('grapple_hook') === 'tools', 'catalogue groups');
  ok(Wear.slotFor('glow_helmet') === 0 && Wear.slotFor('cloud_boots') === 3 && Wear.slotFor('grapple_hook') === -1, 'worn slots');
  ok(Wear.shieldCount([piece('glow_helmet'), null, null, piece('cloud_boots')]) === 2, '1 shield each');
  ok(Wear.shieldCount([piece('glow_helmet'), piece('iron_chestplate'), piece('iron_leggings'), piece('iron_boots')]) === 1 + 3 + 2 + 2, 'no set bonus with a gadget');
  ok(Wear.shieldCount(['helmet', 'chestplate', 'leggings', 'boots'].map(x => piece('iron_' + x))) === 10, 'iron set still gets its bonus');
  const inv = I.makeInventory();
  inv.worn = [piece('glow_helmet'), null, null, piece('cloud_boots')];
  Wear.wearArmour(inv);
  ok(inv.worn[0].durability === 199 && inv.worn[3].durability === 199, 'they wear when he is hit');
  inv.hotbar = inv.hotbar.map(() => null);
  inv.hotbar[0] = piece('grapple_hook');
  inv.selected = 0;
  inv.tool = 'grapple_hook';
  for (let i = 0; i < 5; i++) I.wearSelectedTool(inv);
  ok(inv.hotbar[0] && inv.hotbar[0].durability === 1, 'the hook never wears');
  ok([BLOCK.STONE, BLOCK.WOOD, BLOCK.DIRT].every(b => !Auto.chooseTool(inv, b)), 'Auto tool ignores it');
  const g = heroGear(null, inv.worn);
  ok(g && g.lamp && g.wings && g.helmet && g.boots, 'they show on the hero');
  ok(!heroGear(null, [piece('iron_helmet'), null, null, null]).lamp, 'no lamp on a plain helmet');
  ok(['first_hook', 'double_jump'].every(id => ACHIEVEMENTS.some(a => a.id === id)), 'two achievements');
});

await section('Double jump', () => {
  const w = flat();
  const p = hero(100, boots());
  settle(w, p);
  const script = (presses) => (i) => still({ jump: presses.some(a => i >= a && i < a + 4) });
  let top = 40;
  let r = run(w, p, 120, script([0, 20, 34]), () => { top = Math.min(top, p.y); });
  ok(r.puffs === 1, 'one extra jump, not two');
  const twice = 40 - top;
  settle(w, p);
  top = 40;
  r = run(w, p, 120, script([0]), () => { top = Math.min(top, p.y); });
  ok(r.hurt === 0 && p.onGround, 'two jumps on flat ground do not hurt');
  ok(twice > (40 - top) + 1, `higher with two (${twice.toFixed(1)} vs ${(40 - top).toFixed(1)})`);
  r = run(w, p, 150, script([0, 20]));
  ok(r.puffs === 1 && p.onGround, 'back again after landing');
  settle(w, p);
  r = run(w, p, 90, still({ jump: true }));
  ok(r.puffs === 0, 'holding jump never double jumps');
  settle(w, p);
  r = run(w, p, 90, (i) => still({ jump: i < 4 || (i >= 20 && i < 24), jumpByHand: i < 4 }));
  ok(r.puffs === 0, 'tap-to-walk jumping does not spend it');
  const bare = hero(120);
  settle(w, bare);
  ok(run(w, bare, 90, script([0, 20])).puffs === 0, 'no boots, no second jump');
  for (const flag of ['inBoat', 'flying', 'ride']) {
    const q = hero(130, boots());
    q.y = 30;
    q[flag] = flag === 'ride' ? { x: q.x, y: q.y } : true;
    q.canFly = true;
    ok(run(w, q, 10, (i) => still({ jump: i === 3 })).puffs === 0, 'none while ' + flag);
  }
  for (let y = 20; y < 40; y++) Wd.setTile(w, 140, y, BLOCK.WATER);
  const wet = hero(140, boots());
  settle(w, wet);
  ok(run(w, wet, 40, (i) => still({ jump: i % 10 < 3 })).puffs === 0, 'none while swimming');
  for (let y = 34; y < 40; y++) Wd.setTile(w, 150, y, BLOCK.LADDER);
  const climber = hero(150, boots());
  climber.y = 37;
  ok(run(w, climber, 20, (i) => still({ up: true, jump: i === 5 })).puffs === 0, 'none while climbing');
});

await section('Falling', () => {
  const w = flat();
  const drop = (second) => {
    const p = hero(100, boots());
    p.y = 26;
    let pressed = false;
    const r = run(w, p, 150, () => {
      const jump = second && !pressed && p.y > 39.3 && !p.onGround;
      if (jump) pressed = true;
      return still({ jump });
    });
    return r.hurt;
  };
  ok(drop(false) > 0, 'a long fall hurts');
  ok(drop(true) === 0, 'the fall counts from the second jump');
});

await section('The hook', () => {
  const w = flat();
  // A cliff 6 tall from x = 105, its top at y = 34.
  for (let x = 105; x < 115; x++) for (let y = 34; y < 40; y++) Wd.setTile(w, x, y, BLOCK.STONE);
  const p = hero(102);
  settle(w, p);
  const pull = (q, plan, input) => {
    let clear = true;
    G.startGrapple(q, plan);
    const r = run(w, q, 60, input || still(), () => { clear = clear && box(w, q); });
    return { clear, hurt: r.hurt };
  };
  let plan = G.planGrapple(w, p, 105, 34);
  ok(plan.ok, 'can hook the cliff edge');
  let got = pull(p, plan);
  ok(got.clear && !p.grapple && p.onGround && Math.abs(p.y - 34) < 0.05 && Math.abs(p.x - 105.5) < 0.05, 'ends standing on top, never inside');

  const q = hero(103);
  plan = G.planGrapple(w, q, 105, 37);
  ok(plan.ok, 'can hook the wall face');
  pull(q, plan);
  ok(q.grapple && q.grapple.hung && q.x < 105 && box(w, q), 'hangs beside it');
  const y = q.y;
  run(w, q, 120, still());
  ok(q.y === y && q.grapple, 'stays hanging');
  got = run(w, q, 90, (i) => still({ down: i === 0 }));
  ok(!q.grapple && q.onGround && got.hurt === 0, 'down lets go, no harm');

  for (const [name, input] of [['jump', { jump: true }], ['left', { left: true }], ['the stick', { stickX: 1 }], ['stick down', { stickY: 1 }]]) {
    const a = hero(103);
    pull(a, G.planGrapple(w, a, 105, 37));
    run(w, a, 1, still(input));
    ok(!a.grapple && (name !== 'jump' || a.vy < 0), name + ' lets go');
  }
  const held = hero(103);
  pull(held, G.planGrapple(w, held, 105, 37), still({ right: true }));
  ok(held.grapple, 'a key held while throwing does not let go');

  // A high ledge: hang below, and fall damage counts from where he let go.
  for (let x = 200; x < 205; x++) for (let yy = 32; yy <= 34; yy++) Wd.setTile(w, x, yy, BLOCK.STONE);
  const u = hero(202);
  plan = G.planGrapple(w, u, 202, 34);
  ok(plan.ok, 'can hook a ceiling');
  pull(u, plan);
  ok(u.grapple && u.grapple.hung && u.y > 35 && box(w, u), 'hangs under it');
  got = run(w, u, 90, (i) => still({ down: i === 0 }));
  ok(u.onGround && got.hurt === 0, 'a short drop does not hurt');
  Wd.setTile(w, 105, 37, BLOCK.STONE);
  const m = hero(103);
  pull(m, G.planGrapple(w, m, 105, 37));
  Wd.setTile(w, 105, 37, BLOCK.AIR);
  run(w, m, 1, still());
  ok(!m.grapple, 'digging the hooked block lets go');
  Wd.setTile(w, 105, 37, BLOCK.STONE);

  const why = (q2, tx, ty) => G.planGrapple(w, q2, tx, ty).why;
  const r = hero(102);
  ok(why(r, 102, 36) === 'The hook needs a solid block', 'air');
  ok(why(r, 130, 40) === 'Too far for the hook', 'too far');
  ok(why({ ...r, ride: {} }, 105, 34) === 'Get off the donkey first', 'donkey');
  ok(why({ ...r, inBoat: true }, 105, 34) === 'Get out of the boat first', 'boat');
  for (let yy = 30; yy < 40; yy++) Wd.setTile(w, 104, yy, BLOCK.STONE);
  ok(why(r, 105, 37) === 'Something is in the way', 'a wall in the line');
  for (let yy = 30; yy < 40; yy++) Wd.setTile(w, 104, yy, BLOCK.LAVA);
  ok(why(r, 105, 37) === 'Magma is in the way', 'magma in the line');
  for (let yy = 30; yy < 40; yy++) Wd.setTile(w, 104, yy, yy === 39 ? BLOCK.DOOR : yy === 38 ? BLOCK.DOOR_TOP : BLOCK.STONE);
  ok(!G.planGrapple(w, r, 105, 39).ok, 'never through a closed door');
  for (let yy = 30; yy < 40; yy++) Wd.setTile(w, 104, yy, BLOCK.AIR);

  // Across the world seam.
  for (let yy = 34; yy < 40; yy++) Wd.setTile(w, 1, yy, BLOCK.STONE);
  const s = hero(S.WORLD_W - 3);
  plan = G.planGrapple(w, s, 1, 34);
  ok(plan.ok, 'can hook across the seam');
  got = pull(s, plan);
  ok(got.clear && Math.abs(s.x - 1.5) < 0.05 && Math.abs(s.y - 34) < 0.05, 'and ends on the far side');
  const t = G.hookTarget(w, (() => { const a = hero(101); a.facing = 1; return a; })());
  ok(t && t.ty < 39, 'the big button finds a block in front and above');
  const away = hero(101);
  away.facing = -1;
  ok(!G.hookTarget(w, away), 'and nothing behind him');
});

await section('Long random use on made worlds', () => {
  let throws = 0;
  const bad = [];
  for (const seed of [1, 123, 777, 9001]) {
    S.applyWorldSize(1024);
    const w = Wd.generateWorld(seed);
    const rng = makeRng(seed * 7 + 3);
    const p = P.makePlayer(512, w.surface[512]);
    p.godMode = true;
    p.worn = boots();
    for (let n = 0; n < 2500; n++) {
      if (n % 100 === 0 || (!p.grapple && rng() < 0.05)) {
        const x = Math.floor(rng() * S.WORLD_W);
        const ys = [];
        for (let y = 5; y < C.MAGMA_Y - 2; y++) {
          if (G.boxClear(w, p, x + 0.5, y - 0.001) && Wd.isSolid(w, x, y)) ys.push(y);
        }
        if (ys.length) Object.assign(p, { x: x + 0.5, y: ys[Math.floor(rng() * ys.length)] - 0.001, vx: 0, vy: 0, grapple: null });
      }
      const tx = Math.floor(p.x + rng() * 18 - 9);
      const ty = Math.floor(p.y + rng() * 14 - 10);
      const plan = G.planGrapple(w, p, tx, ty);
      if (!plan.ok) continue;
      throws++;
      G.startGrapple(p, plan);
      // The longest way round a corner is about 19 tiles, a bit over a second.
      for (let i = 0; i < 90; i++) {
        P.updatePlayer(p, w, still(), DT, 1);
        if (!G.boxClear(w, p, p.x, p.y) && bad.length < 5) bad.push([seed, n, p.x, p.y]);
      }
      // Never stuck: he has arrived or is hanging, and letting go moves him on.
      if (p.grapple && !p.grapple.hung) bad.push([seed, n, 'still pulling']);
      if (rng() < 0.6) {
        run(w, p, 40, (i) => still({ down: i === 0 }));
        if (p.grapple) bad.push([seed, n, 'would not let go']);
      }
    }
  }
  ok(throws > 400, throws + ' throws');
  ok(!bad.length, 'never inside a block, never stuck ' + JSON.stringify(bad.slice(0, 3)));
});

await section('Saving', async () => {
  const Sv = await load('js/save/save.js');
  const w = flat();
  const p = hero(100, boots());
  p.grapple = { path: [], hx: 1, hy: 1, tx: 1, ty: 1 };
  p.airJumped = true;
  const inv = I.makeInventory();
  inv.worn = [piece('glow_helmet'), null, null, piece('cloud_boots')];
  inv.worn[0].durability = 150;
  inv.hotbar[0] = piece('grapple_hook');
  const data = JSON.parse(JSON.stringify(Sv.persistSession(w, p, inv, 0.3, {}, null, 'normal') || {}));
  const text = JSON.stringify(data) + Object.values(store).join('');
  ok(!/"grapple":|airJumped|jumpWas/.test(text), 'the rope and jump are not saved');
  const back = I.deserializeInv(JSON.parse(JSON.stringify(I.serializeInv(inv))));
  ok(back.worn[0].id === 'glow_helmet' && back.worn[0].durability === 150 && back.worn[3].id === 'cloud_boots'
    && back.hotbar[0].id === 'grapple_hook', 'gadgets load as they were saved');
  const old = I.makeInventory();
  old.worn = [piece('iron_helmet'), null, null, null];
  const again = I.deserializeInv(JSON.parse(JSON.stringify(I.serializeInv(old))));
  ok(JSON.stringify(I.serializeInv(again)) === JSON.stringify(I.serializeInv(old)), 'an old bag is unchanged');
});

await section('Treasure: a gadget only ever fills an empty slot', () => {
  let found = 0;
  let chests = 0;
  let most = 0;
  for (const [width, seed] of [[4096, 777], [4096, 424242], [8192, 5], [16384, 99]]) {
    S.applyWorldSize(width);
    const w = Wd.generateWorld(seed);
    for (const slots of Object.values(w.meta.chests)) {
      chests++;
      const n = slots.filter(sl => sl && GADGETS.includes(sl.id)).length;
      found += n;
      most = Math.max(most, n);
    }
  }
  ok(found > 3 && found < chests * 0.12, `rare: ${found} in ${chests} chests`);
  ok(most === 1, 'never two in one chest');
  let added = 0;
  let spoiled = 0;
  for (let i = 0; i < 600; i++) {
    const before = L.rollLoot(makeRng(i), 60);
    const after = before.slice();
    L.addRare(makeRng(i + 1000), after, 60);
    const changed = after.map((_, n) => n).filter(n => after[n] !== before[n]);
    added += changed.length;
    if (changed.length > 1 || changed.some(n => before[n] || !GADGETS.includes(after[n].id))) spoiled++;
  }
  ok(added > 20 && !spoiled, `${added} added to 600 chests, nothing else in them touched`);
  const slots = Array(16).fill(null);
  for (let i = 0; i < 200; i++) L.addRare(makeRng(i), slots, 10);
  ok(slots.every(x => !x), 'none near the surface');
});

console.log(failed ? `\n${failed} failed` : '\nAll gadget tests passed');
process.exit(failed ? 1 : 0);
