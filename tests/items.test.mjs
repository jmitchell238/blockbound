/**
 * Materials: one row is all a new one needs, each is stronger than the last
 * (gold, the soft metal, is the one exception), diamond comes from the debug
 * list and nowhere else, and in the real browser every picture is readable,
 * keeps its outline, is told apart by color and is cheap to draw.
 */
import fs from 'fs';
import http from 'http';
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
const store = {};
globalThis.localStorage ||= {
  getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; },
};

/** A material nobody has heard of. It goes in before anything reads the table. */
const RUBY = {
  id: 'ruby', name: 'Ruby', finish: 'gem',
  dark: '#6e0f2c', shade: '#a8183f', base: '#e02a58', light: '#ff8aa6', shine: '#ffe6ec', trim: '#e8b23a',
  item: 'ruby',
  tools: { pick: [11, 900, 11], axe: [10, 850, 13], shovel: [9.5, 800, 10], sword: [1.7, 1000, 36, 2.4] },
  armour: { shields: [4, 6, 5, 4], durability: 600 },
  craft: { from: 'ruby' },
  ore: { tones: { base: '#e02a58', light: '#ff8aa6', shade: '#a8183f', line: '#6e0f2c', glint: '#ffffff' } },
  rarity: 3,
};
const M = await load('js/content/materials.js');
M.MATERIALS.push(RUBY);
const KINDS = Object.keys(M.TOOL_KINDS);
const PIECES = M.PIECES;
const GEAR = [...KINDS, ...PIECES];

const T = await load('js/content/tools.js');
const { TOOLS, ITEM_NAMES, DEBUG_ITEMS } = T;
const { BLOCK } = await load('js/content/blocks.js');
const R = await load('js/content/recipes.js');
const { creativeCatalog, applyStarterKit } = await load('js/core/difficulty.js');
const { rarityOf, RARITY } = await load('js/content/rarity.js');
const I = await load('js/inventory/inventory.js');
const Art = await load('js/render/items.js');
const { heroGear, METAL } = await load('js/render/hero/gear.js');

