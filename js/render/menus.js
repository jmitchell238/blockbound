/**
 * The menu windows: Backpack, Craft and Creative share one frame with tabs, and
 * the chest uses the same size. Rects come from menuLayout.js / chestLayout.js;
 * every clickable one is pushed to a ui.*Hit list for the controller.
 */
import { W, H } from '../core/constants.js';
import { CHROME } from './hudLayout.js';
import { BLOCK, TIMBER } from '../content/blocks.js';
import { familyOf } from '../interact/unlocks.js';
import { TOOLS, isTool, ARMOUR_PIECES } from '../content/tools.js';
import { heroGear } from './hero/gear.js';
import { itemName, ingredientName } from '../content/items.js';
import { CREATIVE_TABS, filterCatalog } from '../content/catalog.js';
import { rarityOf } from '../content/rarity.js';
import { creativeCatalog } from '../core/difficulty.js';
import { HOTBAR_SIZE, BAG_SIZE, bagUsed, countFor } from '../inventory/inventory.js';
import { craftView, recipeFor, chestCount, materialBatches, canFit, missingFor } from '../interact/crafting.js';
import { STATION_NAMES } from '../interact/stations.js';
import { nextStep, shortName } from '../interact/unlocks.js';
import { TONES } from './woodTones.js';
import { itemInfo } from '../interact/bagOps.js';
import { chestPanelLayout } from './chestLayout.js';
import { drawForestHeart } from './keepsakeArt.js';
import { KEEPSAKES } from '../interact/keepsakes.js';
import { menuFrame, craftLayout, woodRects, bagLayout, creativeLayout } from './menuLayout.js';
import { drawQueueCells } from './queueDraw.js';
import { drawFoldGrid, familyMark } from './foldGrid.js';
import { foldItems, foldRows, familyFace, revealRow } from '../content/families.js';
import { swipeList, stopSwipe } from '../ui/swipe.js';
import { NAME_MS, drawStar, drawRarity } from './hudDraw.js';
import { drawItemIcon, roundRect, fitText, drawPill, heldItem } from './index.js';
import { drawHero } from './hero/draw.js';

const INK = '#f2fff7';
const SOFT = '#c4e6d2';
const GREEN = '#8be05c';
const GOLD = '#ffd873';
const RED = '#ff9a90';

const BUTTONS = {
  green: ['#8be05c', '#4ca636', '#245a1f'],
  slate: ['#55677c', '#40506a', '#202a3f'],
  off: ['#3a443f', '#333c38', '#1c231f'],
};

export const font = (px, weight = 700) => `${weight} ${px}px system-ui`;

/** Words at the current size; shrinks only as far as fitText allows. */
export function words(ctx, text, x, y, maxW, px, color = INK, align = 'left', weight = 700) {
  ctx.font = font(px, weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  fitText(ctx, text, x, y, maxW);
}

export function box(ctx, r, radius, fill) {
  ctx.fillStyle = fill;
  roundRect(ctx, r.x, r.y, r.w, r.h, radius);
  ctx.fill();
}

export function outline(ctx, r, radius, color, width = 2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  roundRect(ctx, r.x + width / 2, r.y + width / 2, r.w - width, r.h - width, radius);
  ctx.stroke();
}

/** A chunky button with a lip, like the ones on the title screen. */
export function button(ctx, r, label, kind = 'slate', px = 13) {
  const [top, bottom, lip] = BUTTONS[kind];
  box(ctx, r, 9, lip);
  const face = { x: r.x, y: r.y, w: r.w, h: r.h - 3 };
  const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  box(ctx, face, 9, g);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(r.x + 7, r.y + 2, r.w - 14, 2);
  if (label) words(ctx, label, r.x + r.w / 2, r.y + face.h / 2 + px * 0.36, r.w - 10, px,
    kind === 'off' ? '#d7e2db' : '#fff', 'center', 800);
}

/** A sunken square an item sits in. */
export function well(ctx, x, y, cell, fill = '#0a1a13', edge = null) {
  box(ctx, { x, y, w: cell, h: cell }, 7, '#030b07');
  box(ctx, { x: x + 2, y: y + 2, w: cell - 2, h: cell - 2 }, 6, '#3d6a52');
  box(ctx, { x: x + 2, y: y + 2, w: cell - 4, h: cell - 4 }, 5, fill);
  if (edge) outline(ctx, { x, y, w: cell, h: cell }, 7, edge, 2.5);
}

function countBadge(ctx, x, y, cell, n) {
  ctx.font = font(12, 800);
  const w = Math.max(14, ctx.measureText(String(n)).width + 6);
  box(ctx, { x: x + cell - w - 2, y: y + cell - 16, w, h: 14 }, 4, 'rgba(0,0,0,0.72)');
  words(ctx, String(n), x + cell - 5, y + cell - 5, cell, 12, '#fff', 'right', 800);
}

function wearBar(ctx, x, y, cell, slot) {
  const t = isTool(slot.id) && TOOLS[slot.id];
  if (!t || slot.durability == null || slot.durability >= t.durability) return;
  const pct = Math.max(0, slot.durability / t.durability);
  ctx.fillStyle = '#000';
  ctx.fillRect(x + 6, y + cell - 7, cell - 12, 3);
  ctx.fillStyle = `hsl(${Math.round(pct * 110)}, 85%, 55%)`;
  ctx.fillRect(x + 6, y + cell - 7, (cell - 12) * pct, 3);
}

/** A slightly different floor for each place things are kept. */
const TINT = { hotbar: '#10243a', bag: '#0a1a13', chest: '#2b1d0c', worn: '#1b2436' };

export function drawInvSlot(ctx, x, y, cell, slot, selected, fill = TINT.bag) {
  well(ctx, x, y, cell, selected ? '#23502f' : fill, selected ? GREEN : null);
  if (!slot) return;
  drawItemIcon(ctx, x + 5, y + 5, cell - 10, slot.id);
  drawRarity(ctx, slot.id, x + 8, y + cell - 13);
  wearBar(ctx, x, y, cell, slot);
  if (slot.count > 1) countBadge(ctx, x, y, cell, slot.count);
  if (slot.fav) drawStar(ctx, x + 10, y + 10);
}

export function shade(ctx) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, W, H);
}

