/**
 * Pure layout for the bottom HUD — hotbar tray, slots, and the status bars
 * that sit directly above them. No canvas, no browser globals, so the
 * geometry can be unit-tested in node.
 *
 * This module exists because the renderer and the hit-tester used to carry
 * their own copies of the hotbar numbers, and they had drifted: drawHUD drew
 * slot=42/gap=5 while handlePointer tested slot=40/gap=4. At W=640 that put a
 * tap at x=460 inside the drawn slot 7 but selected slot 8, and made the outer
 * edges of the first and last slots select nothing (bb-37u). Both sides now
 * read the numbers from here, so they cannot disagree again.
 */

export const HOTBAR_SLOT = 42;
export const HOTBAR_GAP = 5;

/** Height of the heart and drumstick rows. */
export const BAR_H = 15;
/** Gap between the tray and that row. */
export const BAR_LIFT = 5;
/** Hearts per row, and the same number of drumsticks. */
export const PIPS = 10;
/** The energy sliver is deliberately thin — see `bars.energy` below. */
const ENERGY_H = 3;

/**
 * @param {number} W viewport width in render units
 * @param {number} H viewport height in render units
 * @param {number} hotbarSize number of hotbar slots
 */
export function hudLayout(W, H, hotbarSize) {
  const slot = HOTBAR_SLOT;
  const gap = HOTBAR_GAP;
  const total = hotbarSize * slot + (hotbarSize - 1) * gap;
  const hx = (W - total) / 2;
  const hy = H - 60 - CHROME.bottom;

  const tray = { x: hx - 8, y: hy - 8, w: total + 16, h: slot + 16 };

  const slots = [];
  for (let i = 0; i < hotbarSize; i++) {
    slots.push({ i, x: hx + i * (slot + gap), y: hy, w: slot, h: slot });
  }

  // Health left, hunger right, both riding just above the tray the way most
  // games put them. Each takes a bit under half the tray so they never touch.
  const barW = Math.min(PIPS * BAR_H + (PIPS - 1) * 1.5, (total - 8) / 2);
  const barsY = tray.y - BAR_LIFT - BAR_H;

  const bars = {
    hp: { x: hx, y: barsY, w: barW, h: BAR_H },
    // Extra hearts (the 11th on) sit in a second row above the first.
    hp2: { x: hx, y: barsY - BAR_H - 1, w: barW, h: BAR_H },
    hunger: { x: hx + total - barW, y: barsY, w: barW, h: BAR_H },
    // Energy gates sprinting, so hiding it entirely would slow a player down
    // with no visible cause. It gets a thin full-width sliver tucked between
    // the bars and the tray, drawn only while below full: invisible in normal
    // play, present exactly when it explains something. Its slot is reserved
    // whether or not it is drawn, so the bars above never jump.
    energy: { x: hx, y: barsY + BAR_H + 1, w: total, h: ENERGY_H },
    shields: { x: hx + barW + 2, y: barsY, w: total - 2 * barW - 4, h: BAR_H },
  };

  return { slot, gap, total, hx, hy, tray, slots, bars };
}

/**
 * Which hotbar slot is at this point, or -1.
 * Callers still own the decision to swallow taps that land in the tray but
 * between slots — otherwise a tap in a gap would fall through and place a
 * block behind the hotbar.
 */
export function hotbarSlotAt(W, H, hotbarSize, x, y) {
  const L = hudLayout(W, H, hotbarSize);
  for (const s of L.slots) {
    if (x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) return s.i;
  }
  return -1;
}

/** Thumbstick: centre `x`, `up` from the bottom edge, ring radius `r`. Drawn and hit-tested from here. */
export const STICK = { get x() { return 70 + CHROME.left; }, get up() { return 160 + CHROME.bottom; }, r: 52 };

/** The HIT button: `right` and `up` from the lower-right corner. Moves above the DOWN pad when that shows. */
export function attackPad(flyPads) {
  return { right: 162 + CHROME.right, up: (flyPads ? 250 : 124) + CHROME.bottom, r: 36 };
}

/** The JUMP pad: `right` and `up` from the lower-right corner; DOWN sits beside it when flying. */
export const JUMP = { get right() { return 70 + CHROME.right; }, get up() { return 160 + CHROME.bottom; } };
export const DOWN_PAD = { get right() { return 168 + CHROME.right; }, get up() { return 160 + CHROME.bottom; }, r: 36 };

/**
 * How the screen buttons are sized: stage scale (screen pixels per unit) and the
 * device's safe-area insets in stage units. Set by ui/playChrome.js.
 */
