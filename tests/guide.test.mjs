/** First-day guide and the Achievements page. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

const store = new Map();
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
};
globalThis.window = globalThis;

const GC = await load('js/session/GameController.js');
const { makeInput } = await load('js/input/input.js');
const G = await load('js/interact/guide.js');
const MS = await load('js/interact/milestones.js');
const M = await load('js/interact/meta.js');
const U = await load('js/interact/unlocks.js');
const L = await load('js/render/guideLayout.js');
const H = await load('js/render/hudLayout.js');
const { ACHIEVEMENTS, MILESTONES } = await load('js/content/milestones.js');
const { BLOCK } = await load('js/content/blocks.js');
const { defaultKeys } = await load('js/input/keys.js');
const C = await load('js/core/constants.js');
const WO = await load('js/world/index.js');

const ctx = (known = {}, over = {}) => ({ got: U.progress(known), milestones: {}, walked: 0, benchNear: false, safeAtNight: false, ...over });

console.log('Steps');
let g = G.newGuide();
ok(g.ask === 1 && G.currentStep(g).id === 'walk', 'starts by asking, walk first');
G.startGuide(g, 12);
ok(!g.ask && g.from === 12, 'Show me starts it');
ok(G.guideTick(g, ctx()) === null && G.currentStep(g).id === 'walk', 'nothing done yet');
ok(G.guideTick(g, ctx({}, { walked: 5 })) === 'Take a walk' && G.currentStep(g).id === 'wood', 'walk ticks itself off');
ok(G.guideTick(g, ctx({ [BLOCK.STONE]: 1 })) === null && g.done.includes('stone') && G.currentStep(g).id === 'wood', 'a later step done early is noted quietly');
G.guideTick(g, ctx({ [BLOCK.PLANKS]: 1 }));
ok(G.currentStep(g).id === 'bench', 'wood and planks passed over');
G.guideTick(g, ctx({ [BLOCK.WORKBENCH]: 1 }));
ok(G.currentStep(g).id === 'bench', 'a Workbench must be placed');
G.guideTick(g, ctx({ [BLOCK.WORKBENCH]: 1, wood_pick: 1 }, { benchNear: true }));
ok(G.currentStep(g).id === 'torch', 'stone already done is passed over');
G.guideTick(g, ctx({ [BLOCK.COAL]: 1 }));
ok(G.currentStep(g).id === 'bed', 'Coal counts for the torch step');
G.guideTick(g, ctx({}, { safeAtNight: true }));
ok(G.currentStep(g) === null, 'a roof at night finishes the tour');
ok(G.STEPS.length === 8, 'eight steps');
ok(U.nextStep({}).text === 'Next: ' + G.STEPS[1].title, 'the What next line says it the same way');

console.log('Words');
const keys = { ...defaultKeys(), craft: 'v', left: 'j', right: 'l' };
const how = (id, touch, kids = true, known = {}, slot = -1) => G.guideHow(id, { touch, kids, keys, known, slot });
ok(how('walk', true) === 'Tap where you want to go' && how('walk', true, false).includes('stick'), 'touch walking');
ok(how('walk', false).includes('J or L') && how('walk', false).includes('Space'), "the player's own keys");
ok(how('planks', true) === 'Tap Craft, then Planks, then CRAFT' && how('planks', false) === 'Press V, click Planks, then CRAFT', 'craft words');
ok(how('bench', false, true, { [BLOCK.WORKBENCH]: 1 }, 2).startsWith('Press 3') && how('bench', true, true, { [BLOCK.WORKBENCH]: 1 }, 2).startsWith('Tap'), 'placing words');
const every = [];
for (const s of G.STEPS) for (const t of [true, false]) every.push(how(s.id, t), how(s.id, t, false, { stick: 1, [BLOCK.COAL]: 1, [BLOCK.WORKBENCH]: 1 }, 0));
ok(every.every(x => x && x.length <= 60), 'every line is short (longest ' + Math.max(...every.map(x => x.length)) + ')');

console.log('Saving');
const meta = M.makeWorldMeta();
const plain = JSON.stringify(M.serializeMeta(meta));
ok(!/guide|beenDeep/.test(plain), 'left out when unused');
ok(JSON.stringify(M.serializeMeta(M.deserializeMeta(JSON.parse(plain)))) === plain, 'an old save is written back unchanged');
meta.guide = { done: ['walk'], from: 4 };
meta.beenDeep = 1;
const back = M.deserializeMeta(JSON.parse(JSON.stringify(M.serializeMeta(meta))));
ok(back.guide.done[0] === 'walk' && back.guide.from === 4 && back.beenDeep === 1, 'restored');

console.log('In the game');
const fresh = async (difficultyId = 'normal') => GC.enterPlay(false, { worldSizeId: 'tour', difficultyId, seed: 123, input: makeInput() });
const frames = (n) => { for (let i = 0; i < n; i++) GC.gameUpdate(1 / 60); };
ok(!(await fresh('creative')).world.meta.guide, 'never in creative');
let s = await fresh();
s.ui.controlMode = 'kids';
frames(2);
ok(s.world.meta.guide.ask === 1 && s.ui.guideCard.ask, 'a new world offers the tour');
const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];
const tap = (name) => GC.guideTap(...mid(L.guideLayout(C.W, C.H, !!s.ui.guideCard.ask)[name]));
ok(!GC.guideTap(C.W / 2, C.H - 20) && s.world.meta.guide.ask, 'taps outside the card are left alone');
ok(tap('yes') && !s.world.meta.guide.ask, 'Show me');
frames(2);
ok(s.ui.guideCard.title === 'Take a walk' && !s.paused, 'first card, game not paused');
ok(tap('close') && !s.world.meta.guide && !s.ui.guideCard, 'the x ends it');
ok(!M.serializeMeta(s.world.meta).guide, 'and it stays ended');
s = await fresh();
frames(2);
ok(tap('no') && !s.world.meta.guide, 'Skip');

console.log('Achievements');
const ids = ACHIEVEMENTS.map(a => a.id);
ok(ids.length === 33 && new Set(ids).size === 33, '33 achievements');
ok(ACHIEVEMENTS.every(a => a.name && a.line.length <= 36 && a.icon != null && MILESTONES[a.id] === a.name), 'name, short line, picture');
for (const id of ids.slice(16)) {
  const m = M.makeWorldMeta(), stats = { milestones: 0 }, ui = {};
  const first = MS.unlockMilestone(m, stats, ui, id);
  const again = MS.unlockMilestone(m, stats, ui, id);
  ok(first && !again && stats.milestones === 1 && ui.awards.length === 1, id + ' earned once');
}

s = await fresh();
delete s.world.meta.guide;
const got = () => s.world.meta.milestones;
const { player, inv, world } = s;
inv.worn = ['iron_helmet', 'iron_chestplate', 'iron_leggings', 'iron_boots'].map(id => ({ id, count: 1, durability: 50 }));
s.ui.toastT = 0;
frames(2);
ok(got().full_armor && s.ui.awardShown.id === 'full_armor', 'full armor, with a banner');
s.ui.toast = 'Slept well.'; s.ui.toastT = 1;
const left = s.ui.awardShown.t;
frames(10);
ok(s.ui.bannerOff && s.ui.awardShown.t === left, 'the banner waits for a message');
player.y = C.MAGMA_Y - 2; player.godMode = true;
MS.watchAwards(world.meta, s.stats, s.ui, { inv, ents: s.ents, player });
ok(!got().magma_return && world.meta.beenDeep, 'deep is remembered');
player.y = C.SURFACE_Y;
MS.watchAwards(world.meta, s.stats, s.ui, { inv, ents: s.ents, player });
ok(got().magma_return && !world.meta.beenDeep, 'there and back');

// The event ones, through the real taps.
const px = Math.floor(player.x), py = Math.floor(player.y);
const stand = () => { for (let x = px - 2; x <= px + 2; x++) { for (let y = py - 3; y < py; y++) WO.setTile(world, x, y, BLOCK.AIR); WO.setTile(world, x, py, BLOCK.STONE); } };
player.y = py; stand();
WO.setTile(world, px + 1, py - 1, BLOCK.CHEST);
world.meta.treasure = { [(px + 1) + ',' + (py - 1)]: 1 };
GC.handleUse(s);
ok(got().treasure && s.ui.chestOpen, 'treasure chest');
s.ui.chestOpen = null;
WO.setTile(world, px + 1, py - 1, BLOCK.GOLD_BED);
s.timeOfDay = 0.9;
GC.handleUse(s);
ok(got().gold_bed, 'Gold Bed');
inv.hotbar[0] = { id: 'heart_crystal', count: 1 };
inv.selected = 0;
s.input.dropToggle = false;
s.world.meta.milestones.heart_crystal = false;
GC.handleInvDoubleClick(s, 'hotbar', 0);
ok(got().heart_crystal, 'heart crystal');

console.log('Old worlds');
const old = M.makeWorldMeta();
const ents = { animals: [{ tame: true }] };
MS.grantOwned(old, {}, null, { inv: { worn: [null, null, null, null] }, ents });
ok(old.milestones.first_tame && !old.milestones.full_armor && !old.milestones.first_portal, 'only what is sure is granted');
const none = M.makeWorldMeta();
MS.grantOwned(none, {}, null, { inv: { worn: [null, null, null, null] }, ents: { animals: [] } });
ok(Object.keys(none.milestones || {}).length === 0, 'nothing for a plain world');

console.log('Panels');
GC.openAwards();
ok(s.ui.awardsOpen, 'opens');
s.input.pauseToggle = true; frames(1);
ok(!s.ui.awardsOpen && !s.paused, 'Esc closes it');
s.input.pauseToggle = true; frames(1);
const pl = L.pauseLayout(C.W, C.H);
ok(s.paused && !GC.pauseTap(...mid(pl.keep)), 'Keep playing is not Achievements');
ok(GC.pauseTap(...mid(pl.awards)) && s.ui.awardsOpen && !s.paused, 'opened from the pause window');

console.log('Layout');
const hits = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const inside = (r, W, Hh) => r.x >= 0 && r.y >= 0 && r.x + r.w <= W && r.y + r.h <= Hh;
const sizes = { small: [640, 400], phone: [390, 600], ipad: [640, 400], ipadUp: [390, 600], tall: [390, 844], desktop: [711, 400], wide: [1100, 400] };
for (const scale of [1, 2]) {
  H.CHROME.scale = scale === 1 ? 0.8 : scale;
  for (const [name, [W, Hh]] of Object.entries(sizes)) {
    const chrome = H.chromeLayout(W, Hh);
    const bars = H.hudLayout(W, Hh, 8).bars;
    const hud = [chrome.menu, chrome.bag, chrome.craft, chrome.act, bars.hp2, bars.hunger,
      { x: W - L.MINIMAP.w, y: L.MINIMAP.y, w: L.MINIMAP.w, h: L.MINIMAP.h },
      { x: W / 2 - 40, y: Hh / 2 - 80, w: 80, h: 110 }];
    let good = true;
    for (const ask of [true, false]) {
      const c = L.guideLayout(W, Hh, ask);
      const buttons = ask ? [c.yes, c.no] : [c.close];
      good = good && inside(c.card, W, Hh) && !hud.some(r => hits(c.card, r))
        && buttons.every(b => inside(b, W, Hh) && b.h >= 34 && b.w >= 34) && c.text.w >= 130
        && !hits(L.bannerRect(W, Hh), c.card);
    }
    const a = L.awardsLayout(W, Hh, ids.length);
    good = good && a.rows >= 3 && a.cellW >= 250 && a.maxScroll > 0 && inside(a.win, W, Hh)
      && !hits(a.up, a.down) && a.up.x >= a.area.x + a.area.w;
    ok(good, name + ' ' + W + 'x' + Hh + ' at scale ' + H.CHROME.scale);
  }
}

console.log(failed ? `\n${failed} failed` : '\nAll guide tests passed');
process.exit(failed ? 1 : 0);
