/** A real session in Node, on a flat floor, for the cheat and debug tests. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);

let failed = 0;
export const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
export async function section(name, fn) {
  console.log('\n' + name);
  try { await fn(); } catch (e) { ok(false, `${name}: ${e.stack || e.message}`); }
}
export const failures = () => failed;
export function finish(name) {
  console.log(failed ? `\n${failed} ${name} checks failed` : `\nAll ${name} tests passed`);
  process.exit(failed ? 1 : 0);
}

globalThis.window = globalThis;
globalThis.Path2D ||= class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || (() => {}) }); } };
export const disk = {};
export const full = { saves: false };
globalThis.localStorage = {
  getItem: k => disk[k] ?? null,
  setItem: (k, v) => {
    if (full.saves && k.startsWith('blockbound-w-')) throw Object.assign(new Error('quota'), { name: 'QuotaExceededError' });
    disk[k] = String(v);
  },
  removeItem: k => { delete disk[k]; },
};

export const { BLOCK } = await load('js/content/blocks.js');
export const W = await load('js/world/index.js');
export const Save = await load('js/save/save.js');
export const GC = await load('js/session/GameController.js');
export const Inv = await load('js/inventory/inventory.js');
const { makeInput } = await load('js/input/input.js');

export const STEP = 0.05;
export const input = makeInput();

export async function world(difficultyId = 'normal', name = 'Test') {
  Save.createWorldEntry({ name, worldSizeId: 'tour', difficultyId });
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId, seed: 7, input });
  s.ui.controlMode = 'classic';
  Save.setControlMode('classic');
  return s;
}

/** Steps the game. Wild monsters are cleared unless `wild`. */
export function run(s, secs, { wild = false } = {}) {
  for (let t = 0; t < secs - 1e-9; t += STEP) {
    if (!wild) s.ents.hostiles = s.ents.hostiles.filter(h => h.egg);
    GC.gameUpdate(STEP);
  }
}

/** Keys and taps let go, and everything on the screen shut. */
export function release() {
  Object.assign(input, {
    left: false, right: false, up: false, down: false, jump: false, jumpByHand: false, jumpPressed: false,
    pointerDown: false, holdMining: false, mineTx: null, mineTy: null, tapPlace: null, flyToggle: false, stickX: 0, stickY: 0,
    keys: {},
  });
}

/**
 * A stone floor 41 wide with open air above, and him standing in the middle of
 * it. Nothing alive. Returns the floor row and his column.
 */
export function arena(s, floor = 30) {
  const { world: wd, player, ents } = s;
  const x = Math.floor(player.x);
  for (let dx = -24; dx <= 24; dx++) {
    for (let y = 2; y < floor; y++) W.setTile(wd, x + dx, y, BLOCK.AIR);
    for (let y = floor; y < floor + 4; y++) W.setTile(wd, x + dx, y, BLOCK.STONE);
    wd.surface[W.wrapX(x + dx)] = floor - 1;
  }
  ents.animals.length = ents.critters.length = ents.hostiles.length = ents.drops.length = 0;
  Object.assign(player, { x: x + 0.5, y: floor, vx: 0, vy: 0, fallDist: 0, hp: player.maxHp, hunger: 100, energy: 100, invuln: 0 });
  release();
  s.timeOfDay = 0.5;
  s._clockAt = null;
  return { floor, x };
}