export function windowBox(ctx, r) {
  box(ctx, { x: r.x, y: r.y + 4, w: r.w, h: r.h }, 16, 'rgba(0,0,0,0.45)');
  box(ctx, r, 16, '#12301f');
  outline(ctx, r, 16, '#081710', 3);
  outline(ctx, { x: r.x + 3, y: r.y + 3, w: r.w - 6, h: r.h - 6 }, 13, '#3f7a54', 1.5);
}

export function closeButton(ctx, r, hits) {
  button(ctx, r, '', 'slate');
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  const cx = r.x + r.w / 2;
  const cy = r.y + (r.h - 3) / 2;
  ctx.moveTo(cx - 6, cy - 6); ctx.lineTo(cx + 6, cy + 6);
  ctx.moveTo(cx + 6, cy - 6); ctx.lineTo(cx - 6, cy + 6);
  ctx.stroke();
  hits.push({ kind: 'close', ...r });
}

/** Window, tabs and close button shared by Backpack, Craft and Creative. */
function frame(ctx, ui, f, current, hits) {
  shade(ctx);
  windowBox(ctx, f.win);
  ui.panelRect = { x: f.win.x, y: f.win.y, w: f.win.w, h: f.win.h };
  const tabs = [['bag', 'Backpack'], ['craft', 'Craft']];
  if (ui.creative) tabs.push(['creative', 'Creative']);
  const rects = menuFrame(W, H, tabs.length, !!ui.keep).tabs;
  tabs.forEach(([id, label], i) => {
    button(ctx, rects[i], label, id === current ? 'green' : 'slate', 14);
    hits.push({ kind: 'wtab', tab: id, ...rects[i] });
  });
  closeButton(ctx, f.close, hits);
}

function slots(ctx, ui, list, arr, from, hits) {
  for (const r of list) {
    const sel = ui.invPick && ui.invPick.from === from && ui.invPick.i === r.i;
    drawInvSlot(ctx, r.x, r.y, r.w, arr[r.i], sel, TINT[from]);
    // Part of a stack in hand: say how many, over the slot it came from.
    if (sel && ui.invPick.n) {
      box(ctx, { x: r.x + r.w - 20, y: r.y + 2, w: 18, h: 14 }, 4, GREEN);
      words(ctx, String(ui.invPick.n), r.x + r.w - 11, r.y + 13, 17, 11, '#08210f', 'center', 800);
    }
    hits.push({ kind: 'slot', from, i: r.i, x: r.x, y: r.y, w: r.w, h: r.h });
  }
}

/** The slot picked up, or failing that the one under the pointer. */
function lookedAt(ui, inv) {
  const at = ui.invPick || ui.hoverSlot;
  if (!at) return null;
  const arr = at.from === 'hotbar' ? inv.hotbar : at.from === 'bag' ? inv.bag
    : at.from === 'worn' ? inv.worn : ui.chestOpen && ui.chestOpen.slots;
  return (arr && arr[at.i]) || null;
}

