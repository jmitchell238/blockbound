/** Mining rules: which pick gets which ore, and that every better pick is quicker. */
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
const { TOOLS, TOOL_BLOCKS } = await load('js/content/tools.js');
const { MATERIALS, ROCK_LEVEL } = await load('js/content/materials.js');
const { RECIPES } = await load('js/content/recipes.js');
const D = await load('js/interact/digging.js');
const A = await load('js/interact/autoTool.js');
const I = await load('js/inventory/inventory.js');
const Ops = await load('js/interact/bagOps.js');

const rows = MATERIALS.filter(m => m.tools && m.tools.pick);
const PICKS = rows.map(m => m.id + '_pick');
const LADDER = ['hand', ...PICKS];
const level = (tool) => rows.find(m => m.id + '_pick' === tool)?.level || 0;
const ORES = Object.keys(ROCK_LEVEL).map(Number).filter(id => ROCK_LEVEL[id] > 0);
const HARDEST_LAST = [BLOCK.STONE, BLOCK.COAL, BLOCK.COPPER, BLOCK.IRON, BLOCK.GOLD];
const name = (id) => BLOCK_META[id].name;
const slot = (id, count = 1, extra) => ({ id, count, ...extra });
const rising = (list) => list.every((v, i) => !i || v > list[i - 1]);
const falling = (list) => list.every((v, i) => !i || v < list[i - 1]);

await section('Which pick gets which ore', () => {
  ok(rows.every(m => m.level >= 1 && m.digSpeed > 0), 'every pick has a level and a speed');
  const wrong = [];
  for (const id of ORES) for (const t of LADDER) if (D.getsDrop(t, id) !== (level(t) >= ROCK_LEVEL[id])) wrong.push(t + ':' + name(id));
  ok(!wrong.length, 'an ore drops exactly when the pick level is enough ' + wrong);
  ok(ORES.every(id => !D.getsDrop('hand', id)), 'bare hands get no ore');
  const others = Object.keys(TOOLS).filter(t => !PICKS.includes(t));
  ok(ORES.every(id => others.every(t => !D.getsDrop(t, id))), 'nor does any other tool');
  ok(LADDER.every(t => D.getsDrop(t, BLOCK.STONE)), 'stone drops for anyone');
  const gets = (t) => ORES.filter(id => D.getsDrop(t, id)).join();
  ok(rows.every((m, i) => !i || ORES.filter(id => D.getsDrop(PICKS[i - 1], id)).every(id => D.getsDrop(PICKS[i], id))),
    'a better pick never loses an ore');
  ok(gets('gold_pick') === gets('iron_pick'), 'gold gets what iron gets');
  ok(ORES.every(id => D.getsDrop('diamond_pick', id)), 'diamond gets every ore');
  const natural = Object.keys(BLOCK_META).map(Number).filter(id => BLOCK_META[id].mine < 50 && !(id in ROCK_LEVEL));
  ok(natural.every(id => D.getsDrop('hand', id)), 'no other block needs a pick (magma too)');
});

await section('How long it takes', () => {
  console.log('    seconds     ' + LADDER.map(t => t.replace('_pick', '').padStart(8)).join(''));
  for (const id of HARDEST_LAST) {
    console.log('    ' + name(id).padEnd(12) + LADDER.map(t => (D.digSeconds(t, id).toFixed(2) + (D.getsDrop(t, id) ? ' ' : '*')).padStart(8)).join(''));
  }
  console.log('    (* too weak: nothing comes out)');
  ok(ORES.every(id => HARDEST_LAST.includes(id)), 'every ore is in the order checked below');
  for (const t of LADDER) ok(rising(HARDEST_LAST.map(id => D.digSeconds(t, id))), t + ': stone < coal < copper < iron < gold');
  for (const id of HARDEST_LAST) ok(falling(LADDER.map(t => D.digSeconds(t, id))), name(id) + ': every better pick is quicker');
  ok(HARDEST_LAST.every(id => LADDER.every(t => D.digSeconds(t, id) <= 3)), 'nothing takes more than 3 s');
  const blocks = Object.keys(BLOCK_META).map(Number).filter(id => BLOCK_META[id].mine > 0 && BLOCK_META[id].mine < 50);
  for (const [kind, ids] of Object.entries(TOOL_BLOCKS)) {
    const tools = MATERIALS.filter(m => m.tools && m.tools[kind]).map(m => m.id + '_' + kind);
    const slower = blocks.filter(id => !falling(tools.map(t => D.digSeconds(t, id)))
      && (ids.includes(id) || tools.some((t, i) => i && D.digSeconds(t, id) > D.digSeconds(tools[i - 1], id))));
    ok(!slower.length, `${kind}: a better one is never slower, and quicker on its own blocks ${slower.map(name)}`);
  }
});

