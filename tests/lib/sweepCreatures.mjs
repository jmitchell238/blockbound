/** The page's way of hatching one creature of a kind, for the creature sweeps. */
export async function creaturePage(page) {
  const eggs = await page.evaluate(async () => {
    window.__eggs = (await import('/js/content/spawneggs.js')).SPAWN_EGGS;
    return Object.keys(window.__eggs);
  });
  await page.evaluate(() => {
    const { W, B, tools, items, blocks } = window.__m;
    const s = window.__s();
    const at = window.__at;
    const tx = at.x + 2;
    const lists = () => [s.ents.animals, s.ents.critters, s.ents.hostiles, s.ents.fish];
    window.__listOf = (c) => lists().find(l => l.includes(c));
    /** A fresh arena with one of this kind hatched by a tap, or what went wrong. */
    window.__hatch = (egg) => {
      window.__reset();
      window.__mode('classic');
      const fish = window.__eggs[egg].family === 'fish';
      // A pool with sides and a bottom for a fish.
      if (fish) for (let dx = 1; dx <= 4; dx++) for (let y = at.floor; y <= at.floor + 2; y++) W.setTile(s.world, at.x + dx, y, B.WATER);
      window.__hold1(egg, 1);
      window.__tapAt(tx, fish ? at.floor : at.floor - 1, 1);
      const c = lists().flat()[0];
      s.inv.hotbar[0] = null;
      return c || `nothing hatched (${s.ui.toast})`;
    };
    window.__sound = (c) => Number.isFinite(c.x) && Number.isFinite(c.y) && c.y > 0 && c.y < s.world.h;
    window.__real = (id) => (typeof id === 'number' ? !!blocks.BLOCK_META[id] : items.itemName(id) !== id);
    window.__weapon = Object.values(tools.TOOLS).filter(x => x.weapon && !tools.DEBUG_ITEMS.includes(x.id))
      .sort((a, b) => b.damage - a.damage)[0].id;
  });
  return eggs;
}