export function drawBagPanel(ctx, inv, ui) {
  const L = bagLayout(W, H, inv.bag.length, HOTBAR_SIZE);
  ui.bagHit = [];
  frame(ctx, ui, L, 'bag', ui.bagHit);

  words(ctx, 'Hotbar (keys 1-8)', L.hotbarLabel.x, L.hotbarLabel.y, L.body.w, 12, SOFT);
  slots(ctx, ui, L.hotbarSlots, inv.hotbar, 'hotbar', ui.bagHit);

  words(ctx, 'Backpack ' + bagUsed(inv) + '/' + BAG_SIZE, L.bagLabel.x, L.bagLabel.y,
    L.landscape ? L.put.x - L.bagLabel.x - 6 : L.body.w, 13, GOLD);
  button(ctx, L.put, 'Put away', 'green');
  ui.bagHit.push({ kind: 'put', ...L.put });
  button(ctx, L.sort, 'Sort');
  ui.bagHit.push({ kind: 'sort', ...L.sort });
  button(ctx, L.stow, 'Empty hotbar');
  ui.bagHit.push({ kind: 'stow', ...L.stow });
  slots(ctx, ui, L.bagSlots, inv.bag, 'bag', ui.bagHit);

  const slot = lookedAt(ui, inv);
  // The keepsake is in no slot: it cannot be moved, only looked at.
  if (ui.keep) {
    const r = L.keepsake;
    well(ctx, r.x, r.y, r.w, '#1b2436', ui.keepLook ? GREEN : GOLD);
    drawForestHeart(ctx, r.x + 3, r.y + 3, r.w - 6, ui.keep === 'lit');
    ui.bagHit.push({ kind: 'keepsake', ...r });
  }
  if (ui.invPick) ui.keepLook = false;
  slots(ctx, ui, L.wornSlots, inv.worn, 'worn', ui.bagHit);
  // An empty slot shows the shape of what goes in it.
  for (const r of L.wornSlots) {
    if (inv.worn[r.i]) continue;
    ctx.globalAlpha = 0.28;
    drawItemIcon(ctx, r.x + 6, r.y + 6, r.w - 12, 'iron_' + ARMOUR_PIECES[r.i]);
    ctx.globalAlpha = 1;
  }
  heroBox(ctx, L.hero, inv, ui);
  button(ctx, L.look, 'Look', 'green', 14);
  ui.bagHit.push({ kind: 'look', ...L.look });

  const info = L.info;
  box(ctx, info, 8, '#0a1a13');
  const held = heldCount(ui, inv);
  const cx = info.x + info.w / 2;
  if (ui.keep && ui.keepLook) {
    const k = KEEPSAKES[ui.keep];
    drawForestHeart(ctx, info.x + 8, info.y + 8, 40, ui.keep === 'lit');
    words(ctx, k.name, info.x + 56, info.y + 23, info.w - 64, 14, GOLD);
    words(ctx, k.lines[0], info.x + 56, info.y + 43, info.w - 64, 12, SOFT, 'left', 600);
    words(ctx, k.lines[1], info.x + 10, info.y + 66, info.w - 20, 12, SOFT, 'left', 600);
  } else if (slot) {
    drawItemIcon(ctx, info.x + 10, info.y + 10, 36, slot.id);
    words(ctx, itemName(slot.id) + (slot.count > 1 ? ' ×' + slot.count : ''), info.x + 56, info.y + 23, info.w - 64, 14, rarityOf(slot.id).color);
    drawRarity(ctx, slot.id, info.x + 14, info.y + 42);
    words(ctx, itemInfo(slot), info.x + 56, info.y + 43, info.w - 64, 12, SOFT, 'left', 600);
    const canHalf = held > 1;
    const room = info.w - 20 - (canHalf ? L.half.w + 4 : 0);
    const note = ui.invPick && ui.invPick.n ? 'Holding ' + held + ' of ' + slot.count
      : slot.fav ? 'Starred: it stays put' : '';
    if (note && info.h >= 76) words(ctx, note, info.x + 10, info.y + 68, room, 12, GOLD, 'left', 600);
    if (canHalf && info.h >= 76) {
      button(ctx, L.half, 'Half');
      ui.bagHit.push({ kind: 'half', ...L.half });
    }
  } else {
    const lines = ui.showTouch
      ? ['Tap an item, then tap where to put it', 'Double-tap sends it across', 'Hold one to star it: it stays put']
      : ['Shift+click or double-click moves it across', 'Right-click takes half or places one', 'Alt+click stars it: it stays put'];
    lines.forEach((line, i) => {
      if (info.y + 23 + i * 22 < info.y + info.h - 4) {
        words(ctx, line, cx, info.y + 23 + i * 22, info.w - 16, 12, SOFT, 'center', 600);
      }
    });
  }
}

/** How many the pick holds: part of a stack after a split, else all of it. */
function heldCount(ui, inv) {
  const slot = ui.invPick && lookedAt(ui, inv);
  return slot ? Math.min(ui.invPick.n || slot.count, slot.count) : 0;
}

/** Someone to stand in the window: still, facing right. */
const MODEL = { x: 0, y: 0, vx: 0, vy: 0, w: 0.6, h: 1.55, facing: 1, onGround: true };

function heroBox(ctx, r, inv, ui) {
  box(ctx, r, 8, '#173a28');
  outline(ctx, r, 8, '#3f7a54', 1.5);
  // His height, held so a hat still fits above his head.
  const h = Math.min(r.h - 16, r.w * 1.15);
  ctx.save();
  roundRect(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 7);
  ctx.clip();
  drawHero(ctx, MODEL, {
    x: r.x + r.w / 2 - 4,
    y: r.y + r.h - Math.max(4, (r.h - h) / 2 - 4),
    h,
    item: heldItem(inv, h),
    gear: heroGear(ui.look, inv.worn),
  });
  ctx.restore();
}