await section('The words', () => {
  for (const id of ORES) {
    const said = D.needPickWords(id);
    const named = PICKS.filter(t => said.includes(TOOLS[t].name));
    const works = PICKS.filter(t => D.getsDrop(t, id));
    ok(named.length === 1 && works.includes(named[0]) && level(named[0]) === Math.min(...works.map(level)), said);
    const info = Ops.itemInfo(slot(id));
    ok(info.includes(TOOLS[named[0]].name) && info.length <= 40, `${name(id)}: "${info}"`);
  }
  for (const t of PICKS) {
    const info = Ops.itemInfo(slot(t));
    const all = ORES.every(id => D.getsDrop(t, id));
    const true_ = all ? info.includes('every ore') : ORES.every(id => info.includes(D.oreWord(id)) === D.getsDrop(t, id));
    ok(true_ && info.length <= 45, `${t}: "${info}"`);
  }
});

await section('No dead end from bare hands', () => {
  const have = new Set();
  const stations = { hand: null, workbench: BLOCK.WORKBENCH, furnace: BLOCK.FURNACE, bench2: BLOCK.BENCH2, bench3: BLOCK.BENCH3, cook: BLOCK.CAMPFIRE };
  const inWorld = [BLOCK.WOOD, BLOCK.LEAVES, BLOCK.SAND, BLOCK.CLAY, BLOCK.STONE, ...ORES];
  for (let before = -1; before !== have.size;) {
    before = have.size;
    const tools = ['hand', ...PICKS.filter(t => have.has(t))];
    for (const id of inWorld) if (tools.some(t => D.getsDrop(t, id))) have.add(BLOCK_META[id].drops);
    for (const r of RECIPES) {
      const st = stations[r.station];
      if ((st == null || have.has(st)) && r.in.every(([id]) => have.has(id))) have.add(r.out[0]);
    }
  }
  for (const want of ['wood_pick', 'stone_pick', 'iron_ingot', 'iron_pick', 'gold_ingot', 'gold_pick']) ok(have.has(want), 'can get to ' + want);
});

await section('Auto tool', () => {
  const bad = [];
  for (const id of HARDEST_LAST) {
    for (const a of PICKS) for (const b of PICKS) {
      for (const held of [0, 1]) {
        const v = I.makeInventory();
        v.hotbar[0] = slot(a); v.bag[0] = slot(b); v.hotbar[1] = slot('iron_sword');
        v.selected = held;
        const got = A.chooseTool(v, id).slot.id;
        if (D.getsDrop(got, id) !== (D.getsDrop(a, id) || D.getsDrop(b, id))) bad.push(`${a}+${b} on ${name(id)}`);
        if (D.getsDrop(a, id) === D.getsDrop(b, id) && TOOLS[got].power !== Math.max(TOOLS[a].power, TOOLS[b].power)) bad.push('not the best of ' + a + b);
      }
    }
  }
  ok(!bad.length, 'it takes a pick that gets the ore if he has one, else the strongest ' + bad.slice(0, 4));
});

const GC = await load('js/session/GameController.js');
const Save = await load('js/save/save.js');
const Wld = await load('js/world/index.js');
const Nav = await load('js/systems/nav.js');
const { makeInput } = await load('js/input/input.js');
const input = makeInput();
const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 123, input });
const { ui, world, player, ents } = s;
const v = s.inv;
const DT = 1 / 120;
GC.gameUpdate(DT);
const tx = Math.floor(player.x) + 1;
const ty = Math.floor(player.y) - 1;
const home = { x: player.x, y: player.y };

