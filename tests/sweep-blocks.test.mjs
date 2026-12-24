/**
 * Every block he can carry: put down by a tap on a spot that suits it, drawn as
 * an icon and in the world, dug again with a fitting tool, and nothing lost,
 * doubled or left behind.
 */
import { section, finish } from './lib/gamePage.mjs';
import { sweep, ok } from './lib/sweep.mjs';
import { blockList } from './lib/sweepBlocks.mjs';

const t = await sweep();
const { page, report, clean } = t;
let list;

await section('the list', async () => {
  list = await blockList(page);
  console.log(`  ${list.carried.length} carried of ${list.all} blocks`);
});

await section('put down and drawn, both ways of playing, and turned', async () => {
  const bad = await page.evaluate((ids) => {
    const { W, turn, parts } = window.__m;
    const s = window.__s();
    const { tx, ty } = window.__target;
    const bad = { place: [], icon: [], draw: [], modes: [], turned: [], errors: [] };
    const cells = () => window.__shot(tx - 1, ty - 3, 4, 5);
    const look = () => { s.cam.x = window.__at.x + 0.5; s.cam.y = window.__at.floor - 2; s.particles.list.length = 0; s.ui.toastT = 0; };
    /** What the game noted about a placing, which must not depend on how he plays. */
    const noted = () => JSON.stringify([s.world.meta.villagers, s.world.meta.torchFacing, s.world.meta.lanternMode,
      Object.keys(s.world.meta.chests), s.world.meta.turned]);
    for (const id of ids) {
      const name = window.__name(id);
      try {
        const pixels = window.__iconPixels(id);
        if (pixels < 40) bad.icon.push([name, pixels + ' pixels']);
        if (!window.__ready(id)) { bad.place.push([name, 'nowhere suits it']); continue; }
        window.__hold1(id, 5);
        look();
        const bare = cells();
        const notes = {};
        for (const mode of ['classic', 'kids']) {
          const put = window.__put(id, mode);
          if (typeof put === 'string') { bad.place.push([`${name} ${mode}`, put]); continue; }
          if (s.inv.hotbar[0]?.count !== 4) bad.place.push([`${name} ${mode}`, `holds ${s.inv.hotbar[0]?.count} of 5 after one`]);
          notes[mode] = noted();
          if (mode === 'classic') {
            look();
            const n = window.__differ(bare, cells());
            if (n < 8) bad.draw.push([name, n + ' pixels in the world']);
          }
        }
        if (notes.classic && notes.kids && notes.classic !== notes.kids) bad.modes.push([name, `${notes.classic} by click, ${notes.kids} by tap`]);
        if (turn.isTurnable(id)) {
          const put = window.__put(id, 'classic', true);
          if (typeof put === 'string') bad.turned.push([name, put]);
          else if (!put.some(c => turn.isFacingLeft(s.world, c.x, c.y))) bad.turned.push([name, 'did not face left']);
          else { look(); if (window.__differ(bare, cells()) < 8) bad.turned.push([name, 'not drawn']); }
        }
      } catch (e) { bad.errors.push([name, e.message]); }
      for (const e of window.__errors()) bad.errors.push([name, e]);
    }
    return bad;
  }, list.carried);
  const n = list.carried.length;
  report('each goes down where it suits, and one leaves his hand', n, bad.place);
  report('each has an icon', n, bad.icon);
  report('each is drawn where it stands', n, bad.draw);
  report('a tap and a click note the same', n, bad.modes);
  report('turnable ones go down facing left too', n, bad.turned);
  report('nothing complained', n, bad.errors);
  await clean('placing');
});

await section('dug again from each of its cells, and turned', async () => {
  const got = await page.evaluate(async (ids) => {
    const { hasTuft } = await import('/js/interact/farming.js');
    const { W, B, blocks, turn, items } = window.__m;
    const s = window.__s();
    const bad = { dig: [], count: [], left: [], errors: [] };
    let digs = 0;
    const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());
    for (const id of ids) {
      const name = window.__name(id);
      try {
        const first = window.__put(id);
        if (typeof first === 'string') continue;
        const ways = first.map((c, i) => [i, false]);
        if (turn.isTurnable(id)) ways.push([0, true]);
        for (const [i, turned] of ways) {
          const cells = window.__put(id, 'classic', turned);
          if (typeof cells === 'string') { bad.dig.push([name, cells]); continue; }
          const { x, y } = cells[i];
          const placed = W.getTile(s.world, x, y);
          const meta = s.world.meta;
          const extra = {};
          // A tuft on the grass drops a seed of its own.
          const tuft = hasTuft(s.world, x, y);
          const root = cells.find(c => c.id === id) || cells[0];
          const key = items.tileKey(root.x, root.y);
          // What it holds or has written on it comes back or goes with it.
          if (blocks.oakOf(id) === B.CHEST) {
            const slots = meta.chests[key] || (meta.chests[key] = Array(16).fill(null));
            slots[0] = { id: 'stick', count: 3 };
            slots[15] = { id: 'apple', count: 2 };
            Object.assign(extra, { stick: 3, apple: 2 });
          }
          if (id === B.PLANT_POT) { meta.pots[key] = 'wheat'; extra.wheat = 1; }
          if (blocks.oakOf(id) === B.SIGN) meta.signText[key] = 'Home';
          if (blocks.BLOCK_META[id].interact === 'door') { s.input.usePressed = true; window.__tick(1); }
          digs++;
          if (!window.__digWell(x, y)) { bad.dig.push([name, `cell ${i} would not dig`]); continue; }
          window.__tick(10);
          const stays = cells.filter(c => W.getTile(s.world, c.x, c.y) === c.id);
          if (stays.length) bad.dig.push([name, `digging cell ${i} left ${stays.length} of ${cells.length} cells`]);
          const drop = blocks.BLOCK_META[placed].drops;
          const whole = cells.length > 1 || id === B.PORTAL;
          const want = { ...extra, [id]: whole || drop === id ? 5 : 4 };
          if (!whole && drop != null && drop !== id) want[drop] = (want[drop] || 0) + 1;
          const have = window.__goods();
          if (tuft) for (const k of Object.keys(have)) if (k.startsWith('seed_')) delete have[k];
          if (!same(want, have)) bad.count.push([name, `cell ${i}: has ${JSON.stringify(have)}, wants ${JSON.stringify(want)}`]);
          for (const c of cells) {
            const k = items.tileKey(c.x, c.y);
            for (const map of ['chests', 'openDoors', 'turned', 'pots', 'signText', 'torchFacing', 'lanternMode', 'portals']) {
              if (meta[map]?.[k]) bad.left.push([name, `${map} still holds its cell`]);
            }
            if (meta.villagers?.signs?.[k]) bad.left.push([name, 'its sign is still noted']);
          }
        }
      } catch (e) { bad.errors.push([name, e.message]); }
      for (const e of window.__errors()) bad.errors.push([name, e]);
    }
    return { bad, digs };
  }, list.carried);
  const n = got.digs;
  report('digging any cell takes the whole thing', n, got.bad.dig);
  report('nothing is lost or doubled', n, got.bad.count);
  report('nothing is noted where it stood', n, got.bad.left);
  report('nothing complained', n, got.bad.errors);
  await clean('digging');
});

finish('block sweep');
