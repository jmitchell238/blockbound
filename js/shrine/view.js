/**
 * Framing a room: the whole of it as big as it fits without the screen buttons
 * or the thumbs on it. Zoomed closer, the view follows him inside the room.
 */
import { W, H, TILE } from '../core/constants.js';
import { shrineButtons, STICK, JUMP, CHROME } from '../render/hudLayout.js';

/** Room for the two suns above the room. */
const SUNS = 34;

/** The part of the screen a room may fill, the best of two ways round the buttons. */
export function roomArea(room, showTouch) {
  const { menu, debug, leave, reset } = shrineButtons(W, H);
  const gap = debug.x - menu.x - menu.w;
  const wide = W > H;
  // Under the thumbs on a tall screen.
  const bottom = showTouch && !wide ? H - STICK.up - STICK.r - 4 : H - 8 - CHROME.bottom;
  const fit = (x, y) => ({ x, y, w: W - 2 * x, h: bottom - y });
  const zoom = (a) => Math.min(a.w / (room.w * TILE), a.h / (room.h * TILE), 1.5);
  let side = Math.max(debug.x + debug.w, W - reset.x) + 4;
  if (showTouch && wide) side = Math.max(side, STICK.x + STICK.r + 2, JUMP.right + 52);
  const ways = [fit(side, SUNS + CHROME.top)];
  // Under the row of buttons and using the whole width, where no thumb is there.
  if (!(showTouch && wide)) ways.push(fit(4, Math.max(menu.y + menu.h, leave.y + leave.h) + gap / 2));
  const best = ways.sort((a, b) => zoom(b) - zoom(a))[0];
  return { ...best, zoom: zoom(best) };
}

export function frameRoom(s) {
  const { cam, player } = s;
  const sh = s.shrine;
  const room = sh.rooms[sh.room];
  const area = roomArea(room, !!s.ui.showTouch);
  sh.fit = area.zoom;
  cam.zoom = area.zoom * sh.closer;
  const ts = TILE * cam.zoom;
  const hold = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
  const halfW = area.w / 2 / ts;
  const halfH = area.h / 2 / ts;
  cam.x = hold(player.x, room.x0 + halfW, room.x0 + room.w - halfW);
  cam.y = hold(player.y + (player.lift || 0) - 0.8, room.y0 + halfH, room.y0 + room.h - halfH) - (area.y + area.h / 2 - H / 2) / ts;
}