const reset = (hot = [], bag = [], selected = 0) => {
  v.hotbar.fill(null); v.bag.fill(null);
  hot.forEach((x, i) => { v.hotbar[i] = x; });
  bag.forEach((x, i) => { v.bag[i] = x; });
  v.selected = selected;
  v.tool = 'hand';
  ents.drops.length = 0;
  ents.hostiles.length = 0;
  Object.assign(player, home, { vx: 0, vy: 0, mining: null });
  // Let "New recipe" for what he was just handed come and go.
  GC.gameUpdate(DT);
  ui.toast = ''; ui.toastT = 0;
  s.weakSaid = 0;
};
const aim = (on) => {
  input.mineTx = on ? tx : null; input.mineTy = on ? ty : null;
  input.holdMining = input.pointerDown = on;
};
const came = (id) => ents.drops.some(d => d.id === BLOCK_META[id].drops) || I.countItem(v, BLOCK_META[id].drops) > 0;
/** Hold on a fresh block until it is gone. */
function dig(id) {
  Wld.setTile(world, tx, ty, id);
  aim(true);
  let frames = 0, need = null, held = null;
  while (Wld.getTile(world, tx, ty) === id && frames < 900) {
    aim(true);
    GC.gameUpdate(DT);
    frames++;
    need ??= player.mining?.need;
    held ||= ui.autoHeld;
  }
  aim(false);
  const got = came(id);
  GC.gameUpdate(DT);
  return { gone: frames < 900, secs: frames * DT, need, got, held, said: ui.toast };
}

await section('Digging for real, every ore with every pick', () => {
  Save.save.controlMode = 'classic';
  Save.setAutoTool(false);
  const bad = [];
  for (const id of HARDEST_LAST) for (const t of LADDER) {
    reset(t === 'hand' ? [] : [slot(t, 1, { durability: 50 })]);
    const r = dig(id);
    const gets = D.getsDrop(t, id);
    const why = !r.gone ? 'stayed' : Math.abs(r.secs - D.digSeconds(t, id)) > 2 * DT ? 'took ' + r.secs.toFixed(2)
      : r.got !== gets ? 'drop' : (t !== 'hand' && v.hotbar[0].durability !== 49) ? 'wear'
      : (r.said === D.needPickWords(id)) === gets ? 'words "' + r.said + '"' : null;
    if (why) bad.push(`${t} on ${name(id)}: ${why}`);
  }
  ok(!bad.length, 'time, drop, wear and words all follow the tool ' + bad.join('; '));
});

await section('With Auto tool', () => {
  Save.setAutoTool(true);
  const pick = (t) => slot(t, 1, { durability: 50 });
  reset([slot(BLOCK.DIRT, 5), pick('wood_pick')], [pick('stone_pick')]);
  let r = dig(BLOCK.IRON);
  ok(r.got && r.held.id === 'stone_pick' && v.bag[0].durability === 49 && v.hotbar[1].durability === 50,
    'from a block in hand it takes the pick that works, and only that wears');
  reset([pick('wood_pick')], [pick('stone_pick')]);
  r = dig(BLOCK.IRON);
  ok(r.got && !r.said && v.bag[0].durability === 49 && v.hotbar[0].durability === 50
    && Math.abs(r.secs - D.digSeconds('stone_pick', BLOCK.IRON)) <= 2 * DT, 'a weak pick in hand is passed over: time, drop and wear agree');
  reset([pick('gold_pick')], [pick('iron_pick')]);
  r = dig(BLOCK.GOLD);
  ok(r.got && v.hotbar[0].durability === 49 && v.bag[0].durability === 50, 'the quicker pick in hand is kept');
  reset([pick('iron_sword')], [pick('wood_pick')]);
  r = dig(BLOCK.GOLD);
  ok(!r.got && r.said === D.needPickWords(BLOCK.GOLD) && v.bag[0].durability === 49, 'none good enough: the best pick digs, and gets nothing');
  Save.setAutoTool(false);
  reset([pick('wood_pick')], [pick('stone_pick')]);
  r = dig(BLOCK.IRON);
  ok(!r.got && v.hotbar[0].durability === 49 && v.bag[0].durability === 50, 'switched off, the pick in hand is the one that counts');
});

