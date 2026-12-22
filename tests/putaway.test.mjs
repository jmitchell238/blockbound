/** Put away, favourite stars, splitting stacks and Auto tool. Items are counted before and after. */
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

const { BLOCK, BLOCK_META } = await load('js/content/blocks.js');
const { isTool, TOOLS, TOOL_BLOCKS } = await load('js/content/tools.js');
const I = await load('js/inventory/inventory.js');
const Ops = await load('js/interact/bagOps.js');
const A = await load('js/interact/autoTool.js');
const slot = (id, count = 1, extra) => ({ id, count, ...extra });
const box = (...items) => Object.assign(Array(16).fill(null), items);
const inv = (hot = [], bag = []) => {
  const v = I.makeInventory();
  hot.forEach((s, i) => { v.hotbar[i] = s; });
  bag.forEach((s, i) => { v.bag[i] = s; });
  return v;
};
function tally(...arrays) {
  const t = {};
  for (const a of arrays) for (const s of a) if (s) t[s.id] = (t[s.id] || 0) + s.count;
  return JSON.stringify(Object.keys(t).sort().map(k => [k, t[k]]));
}

await section('The star is saved with the slot', () => {
  const old = { hotbar: [slot('wood_pick', 1, { durability: 7 }), slot(BLOCK.DIRT, 4)], bag: [], selected: 1, tool: 'hand' };
  const loaded = I.deserializeInv(JSON.parse(JSON.stringify(old)));
  const again = JSON.stringify(I.serializeInv(loaded));
  ok(!again.includes('fav') && loaded.hotbar[1].count === 4 && loaded.hotbar[0].durability === 7, 'an old save loads unchanged, with no star written');
  loaded.hotbar[1].fav = true;
  const back = I.deserializeInv(JSON.parse(JSON.stringify(I.serializeInv(loaded))));
  ok(back.hotbar[1].fav === true && !back.hotbar[0].fav, 'a star survives save and load');
  const merged = inv([slot(BLOCK.DIRT, 5, { fav: true }), slot(BLOCK.DIRT, 5)]);
  I.moveOrSwap(merged.hotbar, 0, merged.hotbar, 1);
  ok(merged.hotbar[1].count === 10 && merged.hotbar[1].fav, 'merging a starred stack keeps the star');
  const moved = inv([slot(BLOCK.DIRT, 5, { fav: true })], [slot(BLOCK.DIRT, 5)]);
  I.stowToBag(moved, 0);
  ok(moved.bag[0].fav && moved.bag[0].count === 10, 'and so does a double-click across');
});

await section('Sort and Put away leave starred things alone', () => {
  const star = slot(BLOCK.STONE, 3, { fav: true });
  const v = inv([], [slot(BLOCK.STONE, 8), null, star, slot(BLOCK.DIRT, 2), slot(BLOCK.STONE, 4)]);
  const before = tally(v.bag);
  Ops.sortSlots(v.bag);
  ok(v.bag[2] === star && star.count === 3 && tally(v.bag) === before, 'sorting goes round the starred slot');
  ok(v.bag[0] && v.bag[1] && v.bag[1].count === 12 && !v.bag[3], 'the rest is merged and packed');

  const full = inv(Array(8).fill(0).map(() => slot(BLOCK.DIRT, 99, { fav: true })), Array(24).fill(0).map((_, i) => slot('wood_pick', 1, { durability: i + 1 })));
  const was = JSON.stringify(full);
  Ops.sortSlots(full.hotbar);
  Ops.sortSlots(full.bag);
  ok(tally(full.hotbar, full.bag) === tally(...[JSON.parse(was).hotbar, JSON.parse(was).bag]), 'a full bag sorts without losing anything');

  const p = inv([slot(BLOCK.DIRT, 10), slot(BLOCK.STONE, 5, { fav: true }), slot('wood_pick', 1)],
    [slot('apple', 3), slot(BLOCK.DIRT, 99), slot(BLOCK.SAND, 2)]);
  const holds = box(slot(BLOCK.DIRT, 98), slot(BLOCK.STONE, 1), slot('wood_pick', 1));
  const other = box(slot('apple', 1));
  const empty = box();
  const sum = tally(p.hotbar, p.bag, holds, other, empty);
  const r = Ops.putAway(p, [holds, other, empty]);
  ok(tally(p.hotbar, p.bag, holds, other, empty) === sum, 'Put away keeps every item');
  ok(r.moved === 112 && r.left === 0 && !p.hotbar[0] && !p.bag[0] && !p.bag[1], `it moves what the chests already hold (${r.moved})`);
  ok(p.hotbar[1].count === 5 && p.hotbar[2].id === 'wood_pick' && p.bag[2].id === BLOCK.SAND && empty.every(s => !s),
    'stars, tools, new kinds and empty chests are left');

  const q = inv([slot(BLOCK.DIRT, 50)]);
  const tight = Object.assign(box(), Array(16).fill(0).map(() => slot(BLOCK.STONE, 99)));
  tight[0] = slot(BLOCK.DIRT, 90);
  const s2 = tally(q.hotbar, q.bag, tight);
  const r2 = Ops.putAway(q, [tight]);
  ok(r2.moved === 9 && r2.left === 41 && tally(q.hotbar, q.bag, tight) === s2, 'a full chest takes what it can and says what is left');
});

