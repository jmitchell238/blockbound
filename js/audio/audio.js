/**
 * Sound effects. Recorded takes (clips.js, played by sfx.js) with the old
 * made-up beeps as stand-ins while a file is missing. Music is soundtrack.js
 * and the quiet outdoor bed is ambience.js.
 */
import { createSfx } from './sfx.js';
import { SFX_CLIPS } from './clips.js';
import { blockFamily, wallFamily } from './blockSounds.js';

let actx = null;
let muted = false;

export function audioSetMuted(m) {
  muted = !!m;
}

export const audioMuted = () => muted;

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

// Its own dice: sound must never change what the game's random numbers do.
let dice = (Date.now() >>> 0) || 1;
export function soundRandom() {
  dice = (Math.imul(dice ^ (dice >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
  return dice / 4294967296;
}

const sfx = createSfx({
  clips: SFX_CLIPS,
  context: () => (muted ? null : ensureAudio()),
  random: soundRandom,
  voices: 8,
});

let watcher = null;
/** For the browser tests: told the name of each sound asked for while Sounds are on. */
export const watchSounds = (fn) => { watcher = fn; };

/** Fetch the clips ahead of their first use. */
export const preloadSounds = () => sfx.preload();

const tune = (...notes) => () => {
  for (const [freq, dur, type, gain, at] of notes) {
    if (at) setTimeout(() => beep(freq, dur, type, gain), at);
    else beep(freq, dur, type, gain);
  }
};

function play(name, standIn) {
  if (watcher && !muted) watcher(name);
  sfx.play(name, standIn);
}

const digTone = () => beep(120 + soundRandom() * 40, 0.06, 'triangle', 0.05);
const placeTone = tune([320, 0.05, 'square', 0.03]);

/** Dig, break, place or step, for a block of this family. */
function material(act, family, standIn) {
  if (!family) return;
  if (family === 'water') play('splash', standIn);
  else play(act + '_' + family, standIn);
}

export const sfxDig = (id) => material('dig', blockFamily(id), digTone);
export const sfxBreak = (id) => material('break', blockFamily(id), digTone);
/** With no block given: something light and wooden is put down. */
export const sfxPlace = (id) => material('place', id == null ? 'wood' : blockFamily(id) || 'wood', placeTone);
export const sfxPlaceWall = (kind) => material('place', wallFamily(kind) || 'wood', placeTone);
export const sfxStep = (id) => material('step', blockFamily(id));

export const sfxCraft = () => play('craft', tune([440, 0.08, 'sine', 0.04], [550, 0.1, 'sine', 0.04, 80]));
/** A soft knock while he works. */
export const sfxHammer = () => play('hammer', tune([190, 0.045, 'triangle', 0.025]));
export const sfxHurt = () => play('hurt', tune([90, 0.15, 'sawtooth', 0.05]));
export const sfxPickup = () => play('pickup', tune([520, 0.05, 'sine', 0.035], [680, 0.06, 'sine', 0.03, 40]));
export const sfxJump = () => play('jump', tune([180, 0.05, 'square', 0.025], [260, 0.06, 'square', 0.02]));
export const sfxSwing = () => play('swing', digTone);
/** A shell cracks, then a peep. */
export const sfxHatch = () => play('hatch',
  tune([260, 0.04, 'square', 0.035], [620, 0.07, 'sine', 0.035, 60], [880, 0.09, 'sine', 0.03, 140]));
export const sfxSplash = () => play('splash', tune([700, 0.06, 'sine', 0.03], [300, 0.1, 'triangle', 0.04, 50]));
export const sfxDoor = (open = true) => play(open ? 'door' : 'doorshut',
  tune([140, 0.08, 'triangle', 0.04], [100, 0.06, 'triangle', 0.03, 50]));
export const sfxChest = () => play('chest', tune([140, 0.08, 'triangle', 0.04]));
export const sfxEat = () => play('eat', tune([520, 0.05, 'sine', 0.035], [680, 0.06, 'sine', 0.03, 40]));
export const sfxToolBreak = () => play('toolbreak', tune([200, 0.08, 'square', 0.04]));
export const sfxPortal = () => play('portal', tune(...[220, 330, 440, 660].map((f, i) => [f, 0.22, 'sine', 0.03, i * 90])));
export const sfxSleep = () => play('sleep', tune([320, 0.12, 'sine', 0.03], [240, 0.18, 'sine', 0.025, 100]));
export const sfxBounce = () => play('bounce', tune([220, 0.1, 'sine', 0.05], [440, 0.14, 'sine', 0.04]));
export const sfxWhistle = () => play('whistle', tune([700, 0.18, 'triangle', 0.025], [1100, 0.22, 'triangle', 0.02]));
export const sfxBang = () => play('bang', tune([90, 0.3, 'sawtooth', 0.05], [640, 0.12, 'square', 0.02]));

/** A creature's own call, if it has one. */
export function sfxCreature(kind) {
  if (SFX_CLIPS[kind]) play(kind);
}
