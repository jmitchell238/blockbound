/**
 * Every block he can carry, once it is down: tapped and used with F, and any
 * window that opens shut again.
 */
import { section, finish } from './lib/gamePage.mjs';
import { sweep, ok } from './lib/sweep.mjs';
import { blockList } from './lib/sweepBlocks.mjs';

const t = await sweep();
const { page, report, clean } = t;
let list;

await section('the list', async () => { list = await blockList(page); });

await section('tapped and used', async () => {
  const got = await page.evaluate((ids) => {
    const { blocks, B, safety } = window.__m;
    const s = window.__s();
    const bad = { open: [], shut: [], errors: [] };
    let opened = 0;
    for (const id of ids) {
      const name = window.__name(id);
      try {
        const ways = [
          ['a click', 'classic', (x, y) => window.__tapAt(x, y, 4)],
          ['a tap', 'kids', (x, y) => window.__tapAt(x, y, 60)],
          ['F', 'classic', () => { s.input.usePressed = true; window.__tick(4); }],
        ];
        for (const [how, mode, use] of ways) {
          const cells = window.__put(id, mode);
          if (typeof cells === 'string') { bad.open.push([name, cells]); break; }
          s.inv.selected = 1;
          // Night, so a bed can be slept in.
          if (blocks.BLOCK_META[id].interact === 'bed') s.timeOfDay = 0.02;
          const x = cells.find(c => c.id === id)?.x ?? cells[0].x;
          use(x, cells[0].y);
          window.__render();
          const win = safety.openWindow(s.ui) || (s.ui.signEdit ? 'sign' : null);
          if (win) opened++;
          const stuck = window.__close();
          if (stuck) bad.shut.push([`${name} after ${how}`, stuck]);
          // A thing that opens something does so for every way of asking.
          const does = blocks.BLOCK_META[id].interact;
          if (['chest', 'craft', 'furnace', 'sign', 'house', 'portal'].includes(does) && !win) {
            bad.open.push([`${name} after ${how}`, 'nothing opened']);
          }
          for (const e of window.__errors()) bad.errors.push([`${name} ${how}`, e]);
        }
      } catch (e) { bad.errors.push([name, e.message]); }
      for (const e of window.__errors()) bad.errors.push([name, e]);
    }
    return { bad, opened };
  }, list.carried);
  const n = list.carried.length;
  console.log(`  ${got.opened} windows opened`);
  report('what opens something does', n, got.bad.open);
  report('every window it opens shuts again', n, got.bad.shut);
  report('nothing complained', n, got.bad.errors);
  await clean('using');
});

finish('block use sweep');
