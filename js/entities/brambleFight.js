/**
 * Old Bramble in a running game: called up, hit, hurting, beaten. Loaded only
 * with whatever calls it up.
 *
 * It lives on the session as `s.bramble`, outside the creatures, so it is in no
 * save: a reload and it is gone. Nothing else in the game is hunted by it.
 */
import {
  BODY, makeBramble, profileFor, stepBramble, strike, wake, sleep, spotNear, awake,
} from './bramble.js';
import { drawBramble, drawAcorns, drawBrambleBar } from './brambleDraw.js';
import { hasLineOfSight } from './mobs.js';
import { getMeleeWeapon, selectedSlot, wearSelectedTool } from '../inventory/inventory.js';
import { isTool } from '../content/tools.js';
import { cutDamage, wearArmour } from '../interact/wear.js';
import { giveForestHeart } from '../interact/keepsakes.js';
import { wrapDeltaX, wrapX, getTile, getWall } from '../world/index.js';
import { isBuilt } from '../world/prefab.js';
import { isForestStone } from '../content/blocks.js';
import { SKY_LIMIT } from '../core/constants.js';
import { W, H } from '../core/constants.js';
import { beep, sfxHurt } from '../audio/audio.js';
import { spawnBurst } from '../particles/particles.js';
import { saveSession } from '../systems/autosave.js';
import { toast } from '../ui/toast.js';

/** A tune: [pitch, milliseconds in, seconds long, wave, loudness]. */
const SOUNDS = {
  wake: [[70, 0, 0.5, 'sawtooth', 0.06], [88, 350, 0.45, 'sawtooth', 0.06], [118, 800, 0.6, 'triangle', 0.07]],
  windup: [0, 1, 2, 3, 4, 5].map(i => [150 + i * 28, i * 140, 0.09, 'triangle', 0.06]),
  charge: [[95, 0, 0.3, 'sawtooth', 0.06], [70, 160, 0.4, 'sawtooth', 0.05]],
  stuck: [[60, 0, 0.3, 'square', 0.06], [620, 220, 0.12, 'sine', 0.04], [780, 340, 0.14, 'sine', 0.04]],
  throw: [[240, 0, 0.1, 'triangle', 0.05], [330, 110, 0.12, 'triangle', 0.05]],
  splat: [[140, 0, 0.07, 'triangle', 0.04]],
  full: [[300, 0, 0.08, 'square', 0.05], [450, 50, 0.1, 'sine', 0.04]],
  glance: [[130, 0, 0.05, 'triangle', 0.04]],
  beaten: [[392, 0, 0.18, 'sine', 0.06], [494, 160, 0.18, 'sine', 0.06], [587, 320, 0.18, 'sine', 0.06], [784, 480, 0.5, 'sine', 0.07]],
};

function play(name) {
  for (const [f, at, len, wave, loud] of SOUNDS[name]) {
    if (at) setTimeout(() => beep(f, len, wave, loud), at);
    else beep(f, len, wave, loud);
  }
}

/** A line said only the first time in a fight. */
function hint(f, s, key, words) {
  if (f.said.has(key)) return false;
  f.said.add(key);
  toast(s.ui, words);
  return true;
}

const sees = (world) => (b, p) => hasLineOfSight(world, b.x, b.y - 2.2, p.x, p.y - p.h * 0.6, true);

const profileOf = (s) => profileFor(s.difficultyId, s.ui.controlMode);

function damage(s, ev) {
  const { player, inv, ui } = s;
  if (player.godMode || player.safe) return;
  player.hp -= cutDamage(inv.worn, ev.dmg);
  player.invuln = Math.max(player.invuln, 0.7);
  // Knocked off his feet a little.
  if (player.onGround && !player.ride) player.vy = -5;
  sfxHurt();
  const broke = !player.noWear && wearArmour(inv);
  toast(ui, broke || (ev.kind === 'acorn' ? 'Bonk! An acorn' : 'Oof! Jump or step up out of its way'));
}

function step(s, f, dt) {
  const { b } = f;
  const { player } = s;
  const profile = profileOf(s);
  const events = stepBramble(b, {
    world: s.world, player, profile, rng: f.rng, sees: sees(s.world),
    canHurt: !player.godMode && !player.safe && player.hp > 0,
  }, dt);
  for (const ev of events) {
    if (ev.type === 'hurt') damage(s, ev);
    else if (ev.type === 'gone') dismiss(s);
    else if (SOUNDS[ev.type]) play(ev.type);
    if (ev.type === 'windup') hint(f, s, 'windup', 'It is going to charge! Get ready to jump');
    if (ev.type === 'stuck') hint(f, s, 'stuck', 'It is stuck! Hit the glowing knot');
    if (ev.type === 'throw') hint(f, s, 'throw', 'Acorns! Step off the ring');
    if (ev.type === 'slept') toast(s.ui, 'Old Bramble has gone back to sleep');
  }
}

/** Can his weapon get to it from where he is? 'hit', 'far' or 'blocked'. */
function reach(s, b) {
  const { player, world } = s;
  const tool = getMeleeWeapon(s.inv);
  const dx = wrapDeltaX(player.x, b.x);
  const gapX = Math.max(0, Math.abs(dx) - (player.w + BODY.w) / 2);
  const gapY = Math.max(0, b.y - BODY.h - player.y, player.y - player.h - b.y);
  if (gapX > (tool.reach || 1.65) - 0.4 || gapY > 0.9) return 'far';
  const near = player.x + dx - Math.sign(dx) * Math.min(1, Math.abs(dx));
  const open = [player.h + 0.3, player.h * 0.45, 0.2].some(from => [2.4, 1.3, 0.3].some(
    to => hasLineOfSight(world, player.x, player.y - from, near, b.y - to, true)));
  return open ? 'hit' : 'blocked';
}

