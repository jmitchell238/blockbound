/**
 * Every recipe, smelt and bench upgrade, made through the Craft window: with
 * just the ingredients and its station it is made, takes exactly that and gives
 * exactly what it says; short of one thing, or with no station, nothing happens.
 * Everything can be got in the end, and every fold in the menus opens.
 */
import { section, finish } from './lib/gamePage.mjs';
import { sweep, leftOut, ok } from './lib/sweep.mjs';

const t = await sweep();
const { page, report, clean } = t;

/** Recipes no window offers, and why. */
const NOT_OFFERED = { bucket_water: 'water is scooped with the Bucket, not made' };
/** Got only by playing, with nothing in the game's tables to say so. */
const FOUND = { fish: 'caught with the rod', apple: 'falls from leaves' };

await page.evaluate(async () => {
  const load = (p) => import('/js/' + p);
  const m = window.__m;
  Object.assign(m, {
    unlocks: await load('interact/unlocks.js'), families: await load('content/families.js'),
    crafting: await load('interact/crafting.js'), queue: await load('interact/craftQueue.js'),
  });
});

await section('the list', async () => {
  const got = await page.evaluate((named) => {
    const { recipes, items, blocks, B } = window.__m;
    const all = [...recipes.RECIPES, ...recipes.BENCH_UPGRADES];
    const real = (id) => (typeof id === 'number' ? !!blocks.BLOCK_META[id] && id !== B.AIR : items.itemName(id) !== id);
    const unreal = all.flatMap(r => [...r.in.map(i => [i[0], i[1]]), r.out]
      .filter(([id, n]) => !real(id) || !(Number.isInteger(n) && n > 0)).map(([id, n]) => [r.id, `${n} of ${id}`]));
    const ids = all.map(r => r.id);
    return {
      count: all.length, unreal,
      twice: ids.filter((id, i) => ids.indexOf(id) !== i).map(id => [id, 'listed twice']),
      real: recipes.RECIPES.filter(r => named[r.id] && r.hidden).map(r => r.id),
      lost: recipes.RECIPES.filter(r => r.hidden && !named[r.id]).map(r => r.id),
      smelts: recipes.SMELTS.filter(x => !recipes.RECIPES.some(r => r.station === 'furnace' && r.out[0] === x.out
        && r.out[1] === (x.outCount || 1) && r.in.some(([id]) => id === x.in) && r.in.some(([id]) => id === x.fuel)))
        .map(x => [items.itemName(x.out), 'no furnace recipe for this smelt']),
      smeltCount: recipes.SMELTS.length,
    };
  }, NOT_OFFERED);
  leftOut('recipe', NOT_OFFERED, (n) => got.real.includes(n));
  ok(!got.lost.length, 'no other recipe is hidden' + (got.lost.length ? ': ' + got.lost.join(', ') : ''));
  report('uses and gives only real things, in whole numbers', got.count, got.unreal);
  report('each name is used once', got.count, got.twice);
  report('each smelt can be done at a furnace', got.smeltCount, got.smelts);
});

