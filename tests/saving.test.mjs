/** Nothing is lost when the page is hidden or closed, a window is open, or play is paused. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

globalThis.window = globalThis;
globalThis.Path2D ||= class { constructor() { return new Proxy(this, { get: (t, k) => t[k] || (() => {}) }); } };
const store = {};
let writes = 0;
let full = false;
globalThis.localStorage = {
  getItem: k => store[k] ?? null,
  setItem: (k, v) => {
    if (k.startsWith('blockbound-w-')) { if (full) throw new Error('quota'); writes++; }
    store[k] = String(v);
  },
  removeItem: k => { delete store[k]; },
};

const { BLOCK } = await load('js/content/blocks.js');
const Wld = await load('js/world/index.js');
const Save = await load('js/save/save.js');
const GC = await load('js/session/GameController.js');
const A = await load('js/systems/autosave.js');
const { makeInput } = await load('js/input/input.js');

const input = makeInput();
const meta = Save.createWorldEntry({ name: 'Saving', worldSizeId: 'tour', difficultyId: 'normal' });
const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 7, input });
const STEP = 0.05;
const run = (secs) => { for (let t = 0; t < secs - 1e-9; t += STEP) { s.ents.hostiles.length = 0; GC.gameUpdate(STEP); } };

/** A page that can be hidden, shown and left. */
function page() {
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const win = new EventTarget();
  let screen = 'play';
  A.saveOnLeave(doc, win, () => (screen === 'play' ? GC.getSession() : null));
  return {
    hide() { doc.visibilityState = 'hidden'; doc.dispatchEvent(new Event('visibilitychange')); },
    show() { doc.visibilityState = 'visible'; doc.dispatchEvent(new Event('visibilitychange')); },
    leave() { win.dispatchEvent(new Event('pagehide')); },
    screen(name) { screen = name; },
  };
}
const saved = () => JSON.parse(store['blockbound-w-' + meta.id] || 'null');
const count = (writes0) => writes - writes0;

console.log('Leaving the page');
const p = page();
let w = writes;
p.hide();
ok(count(w) === 1 && saved().world, 'hiding saves at once');
p.leave();
ok(count(w) === 1, 'closing straight after does not save again');
p.show();
p.leave();
ok(count(w) === 2, 'leaving after coming back saves');
p.show();

s.inv.hotbar[0] = { id: BLOCK.PLANKS, count: 7 };
s.ui.bagOpen = true;
s.ui.invPick = { from: 'hotbar', i: 0, id: BLOCK.PLANKS };
p.hide(); p.show();
ok(saved().inv.hotbar[0].count === 7, 'an item picked up in a window is still saved');
s.ui.bagOpen = false;
s.ui.invPick = null;

s.player.hp = 0;
p.hide(); p.show();
ok(saved().inv.hotbar[0].count === 7, 'saved while dead keeps the bag');
s.player.hp = 100;

p.screen('worlds');
w = writes;
p.hide(); p.leave(); p.show();
ok(count(w) === 0, 'nothing is written from a menu screen');
p.screen('play');

full = true;
let threw = false;
try { p.hide(); } catch { threw = true; }
ok(!threw && /storage is full/.test(s.ui.toast), 'a full device warns and does not throw');
full = false;
w = writes;
p.leave();
ok(count(w) === 1, 'a save that failed is tried again on leaving');
p.show();

console.log('While playing');
s.ui.craftOpen = true;
s.saveTimer = 0;
w = writes;
run(13);
ok(count(w) === 1, 'the timed save goes on behind an open window');
s.ui.craftOpen = false;
input.pauseToggle = true;
w = writes;
run(30);
ok(s.paused && count(w) === 1, 'pausing saves once');

GC.enterMenu();
w = writes;
p.hide(); p.leave();
ok(count(w) === 0, 'no world loaded: nothing to write');

console.log('A world is only ever saved as itself');
{
  const a = Save.createWorldEntry({ name: 'A', worldSizeId: 'tour', difficultyId: 'normal' });
  await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 11, input });
  GC.enterMenu();
  const b = Save.createWorldEntry({ name: 'B', worldSizeId: 'tour', difficultyId: 'normal' });
  const playing = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 22, input }) || GC.getSession();
  A.saveSession(playing);
  const text = (m) => store['blockbound-w-' + m.id];
  const was = text(a);
  const list = () => JSON.stringify(Save.listWorlds().find(x => x.id === a.id));
  // B is still open while A is picked in the list.
  Save.selectWorld(a.id);
  const entry = list();
  ok(A.saveSession(playing) === false && text(a) === was, 'the timed save leaves the picked world alone');
  GC.enterMenu();
  ok(text(a) === was && list() === entry, 'and so does going back to the menu');
  ok(JSON.parse(text(a)).world.seed === 11 && JSON.parse(text(b)).world.seed === 22, 'each world is still its own');
  // Deleting the open world makes another one active.
  Save.loadWorldData(b.id);
  await GC.enterPlay(true, { worldSizeId: 'tour', difficultyId: 'normal', input });
  const others = () => JSON.stringify(Object.entries(store).filter(([k]) => k.startsWith('blockbound-w-') && !k.endsWith(b.id)));
  const rest = others();
  Save.deleteWorld(b.id);
  GC.enterMenu();
  ok(others() === rest && !text(b), 'deleting it does not put it over another, nor bring it back');
}

console.log(failed ? `\n${failed} failed` : '\nAll saving tests passed');
process.exit(failed ? 1 : 0);
