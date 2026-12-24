/** The block sweeps' list, spots and ways of putting one down. */
import { leftOut, ok } from './sweep.mjs';

/** Blocks nobody carries, by their name in BLOCK, and why. */
const NOT_CARRIED = {
  AIR: 'nothing',
  BEDROCK: 'the floor of the world',
  LAVA: 'liquid, never carried',
  WATER: 'liquid, carried in a bucket',
  HEART_CRYSTAL: 'carried as the heart_crystal item',
  LAMP_TOP: 'written by the Lamp Post',
  ROOT: 'only in a shrine',
};

export async function blockList(page) {
  await page.evaluate(async () => { window.__m.player = await import('/js/player/index.js'); });
  await page.evaluate(installBlocks);
  const got = await page.evaluate((named) => {
    const { blocks, B, diff } = window.__m;
    const carried = diff.creativeCatalog().filter(id => typeof id === 'number');
    const name = Object.fromEntries(Object.entries(B).map(([n, id]) => [id, n]));
    /** Whole groups left out, each by its own rule. */
    const groups = {
      'a door\'s top half': (id) => blocks.oakOf(id) === B.DOOR_TOP,
      'a bed\'s foot': (id) => blocks.isBedFoot(id),
      'a slope facing left, carried as the right one': (id) => blocks.BLOCK_META[id].shape === 'down',
      'a growing crop, planted from seed': (id) => blocks.isCrop(id),
      'a portal\'s other cells': (id) => blocks.isPortal(id) && id !== B.PORTAL,
      'only in a shrine': (id) => (name[id] || '').startsWith('SHRINE_'),
      'the Forest Stone': (id) => blocks.isForestStone(id),
    };
    const used = new Set();
    const lost = [];
    for (const id of Object.keys(blocks.BLOCK_META).map(Number)) {
      if (carried.includes(id) || named[name[id]]) continue;
      const g = Object.keys(groups).find(k => groups[k](id));
      if (g) used.add(g);
      else lost.push(name[id] || String(id));
    }
    return {
      carried, lost, all: Object.keys(blocks.BLOCK_META).length,
      idle: Object.keys(groups).filter(k => !used.has(k)),
      real: Object.keys(named).filter(n => n in B && !carried.includes(B[n])),
    };
  }, NOT_CARRIED);
  leftOut('block', NOT_CARRIED, (n) => got.real.includes(n));
  ok(!got.lost.length, 'every other block can be carried' + (got.lost.length ? ': not ' + got.lost.join(', ') : ''));
  ok(!got.idle.length, 'every group left out still has members' + (got.idle.length ? ': not ' + got.idle.join(', ') : ''));
  return got;
}

function installBlocks() {
  const m = window.__m;
  const { W, B, blocks } = m;
  const at = window.__at;
  const s = window.__s();
  const tx = at.x + 2;
  const ty = at.floor - 1;
  window.__target = { tx, ty };
  /** Bare floor first, then the other things a block may need to hold to. */
  const SPOTS = [
    () => {},
    () => W.setTile(s.world, tx + 1, ty, B.STONE),
    () => W.setTile(s.world, tx, ty - 1, B.STONE),
    () => W.setTile(s.world, tx, ty + 1, B.SAND),
  ];
  const spotOf = new Map();
  window.__name = (id) => `${blocks.BLOCK_META[id]?.name || id} [${id}]`;
  /** A fresh arena with a spot that suits `id`, or false when none does. */
  window.__ready = (id) => {
    const tries = spotOf.has(id) ? [spotOf.get(id)] : SPOTS;
    for (const spot of tries) {
      window.__reset();
      spot();
      if (!m.player.tryPlace(s.player, s.world, tx, ty, id, undefined, true)) continue;
      spotOf.set(id, spot);
      return true;
    }
    return false;
  };
  /**
   * Five in hand, one tapped down. `turned` presses Turn first. Returns the
   * cells written, or what went wrong as a string.
   */
  window.__put = (id, mode = 'classic', turned = false) => {
    if (!window.__ready(id)) return 'nowhere suits it';
    window.__mode(mode);
    window.__hold1(id, 5);
    if (turned) { s.input.turnPressed = true; window.__tick(1); }
    const before = window.__cells();
    window.__tapAt(tx, ty, 1);
    const cells = window.__changed(before);
    if (!cells.length) return 'would not go down (' + (s.ui.toast || 'nothing said') + ')';
    return cells;
  };
  /** A tool of the game's own that suits this block and gets its drop. */
  window.__toolFor = (id) => {
    const real = Object.values(m.tools.TOOLS).filter(t => !m.tools.DEBUG_ITEMS.includes(t.id) && !t.armour && m.digging.getsDrop(t.id, id));
    return (real.find(t => t.mineBonus?.includes(id)) || real[0])?.id;
  };
  /** Dig with the right tool in the second slot, and no lucky extras. */
  window.__digWell = (x, y) => {
    const tool = window.__toolFor(W.getTile(s.world, x, y));
    if (!tool) return false;
    s.inv.selected = 1;
    s.inv.hotbar[1] = null;
    if (tool !== 'hand') window.__hold1(tool);
    const random = Math.random;
    Math.random = () => 0.999;
    const went = window.__dig(x, y);
    window.__tick(6);
    Math.random = random;
    return went;
  };
  /** What he has, the tool aside. */
  window.__goods = () => {
    const out = window.__tally();
    const tool = s.inv.hotbar[1];
    if (tool && m.tools.isTool(tool.id)) delete out[tool.id];
    return out;
  };
}

