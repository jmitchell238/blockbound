/** Like things share one slot: nothing is lost, new kinds join by themselves, and tapping opens and shuts. */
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

const B = await load('js/content/blocks.js');
const { BLOCK, BLOCK_META, WOODS, WOODEN, inWood } = B;
const F = await load('js/content/families.js');
const { filterCatalog, CREATIVE_TABS } = await load('js/content/catalog.js');
const { creativeCatalog } = await load('js/core/difficulty.js');
const { itemName } = await load('js/content/items.js');
const { RECIPES } = await load('js/content/recipes.js');

const all = creativeCatalog();
const flat = (entries) => entries.flatMap(e => (e.family ? e.members : [e.id]));
const sorted = (list) => list.map(String).sort().join();
const famOf = (id, is) => F.familyOfItem(id, is)?.id;

await section('Every item can be reached, once', () => {
  for (const tab of CREATIVE_TABS) {
    const list = filterCatalog(all, tab.id, '');
    const entries = F.foldItems(list);
    ok(sorted(flat(entries)) === sorted(list), `${tab.id}: the same ${list.length} things, in ${entries.length} slots`);
    ok(entries.every(e => !e.family || e.members.length > 1), `${tab.id}: a family of one is an ordinary slot`);
    ok(entries.length > 1 || !entries[0].family, `${tab.id}: never one family and nothing else`);
  }
  const names = F.FAMILIES.map(f => f.id);
  ok(new Set(names).size === names.length, 'family ids are all different');
  ok(F.foldItems(all).length < all.length / 2, `All takes under half the slots (${F.foldItems(all).length} of ${all.length})`);
});

await section('Woods, colors and materials', () => {
  const adrift = WOODEN.filter(oak => all.includes(oak))
    .flatMap(oak => WOODS.map(w => inWood(oak, w)).filter(id => !famOf(id) || famOf(id) !== famOf(oak)));
  ok(!adrift.length, `every wood of a thing is in one family (${adrift.map(itemName)})`);
  const members = (id) => F.foldItems(all).find(e => e.family?.id === id).members.map(itemName);
  ok(members('logs').join() === WOODS.map(w => B.TIMBER[w].name + ' Log').join(), `in the order of the woods (${members('logs')})`);
  ok(members('leaves').slice(0, 5).join() === 'Leaves,Birch Leaves,Pine Leaves,Spruce Leaves,Palm Leaves', 'leaves named for a wood first, then the others');
  ok(members('pick').join() === 'Wood Pickaxe,Stone Pickaxe,Iron Pickaxe,Gold Pickaxe', 'picks from weakest to strongest');
  ok(!flat(F.foldItems(all)).some(id => String(id).startsWith('diamond_')), 'no diamond where it was not allowed');
  ok(members('wool').length === B.COLORS.length && members('tiles').length === B.COLORS.length, 'every color');
});

await section('A wood nobody has added yet joins by itself', () => {
  // What adding a wood does: new ids that answer to the same oak blocks.
  const fake = new Map(WOODEN.map((oak, i) => [1900 + i, oak]));
  const is = { ...B, oakOf: (id) => fake.get(id) ?? B.oakOf(id), isLog: (id) => id === 1950 || B.isLog(id),
    isLeaves: (id) => id === 1951 || B.isLeaves(id) };
  for (const [id, oak] of fake) BLOCK_META[id] = { ...BLOCK_META[oak], name: 'Pretend ' + BLOCK_META[oak].name };
  const carried = [...fake].filter(([, oak]) => all.includes(oak));
  const lost = carried.filter(([id, oak]) => famOf(id, is) !== famOf(oak));
  ok(carried.length >= 14 && !lost.length, `${carried.length} new wooden things, each in its oak one's family`);
  ok(famOf(1950, is) === 'logs' && famOf(1951, is) === 'leaves', 'and its log and leaves');
  const doors = F.foldItems([...all, ...fake.keys()], { is }).find(e => e.family?.id === 'doors');
  ok(doors.members.length === WOODS.length + 1, 'the Doors slot holds it');
  for (const id of fake.keys()) delete BLOCK_META[id];
});