export function drawChestPanel(ctx, inv, ui) {
  const layout = chestPanelLayout(W, H, inv.bag.length, HOTBAR_SIZE);
  const { panel, close, buttons, chestSlots, hotbarSlots, bagSlots, labels } = layout;
  ui.chestHit = [];
  ui.bagHit = [];

  shade(ctx);
  windowBox(ctx, panel);
  ui.panelRect = { x: panel.x, y: panel.y, w: panel.w, h: panel.h };

  words(ctx, 'Chest', labels.title.x, labels.title.y, 70, 19, GOLD);
  closeButton(ctx, close, ui.chestHit);
  const held = heldCount(ui, inv);
  const half = held > 1 ? { x: close.x - 82, y: close.y, w: 76, h: close.h } : null;
  words(ctx, ui.invPick && ui.invPick.n ? 'Holding ' + held : 'Tap an item, then a slot', labels.headerHint.x, labels.headerHint.y,
    (half || close).x - labels.headerHint.x - 8, 12, SOFT, 'left', 600);
  if (half) {
    button(ctx, half, 'Half');
    ui.chestHit.push({ kind: 'half', ...half });
  }

  const chest = ui.chestOpen.slots;
  words(ctx, 'In the chest', labels.chest.x, labels.chest.y, 170, 12, GOLD);
  slots(ctx, ui, chestSlots, chest, 'chest', ui.chestHit);

  button(ctx, buttons.match, 'Put in matching items', 'green', 12);
  ui.chestHit.push({ kind: 'match', ...buttons.match });
  button(ctx, buttons.take, 'Take all');
  ui.chestHit.push({ kind: 'takeall', ...buttons.take });

  words(ctx, 'Hotbar', labels.hotbar.x, labels.hotbar.y, 170, 12, SOFT);
  slots(ctx, ui, hotbarSlots, inv.hotbar, 'hotbar', ui.chestHit);

  words(ctx, 'Backpack ' + bagUsed(inv) + '/' + BAG_SIZE, labels.bag.x, labels.bag.y, 170, 12, SOFT);
  slots(ctx, ui, bagSlots, inv.bag, 'bag', ui.chestHit);

  const slot = lookedAt(ui, inv);
  words(ctx, slot ? itemName(slot.id) + ' - ' + itemInfo(slot) : ui.showTouch ? 'Double-tap sends an item across' : 'Shift+click sends an item across',
    labels.footer.x, labels.footer.y, panel.w - 24, 12, slot ? rarityOf(slot.id).color : SOFT, 'center', 600);
}

const GROUP_ICON = { blocks: BLOCK.PLANKS, tools: 'wood_pick', home: BLOCK.WORKBENCH, food: 'apple', smelt: 'iron_ingot', walls: 'wall_wood', wear: 'iron_helmet', farm: 'seed_wheat', decor: BLOCK.PLANT_POT, eggs: 'spawn_sheep' };

function groupChip(ctx, r, tab, on) {
  button(ctx, r, '', on ? 'green' : 'slate');
  const icon = GROUP_ICON[tab.id];
  const cx = r.x + r.w / 2;
  if (icon != null) drawItemIcon(ctx, cx - 11, r.y + 2, 22, icon);
  else {
    ctx.fillStyle = '#fff';
    for (const [dx, dy] of [[-9, 0], [1, 0], [-9, 10], [1, 10]]) ctx.fillRect(cx + dx, r.y + 4 + dy, 8, 8);
  }
  words(ctx, tab.label, cx, r.y + r.h - 6, r.w - 4, 11, '#fff', 'center', 800);
}

export function arrow(ctx, r, dir, live) {
  button(ctx, r, '', live ? 'slate' : 'off');
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2 - 1;
  ctx.fillStyle = live ? '#fff' : '#6d7a73';
  ctx.beginPath();
  ctx.moveTo(cx - 8, cy - 4 * dir);
  ctx.lineTo(cx + 8, cy - 4 * dir);
  ctx.lineTo(cx, cy + 6 * dir);
  ctx.fill();
}