await section('made in the window, and not made when short', async () => {
  const got = await page.evaluate((named) => {
    const { recipes, items, blocks, inv: I, tools, W, B, G, safety } = window.__m;
    const s = window.__s();
    const at = window.__at;
    const bad = { made: [], exact: [], short: [], station: [], wood: [], errors: [] };
    const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
    const STATIONS = {
      hand: [null], workbench: [B.WORKBENCH, B.BENCH2, B.BENCH3], bench2: [B.BENCH2, B.BENCH3], bench3: [B.BENCH3],
      furnace: [B.FURNACE], cook: [B.CAMPFIRE, B.FURNACE],
    };
    /** Stations that must not do. */
    const WRONG = { hand: [], workbench: [null], bench2: [null, B.WORKBENCH], bench3: [null, B.BENCH2], furnace: [null], cook: [null] };
    const need = (r) => r.in.reduce((o, [id, n]) => ({ ...o, [id]: (o[id] || 0) + n }), {});
    /** Open the window on `r` with `have` in pocket and press its button. */
    const attempt = (r, station, have, upgrade) => {
      window.__reset();
      window.__mode('classic');
      if (station != null) W.setTile(s.world, at.x - 1, at.floor - 1, station);
      for (const [id, n] of Object.entries(have)) {
        const key = /^\d+$/.test(id) ? Number(id) : id;
        if (n > 0) I.addItem(s.inv, key, n);
      }
      // Everything about it has been seen before, so it is on the list.
      for (const [id] of r.in) s.world.meta.known[id] = 1;
      s.world.meta.known[r.out[0]] = 1;
      Object.assign(s.ui, { craftOpen: true, craftSelected: r.id, craftTab: 'all', craftWood: r.wood || 'oak', craftCanOnly: false, craftScroll: 0, benchAt: null });
      window.__tick(2);
      window.__render();
      const hit = (s.ui.craftHit || []).find(h => (upgrade ? h.kind === 'doUpgrade' : h.kind === 'craft' && h.recipe.id === r.id));
      if (hit) {
        for (const phase of ['down', 'up']) G.gameUiPointer(hit.x + hit.w / 2, hit.y + hit.h / 2, phase, { touch: true });
        for (let i = 0; i < 200 && s.craftQ?.jobs.length; i++) window.__tick(1, 0.1);
      }
      return { hit: !!hit, have: window.__tally(), toast: s.ui.toast };
    };
    let n = 0;
    const run = (r, upgrade) => {
      const want = need(r);
      const out = upgrade ? {} : { [r.out[0]]: r.out[1] };
      // A bench is only made better from the level below.
      const stations = upgrade ? [r.from] : STATIONS[r.station];
      const wrongs = upgrade ? [null] : WRONG[r.station];
      for (const station of stations) {
        const a = attempt(r, station, want, upgrade);
        if (!a.hit) { bad.made.push([r.id, `no button at ${station}`]); continue; }
        if (upgrade) {
          if (W.getTile(s.world, at.x - 1, at.floor - 1) !== r.out[0]) bad.made.push([r.id, `bench not changed (${a.toast})`]);
        } else if (!a.have[r.out[0]]) bad.made.push([r.id, `not made at ${station} (${a.toast})`]);
        if (!same(a.have, out)) bad.exact.push([r.id, `has ${JSON.stringify(a.have)}, wants ${JSON.stringify(out)}`]);
        if (!upgrade && tools.isTool(r.out[0])) {
          const it = [...s.inv.hotbar, ...s.inv.bag].find(x => x?.id === r.out[0]);
          if (it && it.durability !== tools.TOOLS[r.out[0]].durability) bad.exact.push([r.id, 'the new tool is not whole']);
        }
      }
      const station = stations[0];
      for (const id of Object.keys(want)) {
        const less = { ...want, [id]: want[id] - 1 };
        const a = attempt(r, station, less, upgrade);
        const kept = Object.fromEntries(Object.entries(less).filter(([, c]) => c > 0));
        if (!same(a.have, kept)) bad.short.push([r.id, `one ${id} short: ${JSON.stringify(a.have)}`]);
      }
      for (const wrong of wrongs) {
        const a = attempt(r, wrong, want, upgrade);
        if (!same(a.have, want)) bad.station.push([r.id, `made at ${wrong}`]);
      }
      // Where any wood will do, another wood does.
      const loose = r.in.filter(([id, , exact]) => !exact && (id === B.PLANKS || id === B.WOOD));
      if (loose.length && !upgrade) {
        const other = { ...want };
        for (const [id] of loose) {
          delete other[id];
          other[id === B.PLANKS ? B.PINE_PLANKS : B.PINE_WOOD] = want[id];
        }
        const a = attempt(r, station, other, upgrade);
        if (!a.have[r.out[0]]) bad.wood.push([r.id, `not made of pine (${a.toast})`]);
      }
    };
    for (const [list, upgrade] of [[recipes.RECIPES, false], [recipes.BENCH_UPGRADES, true]]) {
      for (const r of list) {
        if (named[r.id]) continue;
        n++;
        try {
          if (!STATIONS[r.station]) bad.made.push([r.id, `unknown station ${r.station}`]);
          else run(r, upgrade);
        } catch (e) { bad.errors.push([r.id, e.message]); }
        for (const e of window.__errors()) bad.errors.push([r.id, e]);
      }
    }
    return { bad, n };
  }, NOT_OFFERED);
  report('each is made', got.n, got.bad.made);
  report('it takes exactly its ingredients and gives exactly what it says', got.n, got.bad.exact);
  report('one thing short, nothing is taken or made', got.n, got.bad.short);
  report('without its station it is not made', got.n, got.bad.station);
  report('any wood does where any will', got.n, got.bad.wood);
  report('nothing complained', got.n, got.bad.errors);
  await clean('crafting');
});

