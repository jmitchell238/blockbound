/**
 * Hotbar and HUD: wheel, slide and tap picking, automatic refill, pick-block,
 * and HUD text staying off the touch pads.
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

const C = await load('js/core/constants.js');
const I = await load('js/inventory/inventory.js');
const In = await load('js/input/input.js');
const L = await load('js/render/hudLayout.js');
const D = await load('js/render/hudDraw.js');
const W = await load('js/world/index.js');
const { BLOCK } = await load('js/content/blocks.js');
const { TOOLS } = await load('js/content/tools.js');

/** Every item held, by id, with tools' wear: equal before and after means nothing made or lost. */
function census(inv) {
  const out = {};
  for (const s of inv.hotbar.concat(inv.bag)) {
    if (!s) continue;
    const key = s.id + (s.durability != null ? '@' + s.durability : '');
    out[key] = (out[key] || 0) + s.count;
  }
  return JSON.stringify(Object.entries(out).sort());
}

await section('Refill after the last block', () => {
  const inv = I.makeInventory();
  inv.hotbar[2] = I.makeSlot(BLOCK.DIRT, 2);
  inv.hotbar[5] = I.makeSlot(BLOCK.DIRT, 7);
  inv.bag[4] = I.makeSlot(BLOCK.DIRT, 30);
  inv.selected = 2;
  I.consumePlaced(inv, BLOCK.DIRT);
  ok(inv.hotbar[2].count === 1 && inv.hotbar[5].count === 7, 'the selected stack pays, not a later one');
  ok(inv.bag[4].count === 30, 'nothing moves while blocks remain');
  I.consumePlaced(inv, BLOCK.DIRT);
  ok(inv.hotbar[2] && inv.hotbar[2].count === 30 && inv.bag[4] === null, 'the bag stack moves into the empty slot');
  ok(I.countItem(inv, BLOCK.DIRT) === 37, 'exactly the two placed blocks are gone');

  const none = I.makeInventory();
  none.hotbar[0] = I.makeSlot(BLOCK.SAND, 1);
  none.hotbar[1] = I.makeSlot(BLOCK.SAND, 4);
  I.consumePlaced(none, BLOCK.SAND);
  ok(none.hotbar[0] === null && none.hotbar[1].count === 4, 'with no spare in the bag the slot stays empty');
  I.consumePlaced(none, BLOCK.SAND);
  ok(none.hotbar[1].count === 3, 'a queued block not in the selected slot still comes out of the pocket');
});

await section('Refill after a tool breaks', () => {
  const inv = I.makeInventory();
  inv.hotbar[0] = { id: 'wood_pick', count: 1, durability: 1 };
  inv.bag[0] = { id: 'wood_pick', count: 1, durability: 80 };
  inv.bag[1] = { id: 'iron_axe', count: 1, durability: 300 };
  inv.bag[2] = { id: 'stone_pick', count: 1, durability: 12 };
  ok(I.wearSelectedTool(inv) === 'replaced', 'a spare moves in');
  ok(inv.hotbar[0].id === 'stone_pick' && inv.hotbar[0].durability === 12, 'the strongest pickaxe, with its own wear');
  ok(inv.bag[2] === null && inv.bag[0].id === 'wood_pick' && inv.bag[1].id === 'iron_axe', 'only that one moved');
  ok(inv.tool === 'stone_pick', 'and it is equipped');

  const lone = I.makeInventory();
  lone.hotbar[0] = { id: 'wood_axe', count: 1, durability: 1 };
  lone.bag[0] = { id: 'wood_pick', count: 1 };
  ok(I.wearSelectedTool(lone) === 'broke' && lone.hotbar[0] === null && lone.tool === 'hand',
    'another kind of tool is not taken');

  const fresh = I.makeInventory();
  fresh.hotbar[0] = { id: 'wood_pick', count: 1 };
  I.wearSelectedTool(fresh);
  ok(fresh.hotbar[0].durability === TOOLS.wood_pick.durability - 1, 'an unused tool starts from its own durability');
  ok(D.wearLeft(fresh.hotbar[0]) < 1 && D.wearLeft({ id: 'wood_pick', count: 1 }) === null
    && D.wearLeft(I.makeSlot(BLOCK.DIRT, 5)) === null, 'a wear bar only on worn tools');
});