export const CHROME = { scale: 1, left: 0, top: 0, right: 0, bottom: 0, more: false, row: 0, undo: false };

/** The minimap: `w` from the right edge to its left side, `y` from the top. */
export const MINIMAP = { w: 104, y: 32, h: 64 };

/** Where the opened Extras buttons end, or 0 while they are put away. */
export function trayEnd(W, H) {
  if (!CHROME.row) return 0;
  const last = chromeLayout(W, H, { cheats: CHROME.row }).cheats.at(-1);
  return last.y + last.h;
}

/**
 * The top of the toast. A wide screen keeps it in the top strip, above the
 * opened buttons; on a tall one it goes under them and under Undo.
 */
export function toastTop(W, H) {
  if (W > H) return 56 + CHROME.top;
  const { undo } = chromeLayout(W, H);
  const end = Math.max(trayEnd(W, H), CHROME.undo ? undo.y + undo.h : 0);
  return Math.max(104 + CHROME.top, end && end + 6);
}

/**
 * Where each DOM screen button goes, in stage units. `more` is the Extras button
 * beside Menu; `cheats` is how many buttons it opens, in a row under the top one.
 */
export function chromeLayout(W, H, { cheats = 0 } = {}) {
  const { scale, left, top, right, bottom } = CHROME;
  // About 50 units, and never under 44 screen pixels; the same for the gap and 8.
  const s = Math.max(50, 44 / scale);
  const g = Math.max(8, 8 / scale);
  const box = (x, y, size = s) => ({ x, y, w: size, h: size });
  const landscape = W > H;
  const menu = box(g + left, 4 + top);
  let bag, craft, blocks, fly;
  if (landscape) {
    // Beside the hotbar: backpack and craft on the right, creative on the left.
    const y = H - s - 8 - bottom;
    const tray = hudLayout(W, H, 8).tray;
    bag = box(tray.x + tray.w + g, y);
    craft = box(bag.x + s + g, y);
    blocks = box(g + left, y);
    fly = box(blocks.x + s + g, y);
  } else {
    // The hotbar fills the width, so they sit just above the stick.
    const y = H - STICK.up - STICK.r - g - s;
    bag = box(g + left, y);
    craft = box(bag.x + s + g, y);
    blocks = box(g + left, y - g - s);
    fly = box(blocks.x + s + g, y - g - s);
  }
  // The action button sits over JUMP.
  const a = s + 18;
  const act = box(W - a - 12 - right, H - JUMP.up - 50 - g - a, a);
  const more = box(menu.x + s + g, menu.y);
  // Undo: beside the minimap, or directly under it on a tall screen.
  const under = MINIMAP.y + MINIMAP.h + 6 + top;
  const undo = box(W - right - (landscape ? 112 : g) - s, landscape ? 4 + top : under);
  // The opened buttons go under the coordinates. On a wide screen the toast's
  // strip is there too; on a tall one the minimap, which they would reach. They
  // leave Undo's place free.
  const rowY = landscape ? Math.max(menu.y + s + 26, 96 + top) : under;
  const end = landscape ? W - right - 112 : undo.x - g;
  const across = Math.max(1, Math.floor((end - menu.x + g) / (s + g)));
  const row = [];
  for (let i = 0; i < cheats; i++) row.push(box(menu.x + (i % across) * (s + g), rowY + Math.floor(i / across) * (s + g)));
  // Turn sits by the action button: beside it, or above it on a tall screen.
  // Flying adds a HIT pad there, so then it goes the other side of that pad.
  const turn = !landscape ? box(act.x + (a - s) / 2, act.y - g - s)
    : box((CHROME.flying ? W - attackPad(true).right - attackPad(true).r : act.x) - g - s, act.y + (a - s) / 2);
  return { size: s, gap: g, menu, more, bag, craft, blocks, fly, act, turn, cheats: row, undo };
}

/**
 * A guardian's name and health, at the top: between the top-left buttons and the
 * minimap, or under them when there is no room between.
 */
export function bossBarRect(W, H) {
  const { top, right } = CHROME;
  const { menu, more, undo, gap } = chromeLayout(W, H);
  const h = 36;
  const first = CHROME.more ? more : menu;
  const left = first.x + first.w + gap;
  // The minimap takes 112 units of the top right.
  let end = W - 112 - gap - right;
  // Undo's place is kept, shown or not.
  if (undo.y < 4 + top + h) end = Math.min(end, undo.x - gap);
  let y = 4 + top;
  let from = left;
  // A phone held upright has about 130 units left beside the Extras button.
  if (end - left < 128) {
    const opened = trayEnd(W, H);
    y = Math.max(menu.y + menu.h + 26, undo.y < menu.y + menu.h ? undo.y + undo.h + 6 : 0, opened && opened + 6);
    from = gap;
    end = W - gap;
  }
  const w = Math.min(300, end - from);
  return { x: Math.max(from, Math.min(end - w, (W - w) / 2)), y, w, h };
}