await section('Splitting', () => {
  const v = inv([slot(BLOCK.DIRT, 9), slot(BLOCK.STONE, 1), slot(BLOCK.DIRT, 98)]);
  const sum = tally(v.hotbar, v.bag);
  ok(Ops.moveSome(v.hotbar, 0, v.bag, 0, 5) === 5 && v.hotbar[0].count === 4 && v.bag[0].count === 5, 'half into an empty slot');
  ok(Ops.moveSome(v.hotbar, 0, v.hotbar, 1, 2) === 0, 'never onto a different thing');
  ok(Ops.moveSome(v.hotbar, 0, v.hotbar, 2, 4) === 1 && v.hotbar[2].count === 99 && v.hotbar[0].count === 3, 'a stack stops at 99');
  ok(Ops.moveSome(v.hotbar, 0, v.hotbar, 0, 2) === 0, 'onto itself does nothing');
  ok(tally(v.hotbar, v.bag) === sum, 'nothing made or lost');
});

await section('Auto tool', () => {
  const v = inv([slot(BLOCK.DIRT, 5), slot('wood_pick', 1, { durability: 80 })],
    [slot('stone_pick', 1, { durability: 1 }), slot('wood_axe', 1, { durability: 9 }), slot('iron_sword', 1)]);
  ok(A.chooseTool(v, BLOCK.STONE).slot.id === 'stone_pick', 'the best pickaxe for stone, even from the bag');
  ok(A.chooseTool(v, BLOCK.WOOD).slot.id === 'wood_axe', 'an axe for wood');
  ok(A.chooseTool(v, BLOCK.DIRT) === null && A.chooseTool(v, BLOCK.TORCH) === null, 'no shovel, or nothing worth it: no tool');
  const used = A.chooseTool(v, BLOCK.STONE);
  ok(A.wearTool(v, used) === 'broke' && !v.bag[0] && v.hotbar[1].durability === 80 && v.selected === 0, 'only the used tool wears, and the choice stays');
  v.bag[5] = slot('wood_pick', 1, { durability: 3 });
  v.hotbar[1].durability = 1;
  ok(A.wearTool(v, A.chooseTool(v, BLOCK.STONE)) === 'replaced' && v.hotbar[1].durability === 3 && !v.bag[5], 'a spare takes its place');
});

