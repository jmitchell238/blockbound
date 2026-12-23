/** Any color at all: a square of shades, a bar of hues. Mouse, touch and arrow keys. */
import { hexToHsv, hsvToHex } from '../interact/look.js';

/** How far one press of an arrow key moves. */
const HUE_STEP = 6, SHADE_STEP = 0.04;

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** The ring that shows where the color is taken from. */
function thumb(g, x, y, fill) {
  for (const [r, color] of [[13, '#000000'], [11.5, '#ffffff'], [8, '#000000'], [7, fill]]) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
}

/** Match the backing store to the size on screen. */
function sized(canvas) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const g = w && h && canvas.getContext('2d');
  if (!g) return null;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
  if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, w, h };
}

function paintSquare(canvas, [h, s, v]) {
  const c = sized(canvas);
  if (!c) return;
  const { g, w, h: tall } = c;
  const across = g.createLinearGradient(0, 0, w, 0);
  across.addColorStop(0, '#ffffff');
  across.addColorStop(1, hsvToHex([h, 1, 1]));
  g.fillStyle = across;
  g.fillRect(0, 0, w, tall);
  const down = g.createLinearGradient(0, 0, 0, tall);
  down.addColorStop(0, 'rgba(0,0,0,0)');
  down.addColorStop(1, '#000000');
  g.fillStyle = down;
  g.fillRect(0, 0, w, tall);
  thumb(g, Math.max(13, Math.min(w - 13, s * w)), Math.max(13, Math.min(tall - 13, (1 - v) * tall)), hsvToHex([h, s, v]));
}

function paintBar(canvas, [h]) {
  const c = sized(canvas);
  if (!c) return;
  const { g, w, h: tall } = c;
  const along = g.createLinearGradient(0, 0, w, 0);
  for (let i = 0; i <= 6; i++) along.addColorStop(i / 6, hsvToHex([i * 60, 1, 1]));
  g.fillStyle = along;
  g.fillRect(0, 0, w, tall);
  thumb(g, Math.max(13, Math.min(w - 13, h / 360 * w)), tall / 2, hsvToHex([h, 1, 1]));
}

/**
 * @param {object} o el and button build elements; title; start '#rrggbb';
 *   onChange(hex) while picking, then done(hex) or back()
 * @returns {{box: HTMLElement, preview: HTMLCanvasElement, start: () => void}}
 */
export function pickColor({ el, button, title, start, onChange, done, back }) {
  const hsv = hexToHsv(start);
  let hex = start;
  const box = el('div', 'menu-card ward-ask ward-picker');
  const preview = el('canvas', 'ward-preview ward-pickhero');
  const chip = el('div', 'ward-pickchip');
  const square = el('canvas', 'ward-sv');
  const bar = el('canvas', 'ward-hue');

  const show = () => {
    chip.style.background = hex;
    chip.textContent = hex.toUpperCase();
    // Dark words on a light color, light words on a dark one.
    chip.style.color = hsv[2] > 0.7 && hsv[1] < 0.6 ? '#12261a' : '#ffffff';
    paintSquare(square, hsv);
    paintBar(bar, hsv);
  };
  const set = (h, s, v) => {
    hsv[0] = Math.max(0, Math.min(359.9, h));
    hsv[1] = clamp01(s);
    hsv[2] = clamp01(v);
    hex = hsvToHex(hsv);
    show();
    onChange(hex);
  };

  const touch = (canvas, label, at, keys) => {
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'slider');
    canvas.setAttribute('aria-label', label);
    let held = false;
    const move = (e) => {
      const r = canvas.getBoundingClientRect();
      at(clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height));
    };
    canvas.addEventListener('pointerdown', (e) => {
      held = true;
      canvas.setPointerCapture(e.pointerId);
      canvas.focus();
      move(e);
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', (e) => { if (held) move(e); });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { held = false; });
    canvas.addEventListener('keydown', (e) => {
      const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      const dy = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
      if (!dx && !dy && e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Enter') done(hex);
      else keys(dx, dy);
    });
  };
  touch(square, 'Shade', (x, y) => set(hsv[0], x, 1 - y),
    (dx, dy) => set(hsv[0], hsv[1] + dx * SHADE_STEP, hsv[2] + dy * SHADE_STEP));
  touch(bar, 'Hue', (x) => set(x * 360, hsv[1], hsv[2]),
    (dx, dy) => set(hsv[0] + (dx + dy) * HUE_STEP, hsv[1], hsv[2]));

  const shown = el('div', 'ward-pickshow');
  shown.append(preview, chip);
  const tools = el('div', 'ward-picktools');
  tools.append(square, bar);
  const body = el('div', 'ward-pickbody');
  body.append(shown, tools);
  const head = el('header', 'menu-head');
  head.append(button('secondary menu-exit ward-pickback', '← Back', back), el('h2', 'menu-title', title));
  const scroll = el('div', 'menu-body');
  scroll.append(body);
  const foot = el('div', 'menu-foot');
  foot.append(button('primary ward-pickdone', 'Done', () => done(hex)));
  box.append(head, scroll, foot);
  return {
    box, preview,
    // Once it is on the page and has a size.
    start() { show(); square.focus(); },
  };
}
