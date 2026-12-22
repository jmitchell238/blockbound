/** Armour and clothes: putting on, protecting, wearing out, saving. Items are counted before and after. */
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
globalThis.performance = globalThis.performance || { now: () => Date.now() };
const store = {};
globalThis.localStorage ||= {
  getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; },
};

const { TOOLS, ARMOUR_PIECES } = await load('js/content/tools.js');
const { BLOCK } = await load('js/content/blocks.js');
const { RECIPES } = await load('js/content/recipes.js');
const I = await load('js/inventory/inventory.js');
const Ops = await load('js/interact/bagOps.js');
const W = await load('js/interact/wear.js');
const L = await load('js/interact/look.js');
const { heroGear } = await load('js/render/hero/gear.js');
const { recipeUnlocked } = await load('js/interact/unlocks.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { bagLayout, lookLayout } = await load('js/render/menuLayout.js');

const piece = (id, durability) => ({ id, count: 1, durability: durability ?? TOOLS[id].durability });
const set = (metal) => ARMOUR_PIECES.map(p => piece(metal + '_' + p));

await section('Pieces, recipes and the catalogue', () => {
  const cost = { helmet: 4, chestplate: 6, leggings: 5, boots: 3 };
  for (const m of ['copper', 'iron', 'gold']) {
    for (const p of ARMOUR_PIECES) {
      const r = RECIPES.find(x => x.id === m + '_' + p);
      ok(r && r.station === 'workbench' && r.in[0][0] === m + '_ingot' && r.in[0][1] === cost[p]
        && recipeUnlocked(r, { [m + '_ingot']: 1 }) && !I.canStack(r.id) && creativeCatalog().includes(r.id), r.id);
    }
  }
  const v = I.makeInventory();
  I.addItem(v, 'iron_ingot', 4);
  ok(I.craft(v, RECIPES.find(x => x.id === 'iron_helmet')) && v.hotbar[0].durability === 200, 'a crafted helmet starts new');
  ok(Ops.itemInfo(piece('iron_chestplate', 160)) === 'Protects: 3 shields. 80% left', 'its line says what it does');
});

await section('Damage', () => {
  ok(W.shieldCount([null, null, null, null]) === 0 && W.cutDamage(null, 14) === 14, 'nothing worn, nothing cut');
  ok(['copper', 'iron', 'gold'].map(m => W.shieldCount(set(m))).join() === '6,10,12', 'full sets with their bonus');
  ok(W.shieldCount([...set('gold').slice(0, 3), piece('iron_boots')]) === 11, 'a mixed set has no bonus');
  ok(Math.abs(W.cutDamage(set('iron'), 10) - 6) < 1e-9, 'ten shields cut 40%');
  ok(W.cutDamage(set('gold'), 100) > 50, 'never more than half');
});

await section('Wearing out', () => {
  const v = I.makeInventory();
  v.worn[0] = piece('copper_helmet', 13);
  v.worn[3] = piece('iron_boots', 1);
  ok(W.wearArmour(v) === 'Your Iron Boots broke!' && !v.worn[3] && v.worn[0].durability === 12, 'each piece loses one, a spent one breaks');
  v.worn[0].durability = Math.floor(80 * 0.15) + 1;
  ok(/nearly worn out/.test(W.wearArmour(v)) && W.wearArmour(v) === null, 'one warning at 15% left');
  const held = I.makeInventory();
  held.hotbar[0] = piece('iron_helmet');
  ok(I.wearSelectedTool(held) === null && held.hotbar[0].durability === 200, 'a helmet held in the hand does not wear by digging');
});

const tally = (inv) => {
  const t = {};
  for (const a of [inv.hotbar, inv.bag, inv.worn]) for (const s of a) if (s) t[s.id] = (t[s.id] || 0) + s.count;
  return JSON.stringify(Object.keys(t).sort().map(k => [k, t[k]]));
};

await section('Saving', () => {
  const old = { hotbar: [piece('wood_pick', 7), ...Array(7).fill(null)], bag: Array(24).fill(null), selected: 0, tool: 'hand' };
  const loaded = I.deserializeInv(JSON.parse(JSON.stringify(old)));
  ok(JSON.stringify(I.serializeInv(loaded)) === JSON.stringify(old) && loaded.worn.every(x => x === null), 'an old save loads and writes back the same');
  loaded.worn[1] = { ...piece('gold_chestplate', 30), fav: true };
  const back = I.deserializeInv(JSON.parse(JSON.stringify(I.serializeInv(loaded))));
  ok(back.worn[1].durability === 30 && back.worn[1].fav, 'worn pieces keep their wear and star');
  ok(L.cleanLook(undefined) === null && L.cleanLook({ hair: 0, hat: 99 }) === null, 'no choices, no record');
  ok(JSON.stringify(L.setLook(L.setLook(null, 'shirt', 2), 'shirt', 0)) === 'null', 'back to today leaves nothing saved');
});

await section('The default look is left alone', () => {
  ok(heroGear(null, [null, null, null, null]) === null && heroGear(undefined, undefined) === null, 'nothing chosen, nothing worn: no gear at all');
  ok(heroGear({ hideArmour: true }, set('iron')) === null, 'armour hidden over plain clothes is the plain hero');
  ok(heroGear(null, set('iron')).helmet && heroGear({ hat: 1 }, []).hat === 'cap', 'armour and hats show');
  ok(Object.values(L.SWATCHES).every(a => a.length === 8), 'eight of each colour');
  ok(L.SWATCHES.hair[0] === '#80462a' && L.SWATCHES.shirt[0] === '#ea6340' && L.SWATCHES.trousers[0] === '#4373b8' && L.SWATCHES.boots[0] === '#8a5530', "today's colours first");
});

await section('Layout fits, targets are big', () => {
  const inside = (r, b) => r.x >= b.x && r.y >= b.y && r.x + r.w <= b.x + b.w + 0.5 && r.y + r.h <= b.y + b.h + 0.5;
  const apart = (list) => list.every((a, i) => list.every((b, j) => i >= j
    || a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h));
  for (const [w, h] of [[640, 400], [844, 400], [1100, 400], [390, 600], [390, 844]]) {
    const B = bagLayout(w, h);
    const list = [...B.wornSlots, B.hero, B.look, B.info, ...B.bagSlots];
    ok(list.every(r => inside(r, B.body)) && apart(list) && B.wornSlots.every(r => r.w >= 38) && B.look.h >= 34, `backpack ${w}x${h}`);
    const K = lookLayout(w, h);
    const all = [...K.rows.flatMap(r => r.swatches), ...K.hats, K.hero, K.armour, K.done];
    ok(all.every(r => inside(r, K.body)) && apart(all) && K.rows.every(r => r.swatches.every(s => s.w >= 38)), `look page ${w}x${h}`);
  }
});

const GC = await load('js/session/GameController.js');
const R = await load('js/render/index.js');
const Save = await load('js/save/save.js');
const { makeInput } = await load('js/input/input.js');
const ctx = new Proxy({ font: '12px a' }, {
  get: (t, k) => k in t ? t[k] : k === 'measureText' ? (x) => ({ width: String(x).length * 6 })
    : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {},
});
const input = makeInput();
const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input });
const { ui, player, ents } = s;
const v = s.inv;
const openBag = () => { ui.bagOpen = true; ui.chestOpen = null; ui.invPick = ui.invDrag = ui.invClickLast = null; R.drawBagPanel(ctx, v, ui); };
const at = (from, i) => ui.bagHit.find(h => h.kind === 'slot' && h.from === from && h.i === i);
const press = (h, opts) => { GC.gameUiPointer(h.x + 5, h.y + 5, 'down', opts); };
const tap = (h, opts) => { press(h, opts); GC.gameUiPointer(h.x + 5, h.y + 5, 'up', opts); R.drawBagPanel(ctx, v, ui); };
const drag = (a, b) => {
  press(a);
  GC.gameUiPointer(b.x + 5, b.y + 5, 'move');
  GC.gameUiPointer(b.x + 5, b.y + 5, 'up');
  R.drawBagPanel(ctx, v, ui);
};
const clear = () => { v.hotbar.fill(null); v.bag.fill(null); v.worn.fill(null); };