function stubCtx() {
  const state = { calls: 0, bad: 0, depth: 0 };
  const grad = { addColorStop() {} };
  return new Proxy({ globalAlpha: 1 }, {
    get(t, k) {
      if (k === 'state') return state;
      if (k in t) return t[k];
      return (...args) => {
        state.calls++;
        if (args.some((a) => typeof a === 'number' && !Number.isFinite(a))) state.bad++;
        if (k === 'save') state.depth++;
        if (k === 'restore') state.depth--;
        return String(k).includes('Gradient') ? grad : undefined;
      };
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}

await section('A new material is one row', () => {
  ok(GEAR.every((k) => TOOLS['ruby_' + k] && ITEM_NAMES['ruby_' + k]) && ITEM_NAMES.ruby === 'Ruby', 'its tools, armor and gem exist, with names');
  ok(GEAR.every((k) => R.RECIPES.some((r) => r.id === 'ruby_' + k && r.in[0][0] === 'ruby')), 'it has recipes');
  ok(GEAR.every((k) => creativeCatalog().includes('ruby_' + k) && rarityOf('ruby_' + k) === RARITY[3]), 'it is in the Creative list, marked as rare as its row says');
  const bad = [...GEAR.map((k) => 'ruby_' + k), 'ruby'].filter((id) => {
    const g = stubCtx();
    return !(Art.drawItemArt(g, id, 0, 0, 40) && g.state.calls > 0 && !g.state.bad && g.state.depth === 0);
  });
  ok(!bad.length, 'every picture of it draws ' + bad.join(' '));
  ok(Art.itemRest('ruby_pick') === Art.itemRest('iron_pick') && Art.itemGrip('ruby_axe').gx === Art.itemGrip('iron_axe').gx, 'its tools are held like the others');
  const worn = heroGear(null, PIECES.map((p) => ({ id: 'ruby_' + p, count: 1 })));
  ok(METAL.ruby && worn.helmet === METAL.ruby && worn.chest === METAL.ruby && worn.boots === METAL.ruby, 'the hero wears its colors');
});

await section('Each material beats the one before it, but for soft gold', async () => {
  ok(M.SOFT === 'gold', 'gold is the one exception');
  const beats = (a, b) => a.power > b.power && a.durability > b.durability && a.damage > b.damage && a.reach >= b.reach;
  for (const kind of KINDS) {
    const all = M.MATERIALS.filter((m) => m.tools && m.tools[kind]);
    const ladder = all.filter((m) => m.id !== M.SOFT).map((m) => TOOLS[m.id + '_' + kind]);
    ok(ladder.slice(1).every((t, i) => beats(t, ladder[i])), kind + ': ' + ladder.map((t) => t.id.split('_')[0]).join(' < '));
    const gold = TOOLS['gold_' + kind], iron = TOOLS['iron_' + kind], diamond = TOOLS['diamond_' + kind];
    ok(gold.power > iron.power && gold.durability < iron.durability && beats(diamond, gold), kind + ': gold is quick and soon worn out; diamond beats it in every way');
    // The same through timber and stone, where the plain axes have a bonus of their own.
    for (const block of [BLOCK.STONE, BLOCK.PLANKS, BLOCK.DIRT]) {
      const speed = ladder.map((t) => I.toolPowerFor(t.id, block));
      if (!speed.slice(1).every((v, i) => v > speed[i])) ok(false, `${kind} is not quicker on block ${block}: ${speed}`);
    }
  }
  for (let slot = 0; slot < 4; slot++) {
    const ladder = M.MATERIALS.filter((m) => m.armour && m.id !== M.SOFT).map((m) => TOOLS[m.id + '_' + PIECES[slot]]);
    ok(ladder.slice(1).every((t, i) => t.armour.shields > ladder[i].armour.shields && t.durability > ladder[i].durability), PIECES[slot] + ': stronger and longer lasting');
    const gold = TOOLS['gold_' + PIECES[slot]], iron = TOOLS['iron_' + PIECES[slot]], diamond = TOOLS['diamond_' + PIECES[slot]];
    ok(gold.durability < iron.durability && diamond.armour.shields > gold.armour.shields && diamond.durability > gold.durability, PIECES[slot] + ': diamond beats gold too');
  }
  const W = 'gold';
  ok(JSON.stringify([TOOLS[W + '_pick'].power, TOOLS[W + '_pick'].durability, TOOLS[W + '_sword'].damage, TOOLS[W + '_chestplate'].armour.shields, TOOLS[W + '_boots'].durability]) === '[7.5,200,27,4,120]', 'gold keeps its numbers');
  const Wear = await load('js/interact/wear.js');
  const set = (m) => Wear.shieldCount(PIECES.map((p) => ({ id: m + '_' + p })));
  ok(set('diamond') > set('gold') && set('gold') > set('iron') && set('iron') > set('copper'), `full sets: ${['copper', 'iron', 'gold', 'diamond'].map(set)}`);
});

await section('Diamond comes from the debug list and nowhere else', async () => {
  ok(DEBUG_ITEMS.length === 8 && GEAR.every((k) => DEBUG_ITEMS.includes('diamond_' + k)), 'all eight pieces are on the list');
  ok(DEBUG_ITEMS.every((id) => TOOLS[id] && ITEM_NAMES[id] && !I.canStack(id) && Art.hasItemArt(id)), 'each is a real item with a name and a picture');
  const barred = new Set([...DEBUG_ITEMS, 'diamond']);
  const found = [];
  const look = (where, id) => { if (barred.has(id)) found.push(where + ':' + id); };
  for (const r of [...R.RECIPES, ...R.BENCH_UPGRADES]) [r.out[0], ...r.in.map((x) => x[0])].forEach((id) => look('recipe', id));
  R.SMELTS.forEach((s) => look('smelt', s.out));
  const Loot = await load('js/content/loot.js');
  Loot.LOOT.flat().forEach(([id]) => look('loot', id));
  Loot.RARE.forEach((id) => look('rare', id));
  let seed = 1;
  const rng = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (let n = 0; n < 4000; n++) {
    const slots = Loot.rollLoot(rng, n % 80);
    Loot.addRare(rng, slots, n % 80);
    slots.forEach((s) => s && look('chest', s.id));
  }
  const { VILLAGERS, everyTrade } = await load('js/content/villagers.js');
  const { EAST_TRADES } = await load('js/content/eastFolk.js');
  for (const t of everyTrade([...VILLAGERS.flatMap((v) => v.trades), ...Object.values(EAST_TRADES).flat()])) { look('trade', t.give[0]); look('trade', t.get[0]); }
  creativeCatalog().forEach((id) => look('creative', id));
  for (const d of ['creative', 'easy', 'normal', 'hard']) {
    const inv = I.makeInventory();
    applyStarterKit(inv, d);
    [...inv.hotbar, ...inv.bag].forEach((s) => s && look('starter', s.id));
  }
  ok(!found.length, 'no recipe, chest, villager, Creative list or starter kit has it ' + found.slice(0, 4).join(' '));
  // Nothing else in the game may name one outright (fishing treasure, builds, spawns).
  const named = [];
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return walk(p);
    if (e.name.endsWith('.js') && e.name !== 'materials.js' && /['"`]diamond(_[a-z]+)?['"`]/.test(fs.readFileSync(p, 'utf8'))) named.push(e.name);
  });
  walk(path.join(root, 'js'));
  // The rarity mark shaped like a diamond is named in two; the other two are the debug menu.
  const allowed = ['rarity.js', 'hudDraw.js', 'debug.js', 'debugTools.js'];
  ok(named.every((f) => allowed.includes(f)), 'no code but the debug menu hands it out by name ' + named.join(' '));
});

await section('Diamond is saved and loaded, held and worn', () => {
  const inv = I.makeInventory();
  inv.hotbar[0] = { id: 'diamond_pick', count: 1, durability: 123 };
  inv.bag[3] = { id: 'diamond_sword', count: 1, durability: 900 };
  inv.worn = PIECES.map((p, i) => ({ id: 'diamond_' + p, count: 1, durability: 40 + i }));
  const back = I.deserializeInv(JSON.parse(JSON.stringify(I.serializeInv(inv))));
  ok(back.hotbar[0].id === 'diamond_pick' && back.hotbar[0].durability === 123 && back.bag[3].id === 'diamond_sword', 'in the hotbar and backpack');
  ok(back.worn.every((s, i) => s && s.id === 'diamond_' + PIECES[i] && s.durability === 40 + i), 'on the hero');
});

// ─── The pictures themselves, in the real browser ───────────────────────────

await section('Pictures at 40 px', async () => {
  let chromium;
  try { ({ chromium } = await import('playwright-core')); } catch { console.log('  (skipped: no playwright-core)'); return; }
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (rel === '/') { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><body>'); return; }
    fs.readFile(path.join(root, rel), (err, data) => {
      if (err) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'content-type': rel.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' });
      res.end(data);
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const got = await page.evaluate(async (ruby) => {
      const M = await import('/js/content/materials.js');
      M.MATERIALS.push(ruby);
      const Icons = await import('/js/render/iconCache.js');
      const Tiles = await import('/js/render/tiles.js');
      const SIZE = 40;
      const pixels = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const kinds = [...Object.keys(M.TOOL_KINDS), ...M.PIECES];
      const pairs = [];
      const faint = [];
      const shapes = [];
      for (const kind of kinds) {
        const rows = M.MATERIALS.filter((m) => (M.PIECES.includes(kind) ? m.armour : m.tools && m.tools[kind]));
        const pics = rows.map((m) => ({ m: m.id, gem: m.finish === 'gem', d: pixels(Icons.getItemCanvas(m.id + '_' + kind, SIZE)) }));
        for (const a of pics) {
          // Readable: much of the picture stands well clear of its dark line.
          let solid = 0, bright = 0;
          for (let i = 0; i < a.d.length; i += 4) {
            if (a.d[i + 3] < 200) continue;
            solid++;
            if (0.3 * a.d[i] + 0.59 * a.d[i + 1] + 0.11 * a.d[i + 2] > 100) bright++;
          }
          if (solid < SIZE * SIZE * 0.2 || bright < solid * 0.2) faint.push(a.m + '_' + kind + ' ' + solid + '/' + bright);
        }
        for (let i = 0; i < pics.length; i++) {
          for (let j = i + 1; j < pics.length; j++) {
            const a = pics[i], b = pics[j];
            let solid = 0, differ = 0, edge = 0;
            for (let k = 0; k < a.d.length; k += 4) {
              const inA = a.d[k + 3] > 128, inB = b.d[k + 3] > 128;
              if (inA !== inB) edge++;
              if (!inA && !inB) continue;
              solid++;
              if (Math.hypot(a.d[k] - b.d[k], a.d[k + 1] - b.d[k + 1], a.d[k + 2] - b.d[k + 2]) > 30) differ++;
            }
            pairs.push({ name: `${a.m}/${b.m} ${kind}`, share: differ / solid });
            shapes.push({ name: `${a.m}/${b.m} ${kind}`, share: edge / solid });
          }
        }
      }
      // Ingots and gems, and each ore's nuggets.
      const items = M.MATERIALS.filter((m) => m.item).every((m) => !!Icons.getItemCanvas(m.item, SIZE));
      const ores = M.MATERIALS.filter((m) => m.ore).map((m) => {
        const c = Tiles.makeCanvas(Tiles.TILE_PX * Tiles.PATCH, Tiles.TILE_PX * Tiles.PATCH);
        Tiles.paintOre(c.getContext('2d'), 7, m.ore.tones);
        return c.toDataURL();
      });
      // Time and memory: every icon fresh at two sizes, then many sizes.
      const ids = M.MATERIALS.flatMap((m) => M.gearIds(m));
      // Each beside a fixed piece of drawing, so a busy computer slows both alike.
      const yard = () => {
        const c = Tiles.makeCanvas(96, 96);
        const g = c.getContext('2d');
        for (let i = 0; i < 400; i++) {
          g.fillStyle = `hsl(${i % 360},60%,50%)`;
          g.beginPath();
          g.ellipse(48, 48, 10 + i % 37, 8 + i % 29, i, 0, 7);
          g.fill();
        }
        pixels(c);
      };
      const timed = (f) => { const t = performance.now(); f(); return performance.now() - t; };
      const middle = (list) => list.sort((x, y) => x - y)[list.length >> 1];
      yard();
      const ratios = [];
      for (const id of ids) for (const px of [64, 96]) {
        const near = Math.max(0.05, timed(yard));
        ratios.push(timed(() => pixels(Icons.getItemCanvas(id, px))) / near);
      }
      const each = middle(ratios);
      for (let px = 49; px < 200; px++) for (const id of ids.slice(0, 6)) Icons.getItemCanvas(id, px);
      const same = Icons.getItemCanvas('iron_pick', 97) === Icons.getItemCanvas('iron_pick', 100);
      return { pairs, faint, shapes, items, ores: new Set(ores).size === ores.length, each, held: Icons.iconCacheSize(), same, count: pairs.length };
    }, RUBY);
    ok(!got.faint.length, 'every tool and armor piece reads clearly ' + got.faint.slice(0, 4).join(', '));
    got.pairs.sort((a, b) => a.share - b.share);
    ok(got.pairs[0].share > 0.15, `materials are told apart by color (closest: ${got.pairs[0].name}, ${Math.round(got.pairs[0].share * 100)}% of it differs, of ${got.count} pairs)`);
    got.shapes.sort((a, b) => b.share - a.share);
    ok(got.shapes[0].share < 0.06, `a material never changes the outline (most: ${got.shapes[0].name}, ${(got.shapes[0].share * 100).toFixed(1)}%)`);
    ok(got.items && got.ores, 'every ingot, gem and ore draws, no two ores alike');
    ok(got.each < 1.2, `a new icon takes ${got.each.toFixed(2)} times a fixed drawing`);
    ok(got.held <= 160 && got.same, `the icon cache stays small (${got.held}) and nearby sizes share a picture`);
  } finally {
    await browser?.close();
    server.close();
  }
});

console.log(failed ? `\n${failed} FAILED` : '\nAll item tests passed');
process.exit(failed ? 1 : 0);