/**
 * Inside a shrine: Menu and Extras top left (Debug opens under Menu), Reset and
 * Leave top right, where no thumb rests. `help` is the help light's own place in the same row, over
 * nothing but rock.
 */
export function shrineButtons(W, H) {
  const { scale, left, top, right } = CHROME;
  const s = Math.max(50, 44 / scale);
  const g = Math.max(8, 8 / scale);
  const box = (x) => ({ x, y: 4 + top, w: s, h: s });
  const menu = box(g + left);
  const leave = box(W - g - s - right);
  const reset = box(leave.x - s - g);
  const more = box(menu.x + s + g);
  const debug = { ...menu, y: menu.y + s + g };
  return { menu, more, debug, reset, leave, help: box(reset.x - s - g) };
}

/** What HUD text must stay out of among the screen buttons at the bottom. */
export function chromeObstacles(W, H, { creative } = {}) {
  const c = chromeLayout(W, H);
  return creative ? [c.bag, c.craft, c.act, c.blocks, c.fly] : [c.bag, c.craft, c.act];
}

/** What HUD text must stay out of while the touch pads show: the pads (circles) and the buttons. */
export function padObstacles(W, H, { kids, flying, creative } = {}) {
  const hit = attackPad(flying);
  const list = [
    { x: STICK.x, y: H - STICK.up, r: STICK.r },
    { x: W - JUMP.right, y: H - JUMP.up, r: kids ? 50 : 46 },
    { x: W - hit.right, y: H - hit.up, r: hit.r },
  ];
  if (flying) list.push({ x: W - DOWN_PAD.right, y: H - DOWN_PAD.up, r: DOWN_PAD.r });
  return list.concat(chromeObstacles(W, H, { creative }));
}

/** Middle and top of the item's name, under its slot, clear of the screen buttons beside the tray. */
export function hotbarNameSpot(W, H, hotbarSize, i, w) {
  const { slots, tray } = hudLayout(W, H, hotbarSize);
  const s = slots[i];
  const lo = Math.max(4, tray.x) + w / 2;
  const hi = Math.min(W - 4, tray.x + tray.w) - w / 2;
  const cx = lo > hi ? W / 2 : Math.max(lo, Math.min(hi, s.x + s.w / 2));
  return { cx, y: H - NAME_H - 1 - CHROME.bottom };
}

/** Highest-needed `y` at or above `y` where a w x h box centred on `cx` misses every circle and rect. */
export function liftClear(cx, y, w, h, obstacles) {
  let moved = true;
  while (moved) {
    moved = false;
    for (const c of obstacles) {
      if (c.r == null) {
        if (cx - w / 2 < c.x + c.w && cx + w / 2 > c.x && y < c.y + c.h && y + h > c.y) {
          y = c.y - h - 3;
          moved = true;
        }
        continue;
      }
      const nx = Math.max(cx - w / 2, Math.min(cx + w / 2, c.x));
      const ny = Math.max(y, Math.min(y + h, c.y));
      if (Math.hypot(c.x - nx, c.y - ny) < c.r + 2) {
        y = c.y - c.r - h - 3;
        moved = true;
      }
    }
  }
  return y;
}

export const NAME_H = 15;
export const PROMPT_H = 26;

/**
 * Where the interact prompt goes: above the hearts (above the tray in
 * creative), and above the touch pads where they would meet.
 */
export function hudTextSpots(W, H, hotbarSize, { creative, obstacles = [], promptW = 200, hearts = PIPS } = {}) {
  const L = hudLayout(W, H, hotbarSize);
  const floor = creative ? L.tray.y : hearts > PIPS ? L.bars.hp2.y : L.bars.hp.y;
  // Never up into the toast: a narrower prompt (the text shrinks) is better.
  const minY = (W > H ? 94 : 142) + CHROME.top;
  let width = promptW;
  const base = floor - PROMPT_H - 6;
  let promptY = liftClear(W / 2, base, width, PROMPT_H, obstacles);
  while (promptY < minY && width > 160) {
    width -= 10;
    promptY = liftClear(W / 2, base, width, PROMPT_H, obstacles);
  }
  return { promptY, promptW: width };
}