await section('Putting on and taking off', () => {
  clear();
  v.bag[0] = piece('iron_helmet');
  v.bag[1] = piece('copper_helmet');
  v.bag[2] = { id: BLOCK.DIRT, count: 5 };
  openBag(); tap(at('bag', 0)); tap(at('worn', 0));
  ok(v.worn[0] && v.worn[0].id === 'iron_helmet' && !v.bag[0], 'tap, tap puts it on');
  openBag(); tap(at('bag', 2)); tap(at('worn', 1));
  ok(!v.worn[1] && /chestplate/.test(ui.toast), 'dirt is refused with words');
  openBag(); drag(at('worn', 0), at('bag', 2));
  ok(v.worn[0] && v.bag[2].id === BLOCK.DIRT, 'and cannot get in by a swap');
  openBag(); tap(at('bag', 1), { shift: true });
  ok(v.worn[0].id === 'copper_helmet' && v.bag[1].id === 'iron_helmet', 'shift-click swaps');
  openBag(); tap(at('bag', 1)); tap(at('bag', 1));
  ok(v.worn[0].id === 'iron_helmet' && v.bag[1].id === 'copper_helmet', 'so does a double-tap');
  openBag(); tap(at('worn', 0), { shift: true });
  ok(!v.worn[0] && v.bag[0].id === 'iron_helmet', 'shift-click takes it off');
  ui.bagOpen = false;
  player.x += 30;               // away from the home portal, which USE would open
  v.hotbar[0] = piece('gold_boots');
  v.selected = 0;
  GC.handleUse(s);
  ok(v.worn[3] && v.worn[3].id === 'gold_boots' && !v.hotbar[0], 'USE with a piece in hand wears it');
});