await section('Pick block', () => {
  const inv = I.makeInventory();
  inv.hotbar[0] = I.makeSlot('wood_pick', 1);
  inv.hotbar[3] = I.makeSlot(BLOCK.STONE, 9);
  ok(I.pickToHotbar(inv, [BLOCK.STONE]) && inv.selected === 3, 'a hotbar block is just selected');
  inv.bag[6] = I.makeSlot(BLOCK.SAND, 11);
  let before = census(inv);
  ok(I.pickToHotbar(inv, [BLOCK.SAND]) && inv.hotbar[inv.selected].id === BLOCK.SAND, 'a bag block is brought over');
  ok(census(inv) === before && inv.selected === 1, 'into an empty slot, losing nothing');
  for (let i = 0; i < inv.hotbar.length; i++) inv.hotbar[i] ||= I.makeSlot(BLOCK.WOOD, 2);
  inv.bag[0] = I.makeSlot(BLOCK.SNOW, 5);
  inv.selected = 0;
  before = census(inv);
  ok(I.pickToHotbar(inv, [BLOCK.SNOW]) && inv.hotbar[0].id === BLOCK.SNOW && inv.bag[0].id === 'wood_pick',
    'with a full hotbar it swaps with the selected slot');
  ok(census(inv) === before, 'swap loses nothing');
  before = census(inv);
  ok(!I.pickToHotbar(inv, [BLOCK.BRICK]) && census(inv) === before, 'a block not carried changes nothing');
});

await section('Refill and pick never make or lose items', () => {
  let seed = 7;
  const rnd = n => { seed = (seed * 16807) % 2147483647; return seed % n; };
  const ids = [BLOCK.DIRT, BLOCK.SAND, 'wood_pick', 'stone_pick', 'wood_axe', 'apple'];
  let bad = 0;
  for (let round = 0; round < 400; round++) {
    const inv = I.makeInventory();
    for (const arr of [inv.hotbar, inv.bag]) {
      for (let i = 0; i < arr.length; i++) {
        if (rnd(2)) continue;
        const id = ids[rnd(ids.length)];
        arr[i] = typeof id === 'string' && TOOLS[id]
          ? { id, count: 1, durability: 1 + rnd(3) } : I.makeSlot(id, 1 + rnd(3));
      }
    }
    for (let step = 0; step < 60; step++) {
      inv.selected = rnd(8);
      const held = inv.hotbar[inv.selected];
      const total = () => inv.hotbar.concat(inv.bag).reduce((n, s) => n + (s ? s.count : 0), 0);
      const n = total();
      if (rnd(3) === 0) {
        const was = census(inv);
        I.pickToHotbar(inv, [ids[rnd(ids.length)]]);
        if (census(inv) !== was) bad++;
      } else if (held && TOOLS[held.id]) {
        const r = I.wearSelectedTool(inv);
        if (total() !== n - (r ? 1 : 0)) bad++;
      } else if (held) {
        I.consumePlaced(inv, held.id);
        if (total() !== n - 1) bad++;
      }
      if (inv.hotbar.concat(inv.bag).some(s => s && s.count <= 0)) bad++;
    }
  }
  ok(bad === 0, `24000 random steps keep every count right (${bad} bad)`);
});

