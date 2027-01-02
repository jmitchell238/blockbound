/**
 * Nothing drawn on the canvas goes under a status bar, notch or home bar
 * (bb-rm2), and the buttons Extras opens stand under the top-left buttons with
 * the toast out of their way (bb-92g8).
 */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

const H = await load('js/render/hudLayout.js');
const Menu = await load('js/render/menuLayout.js');
const Chest = await load('js/render/chestLayout.js');
const Portal = await load('js/render/portalLayout.js');
const Guide = await load('js/render/guideLayout.js');
const Map = await load('js/render/mapView.js');
const Queue = await load('js/render/queueDraw.js');

const ZERO = { left: 0, top: 0, right: 0, bottom: 0, scale: 1, more: false, row: 0, undo: false };
const set = (o) => Object.assign(H.CHROME, ZERO, o);

const SCREENS = [
  ['iPhone tall', 390, 844, { top: 59, bottom: 34 }],
  ['short phone', 390, 693, { top: 47, bottom: 34 }],
  ['iPhone wide', 866, 400, { left: 48, right: 48, bottom: 21, scale: 0.975 }],
  ['iPad wide', 640, 480, { top: 20, bottom: 14, scale: 1.6 }],
];

/** Every box found anywhere in a layout. */
function boxes(v, name = '', out = []) {
  if (!v || typeof v !== 'object') return out;
  if (typeof v.x === 'number' && typeof v.y === 'number' && typeof v.w === 'number' && typeof v.h === 'number') out.push([name, v]);
  for (const k of Object.keys(v)) if (typeof v[k] === 'object') boxes(v[k], name + '.' + k, out);
  return out;
}
const within = (r, a) => r.x >= a.x - 0.01 && r.y >= a.y - 0.01 && r.x + r.w <= a.x + a.w + 0.01 && r.y + r.h <= a.y + a.h + 0.01;
const hit = (a, b) => a.x < b.x + b.w - 0.01 && a.x + a.w > b.x + 0.01 && a.y < b.y + b.h - 0.01 && a.y + a.h > b.y + 0.01;
const round = (c) => ({ x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2 });

/** What is shown on a play screen, by name. */
function playScreen(W, Hh, cheats, creative) {
  const c = H.chromeLayout(W, Hh, { cheats });
  const hud = H.hudLayout(W, Hh, 8);
  const pads = H.padObstacles(W, Hh, { flying: creative, creative }).filter(o => o.r).map(round);
  const out = {
    minimap: Map.minimapRect(W),
    menu: c.menu, more: c.more, bag: c.bag, craft: c.craft, act: c.act, turn: c.turn,
    tray: hud.tray, hp: hud.bars.hp, hp2: hud.bars.hp2, hunger: hud.bars.hunger,
    coords: { x: c.menu.x, y: c.menu.y + c.menu.h + 2, w: 130, h: 20 },
  };
  if (creative) Object.assign(out, { blocks: c.blocks, fly: c.fly });
  pads.forEach((p, i) => { out['pad' + i] = p; });
  c.cheats.forEach((r, i) => { out['cheat' + i] = r; });
  if (H.CHROME.undo) out.undo = c.undo;
  return out;
}

function safeOf(W, Hh) {
  const { left, top, right, bottom } = H.CHROME;
  return { x: left, y: top, w: W - left - right, h: Hh - top - bottom };
}

