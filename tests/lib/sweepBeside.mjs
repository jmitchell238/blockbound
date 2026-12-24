/** Half of the neighbour sweep, so the two halves run side by side. */
import { section, finish } from './gamePage.mjs';
import { sweep } from './sweep.mjs';
import { blockList } from './sweepBlocks.mjs';

export async function beside(half) {
  const t = await sweep();
  const { page, report, clean } = t;
  let list;

  await section('the list', async () => { list = await blockList(page); });

  await section('everything round it dug away, then flooded', async () => {
    const got = await page.evaluate((ids) => {
      const { W, B, blocks } = window.__m;
      const s = window.__s();
      const bad = { half: [], count: [], errors: [] };
      let digs = 0;
      const count = (id) => [...window.__cells().values()].filter(v => v === id).length;
      for (const id of ids) {
        const name = window.__name(id);
        try {
          const first = window.__put(id);
          if (typeof first === 'string') continue;
          const taken = new Set(first.map(c => c.x + ',' + c.y));
          const beside = new Map();
          for (const c of first) {
            for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) {
              const x = c.x + dx;
              const y = c.y + dy;
              if (!taken.has(x + ',' + y)) beside.set(x + ',' + y, [x, y]);
            }
          }
          // Something to dig that is not the thing itself.
          const other = id === B.DIRT ? B.STONE : B.DIRT;
          for (const [x, y] of beside.values()) {
            const cells = window.__put(id);
            if (typeof cells === 'string') break;
            W.setTile(s.world, x, y, other);
            // A portal's far side is past his reach: he steps round to it.
            if (x - window.__at.x > 3) s.player.x = x + 1.5;
            window.__tick(2);
            digs++;
            if (!window.__digWell(x, y)) { bad.count.push([name, `the block at ${x - cells[0].x},${y - cells[0].y} would not dig`]); continue; }
            window.__tick(14);
            const have = window.__goods()[id] || 0;
            const gravity = blocks.BLOCK_META[id].gravity;
            const standing = cells.filter(c => W.getTile(s.world, c.x, c.y) === c.id).length;
            // Sand and snow may have fallen into the hole, still one block.
            const whole = gravity ? count(id) === 1 : standing === cells.length;
            const gone = gravity ? count(id) === 0 : standing === 0;
            const where = `after digging ${x - cells[0].x},${y - cells[0].y} from it`;
            if (!whole && !gone) bad.half.push([name, `${standing} of ${cells.length} cells ${where}`]);
            // Five of them: four in hand and one in the world, or given back.
            else if (have !== (whole || blocks.BLOCK_META[id].drops == null && cells.length === 1 ? 4 : 5)) {
              bad.count.push([name, `has ${have} ${where}, ${whole ? 'still standing' : 'gone'}`]);
            }
          }
          const cells = window.__put(id);
          if (typeof cells !== 'string') {
            const round = [...beside.values()].filter(([, y]) => y < window.__at.floor);
            // All at once: water running on is slow to work out.
            for (const fill of [B.WATER, B.AIR]) {
              for (const [x, y] of round) W.setTile(s.world, x, y, fill);
              window.__tick(8);
            }
            window.__render();
          }
        } catch (e) { bad.errors.push([name, e.message]); }
        for (const e of window.__errors()) bad.errors.push([name, e]);
      }
      return { bad, digs };
    }, list.carried.filter((_, i) => i % 2 === half));
    const n = got.digs;
    report('it never leaves half of itself', n, got.bad.half);
    report('it is never lost or doubled', n, got.bad.count);
    report('nothing complained', n, got.bad.errors);
    await clean('neighbours');
  });

}