await section('The tool cannot be swapped under a dig', () => {
  reset([slot('diamond_pick'), slot('wood_pick')]);
  Wld.setTile(world, tx, ty, BLOCK.IRON);
  aim(true);
  for (let i = 0; i < 24; i++) GC.gameUpdate(DT);
  ok(player.mining.progress > 0.15, 'half way with the diamond pick');
  input.hotbarTap = 1;
  aim(true);
  GC.gameUpdate(DT);
  ok(player.mining.weak && player.mining.progress <= 2 * DT && player.mining.need === D.digSeconds('wood_pick', BLOCK.IRON), 'the dig starts again with the new one');
  aim(false);
  GC.gameUpdate(DT);
  reset([], [], 0);
  v.hotbar[0] = slot(BLOCK.DIRT, 1);
  v.tool = 'gold_pick';
  ok(!dig(BLOCK.IRON).got, 'a pick he no longer carries digs nothing');
});

await section('Said once, not for every block', () => {
  reset();
  ok(dig(BLOCK.IRON).said === D.needPickWords(BLOCK.IRON), 'as the first dig starts');
  ui.toast = ''; ui.toastT = 0;
  ok(dig(BLOCK.IRON).said === '', 'not again straight after');
  for (let i = 0; i < 6 / DT; i++) GC.gameUpdate(DT);
  ui.toast = '';
  Wld.setTile(world, tx, ty, BLOCK.IRON);
  aim(true);
  GC.gameUpdate(DT);
  ok(ui.toast === D.needPickWords(BLOCK.IRON) && Wld.getTile(world, tx, ty) === BLOCK.IRON, 'a few seconds later, while there is still time to stop');
  aim(false);
  GC.gameUpdate(DT);
});

await section('Creative and the Fast Digging cheat', async () => {
  reset();
  s.difficultyId = 'creative';
  let r = dig(BLOCK.GOLD);
  ok(r.need === 0.16 && r.got && r.said !== D.needPickWords(BLOCK.GOLD), 'Creative: 0.16 s and every ore');
  s.difficultyId = 'normal';
  GC.gameUpdate(DT);
  reset();
  player.fastDig = true;
  Wld.setTile(world, tx, ty, BLOCK.GOLD);
  const inputNow = { ...makeInput(), mineTx: tx, mineTy: ty };
  const P = await load('js/player/index.js');
  P.updatePlayer(player, world, inputNow, DT, 'hand');
  ok(player.mining.need === 0.12, 'Fast Digging: 0.12 s');
  player.mining.progress = 1;
  const out = P.updatePlayer(player, world, inputNow, DT, 'hand');
  ok(out.mined && out.mined.drop === null, 'but still no gold for bare hands');
  player.fastDig = false;
});

await section('Kids mode: tap to dig', () => {
  Save.save.controlMode = 'kids';
  for (const [hot, id] of [[[], BLOCK.GOLD], [[], BLOCK.IRON], [[slot('wood_pick', 1, { durability: 50 })], BLOCK.GOLD], [[slot('iron_pick')], BLOCK.GOLD]]) {
    Nav.clearKidsQueue(input);
    reset(hot);
    Save.setAutoTool(true);
    GC.gameUpdate(DT);
    Wld.setTile(world, tx, ty, id);
    ui.toast = '';
    Nav.queueMine(input, world, tx, ty);
    let said = '';
    let frames = 0;
    for (; frames < 900 && Wld.getTile(world, tx, ty) === id; frames++) {
      GC.gameUpdate(DT);
      said ||= ui.toast;
    }
    const tool = hot[0]?.id || 'hand';
    const gets = D.getsDrop(tool, id);
    ok(frames < 900 && came(id) === gets && (gets || said === D.needPickWords(id)),
      `queued ${name(id)} with ${tool}: dug in ${(frames * DT).toFixed(2)} s, ${gets ? 'got it' : said}`);
  }
});

console.log(failed ? `\n${failed} failed` : '\nAll mining tests passed');
process.exit(failed ? 1 : 0);