for (const [name, W, Hh, inset] of SCREENS) {
  console.log('\n' + name);
  const tall = Hh > W;
  for (const cheats of [0, 1, 3, 5]) {
    set({ ...inset, more: cheats > 0, row: cheats, undo: cheats > 0 });
    const safe = safeOf(W, Hh);
    const s = playScreen(W, Hh, cheats, cheats > 0);
    const out = Object.entries(s).filter(([, r]) => !within(r, safe)).map(([k]) => k);
    ok(!out.length, `${cheats} cheats: play screen inside the safe area ${out}`);

    const row = Object.keys(s).filter(k => /^cheat|^undo/.test(k));
    const over = [];
    for (const k of row) {
      for (const other of Object.keys(s)) if (other !== k && hit(s[k], s[other])) over.push(k + '/' + other);
      if (s[k].w * H.CHROME.scale < 43.99) over.push(k + ' small');
    }
    const toast = { x: 8 + (inset.left || 0), y: H.toastTop(W, Hh), w: W - 16 - 2 * (inset.left || 0), h: 34 };
    for (const k of row) if (hit(s[k], toast)) over.push(k + '/toast');
    for (const other of ['minimap', 'coords', 'menu']) if (hit(s.more, s[other])) over.push('more/' + other);
    if (s.more.w * H.CHROME.scale < 43.99) over.push('more small');
    // One row, right under the top: never down in the middle of the view.
    const top = H.CHROME.top + (tall ? 102 : Math.max(s.menu.h + 30, 96));
    if (row.some(k => k.startsWith('cheat') && s[k].y > top + 0.01)) over.push('row low');
    ok(!over.length, `${cheats} cheats: row clear and full size ${over}`);

    const card = Guide.guideLayout(W, Hh).card;
    const banner = Guide.bannerRect(W, Hh);
    const boss = H.bossBarRect(W, Hh);
    const queue = Queue.queueStripLayout(W, Hh, 8);
    const words = [['card', card], ['banner', banner], ['boss', boss], ['toast', toast], ...queue.map((r, i) => ['queue' + i, r])];
    const bad = words.filter(([, r]) => !within(r, safe)).map(([k]) => k);
    for (const k of [...row, ...(cheats ? ['more'] : [])]) {
      for (const [w, r] of [['card', card], ['banner', banner], ['boss', boss]]) if (hit(s[k], r)) bad.push(k + '/' + w);
      queue.forEach((r, i) => { if (hit(s[k], r)) bad.push(k + '/queue' + i); });
    }
    if (hit(boss, s.minimap) || hit(boss, s.menu)) bad.push('boss over menu or minimap');
    if (tall && hit(card, toast)) bad.push('card/toast');
    ok(!bad.length, `${cheats} cheats: cards, boss bar and queue in their places ${bad}`);
  }

  set(inset);
  const safe = safeOf(W, Hh);
  const map = Map.mapLayout(W, Hh, H.CHROME.scale);
  ok(boxes(map).every(([, r]) => within(r, safe)), 'map window and its buttons inside the safe area');
  const windows = {
    craft: Menu.craftLayout(W, Hh, 3), bag: Menu.bagLayout(W, Hh), creative: Menu.creativeLayout(W, Hh),
    chest: Chest.chestPanelLayout(W, Hh, 24, 8), portal: Portal.portalLayout(W, Hh), awards: Guide.awardsLayout(W, Hh, 40),
    menu: Menu.menuFrame(W, Hh, 3, true),
  };
  for (const [w, L] of Object.entries(windows)) {
    const win = L.win || L.panel;
    const out = boxes(L).filter(([k, r]) => k !== '.win' && k !== '.panel' && !within(r, win)).map(([k]) => k);
    ok(within(win, safe) && !out.length, `${w} window inside the safe area ${out.slice(0, 5)}`);
  }
  const shrine = H.shrineButtons(W, Hh);
  ok(boxes(shrine).every(([, r]) => within(r, safe)), 'shrine buttons inside the safe area');
}

console.log('\nno insets: as before');
set({});
ok(H.hudLayout(390, 844, 8).hy === 784 && H.STICK.up === 160 && H.STICK.x === 70 && H.JUMP.right === 70, 'hotbar and pads');
ok(Map.minimapRect(390).x === 286 && Map.minimapRect(390).y === 32, 'small map');
ok(Map.mapLayout(390, 844, 1).win.y === 10, 'map window');
ok(H.toastTop(390, 844) === 104 && Guide.guideLayout(390, 844).card.y === 142 && Guide.bannerRect(390, 844).y === 90, 'toast, card, banner');
ok(H.toastTop(844, 400) === 56, 'wide toast');
ok(H.chromeLayout(390, 844).more.x === 66 && H.chromeLayout(390, 844).more.y === 4, 'Extras stands beside Menu');
set({ row: 5, more: true });
const wideRow = H.chromeLayout(844, 400, { cheats: 5 }).cheats;
ok(wideRow.every(r => r.y === 96) && wideRow[0].x === 8, 'wide: the opened row is under the coordinates');
ok(H.chromeLayout(390, 844, { cheats: 5 }).cheats.every(r => r.y === 102) && H.toastTop(390, 844) === 158, 'tall: under the map height, toast under the row');
ok(H.toastTop(844, 400) === 56, 'wide: toast stays above the opened row');
set({ row: 0, more: true });
ok(H.toastTop(390, 844) === 104 && H.toastTop(844, 400) === 56, 'put away, the toast is where it was');
set({});

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log('\nall passed');