await section('everything can be got in the end', async () => {
  const got = await page.evaluate(async (found) => {
    const load = (p) => import('/js/' + p);
    const { ANIMALS } = await load('entities/animals.js');
    const { CROPS } = await load('content/crops.js');
    const { recipes, items, blocks, B, diff } = window.__m;
    const all = [...recipes.RECIPES, ...recipes.BENCH_UPGRADES].filter(r => !r.hidden);
    const made = new Set(all.map(r => r.out[0]));
    // A block nothing makes is one the world is made of.
    const have = new Set(diff.creativeCatalog().filter(id => typeof id === 'number' && !made.has(id)));
    for (const m of Object.values(blocks.BLOCK_META)) if (typeof m.drops === 'string') have.add(m.drops);
    for (const a of Object.values(ANIMALS)) if (a.gift) have.add(a.gift);
    for (const c of Object.values(CROPS)) { have.add(c.seed); for (const [id] of c.gives || []) have.add(id); }
    for (const id of Object.keys(found)) have.add(id);
    const at = { workbench: B.WORKBENCH, bench2: B.BENCH2, bench3: B.BENCH3, furnace: B.FURNACE, cook: B.CAMPFIRE };
    // Made from those, again and again until nothing new comes.
    let more = true;
    while (more) {
      more = false;
      for (const r of all) {
        if (have.has(r.out[0]) || (at[r.station] && !have.has(at[r.station]))) continue;
        if (r.in.every(([id]) => have.has(id))) { have.add(r.out[0]); more = true; }
      }
    }
    return {
      n: all.length,
      lost: all.filter(r => !have.has(r.out[0])).map(r => [r.id, 'needs ' + r.in.map(([id]) => id).filter(id => !have.has(id)).map(items.itemName).join(', ')]),
      real: Object.keys(found).filter(id => items.itemName(id) !== id),
    };
  }, FOUND);
  leftOut('thing only found', FOUND, (n) => got.real.includes(n));
  report('no recipe waits on something that cannot be got', got.n, got.lost);
});

await section('every fold in the Craft and Creative windows opens', async () => {
  const got = await page.evaluate(() => {
    const { recipes, items, diff, families, unlocks } = window.__m;
    const s = window.__s();
    const bad = { craft: [], creative: [], empty: [], errors: [] };
    const catalog = diff.creativeCatalog();
    for (const f of families.FAMILIES) {
      if (!catalog.some(id => families.familyOfItem(id) === f)) bad.empty.push([f.id, 'nothing is in this family']);
    }
    /** Every tap a window offers, from its top to its end, with each fold opened. */
    const walk = (scroll, open, hitList) => {
      const hits = [];
      const folds = new Set();
      const look = () => {
        let last = -1;
        for (let row = 0; row < 400; row++) {
          s.ui[scroll] = row;
          window.__render();
          // The window holds the row inside its list.
          if (s.ui[scroll] === last) break;
          last = s.ui[scroll];
          for (const h of s.ui[hitList]) {
            hits.push(h);
            if (h.kind === 'family') folds.add(h.fam);
          }
        }
      };
      s.ui[open] = null;
      look();
      const done = new Set();
      for (let fold; (fold = [...folds].find(f => !done.has(f)));) {
        done.add(fold);
        s.ui[open] = fold;
        look();
      }
      return hits;
    };
    window.__reset();
    for (const r of recipes.RECIPES) {
      for (const [id] of r.in) s.world.meta.known[id] = 1;
      s.world.meta.known[r.out[0]] = 1;
    }
    Object.assign(s.ui, { craftOpen: true, craftSelected: null, craftTab: 'all', craftCanOnly: false });
    const offered = new Set(walk('craftScroll', 'craftFamily', 'craftHit').filter(h => h.kind === 'select').map(h => unlocks.familyOf(recipes.RECIPES.find(r => r.id === h.id) || { id: h.id })));
    const wanted = recipes.RECIPES.filter(r => !r.hidden);
    for (const r of wanted) if (!offered.has(unlocks.familyOf(r))) bad.craft.push([r.id, 'no slot in the Craft window']);
    window.__shut();
    const was = s.ui.creative;
    Object.assign(s.ui, { creative: true, creativeOpen: true, creativeTab: 'all', creativeQuery: '' });
    const given = new Set(walk('creativeScroll', 'familyOpen', 'creativeHit').filter(h => h.kind === 'give').map(h => h.id));
    for (const id of catalog) if (!given.has(id)) bad.creative.push([items.itemName(id), 'no slot in the Creative window']);
    s.ui.creative = was;
    window.__shut();
    bad.errors = window.__errors().map(e => ['the windows', e]);
    return { bad, n: wanted.length, items: catalog.length, folds: families.FAMILIES.length };
  });
  report('every family has a member', got.folds, got.bad.empty);
  report('every recipe has a slot to tap', got.n, got.bad.craft);
  report('everything in Creative has a slot to tap', got.items, got.bad.creative);
  report('nothing complained', got.n, got.bad.errors);
  await clean('folds');
});

finish('recipe sweep');
