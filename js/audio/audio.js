let actx = null;
let muted = false;

export function audioSetMuted(m) {
  muted = !!m;
}

export function ensureAudio() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    actx = new AC();
  }
  if (actx.state === 'suspended') actx.resume();
  return actx;
}

export function beep(freq, dur, type, gain) {
  if (muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const t0 = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type || 'square';
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain || 0.04, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g);
  g.connect(ctx.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export function sfxMine() {
  beep(120 + Math.random() * 40, 0.06, 'triangle', 0.05);
}

export function sfxPlace() {
  beep(320, 0.05, 'square', 0.03);
}

export function sfxCraft() {
  beep(440, 0.08, 'sine', 0.04);
  setTimeout(() => beep(550, 0.1, 'sine', 0.04), 80);
}

/** A soft knock while he works. */
export function sfxHammer() {
  beep(190, 0.045, 'triangle', 0.025);
}

export function sfxHurt() {
  beep(90, 0.15, 'sawtooth', 0.05);
}

export function sfxPickup() {
  beep(520, 0.05, 'sine', 0.035);
  setTimeout(() => beep(680, 0.06, 'sine', 0.03), 40);
}

export function sfxJump() {
  beep(180, 0.05, 'square', 0.025);
  beep(260, 0.06, 'square', 0.02);
}

/** A shell cracks, then a peep. */
export function sfxHatch() {
  beep(260, 0.04, 'square', 0.035);
  setTimeout(() => beep(620, 0.07, 'sine', 0.035), 60);
  setTimeout(() => beep(880, 0.09, 'sine', 0.03), 140);
}

export function sfxSplash() {
  beep(700, 0.06, 'sine', 0.03);
  setTimeout(() => beep(300, 0.1, 'triangle', 0.04), 50);
}

export function sfxDoor() {
  beep(140, 0.08, 'triangle', 0.04);
  setTimeout(() => beep(100, 0.06, 'triangle', 0.03), 50);
}

export function sfxPortal() {
  [220, 330, 440, 660].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'sine', 0.03), i * 90));
}

export function sfxSleep() {
  beep(320, 0.12, 'sine', 0.03);
  setTimeout(() => beep(240, 0.18, 'sine', 0.025), 100);
}

export function sfxBounce() {
  beep(220, 0.1, 'sine', 0.05);
  beep(440, 0.14, 'sine', 0.04);
}

export function sfxWhistle() {
  beep(700, 0.18, 'triangle', 0.025);
  beep(1100, 0.22, 'triangle', 0.02);
}

export function sfxBang() {
  beep(90, 0.3, 'sawtooth', 0.05);
  beep(640, 0.12, 'square', 0.02);
}