const GC = await load('js/session/GameController.js');
const R = await load('js/render/index.js');
const Save = await load('js/save/save.js');
const Wld = await load('js/world/index.js');
const { makeInput } = await load('js/input/input.js');
const ctx = new Proxy({ font: '12px a' }, {
  get: (t, k) => k in t ? t[k] : k === 'measureText' ? (x) => ({ width: String(x).length * 6 })
    : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {},
});
const input = makeInput();
const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input });
const { ui, world, player, ents } = s;
const v = s.inv;
const bx = Math.floor(player.x);
const by = Math.floor(player.y);
const makeChest = (dx, items) => {
  Wld.setTile(world, bx + dx, by - 1, BLOCK.CHEST);
  return (world.meta.chests[(bx + dx) + ',' + (by - 1)] = box(...items));
};
const chestA = makeChest(2, []);
const chestB = makeChest(-2, []);
const reset = (hot = [], bag = [], a = [], b = []) => {
  v.hotbar.fill(null); v.bag.fill(null); chestA.fill(null); chestB.fill(null);
  hot.forEach((x, i) => { v.hotbar[i] = x; });
  bag.forEach((x, i) => { v.bag[i] = x; });
  a.forEach((x, i) => { chestA[i] = x; });
  b.forEach((x, i) => { chestB[i] = x; });
  ui.invPick = ui.invDrag = ui.hoverSlot = ui.invClickLast = null;
  ents.drops.length = 0;
};
const drops = () => ents.drops.map(d => ({ id: d.id, count: d.count }));
const total = () => tally(v.hotbar, v.bag, chestA, chestB, drops());
const draw = () => {
  if (ui.bagOpen) R.drawBagPanel(ctx, v, ui);
  else if (ui.chestOpen) R.drawChestPanel(ctx, v, ui);
};
const hits = () => ui.bagOpen ? ui.bagHit : ui.chestHit;
const find = (kind, f) => hits().find(h => h.kind === kind && (!f || f(h)));
const at = (from, i) => find('slot', h => h.from === from && h.i === i);
const press = (h, opts) => GC.gameUiPointer(h.x + h.w / 2, h.y + h.h / 2, 'down', opts);
const release = (h) => GC.gameUiPointer(h.x + h.w / 2, h.y + h.h / 2, 'up');
const tap = (h, opts) => {
  if (!h) throw new Error('no such target');
  press(h, opts);
  release(h);
  draw();
};
const openBag = () => { ui.chestOpen = null; ui.bagOpen = true; ui.craftOpen = false; draw(); };
const openChest = () => { ui.bagOpen = false; ui.chestOpen = { x: bx + 2, y: by - 1, slots: chestA }; draw(); };

await section('In the backpack window', () => {
  reset([slot(BLOCK.DIRT, 9), slot(BLOCK.STONE, 4)], [slot('apple', 2)], [slot(BLOCK.DIRT, 1)], [slot('apple', 1), slot(BLOCK.STONE, 1)]);
  openBag();
  let sum = total();
  tap(at('hotbar', 1), { alt: true });
  ok(v.hotbar[1].fav && !ui.invPick && total() === sum, 'Alt-click stars a slot');
  tap(find('put'));
  ok(total() === sum && !v.hotbar[0] && !v.bag[0] && v.hotbar[1].count === 4, 'Put away fills both chests and keeps the starred stack');
  ok(ui.toast === 'Put away 11 items', `it says how many went (${ui.toast})`);
  tap(find('put'));
  ok(ui.toast === 'No chest close by has these', `and when there is nothing (${ui.toast})`);
  tap(find('stow'));
  ok(v.hotbar[1] && v.hotbar[1].fav, 'Empty hotbar leaves a starred slot');
  v.selected = 1;
  input.dropStack = true;
  ui.bagOpen = false;
  GC.gameUpdate(1 / 60);
  ok(v.hotbar[1] && v.hotbar[1].count === 4 && !ents.drops.length, 'Q does not drop it');
  openBag();
  tap(at('hotbar', 1), { alt: true });
  ok(!v.hotbar[1].fav, 'Alt-click again takes the star off');

  reset([slot(BLOCK.DIRT, 9)]);
  openBag();
  sum = total();
  press(at('hotbar', 0), { touch: true });
  ui.invDrag.t0 -= 600;
  GC.gameUpdate(1 / 60);
  release(at('hotbar', 0));
  draw();
  ok(v.hotbar[0].fav && !ui.invPick && total() === sum, 'a long press stars on touch, and the release does nothing more');
  press(at('hotbar', 0), { touch: false });
  ui.invDrag.t0 -= 600;
  GC.gameUpdate(1 / 60);
  release(at('hotbar', 0));
  ok(v.hotbar[0].fav, 'holding a mouse button does not');

  reset([slot(BLOCK.DIRT, 9)]);
  openBag();
  sum = total();
  tap(at('hotbar', 0), { right: true });
  ok(ui.invPick.n === 5 && v.hotbar[0].count === 9, 'right-click holds half, still in its slot');
  tap(at('bag', 0), { right: true });
  tap(at('bag', 0), { right: true });
  ok(v.bag[0].count === 2 && v.hotbar[0].count === 7 && ui.invPick.n === 3 && total() === sum, 'right-click places one at a time');
  tap(at('bag', 1));
  ok(v.bag[1].count === 3 && v.hotbar[0].count === 4 && !ui.invPick && total() === sum, 'a click places the rest of the half');

  ui.invClickLast = null; // a second, slower click
  tap(at('bag', 1));
  tap(find('half'));
  ok(ui.invPick.n === 2, 'the Half button halves what is held');
  tap(at('bag', 2));
  ok(v.bag[2].count === 2 && v.bag[1].count === 1 && total() === sum, 'and a tap places it');
  tap(at('hotbar', 0));
  tap(find('half'));
  const a = at('hotbar', 0);
  const b = at('bag', 9);
  press(a);
  GC.gameUiPointer(b.x + 5, b.y + 5, 'move');
  GC.gameUiPointer(b.x + 5, b.y + 5, 'up');
  ok(v.bag[9].count === 2 && v.hotbar[0].count === 2 && total() === sum, 'dragging a held half moves only the half');

  openChest();
  ui.invPick = ui.invClickLast = null;
  tap(at('hotbar', 0));
  tap(find('half'));
  tap(at('chest', 3));
  ok(chestA[3].count === 1 && total() === sum, 'Half works in the chest window too');
  v.hotbar[0].fav = true;
  chestA[0] = slot(BLOCK.DIRT, 1);
  tap(find('match'));
  ok(v.hotbar[0] && v.hotbar[0].fav, 'the chest\'s Put in button skips starred stacks');
  ui.chestOpen = null;
});

