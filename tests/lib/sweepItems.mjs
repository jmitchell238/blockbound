/** Every item the game knows, by name or block number. */
import { leftOut, ok } from './sweep.mjs';

const NOT_ITEMS = { hand: 'bare hands, never carried' };

export async function itemList(page) {
  const got = await page.evaluate(async (named) => {
    const { tools, items, diff, B } = window.__m;
    const load = (p) => import('/js/' + p);
    const eggs = (await load('content/spawneggs.js')).SPAWN_EGG_IDS;
    const walls = (await load('content/walls.js')).WALL_ITEMS;
    const catalog = diff.creativeCatalog();
    const known = new Set([...Object.keys(tools.ITEM_NAMES), ...Object.keys(tools.TOOLS), ...Object.keys(tools.FOOD),
      ...eggs, ...walls, ...catalog.filter(id => typeof id === 'string')]);
    return {
      strings: [...known].filter(id => !named[id]),
      blocks: catalog.filter(id => typeof id === 'number'),
      real: Object.keys(named).filter(id => known.has(id)),
      nameless: [...known].filter(id => !named[id] && items.itemName(id) === id),
    };
  }, NOT_ITEMS);
  leftOut('item', NOT_ITEMS, (n) => got.real.includes(n));
  ok(!got.nameless.length, 'every item has a name of its own' + (got.nameless.length ? ': not ' + got.nameless.join(', ') : ''));
  return got;
}