function freshDot(ctx, x, y) {
  ctx.beginPath();
  ctx.arc(x, y, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffcf3f';
  ctx.fill();
  ctx.strokeStyle = '#3a2800';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function drawCraftPanel(ctx, inv, world, player, ui) {
  const q = ui.craftQueue;
  const L = craftLayout(W, H, q ? q.jobs.length : 0);
  ui.craftHit = [];
  const hits = ui.craftHit;
  frame(ctx, ui, L, 'craft', hits);
  if (q) hits.push(...drawQueueCells(ctx, L.queued, q, drawItemIcon, 'queued'));

  const view = craftView(inv, world, player, ui, ui.creative);
  const { list, selected } = view;
  const known = world.meta && world.meta.known;

  const hint = !ui.creative && nextStep(known);
  if (hint) {
    box(ctx, L.next, 8, '#3a3413');
    outline(ctx, L.next, 8, '#b99c3a', 1.5);
    words(ctx, hint.text, L.next.x + 10, L.next.y + 22, L.next.w - (view.upgrade ? 134 : 20), 13, '#ffe9a3');
    if (hint.recipe && view.all.some(r => r.recipe.id === hint.recipe)) {
      hits.push({ kind: 'next', id: hint.recipe, ...L.next });
    }
  } else {
    words(ctx, ui.creative ? 'Creative: every recipe is open' : 'You have made it all. Build something!',
      L.next.x + 4, L.next.y + 22, L.next.w - (view.upgrade ? 128 : 8), 13, SOFT);
  }
  if (view.upgrade) {
    const r = { x: L.next.x + L.next.w - 116, y: L.next.y, w: 116, h: L.next.h };
    const ready = !missingFor(inv, view.chests, view.upgrade).length;
    button(ctx, r, 'Upgrade', ready ? 'green' : 'slate', 15);
    // Pushed after the hint, so it wins where they overlap.
    hits.push({ kind: 'upgrade', id: view.upgrade.id, ...r });
  }

  view.tabs.forEach((t, i) => {
    groupChip(ctx, L.groups[i], t, t.id === view.tab);
    hits.push({ kind: 'tab', tab: t.id, ...L.groups[i] });
  });

  craftGrid(ctx, ui, L, view);
  if (!list.length) {
    words(ctx, ui.craftCanOnly ? 'Nothing you can make yet' : 'Pick up things to find recipes',
      L.area.x + L.area.w / 2, L.area.y + 30, L.area.w - 8, 13, SOFT, 'center');
  }

  const c = L.canOnly;
  button(ctx, c, '', ui.craftCanOnly ? 'green' : 'slate');
  box(ctx, { x: c.x + 9, y: c.y + 7, w: 18, h: 18 }, 4, '#0a1a13');
  if (ui.craftCanOnly) box(ctx, { x: c.x + 13, y: c.y + 11, w: 10, h: 10 }, 2, '#fff');
  words(ctx, 'Can make now', c.x + 36, c.y + 21, c.w - 42, 13);
  hits.push({ kind: 'canOnly', ...c });

  box(ctx, L.detail, 10, '#0c2116');
  outline(ctx, L.detail, 10, '#2f5c41', 1.5);
  if (!selected) {
    words(ctx, 'Nothing to make yet', L.detail.x + L.detail.w / 2, L.detail.y + 40, L.detail.w - 16, 13, SOFT, 'center');
    return;
  }
  recipeDetail(ctx, inv, ui, L, view, known);
}

/** Two of a kind stay side by side in Craft: folding them would save one tile. */
const CRAFT_FOLD_FROM = 3;

/**
 * The tiles as slots, with the chosen recipe's family opened after a jump.
 * "Can make now" is already short, so nothing hides there.
 */
function craftEntries(ui, view) {
  if (ui.craftCanOnly) return view.list.map(id => ({ id }));
  const at = new Map(view.all.map((r, i) => [r.recipe.id, i]));
  return foldItems(view.list, {
    least: CRAFT_FOLD_FROM,
    idOf: (row) => row.recipe.out[0],
    order: (a, b) => at.get(a.recipe.id) - at.get(b.recipe.id),
  });
}

/** Scroll arrows, the finger's list and the rows showing, for a window with a grid. */
function gridScroll(ctx, ui, key, open, L, rows, name, hits) {
  const max = Math.max(0, rows.length - L.rows);
  const scroll = Math.max(0, Math.min(max, ui[name] || 0));
  ui[name] = scroll;
  swipeList(ui, {
    key, area: L.area, step: L.cell + L.gap, max, live: () => !!ui[open], get: () => ui[name], set: (v) => { ui[name] = v; },
  });
  if (max > 0 || open === 'creativeOpen') {
    arrow(ctx, L.up, -1, scroll > 0);
    arrow(ctx, L.down, 1, scroll < max);
    hits.push({ kind: 'scroll', dir: -1, ...L.up }, { kind: 'scroll', dir: 1, ...L.down });
  }
  return scroll;
}

/** After a family opens, keep its slot in place and bring the tray into view. */
function reveal(ui, list, rows, viewRows, name) {
  const want = ui.familyReveal;
  if (!want || want.list !== list) return;
  ui.familyReveal = null;
  stopSwipe(ui);
  const at = revealRow(rows, want.fam, want.row, viewRows);
  if (at != null) ui[name] = at;
}

/** The family's slot: which recipe it stands for, and whether any can be made. */
function craftFace(ui, view, family, members) {
  const byId = (id) => members.find(r => r.recipe.id === id);
  const chosen = view.selected && members.find(r => familyOf(r.recipe) === familyOf(view.selected.recipe));
  const face = familyFace(family, members.map(r => r.recipe.out[0]), ui.familyLast && ui.familyLast[family.id]);
  const row = chosen || members.find(r => r.can && r.recipe.out[0] === face) || members.find(r => r.can)
    || members.find(r => r.recipe.out[0] === face) || byId(members[0].recipe.id);
  return { row, chosen: !!chosen, can: members.some(r => r.can), fresh: members.some(r => r.fresh) };
}

function craftGrid(ctx, ui, L, view) {
  const hits = ui.craftHit;
  const { selected } = view;
  let entries = craftEntries(ui, view);
  // A jump from a hint or an ingredient opens whatever the recipe is folded in.
  const jump = ui.craftJump;
  ui.craftJump = false;
  const mine = (row) => selected && familyOf(selected.recipe) === familyOf(row.recipe);
  if (jump) {
    const inside = entries.find(e => e.family && e.members.some(mine));
    if (inside) ui.craftFamily = inside.family.id;
  }
  const rows = foldRows(entries, ui.craftFamily, L.cols);
  if (jump) {
    const at = rows.findIndex(r => r.cells.some(c => !c.family && mine(c.id)));
    if (at >= 0) ui.craftScroll = Math.max(0, at - 1);
  }
  reveal(ui, 'craft', rows, L.rows, 'craftScroll');
  const scroll = gridScroll(ctx, ui, ['craft', view.tab, !!ui.craftCanOnly].join(), 'craftOpen', L, rows, 'craftScroll', hits);
  const top = Math.round(scroll);

  drawFoldGrid(ctx, rows, { area: L.area, cell: L.cell, gap: L.gap, scroll }, (c, x, y, hit, r) => {
    const face = c.family ? craftFace(ui, view, c.family, c.members) : { row: c.id, can: c.id.can, fresh: c.id.fresh };
    const row = face.row;
    const open = c.family && ui.craftFamily === c.family.id;
    const on = c.family ? face.chosen && !open : mine(row);
    well(ctx, x, y, L.cell, face.can ? '#24492c' : '#0e1d16', face.can ? GREEN : null);
    ctx.globalAlpha = face.can ? 1 : 0.5;
    drawItemIcon(ctx, x + 6, y + 6, L.cell - 12, row.recipe.out[0]);
    ctx.globalAlpha = 1;
    drawRarity(ctx, row.recipe.out[0], x + 8, y + L.cell - 9);
    if (on) outline(ctx, { x: x - 2, y: y - 2, w: L.cell + 4, h: L.cell + 4 }, 9, '#fff', 3);
    if (c.family) {
      familyMark(ctx, x, y, L.cell, c.members.length, open);
      if (face.fresh) freshDot(ctx, x + 6, y + 5);
      hits.push({ kind: 'family', fam: c.family.id, id: row.recipe.id, out: row.recipe.out[0],
        ids: c.members.map(m => m.recipe.id), row: r - top, ...hit });
      return;
    }
    if (row.recipe.out[1] > 1) countBadge(ctx, x, y, L.cell, row.recipe.out[1]);
    if (row.kinds > 1) woodDots(ctx, x + 5, y + 5, row.woods);
    if (face.fresh) freshDot(ctx, x + L.cell - 5, y + 5);
    hits.push({ kind: 'select', id: row.recipe.id, out: row.recipe.out[0], family: c.of && c.of.id, ...hit });
  });
}

/** Little rounds of wood on a tile that comes in more than one: up to three of them. */
function woodDots(ctx, x, y, woods) {
  woods.slice(0, 3).forEach((wood, i) => {
    box(ctx, { x: x + i * 7, y, w: 6, h: 6 }, 3, '#17120e');
    box(ctx, { x: x + i * 7 + 1, y: y + 1, w: 4, h: 4 }, 2, TONES[wood].base);
  });
}

/** The choice of wood for a thing made in more than one. */
function woodChoice(ctx, ui, L, view, recipe) {
  const rects = woodRects(L, view.woods.length);
  view.woods.forEach((row, i) => {
    const wood = row.recipe.wood || 'oak';
    const b = rects[i];
    const on = row.recipe.id === recipe.id;
    button(ctx, b, '', on ? 'green' : 'slate');
    box(ctx, { x: b.x + b.w / 2 - 12, y: b.y + 6, w: 24, h: 10 }, 3, '#17120e');
    box(ctx, { x: b.x + b.w / 2 - 11, y: b.y + 7, w: 22, h: 8 }, 2, TONES[wood].base);
    words(ctx, TIMBER[wood].name, b.x + b.w / 2, b.y + b.h - (b.h < 44 ? 8 : 10), b.w - 4, 13,
      row.can || on ? '#fff' : '#b9c6be', 'center', 800);
    if (on) outline(ctx, b, 9, '#fff', 2);
    ui.craftHit.push({ kind: 'wood', id: row.recipe.id, wood, ...b });
  });
}

function recipeDetail(ctx, inv, ui, L, view, known) {
  const hits = ui.craftHit;
  const d = L.detail;
  const { recipe, stationOk } = view.selected;
  const { chests, count } = view;
  const [outId, outN] = recipe.out;
  const p = L.picture;
  const back = !!(ui.craftBack && ui.craftBack.length);
  const nameW = d.x + d.w - (back ? 46 : 8) - (p.x + p.w + 10);

  well(ctx, p.x, p.y, p.w);
  drawItemIcon(ctx, p.x + 6, p.y + 6, p.w - 12, outId);
  drawRarity(ctx, outId, p.x + 8, p.y + p.h - 9);
  words(ctx, shortName(recipe), p.x + p.w + 10, p.y + 21, nameW, 16, rarityOf(outId).color);
  words(ctx, recipe.from ? 'Makes your bench better' : 'Makes ' + outN * count, p.x + p.w + 10, p.y + 41, nameW, 12, SOFT, 'left', 600);
  if (back) {
    button(ctx, L.back, '', 'slate');
    const cx = L.back.x + L.back.w / 2;
    const cy = L.back.y + L.back.h / 2 - 1;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy);
    ctx.lineTo(cx, cy - 9);
    ctx.lineTo(cx, cy + 9);
    ctx.fill();
    ctx.fillRect(cx - 1, cy - 3, 11, 6);
    hits.push({ kind: 'back', ...L.back });
  }

  let usesChest = false;
  const slotW = Math.min(76, (d.w - 16) / Math.max(1, recipe.in.length));
  recipe.in.forEach(([id, n, exact], i) => {
    const x = d.x + 8 + i * slotW;
    const y = L.ingredientsY;
    const need = n * count;
    const own = countFor(inv, id, exact);
    const boxed = chestCount(chests, id, exact);
    if (own < need && boxed > 0) usesChest = true;
    const short = own + boxed < need;
    const jump = recipeFor(id, known, ui.creative);
    const cx = x + slotW / 2;
    well(ctx, cx - 20, y, 40, '#0a1a13', short ? RED : null);
    drawItemIcon(ctx, cx - 15, y + 5, 30, id);
    words(ctx, (own + boxed) + '/' + need, cx, y + 54, slotW - 4, 13, short ? RED : INK, 'center', 800);
    if (jump) {
      // A small "+" says this one can be made too.
      box(ctx, { x: cx + 11, y: y - 4, w: 14, h: 14 }, 7, '#4ca636');
      words(ctx, '+', cx + 18, y + 7, 14, 13, '#fff', 'center', 800);
      hits.push({ kind: 'ingredient', id: exact ? jump.id : familyOf(jump), anyWood: !exact,
        x: cx - 22, y, w: 44, h: 58 });
    }
  });

  if (view.woods.length) woodChoice(ctx, ui, L, view, recipe);
  // Two rows of woods on a tall screen reach down to the station line, which moves over.
  const beside = !L.landscape && view.woods.length && woodRects(L, view.woods.length)[0].y < L.woods.y;
  const lineX = beside ? (d.x + L.woods.x) / 2 : d.x + d.w / 2;
  const lineW = beside ? L.woods.x - d.x - 8 : d.w - 12;

  const need = STATION_NAMES[recipe.station] || '';
  const stationLine = !need ? 'Make it anywhere'
    : stationOk ? need + ' is close by' : 'Needs a ' + need + ' close by';
  words(ctx, stationLine, lineX, L.stationY, lineW, 12, stationOk ? SOFT : RED, 'center');
  if (usesChest) words(ctx, 'using nearby chests', lineX, L.chestNoteY, lineW, 11, GOLD, 'center', 600);

  if (recipe.from) {
    upgradeButton(ctx, hits, L.craft, inv, chests, recipe);
    return;
  }
  const most = materialBatches(inv, chests, recipe);
  button(ctx, L.minus, '−', count > 1 ? 'slate' : 'off', 20);
  button(ctx, L.plus, '+', count < most ? 'slate' : 'off', 20);
  button(ctx, L.max, 'Max', most > 1 ? 'slate' : 'off');
  words(ctx, '×' + count, L.count.x + L.count.w / 2, L.count.y + 23, L.count.w, 16, INK, 'center', 800);
  hits.push({ kind: 'minus', ...L.minus }, { kind: 'plus', ...L.plus }, { kind: 'max', ...L.max });

  const short = recipe.in.find(([id, n, exact]) => countFor(inv, id, exact) + chestCount(chests, id, exact) < n * count);
  let why = '';
  if (!stationOk) why = 'Needs a ' + need + ' close by';
  else if (short) why = 'Need ' + (short[1] * count - countFor(inv, short[0], short[2]) - chestCount(chests, short[0], short[2])) + ' more ' + ingredientName(short[0], short[2]);
  else if (!canFit(inv, chests, recipe, count)) why = 'Your bag is full';
  const r = L.craft;
  if (why) {
    button(ctx, r, '', 'off');
    words(ctx, "Can't craft yet", r.x + r.w / 2, r.y + 17, r.w - 10, 11, '#b9c6be', 'center', 600);
    words(ctx, why, r.x + r.w / 2, r.y + 33, r.w - 10, 13, '#fff', 'center', 800);
  } else {
    button(ctx, r, count > 1 ? 'CRAFT ×' + count : 'CRAFT', 'green', 18);
  }
  hits.push({ kind: 'craft', recipe, stationOk, ...r });
}

function upgradeButton(ctx, hits, r, inv, chests, up) {
  const miss = missingFor(inv, chests, up)[0];
  if (miss) {
    button(ctx, r, '', 'off');
    words(ctx, "Can't upgrade yet", r.x + r.w / 2, r.y + 17, r.w - 10, 11, '#b9c6be', 'center', 600);
    words(ctx, 'Need ' + (miss.need - miss.have) + ' more ' + ingredientName(miss.id, miss.exact), r.x + r.w / 2, r.y + 33, r.w - 10, 13, '#fff', 'center', 800);
  } else {
    button(ctx, r, 'UPGRADE', 'green', 18);
  }
  hits.push({ kind: 'doUpgrade', ...r });
}

/** The catalog does not change while playing, so it is folded once for each view of it. */
const folded = new Map();
function creativeEntries(tab, query) {
  const key = tab + '|' + query;
  let entries = folded.get(key);
  if (!entries) {
    const list = filterCatalog(creativeCatalog(), tab, query);
    // Searching asks for the thing itself, so nothing is folded away.
    entries = query ? list.map(id => ({ id })) : foldItems(list);
    if (folded.size > 40) folded.clear();
    folded.set(key, entries);
  }
  return entries;
}

/** Creative: the block catalogue above your own pockets. */
export function drawCreativePanel(ctx, inv, ui) {
  const L = creativeLayout(W, H, inv.bag.length, HOTBAR_SIZE);
  ui.creativeHit = [];
  const hits = ui.creativeHit;
  // Dropping an item on empty window space deletes it; buttons sit on top.
  hits.push({ kind: 'void', x: L.win.x, y: L.win.y, w: L.win.w, h: L.win.h });
  frame(ctx, ui, L, 'creative', hits);

  const query = (ui.creativeQuery || '').trim();
  const tab = ui.creativeTab || 'all';
  const entries = creativeEntries(tab, query);
  const { catCols, area } = L;
  const rows = foldRows(entries, ui.familyOpen, catCols);
  reveal(ui, 'creative', rows, L.rows, 'creativeScroll');

  // The box itself is a real <input> laid over this spot, so touch gets a keyboard.
  ui.searchRect = L.search;
  box(ctx, L.search, 8, '#0a1a13');
  const scroll = gridScroll(ctx, ui, ['creative', tab, query].join(), 'creativeOpen', L, rows, 'creativeScroll', hits);

  CREATIVE_TABS.forEach((t, i) => {
    groupChip(ctx, L.chips[i], t, !query && t.id === tab);
    hits.push({ kind: 'ctab', tab: t.id, ...L.chips[i] });
  });

  const top = Math.round(scroll);
  drawFoldGrid(ctx, rows, { area, cell: L.cell, gap: L.gap, scroll }, (c, x, y, hit, r) => {
    const open = c.family && ui.familyOpen === c.family.id;
    const id = c.family ? familyFace(c.family, c.members, ui.familyLast && ui.familyLast[c.family.id]) : c.id;
    well(ctx, x, y, L.cell, open ? '#4a4318' : '#0a1a13', open ? GOLD : null);
    drawItemIcon(ctx, x + 5, y + 5, L.cell - 10, id);
    drawRarity(ctx, id, x + 8, y + L.cell - 9);
    if (c.family) {
      familyMark(ctx, x, y, L.cell, c.members.length, open);
      hits.push({ kind: 'family', fam: c.family.id, name: c.family.name, id, ids: c.members, row: r - top, ...hit });
    } else hits.push({ kind: 'give', id, ...hit });
  });
  if (!entries.length) {
    words(ctx, 'Nothing has that name', area.x + area.w / 2, area.y + 24, area.w - 8, 13, SOFT, 'center');
  }

  const count = (list) => list.reduce((n, row) => n + row.cells.length, 0);
  const first = count(rows.slice(0, top));
  const last = first + count(rows.slice(top, top + L.rows));
  const total = count(rows);
  const l = L.invLabel;
  words(ctx, ui.invPick ? 'Tap a block above to throw yours away'
    : 'Yours: hotbar and backpack ' + bagUsed(inv) + '/' + BAG_SIZE, l.x, l.y, l.w - 90, 11, GOLD);
  if (total) words(ctx, (first + 1) + '–' + last + ' of ' + total, l.x + l.w, l.y, 84, 11, SOFT, 'right');
  slots(ctx, ui, L.hotbarSlots, inv.hotbar, 'hotbar', hits);
  slots(ctx, ui, L.bagSlots, inv.bag, 'bag', hits);
}

export function drawHoverTip(ctx, ui) {
  const tip = ui && ui.hoverTip;
  if (!tip || !tip.text) return;
  const age = performance.now() - tip.t0;
  if (age >= NAME_MS) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, (NAME_MS - age) / 250);
  ctx.font = font(12);
  let tw = ctx.measureText(tip.text).width;
  if (tip.sub) {
    ctx.font = font(11, 600);
    tw = Math.max(tw, ctx.measureText(tip.sub).width);
  }
  const bw = Math.min(W - 12, tw + 20);
  const bh = tip.sub ? 38 : 22;
  // Right under the item, or over it when there is no room below.
  const at = tip.at || { x: tip.x, y: tip.y, w: 0, h: 14 };
  let bx = at.x + at.w / 2 - bw / 2;
  let by = at.y + at.h + 3;
  if (bx + bw > W - 6) bx = W - bw - 6;
  if (bx < 6) bx = 6;
  if (by + bh > H - 4 - CHROME.bottom) by = at.y - bh - 3;
  box(ctx, { x: bx, y: by, w: bw, h: bh }, 8, '#060e0a');
  outline(ctx, { x: bx, y: by, w: bw, h: bh }, 8, '#5d9a74', 1.5);
  words(ctx, tip.text, bx + 10, by + 15, bw - 20, 12, rarityOf(tip.id).color);
  if (tip.sub) words(ctx, tip.sub, bx + 10, by + 31, bw - 20, 11, SOFT, 'left', 600);
  ctx.restore();
}