await section('Random handling never loses or makes anything', () => {
  let seed = 7;
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
  const kinds = [BLOCK.DIRT, BLOCK.STONE, 'apple', 'stick', 'wood_pick', 'boat'];
  const some = (n, chance) => Array.from({ length: n }, () => {
    if (rnd(100) >= chance) return null;
    const id = kinds[rnd(kinds.length)];
    return slot(id, isTool(id) ? 1 : 1 + rnd(99), isTool(id) ? { durability: 1 + rnd(80) } : {});
  });
  const starred = () => [...v.hotbar, ...v.bag].filter(x => x && x.fav).length;
  let bad = '';
  for (let round = 0; round < 40 && !bad; round++) {
    const chance = round % 3 === 0 ? 100 : 55;
    reset(some(8, chance), some(24, chance), some(16, chance), some(16, chance));
    const sum = total();
    if (rnd(2)) openBag(); else openChest();
    const log = [];
    for (let step = 0; step < 120 && !bad; step++) {
      const r = rnd(20);
      const slots = hits().filter(h => h.kind === 'slot');
      const one = slots[rnd(slots.length)];
      const two = slots[rnd(slots.length)];
      let what = r;
      if (r < 6) { what = 'tap'; tap(one, { shift: rnd(8) === 0 }); }
      else if (r < 9) { what = 'right'; tap(one, { right: true }); }
      else if (r < 10) { what = 'alt'; tap(one, { alt: true }); }
      else if (r < 12) { what = 'drag'; press(one, { touch: rnd(2) === 0 }); GC.gameUiPointer(two.x + 5, two.y + 5, 'move'); GC.gameUiPointer(two.x + 5, two.y + 5, 'up'); }
      else if (r < 14) {
        const buttons = hits().filter(h => ['put', 'sort', 'stow', 'half', 'match', 'takeall'].includes(h.kind));
        const btn = buttons[rnd(buttons.length)];
        if (btn) {
          what = btn.kind;
          const before = starred();
          tap(btn);
          if (['put', 'sort', 'stow', 'match'].includes(what) && starred() !== before) bad = 'a star moved out of the pockets';
        }
      } else if (r < 15) { what = 'number'; ui.hoverSlot = { from: one.from, i: one.i }; input.hotbarTap = rnd(8); GC.gameUpdate(1 / 60); }
      else if (r < 16) {
        what = 'drop';
        const open = [ui.bagOpen, ui.chestOpen];
        ui.bagOpen = false; ui.chestOpen = null;
        v.selected = rnd(8);
        input.dropOne = rnd(2) === 0; input.dropStack = !input.dropOne;
        for (const d of ents.drops) d.wait = 1e9;
        GC.gameUpdate(1 / 60);
        [ui.bagOpen, ui.chestOpen] = open;
        for (const d of ents.drops) d.wait = 1e9;
      } else if (r < 17) { what = 'swap window'; if (ui.bagOpen) openChest(); else openBag(); }
      else if (r < 18) { what = 'hold'; press(one, { touch: true }); if (ui.invDrag) ui.invDrag.t0 -= 600; GC.gameUpdate(1 / 60); release(one); }
      else { what = 'two quick taps'; tap(one); tap(one); }
      draw();
      log.push(what);
      const all = [...v.hotbar, ...v.bag, ...chestA, ...chestB];
      if (total() !== sum) bad = 'count changed';
      else if (all.some(x => x && (!(x.count > 0) || x.count > 99 || (isTool(x.id) && x.count !== 1)))) bad = 'broken slot';
      else if (new Set(all.filter(Boolean)).size !== all.filter(Boolean).length) bad = 'one stack in two slots';
      if (bad) bad += ` in round ${round} after ${log.slice(-6).join(', ')}`;
    }
  }
  ok(!bad, bad || '4800 random actions, every item still there');
  ui.bagOpen = false; ui.chestOpen = null;
});