/** He swung: did it land? */
function struck(s, f) {
  const { b } = f;
  const { player, inv, ui } = s;
  if (!awake(b) || b.state === 'waking' || reach(s, b) !== 'hit') return false;
  // It is too big to miss by facing the wrong way.
  player.facing = Math.sign(wrapDeltaX(player.x, b.x)) || player.facing;
  const tool = getMeleeWeapon(inv);
  const { dealt, full } = strike(b, tool.damage || 5);
  if (!dealt) return false;
  player.attackHit = true;
  play(full ? 'full' : 'glance');
  const side = Math.sign(wrapDeltaX(b.x, player.x)) || 1;
  spawnBurst(s.particles, b.x + side * (full ? 0.5 : 1.2), b.y - 1.2, full ? '#ffd23a' : '#6fae3a', full ? 10 : 4);
  if (!full) hint(f, s, 'glance', 'Only scratches! Wait until it is stuck');
  // A sword wears only on blows that count.
  const slot = selectedSlot(inv);
  if (full && slot && isTool(slot.id) && !player.godMode && !player.noWear && wearSelectedTool(inv)) toast(ui, 'Tool broke!');
  if (b.state === 'beaten') win(s);
  return true;
}

function win(s) {
  play('beaten');
  const first = giveForestHeart(s.world.meta);
  toast(s.ui, first ? 'Old Bramble falls apart. You got the Forest Heart!' : 'Old Bramble falls apart!');
  // Kept at once, whatever happens next.
  if (!s.noSave) saveSession(s);
}

function draw(s, f, ctx, cam, ts) {
  const { b } = f;
  const x = wrapDeltaX(cam.x, b.x) * ts + W / 2;
  const y = (b.y - cam.y) * ts + H / 2;
  const now = s.paused ? f.stopped : (f.stopped = performance.now());
  if (x > -ts * 5 && x < W + ts * 5 && y > -ts * 2 && y < H + ts * 6) {
    const near = Math.abs(wrapDeltaX(s.player.x, b.x)) < 5 && Math.abs(s.player.y - b.y) < 4;
    drawBramble(ctx, b, x, y, ts, { now, profile: profileOf(s), near });
  }
  drawAcorns(ctx, b, cam, ts, now);
}

export function dismiss(s) {
  s.bramble = null;
  s.ui.boss = null;
}

/** How far off it is put when called up, nearest first. */
const AHEAD = [6, 5, 7, 4];
/** Beside the stone, no farther than this from its middle. */
const BESIDE_MAX = 9;

/** Anything somebody made in this column: a wall, or a block at or over `low`. */
function madeAt(world, x, low) {
  for (let y = SKY_LIMIT; y <= low; y++) {
    if ((y > low - 5 && getWall(world, x, y)) || (!isForestStone(getTile(world, x, y)) && isBuilt(world, x, y))) return true;
  }
  return false;
}

/**
 * A place for it beside `near` (the foot of the Forest Stone): out in the open,
 * with nothing made between the two, over it, or under its feet. Or null.
 */
function spotBeside(world, near, first) {
  for (const side of [first, -first]) {
    for (let d = 2; d <= BESIDE_MAX + 1; d++) {
      // Its body reaches a column past its middle: all of that must be clear.
      if (madeAt(world, wrapX(Math.floor(near.x) + side * d), Math.floor(near.y))) break;
      if (d < 4) continue;
      const at = spotNear(world, near.x + side * (d - 1), near.y, 0, 4);
      if (at && !madeAt(world, wrapX(Math.floor(at.x) + side), Math.floor(at.y))
        && !madeAt(world, wrapX(Math.floor(at.x)), Math.floor(at.y))) return at;
    }
  }
  return null;
}

/** Old Bramble wakes a few steps from him, or beside `near`. `{ok, why}`. */
export function wakeBramble(s, rng = Math.random, near = null) {
  const { world, player } = s;
  let at = null;
  if (near) {
    at = spotBeside(world, near, Math.sign(wrapDeltaX(near.x, player.x)) || 1);
    if (!at) return { ok: false, why: 'There is no room for Old Bramble by the stone' };
  } else {
    for (const side of [player.facing || 1, -(player.facing || 1)]) {
      for (const d of AHEAD) {
        at = at || spotNear(world, player.x + side * d, player.y, 0, 4);
      }
    }
    at = at || spotNear(world, player.x, player.y, 10, 5);
  }
  if (!at) return { ok: false, why: 'No room for it here. Try open ground' };
  const b = makeBramble(at, profileOf(s).hp);
  b.hostile = true;
  b.kind = 'bramble';
  b.w = BODY.w;
  b.h = BODY.h;
  b.facing = Math.sign(wrapDeltaX(b.x, player.x)) || -1;
  const f = { b, rng, said: new Set(), stopped: 0 };
  s.bramble = {
    b,
    step: (dt) => step(s, f, dt),
    struck: () => struck(s, f),
    reach: () => reach(s, b),
    /** A tap on it, while it is up and about. */
    tapped: (tx, ty) => awake(b) && Math.abs(wrapDeltaX(b.x, tx + 0.5)) < 1.5
      && ty + 0.5 > b.y - 3 && ty + 0.5 < b.y,
    wake: () => { wake(b); play('wake'); },
    /** He fell: it goes home to sleep, healed. */
    fallen: () => { sleep(b); f.said.clear(); },
    draw: (ctx, cam, ts) => draw(s, f, ctx, cam, ts),
    bar: (ctx, cheats) => { if (awake(b)) drawBrambleBar(ctx, b, cheats); },
    get fighting() { return awake(b); },
  };
  s.ui.boss = s.bramble;
  play('wake');
  toast(s.ui, 'Old Bramble wakes up!');
  return { ok: true };
}