await section('Wheel', () => {
  const i = In.makeInput();
  const wheel = (deltaY, more) => In.handleWheel(i, { deltaY, deltaMode: 0, ...more });
  wheel(100); ok(i.wheelSteps === 1 && i.zoomDelta === 0, 'one notch down is one step, no zoom');
  wheel(100); wheel(100); ok(i.wheelSteps === 3, 'each notch is one step');
  wheel(-120); ok(i.wheelSteps === 2, 'up steps back');
  i.wheelSteps = 0;
  for (let n = 0; n < 9; n++) wheel(5);
  ok(i.wheelSteps === 0, 'small trackpad deltas wait');
  wheel(5); ok(i.wheelSteps === 1, 'and add up to a step');
  i.wheelSteps = 0;
  In.handleWheel(i, { deltaY: 3, deltaMode: 1 });
  ok(i.wheelSteps === 1, 'line-mode wheels step too');
  i.wheelSteps = 0;
  wheel(-100, { ctrlKey: true });
  ok(i.wheelSteps === 0 && i.zoomDelta === 1, 'Ctrl + wheel zooms instead');
  i.zoomDelta = 0;
  wheel(3, { ctrlKey: true });
  ok(i.zoomDelta < 0 && i.zoomDelta > -0.2, 'a trackpad pinch zooms gently');
});

await section('Press and slide along the tray', () => {
  const i = In.makeInput();
  i.lastPointerType = 'touch';
  const hud = L.hudLayout(C.W, C.H, 8);
  const at = n => ({ x: hud.slots[n].x + hud.slot / 2, y: hud.slots[n].y + 10, id: 4 });
  const cam = () => ({ x: 0, y: 40, zoom: 1 });
  In.handlePointer(i, at(1), 'down', cam);
  ok(i.hotbarTap === 1 && i.hotbarPress && !i.pointerDown, 'pressing picks, without touching the world');
  i.hotbarTap = -1;
  In.handlePointer(i, at(4), 'move', cam);
  ok(i.hotbarTap === 4 && !i.hotbarPress, 'sliding picks the slot under the finger');
  i.hotbarTap = -1;
  In.handlePointer(i, at(4), 'move', cam);
  ok(i.hotbarTap === -1, 'once per slot');
  In.handlePointer(i, { ...at(6), y: C.H - 200 }, 'move', cam);
  ok(i.hotbarTap === 6, 'a finger drifting upward keeps sliding');
  In.handlePointer(i, at(6), 'up', cam);
  i.hotbarTap = -1;
  In.handlePointer(i, at(2), 'move', cam);
  ok(i.hotbarTap === -1, 'lifting ends the slide');
});

await section('In the game', async () => {
  const GC = await load('js/session/GameController.js');
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input: In.makeInput() });
  const { inv, input, ui } = s;
  const frame = () => GC.gameUpdate(1 / 60);
  const fill = (slots) => inv.hotbar.splice(0, 8, ...Array.from({ length: 8 }, (_, i) => slots[i] || null));
  fill([I.makeSlot(BLOCK.DIRT, 1), I.makeSlot('apple', 3)]);
  inv.selected = 0;

  input.wheelSteps = -1; frame();
  ok(inv.selected === 7, 'the wheel wraps from the first slot to the last');
  input.wheelSteps = 2; frame();
  ok(inv.selected === 1, 'and back round');

  ui.bagOpen = true;
  input.wheelSteps = 3; input.wheelY = 300; frame();
  ok(inv.selected === 1, 'the wheel leaves the slot alone while a menu is open');
  ok(input.wheelY === 300 && input.wheelSteps === 0, 'and leaves wheelY for the menu');
  ui.bagOpen = false; frame();
  ok(input.wheelY === 0, 'which is cleared once it closes');

  s.player.hunger = 10;
  input.hotbarTap = 0; input.hotbarPress = true; frame();
  input.hotbarTap = 1; input.hotbarPress = true; frame();
  ok(inv.hotbar[1].count === 3 && s.player.hunger < 11, 'choosing food does not eat it');
  input.hotbarTap = 1; frame();
  ok(inv.hotbar[1].count === 3, 'nor does pressing its number key again');
  input.hotbarTap = 1; input.hotbarPress = true; frame();
  ok(inv.hotbar[1].count === 2 && s.player.hunger > 30, 'tapping the held food eats it');

  const tx = Math.floor(s.player.x) + 2, ty = Math.floor(s.player.y);
  W.setTile(s.world, tx, ty, BLOCK.DOOR_TOP);
  inv.bag[0] = I.makeSlot(BLOCK.DOOR, 1);
  input.pickTile = { tx, ty }; frame();
  ok(inv.hotbar[inv.selected] && inv.hotbar[inv.selected].id === BLOCK.DOOR,
    'middle click on the top of a door picks the door');
});

