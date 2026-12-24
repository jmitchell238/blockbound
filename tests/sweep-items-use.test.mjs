/**
 * Every item used on the air, the ground, water and a creature, by tap, click,
 * the Use and Hit buttons and the Eat key: no error, and no count that is
 * nothing, less than nothing or more than before.
 */
import { section, finish } from './lib/gamePage.mjs';
import { sweep } from './lib/sweep.mjs';
import { itemList } from './lib/sweepItems.mjs';

const t = await sweep();
const { page, report, clean } = t;
let ids;

await section('the list', async () => { ids = (await itemList(page)).strings; });

await section('used on everything, every way', async () => {
  const got = await page.evaluate((ids) => {
    const { W, B, items, tools, animals, safety } = window.__m;
    const s = window.__s();
    const at = window.__at;
    const bad = { count: [], shut: [], eat: [], errors: [] };
    const tx = at.x + 2;
    const targets = [
      ['the air', at.floor - 1, () => {}],
      ['the ground', at.floor, () => {}],
      ['water', at.floor, () => { for (const x of [tx, tx + 1]) for (const y of [at.floor, at.floor + 1]) W.setTile(s.world, x, y, B.WATER); }],
      ['a sheep', at.floor - 1, () => {
        const a = animals.makeAnimal('sheep', tx + 0.5, at.floor);
        Object.assign(a, { timer: 1e9, state: 'idle' });
        s.ents.animals.push(a);
      }],
    ];
    const ways = [
      ['tapped', 'kids', (y) => window.__tapAt(tx, y, 30)],
      ['clicked', 'classic', (y) => window.__tapAt(tx, y, 4)],
      ['used with F', 'classic', () => { s.input.usePressed = true; window.__tick(4); }],
      ['swung', 'classic', () => { s.input.attackPressed = true; window.__tick(4); }],
      ['eaten', 'classic', () => { s.input.eatPressed = true; window.__tick(4); }],
    ];
    let uses = 0;
    for (const id of ids) {
      const name = `${items.itemName(id)} [${id}]`;
      const one = tools.isTool(id);
      for (const [what, y, make] of targets) {
        for (const [how, mode, use] of ways) {
          // The last one of a stack as well as one of several.
          for (const count of one ? [1] : [1, 5]) {
            const where = `${name} ${how} on ${what}`;
            try {
              window.__reset();
              window.__mode(mode);
              make();
              window.__hold1(id, count);
              // Hungry and hurt, so food has work to do.
              Object.assign(s.player, { hunger: 30, hp: 50 });
              use(y);
              uses++;
              window.__render();
              const all = [...s.inv.hotbar, ...s.inv.bag, ...s.inv.worn, ...s.ents.drops].filter(Boolean);
              for (const it of all) {
                if (!Number.isInteger(it.count) || it.count < 1 || it.count > 99
                    || (it.durability != null && !(Number.isFinite(it.durability) && it.durability >= 0))) {
                  bad.count.push([where, `left ${JSON.stringify(it)}`]);
                }
              }
              const have = all.filter(it => it.id === id).reduce((n, it) => n + it.count, 0);
              if (have > count) bad.count.push([where, `${count} became ${have}`]);
              // So that this sweep is known to use things at all: hungry, he eats.
              if (tools.FOOD[id] && how === 'eaten' && have !== count - 1) bad.eat.push([where, `${count} became ${have}`]);
              const stuck = window.__close();
              if (stuck) bad.shut.push([where, stuck]);
              if (safety.openWindow(s.ui)) window.__shut();
            } catch (e) { bad.errors.push([where, e.message]); }
            for (const e of window.__errors()) bad.errors.push([where, e]);
          }
        }
      }
    }
    return { bad, uses };
  }, ids);
  report('counts stay sound', got.uses, got.bad.count);
  report('every food can be eaten', got.uses, got.bad.eat);
  report('every window it opens shuts again', got.uses, got.bad.shut);
  report('nothing complained', got.uses, got.bad.errors);
  await clean('using items');
});

finish('item use sweep');