/** The HUD toast sits under the window, so say it again on top. */
export function drawMenuToast(ctx, ui) {
  if (!ui.toast || !(ui.toastT > 0) || !ui.panelRect) return;
  const r = ui.panelRect;
  ctx.globalAlpha = Math.min(1, ui.toastT * 2);
  ctx.font = font(13);
  // In the empty part of the title bar, or above the window on a tall screen.
  if (W > H) {
    const left = r.x + (ui.creative ? 402 : 274);
    const right = r.x + r.w - (ui.chestOpen ? 138 : ui.keep ? 94 : 54); // the chest's Half button, the keepsake
    drawPill(ctx, ui.toast, (left + right) / 2, r.y + 10, 30, right - left, '#1f5a2c');
  } else {
    drawPill(ctx, ui.toast, r.x + r.w / 2, r.y - CHROME.top >= 40 ? r.y - 36 : r.y + 10, 30, r.w - 24, '#1f5a2c');
  }
  ctx.globalAlpha = 1;
}

export function drawInvDragGhost(ctx, ui) {
  const d = ui && ui.invDrag;
  if (!d || !(d.active || d.lifted) || d.id == null) return;
  const size = 40;
  const x = d.x - size / 2;
  const y = d.y - size / 2;
  ctx.globalAlpha = 0.9;
  well(ctx, x, y, size);
  drawItemIcon(ctx, x + 5, y + 5, size - 10, d.id);
  if (d.count > 1) countBadge(ctx, x, y, size, d.count);
  ctx.globalAlpha = 1;
}