await section('Hits, death and the look', () => {
  clear();
  v.worn.splice(0, 4, ...set('iron'));
  const chest = Array(16).fill(null);
  Ops.putAway(v, [chest]);
  ok(v.worn.every(Boolean), 'put away leaves worn pieces');
  player.hp = 0;
  GC.gameUpdate(1 / 60);
  ok(player.hp > 0 && v.worn.every(Boolean), 'collapsing keeps them');
  openBag();
  tap(ui.bagHit.find(h => h.kind === 'look'));
  tap(ui.bagHit.find(h => h.kind === 'swatch' && h.key === 'shirt' && h.v === 2));
  tap(ui.bagHit.find(h => h.kind === 'swatch' && h.key === 'hat' && h.v === 4));
  ok(player.look.shirt === 2 && player.look.hat === 4, 'choices are kept on him');
  tap(ui.bagHit.find(h => h.kind === 'lookDone'));
  ok(!ui.lookOpen && ui.bagHit.some(h => h.kind === 'slot'), 'Done goes back to the backpack');
  Save.persistSession(s.world, player, v, s.timeOfDay, s.stats, ents, 'normal');
});

await section('Random handling never loses or makes anything', () => {
  let seed = 11;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
  const ids = [BLOCK.DIRT, 'apple', 'wood_pick', 'iron_helmet', 'gold_helmet', 'iron_chestplate', 'copper_leggings', 'iron_boots'];
  let bad = '';
  for (let round = 0; round < 40 && !bad; round++) {
    clear();
    for (const [arr, n] of [[v.hotbar, 8], [v.bag, 24]]) {
      for (let i = 0; i < n; i++) {
        if (rnd(100) >= 55) continue;
        const id = ids[rnd(ids.length)];
        arr[i] = TOOLS[id] ? piece(id, 1 + rnd(60)) : { id, count: 1 + rnd(99) };
      }
    }
    openBag();
    let sum = tally(v);
    for (let step = 0; step < 120 && !bad; step++) {
      const slots = ui.bagHit.filter(h => h.kind === 'slot');
      const worn = slots.filter(h => h.from === 'worn');
      const any = () => (rnd(3) ? slots[rnd(slots.length)] : worn[rnd(4)]);
      const r = rnd(12);
      if (r < 3) tap(any());
      else if (r < 4) tap(any(), { shift: true });
      else if (r < 5) tap(any(), { right: true });
      else if (r < 7) drag(any(), any());
      else if (r < 8) { const h = any(); tap(h); tap(h); }
      else if (r < 9) { const h = any(); ui.hoverSlot = { from: h.from, i: h.i }; input.hotbarTap = rnd(8); GC.gameUpdate(1 / 60); R.drawBagPanel(ctx, v, ui); }
      else if (r < 10) {
        const b = ui.bagHit.filter(h => ['put', 'sort', 'stow', 'half'].includes(h.kind));
        tap(b[rnd(b.length)]);
      } else if (r < 11) {
        const again = I.deserializeInv(JSON.parse(JSON.stringify(I.serializeInv(v))));
        if (tally(again) !== sum) bad = 'save and load changed it';
      } else {
        const before = v.worn.filter(Boolean).length;
        const said = W.wearArmour(v);
        if (v.worn.filter(Boolean).length < before && !/broke/.test(said)) bad = 'a piece left without breaking';
        sum = tally(v);
        if (step % 2) { player.hp = 0; GC.gameUpdate(1 / 60); }
      }
      if (!bad && tally(v) !== sum) bad = 'count changed';
      if (!bad && v.worn.some((x, i) => x && W.slotFor(x.id) !== i)) bad = 'wrong thing worn';
      if (bad) bad += ` at round ${round} step ${step} (action ${r})`;
    }
  }
  ok(!bad, bad || '4800 random actions, every item still there');
});

console.log(failed ? `\n${failed} failed` : '\nAll wear tests passed');
process.exit(failed ? 1 : 0);