await section('Rows, tray and scrolling to it', () => {
  const doors = F.FAMILIES.find(f => f.id === 'doors');
  const entries = [1, 2, 3, 4, 5].map(id => ({ id }));
  entries[4] = { family: doors, members: [22, 161, 181, 5, 6] };
  const rows = F.foldRows(entries, 'doors', 4);
  ok(rows.length === 4 && !rows[1].tray && rows[2].tray.from === 0 && rows[3].cells.length === 1,
    'the members come in their own rows right under the slot');
  ok(F.foldRows(entries, null, 4).length === 2, 'shut, there is no tray');
  ok(F.revealRow(rows, 'doors', 1, 2) === 1, 'on the bottom row it scrolls only as far as the slot reaching the top');
  ok(F.revealRow(rows, 'doors', 1, 4) === 0, 'with room for the tray it does not move');
});

await section('Names and search', () => {
  ok(itemName(BLOCK.WOOD) === 'Oak Log' && itemName(BLOCK.PINE_WOOD) === 'Pine Log'
    && itemName(BLOCK.SPRUCE_WOOD) === 'Spruce Log' && itemName(BLOCK.PLANKS) === 'Oak Planks', 'logs and planks');
  ok(itemName(inWood(BLOCK.PLANKS, 'pine')) === 'Pine Planks' && itemName(inWood(BLOCK.HALF_WOOD, 'pine')) === 'Pine Half Block'
    && itemName(BLOCK.HALF_WOOD) === 'Oak Half Block' && itemName(BLOCK.DOOR) === 'Door', 'the rest read well');
  ok(!RECIPES.some(r => /Oak Planks ×4/.test(r.name) && r.wood), 'no "Pine Oak" anywhere');
  ok(RECIPES.some(r => r.id === 'wood_half') && RECIPES.some(r => r.id === 'wood_slope_spruce'), 'recipe ids are unchanged');
  ok(all.every(id => itemName(id) !== String(id) && !/^Wood$|Pine Wood|Spruce Wood|Pine Oak/.test(itemName(id))), 'every item has a name');
  const find = (q) => filterCatalog(all, 'all', q);
  ok([BLOCK.WOOD, BLOCK.PINE_WOOD, BLOCK.SPRUCE_WOOD, BLOCK.PLANKS, 'wood_pick', 'wall_wood'].every(id => find('wood').includes(id)),
    '"wood" still finds the logs, planks and wooden things');
  ok(find('pine wood').includes(BLOCK.PINE_WOOD) && !find('wood').includes(BLOCK.DIRT), 'and narrows');
  // "Trap doors" is a family name with the word in it too, so those (every wood and iron) come along.
  ok(find('doors').length === WOODS.length * 2 + 1 && find('doors').includes(BLOCK.DOOR), 'a family name finds its members');
  ok(find('pickaxes').length === 4, '"pickaxes" too');
});

const GC = await load('js/session/GameController.js');
const Wld = await load('js/world/index.js');
const R = await load('js/render/index.js');
const { makeInput } = await load('js/input/input.js');
const ctx = new Proxy({ font: '12px a' }, {
  get: (t, k) => k in t ? t[k] : k === 'measureText' ? (x) => ({ width: String(x).length * 6 })
    : k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {},
});

const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'creative', seed: 5, input: makeInput() });
const { ui, inv, world, player } = s;
const draw = () => (ui.craftOpen ? R.drawCraftPanel(ctx, inv, world, player, ui) : R.drawCreativePanel(ctx, inv, ui));
const hits = () => (ui.craftOpen ? ui.craftHit : ui.creativeHit);
const find = (kind, f = () => true) => hits().find(h => h.kind === kind && f(h));
const tap = (h) => {
  if (!h) throw new Error('no such target');
  GC.gameUiPointer(h.x + h.w / 2, h.y + h.h / 2, 'down');
  GC.gameUiPointer(h.x + h.w / 2, h.y + h.h / 2, 'up');
  draw();
};
/** Press the down arrow until it shows. */
const seek = (kind, f) => {
  for (let i = 0; i < 80 && !find(kind, f); i++) tap(find('scroll', h => h.dir === 1));
  return find(kind, f);
};