await section('HUD layout', () => {
  const sizes = [[640, 400], [866, 400], [1100, 400], [390, 600], [390, 844], [390, 920]];
  const hit = (r, c) => c.r == null
    ? r.x < c.x + c.w && r.x + r.w > c.x && r.y < c.y + c.h && r.y + r.h > c.y
    : Math.hypot(c.x - Math.max(r.x, Math.min(r.x + r.w, c.x)),
      c.y - Math.max(r.y, Math.min(r.y + r.h, c.y))) < c.r;
  const bad = [];
  for (const [vw, vh] of sizes) {
    const hud = L.hudLayout(vw, vh, 8);
    if (hud.slot < 38 || hud.tray.x < 0 || hud.tray.x + hud.tray.w > vw) bad.push(`tray ${vw}x${vh}`);
    if (hud.bars.hp.x + hud.bars.hp.w > hud.bars.hunger.x) bad.push(`rows overlap ${vw}`);
    for (const flying of [false, true]) {
      const obstacles = L.padObstacles(vw, vh, { kids: true, flying, creative: flying });
      for (const c of obstacles) {
        if (hit(hud.tray, c)) bad.push(`pad over tray ${vw}x${vh}`);
        if (!flying && hit(hud.bars.hp, c)) bad.push(`pad over hearts ${vw}x${vh}`);
      }
      const t = L.hudTextSpots(vw, vh, 8, { obstacles, promptW: 300 });
      for (const s of hud.slots) {
        const n = L.hotbarNameSpot(vw, vh, 8, s.i, 110);
        if (n.cx - 55 < 0 || n.cx + 55 > vw || n.y < s.y + s.h - 1 || n.y + L.NAME_H > vh) bad.push(`name of slot ${s.i} ${vw}x${vh}`);
      }
      const prompt = { x: vw / 2 - t.promptW / 2, y: t.promptY, w: t.promptW, h: L.PROMPT_H };
      for (const c of obstacles) if (hit(prompt, c)) bad.push(`text on a pad ${vw}x${vh} fly=${flying}`);
      if (prompt.y + prompt.h > hud.bars.hp.y) bad.push(`prompt on hearts ${vw}x${vh}`);
      // The toast ends at 90 in landscape and 138 in portrait.
      if (prompt.y < (vw > vh ? 90 : 138)) bad.push(`prompt into toast ${vw}x${vh}`);
    }
  }
  ok(bad.length === 0, `tray, rows and text are clear on every size (${[...new Set(bad)].join(', ') || 'none'})`);
  ok(D.pipUnits(1) === 20 && D.pipUnits(0) === 0 && D.pipUnits(0.55) === 11 && D.pipUnits(0.001) === 1,
    'hearts count in halves and any health left shows');
});

await section('Name, pop and flash timers', () => {
  const inv = I.makeInventory();
  inv.hotbar[1] = I.makeSlot(BLOCK.DIRT, 4);
  const player = { hp: 100 };
  ok(D.hudEffects(inv, player, 0).name === '', 'no name on arrival');
  inv.selected = 1;
  const a = D.hudEffects(inv, player, 100);
  ok(a.name.length > 0 && D.hudEffects(inv, player, 180).pop > 0, 'changing slot shows the name and pops');
  ok(D.hudEffects(inv, player, 3000).name !== '' && D.hudEffects(inv, player, 3200).name === '', 'for about 3 s');
  player.hp = 99.6;
  ok(!D.hudEffects(inv, player, 2000).flash, 'a scratch does not flash');
  player.hp = 90;
  ok(D.hudEffects(inv, player, 2100).flash && !D.hudEffects(inv, player, 2600).flash, 'damage flashes briefly');
});

if (failed) { console.error(`\n${failed} hotbar checks failed`); process.exit(1); }
console.log('\nAll hotbar tests passed');
process.exit(0);
