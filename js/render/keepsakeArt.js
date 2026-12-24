/** The Forest Heart: a heart of old wood with a leaf, dull until the shrine lights it. */

const TAU = Math.PI * 2;

export function drawForestHeart(g, x, y, s, lit) {
  g.save();
  g.translate(x, y);
  g.scale(s / 100, s / 100);
  g.lineJoin = g.lineCap = 'round';
  if (lit) {
    const glow = g.createRadialGradient(50, 56, 10, 50, 56, 52);
    glow.addColorStop(0, 'rgba(255,224,110,0.9)');
    glow.addColorStop(1, 'rgba(255,224,110,0)');
    g.fillStyle = glow;
    g.beginPath();
    g.arc(50, 56, 52, 0, TAU);
    g.fill();
  }
  const heart = () => {
    g.beginPath();
    g.moveTo(50, 90);
    g.bezierCurveTo(14, 66, 6, 42, 20, 28);
    g.bezierCurveTo(32, 17, 46, 22, 50, 36);
    g.bezierCurveTo(54, 22, 68, 17, 80, 28);
    g.bezierCurveTo(94, 42, 86, 66, 50, 90);
    g.closePath();
  };
  heart();
  g.fillStyle = lit ? '#ffb52e' : '#6f7f6a';
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = lit ? '#ffd861' : '#8b9a83';
  g.beginPath();
  g.ellipse(40, 42, 30, 26, -0.5, 0, TAU);
  g.fill();
  // The grain of the wood.
  g.strokeStyle = lit ? 'rgba(190,100,10,0.55)' : 'rgba(40,54,40,0.55)';
  g.lineWidth = 3;
  for (const r of [9, 18]) {
    g.beginPath();
    g.ellipse(50, 56, r, r * 0.85, 0.3, 0.6, TAU);
    g.stroke();
  }
  g.restore();
  heart();
  g.strokeStyle = '#2a2014';
  g.lineWidth = 6;
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.beginPath();
  g.ellipse(30, 36, 8, 5, -0.7, 0, TAU);
  g.fill();
  g.beginPath();
  g.moveTo(50, 34);
  g.quadraticCurveTo(52, 6, 78, 8);
  g.quadraticCurveTo(74, 30, 50, 34);
  g.fillStyle = lit ? '#6fd04a' : '#54704a';
  g.fill();
  g.strokeStyle = '#2a2014';
  g.lineWidth = 4;
  g.stroke();
  g.restore();
}