await section('Auto tool while digging', () => {
  const dig = (id) => {
    Wld.setTile(world, bx + 1, by, id);
    input.mineTx = bx + 1; input.mineTy = by; input.holdMining = true; input.pointerDown = true;
    let held = null;
    for (let i = 0; i < 200 && Wld.getTile(world, bx + 1, by) === id; i++) {
      input.mineTx = bx + 1; input.mineTy = by;
      GC.gameUpdate(1 / 60);
      held = held || ui.autoHeld;
    }
    input.mineTx = input.mineTy = null; input.holdMining = input.pointerDown = false;
    return held;
  };
  Save.save.controlMode = 'classic';
  reset([slot(BLOCK.DIRT, 5), slot('wood_pick', 1, { durability: 40 })]);
  v.selected = 0;
  ok(Save.getAutoTool() === false, 'off with the stick until chosen');
  dig(BLOCK.STONE);
  ok(v.hotbar[1].durability === 40, 'off: digging with a block in hand wears nothing');
  Save.save.controlMode = 'kids';
  ok(Save.getAutoTool() === true, 'on by default in Kids mode');
  Save.setAutoTool(true);
  const held = dig(BLOCK.STONE);
  ok(held && held.id === 'wood_pick' && v.hotbar[1].durability === 39, 'on: the pickaxe does the dig and takes the wear');
  ok(v.selected === 0 && v.hotbar[0].id === BLOCK.DIRT, 'and the chosen slot is still chosen');
  GC.gameUpdate(1 / 60);
  ok(ui.autoHeld === null, 'he puts it away after');
  Save.setAutoTool(false);
  dig(BLOCK.STONE);
  ok(v.hotbar[1].durability === 39, 'the switch turns it off');
});

await section('The right tool digs faster from the first frame', () => {
  const kinds = Object.entries(TOOL_BLOCKS);
  const tools = Object.keys(TOOLS);
  ok(kinds.every(([kind, ids]) => ids.every(id => A.toolKindFor(id) === kind
    && tools.filter(t => t.endsWith('_' + kind)).every(t => TOOLS[t].mineBonus.includes(id)))),
  'every tool Auto tool may choose for a block has the bonus on it');

  const need = (id) => {
    Wld.setTile(world, bx + 1, by, id);
    input.mineTx = bx + 1; input.mineTy = by; input.holdMining = true; input.pointerDown = true;
    GC.gameUpdate(1 / 60);
    const n = player.mining.need;
    input.mineTx = input.mineTy = null; input.holdMining = input.pointerDown = false;
    GC.gameUpdate(1 / 60);
    return n;
  };
  const want = (id, power) => Math.max(0.22, BLOCK_META[id].mine / power);
  reset([slot('wood_pick', 1, { durability: 40 }), slot(BLOCK.DIRT, 1)]);
  v.selected = 0;
  I.syncEquippedTool(v);
  Save.setAutoTool(false);
  ok(Math.abs(need(BLOCK.IRON) - want(BLOCK.IRON, TOOLS.wood_pick.power * 1.35)) < 1e-9, 'the tool in hand');
  ok(Math.abs(need(BLOCK.DIRT) - want(BLOCK.DIRT, TOOLS.wood_pick.power)) < 1e-9, 'no bonus on the wrong block');
  Save.setAutoTool(true);
  v.selected = 1;
  v.tool = 'hand';
  ok(Math.abs(need(BLOCK.IRON) - want(BLOCK.IRON, TOOLS.wood_pick.power * 1.35)) < 1e-9, 'and the tool Auto tool takes out');
});

console.log(failed ? `\n${failed} failed` : '\nAll put-away tests passed');
process.exit(failed ? 1 : 0);