await section('Creative: open, shut, last used, search', () => {
  ui.creativeOpen = true;
  inv.hotbar.fill(null);
  inv.bag.fill(null);
  draw();
  const doors = () => find('family', h => h.fam === 'doors');
  ok(seek('family', h => h.fam === 'doors') && doors().id === BLOCK.DOOR, 'the Doors slot shows the plain door first');
  ok(!find('give', h => h.id === BLOCK.DOOR), 'the doors are folded away');
  tap(doors());
  ok(ui.familyOpen === 'doors' && WOODS.every(w => find('give', h => h.id === inWood(BLOCK.DOOR, w))), 'a tap opens it: every door shows');
  ok(find('give', h => h.id === BLOCK.DOOR).y > doors().y && !inv.hotbar.some(Boolean), 'under the slot, and nothing was given');
  const pine = inWood(BLOCK.DOOR, 'pine');
  tap(find('give', h => h.id === pine));
  ok(inv.hotbar.some(x => x?.id === pine) && doors().id === pine, 'tapping one gives it, and the slot shows it');
  tap(doors());
  ok(!ui.familyOpen && !find('give', h => h.id === pine), 'tap again to shut');
  tap(doors());
  tap(seek('family', h => h.fam === 'fences'));
  ok(ui.familyOpen === 'fences' && !find('give', h => h.id === pine), 'opening another shuts the first');
  ok(find('give', h => h.id === BLOCK.FENCE), 'and its tray is in view');
  ui.creativeQuery = 'door';
  ui.creativeScroll = 0;
  draw();
  ok(!find('family') && WOODS.every(w => find('give', h => h.id === inWood(BLOCK.DOOR, w))), 'a search shows plain items');
  ui.creativeQuery = '';
  ui.familyOpen = null;
  draw();

  // Dropping a thing of your own on a family slot throws it away, as on any item in the list.
  const at = inv.hotbar.findIndex(x => x?.id === pine);
  const from = find('slot', h => h.from === 'hotbar' && h.i === at);
  const to = find('family');
  GC.gameUiPointer(from.x + 5, from.y + 5, 'down');
  GC.gameUiPointer(to.x + 5, to.y + 5, 'move');
  GC.gameUiPointer(to.x + 5, to.y + 5, 'up');
  ok(!inv.hotbar[at] && !ui.familyOpen, 'dragged onto a family slot it is thrown away');
});

await section('Craft folds too, and never hides what can be made', () => {
  ui.creativeOpen = false;
  ui.craftOpen = true;
  ui.craftScroll = 0;
  draw();
  const tools = () => seek('family', h => h.fam === 'pick');
  ok(tools() && !find('select', h => h.id === 'stone_pick'), 'the pickaxes share a slot');
  tap(tools());
  ok(['wood_pick', 'stone_pick', 'iron_pick'].every(id => find('select', h => h.id === id)), 'and open into a tray');
  // A bench beside him and only stone to work with: of the picks, just the stone one.
  Wld.setTile(world, Math.floor(player.x) + 1, Math.floor(player.y) - 1, BLOCK.WORKBENCH);
  inv.hotbar.fill(null);
  inv.bag.fill(null);
  inv.hotbar[0] = { id: BLOCK.STONE, count: 9 };
  inv.hotbar[1] = { id: 'stick', count: 9 };
  ui.craftFamily = null;
  ui.craftSelected = null;
  ui.craftScroll = 0;
  draw();
  const slot = seek('family', h => h.fam === 'pick');
  ok(slot.id === 'stone_pick', `the shut slot stands for the one that can be made (${slot.id})`);
  ui.craftCanOnly = true;
  ui.craftScroll = 0;
  draw();
  ok(!find('family') && seek('select', h => h.id === 'stone_pick'), '"Can make now" shows each thing by itself');
});

console.log(failed ? `\n${failed} failed` : '\nAll folding tests passed');
process.exit(failed ? 1 : 0);
