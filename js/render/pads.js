/** The round pads at the lower right, in the same style as the square buttons. */

const PADS = {
  jump: { rim: '#c4f59a', top: '#7ccb52', low: '#2f7a2c', plate: '#1f5520', at: [0, 3] },
  up: { rim: '#a8dcff', top: '#4c97de', low: '#22558f', plate: '#17406f', arrow: -1 },
  down: { rim: '#a8dcff', top: '#4c97de', low: '#22558f', plate: '#17406f', arrow: 1 },
  hit: { rim: '#ffb9a6', top: '#d9604e', low: '#8a2a26', plate: '#5f1a1a', at: [1, 3] },
};

let art = null;

/** The picture sheet the page's buttons use; asked for once, drawn when it is here. */
function sheet() {
  if (!art && typeof Image !== 'undefined') {
    art = new Image();
    art.src = 'art/buttons.webp';
  }
  return art && art.complete && art.naturalWidth ? art : null;
}

export const padArtReady = () => !!sheet();

export function drawRoundPad(ctx, x, y, r, kind, word, held = false) {
  const p = PADS[kind];
  const ring = (radius, fill) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  ctx.save();
  // Seen through a little, so the ground behind is not lost.
  ctx.globalAlpha = held ? 1 : 0.9;
  ring(r, '#17120e');
  ring(r - 2, p.rim);
  const face = ctx.createLinearGradient(0, y - r, 0, y + r);
  face.addColorStop(0, held ? p.low : p.top);
  face.addColorStop(1, p.low);
  ring(r - 5, face);
  const glow = ctx.createRadialGradient(x, y - r * 0.25, 1, x, y - r * 0.25, r * 0.75);
  glow.addColorStop(0, 'rgba(255,255,255,0.4)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ring(r - 5, glow);
  // The name plate is the bottom slice of the face.
  ctx.beginPath();
  ctx.arc(x, y, r - 5, Math.PI * 0.13, Math.PI * 0.87);
  ctx.closePath();
  ctx.fillStyle = p.plate;
  ctx.fill();

  ctx.globalAlpha = 1;
  const img = p.at && sheet();
  const size = r * 1.12;
  const cy = y - r * 0.24;
  if (img) {
    const n = img.naturalWidth / 4;
    ctx.drawImage(img, p.at[0] * n, p.at[1] * n, n, n, x - size / 2, cy - size / 2, size, size);
  } else {
    const d = p.arrow || -1;
    ctx.beginPath();
    ctx.moveTo(x, cy + d * r * 0.4);
    ctx.lineTo(x - r * 0.42, cy - d * r * 0.22);
    ctx.lineTo(x + r * 0.42, cy - d * r * 0.22);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#17120e';
    ctx.stroke();
    ctx.fillStyle = '#fff6d8';
    ctx.fill();
  }
  ctx.font = `800 ${Math.max(12, Math.round(r * 0.29))}px system-ui`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#17120e';
  ctx.strokeText(word, x, y + r * 0.6);
  ctx.fillStyle = '#fff';
  ctx.fillText(word, x, y + r * 0.6);
  ctx.restore();
}
