/**
 * Everything that can be carried: drawn as an icon, in the hand, on the hotbar
 * and in the backpack; stacked no higher than it may be; thrown down and picked
 * up again as the same thing.
 */
import { section, finish } from './lib/gamePage.mjs';
import { sweep } from './lib/sweep.mjs';
import { itemList } from './lib/sweepItems.mjs';

const t = await sweep();
const { page, report, clean } = t;
let ids;

await section('the list', async () => {
  const got = await itemList(page);
  ids = [...got.strings, ...got.blocks];
  console.log(`  ${got.strings.length} items and ${got.blocks.length} blocks`);
});

await section('drawn: icon, hotbar, hand and backpack', async () => {
  const bad = await page.evaluate((ids) => {
    const { C, hud, items } = window.__m;
    const s = window.__s();
    const at = window.__at;
    const bad = { icon: [], hotbar: [], hand: [], bag: [], errors: [] };
    window.__reset();
    const slot = hud.hudLayout(C.W, C.H, 8).slots[0];
    const hero = () => window.__shot(at.x - 1, at.floor - 3, 3, 3);
    const bare = { bar: window.__shotStage(slot), hand: hero() };
    s.ui.bagOpen = true;
    window.__render();
    const cell = s.ui.bagHit.find(h => h.kind === 'slot' && h.from === 'bag' && h.i === 0);
    if (!cell) return { ...bad, errors: [['the backpack', 'has no first slot']] };
    const emptyBag = window.__shotStage(cell);
    for (const id of ids) {
      const name = `${items.itemName(id)} [${id}]`;
      try {
        window.__reset();
        if (window.__iconPixels(id) < 40) bad.icon.push([name, 'blank']);
        window.__hold1(id);
        if (window.__differ(bare.bar, window.__shotStage(slot)) < 20) bad.hotbar.push([name, 'not seen']);
        if (window.__differ(bare.hand, hero()) < 4) bad.hand.push([name, 'not seen']);
        window.__reset();
        s.ui.bagOpen = true;
        s.inv.bag[0] = { id, count: 1 };
        if (window.__differ(emptyBag, window.__shotStage(cell)) < 20) bad.bag.push([name, 'not seen']);
      } catch (e) { bad.errors.push([name, e.message]); }
      for (const e of window.__errors()) bad.errors.push([name, e]);
    }
    return bad;
  }, ids);
  const n = ids.length;
  report('each has an icon', n, bad.icon);
  report('each shows on the hotbar', n, bad.hotbar);
  report('each shows in his hand', n, bad.hand);
  report('each shows in the backpack', n, bad.bag);
  report('nothing complained', n, bad.errors);
  await clean('drawing');
});

await section('stacked, thrown down and picked up', async () => {
  const bad = await page.evaluate((ids) => {
    const { inv: I, items, tools } = window.__m;
    const s = window.__s();
    const bad = { stack: [], join: [], drop: [], errors: [] };
    for (const id of ids) {
      const name = `${items.itemName(id)} [${id}]`;
      const one = tools.isTool(id);
      try {
        window.__reset();
        const left = I.addItem(s.inv, id, 150);
        const slots = [...s.inv.hotbar, ...s.inv.bag].filter(Boolean);
        const total = slots.reduce((a, x) => a + x.count, 0);
        if (slots.some(x => x.count > (one ? 1 : 99) || x.count < 1) || total + left !== 150 || (!one && left)) {
          bad.stack.push([name, `150 became ${slots.map(x => x.count).join('+')}, ${left} left over`]);
        }
        window.__reset();
        const a = one ? 1 : 60;
        s.inv.hotbar[0] = { id, count: a };
        s.inv.bag[0] = { id, count: a };
        I.moveOrSwap(s.inv.bag, 0, s.inv.hotbar, 0);
        const now = (s.inv.hotbar[0]?.count || 0) + (s.inv.bag[0]?.count || 0);
        if (now !== a * 2 || (s.inv.hotbar[0]?.count || 0) > (one ? 1 : 99)) bad.join.push([name, `${a}+${a} became ${now}`]);

        window.__reset();
        const count = one ? 1 : 7;
        const durability = one ? Math.max(1, (tools.TOOLS[id].durability || 4) - 3) : undefined;
        window.__hold1(id, count, durability);
        const was = JSON.stringify({ id, count, durability });
        s.input.dropStack = true;
        window.__tick(1);
        const down = s.ents.drops.filter(d => d.id === id).reduce((n, d) => n + d.count, 0);
        if (s.inv.hotbar[0] || down !== count) { bad.drop.push([name, `${down} of ${count} thrown down`]); continue; }
        for (let i = 0; i < 80 && s.ents.drops.length; i++) {
          window.__tick(1, 0.1);
          // Once it may be picked up, he steps on to it.
          const d = s.ents.drops[0];
          if (i > 25 && d) Object.assign(s.player, { x: d.x, y: window.__at.floor, vx: 0, vy: 0 });
        }
        const got = [...s.inv.hotbar, ...s.inv.bag].filter(Boolean);
        const back = got.length === 1 && JSON.stringify({ id: got[0].id, count: got[0].count, durability: got[0].durability });
        if (back !== was) bad.drop.push([name, `threw ${was}, picked up ${JSON.stringify(got)}`]);
      } catch (e) { bad.errors.push([name, e.message]); }
      for (const e of window.__errors()) bad.errors.push([name, e]);
    }
    return bad;
  }, ids);
  const n = ids.length;
  report('stacks hold', n, bad.stack);
  report('two stacks join without losing any', n, bad.join);
  report('thrown down and picked up, it is the same', n, bad.drop);
  report('nothing complained', n, bad.errors);
  await clean('stacking and dropping');
});

finish('item sweep');
