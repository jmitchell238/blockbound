import { getOff } from '../entities/riding.js';
import { findSpawn } from '../player/index.js';
import { toast } from '../ui/toast.js';
import { getTile } from '../world/index.js';
import { BLOCK } from '../content/blocks.js';
import { sfxHurt } from '../audio/audio.js';
import {
  getDifficulty, hungerDrainPerSec, starveHpPerSec, canSprint,
} from '../core/difficulty.js';

/** Health and energy a second while resting in a chair (3 and 5 standing). */
const SEAT_HEAL = 8;
const SEAT_REST = 15;
/** What one prick takes, and how long before the next. */
const PRICK = 4;
const PRICK_WAIT = 1.5;
/** Hearts lost each second while set on fire, in health points. */
const FIRE_DPS = 6;

/** Walking into a cactus stings a little. Not in kids' controls, and it never kills. */
function prick(s, dt) {
  const { world, player, ui } = s;
  s.prickT = Math.max(0, (s.prickT || 0) - dt);
  if (s.prickT > 0 || player.safe || ui.controlMode === 'kids') return;
  const half = (player.w || 0.6) / 2;
  for (let y = Math.floor(player.y - player.h + 0.05); y <= Math.floor(player.y - 0.05); y++) {
    for (let x = Math.floor(player.x - half); x <= Math.floor(player.x + half); x++) {
      if (getTile(world, x, y) !== BLOCK.CACTUS) continue;
      s.prickT = PRICK_WAIT;
      player.hp = Math.max(Math.min(player.hp, 1), player.hp - PRICK);
      sfxHurt();
      toast(ui, 'Ouch! Prickly!');
      return;
    }
  }
}

/** Hunger, energy, passive regen, death/respawn — scaled by difficulty. */
export function updateSurvival(s, dt) {
  const { player, ui } = s;
  const diff = getDifficulty(s.difficultyId);

  // Creative / invincible: keep vitals topped up, no death
  if (diff.invincible || diff.creative) {
    player.hp = player.maxHp;
    player.hunger = player.maxHunger;
    player.energy = player.maxEnergy;
    player.canSprint = true;
    return;
  }

  prick(s, dt);
  if (s.cheat && s.cheat.nohunger) player.hunger = player.maxHunger;
  // Set on fire from the debug menu.
  const dbg = s.dbg;
  if (dbg && dbg.fire > 0) {
    dbg.fire = Math.max(0, dbg.fire - dt);
    player.burning = 0.75;
    if (!player.safe) player.hp -= FIRE_DPS * dt;
  }

  const moving = Math.abs(player.vx) > 0.15 || Math.abs(player.vy) > 0.5;
  const baseDrain = s.cheat && s.cheat.nohunger ? 0 : hungerDrainPerSec(diff, player.maxHunger);
  // Small move/idle variance around the target full-bar time
  const rate = baseDrain * (moving ? 1.12 : 0.88);
  if (rate > 0) {
    player.hunger = Math.max(0, player.hunger - dt * rate);
  }

  if (player.hunger <= 0 && diff.starveDamagesHp && !player.safe) {
    const dps = starveHpPerSec(diff, player.maxHp);
    if (dps > 0) {
      s.hungerTimer += dt;
      player.hp -= dps * dt;
      // Toast / sfx sparingly so 10-minute drain isn't spammy
      if (s.hungerTimer > 8) {
        s.hungerTimer = 0;
        if (player.invuln <= 0) {
          player.invuln = 0.35;
          sfxHurt();
          toast(ui, 'Starving!');
        }
      }
    }
  } else {
    s.hungerTimer = 0;
    player.burning = Math.max(0, (player.burning || 0) - dt);
    if (player.hunger > 50 && player.hp < player.maxHp && Math.abs(player.vx) < 0.1
      && !(player.burning > 0)) {
      player.hp = Math.min(player.maxHp, player.hp + dt * (player.sit ? SEAT_HEAL : 3));
    }
  }

  // Sprint eligibility (also used by player movement)
  player.canSprint = canSprint(diff, player.hunger, player.maxHunger);

  // Energy: faster drain while sprinting
  const sprinting = !!(player.sprinting && player.canSprint);
  if (moving) {
    player.energy = Math.max(0, player.energy - dt * (sprinting ? 3.2 : 1.4));
  } else {
    player.energy = Math.min(player.maxEnergy, player.energy + dt * (player.sit ? SEAT_REST : 5));
  }
  if (player.energy < 8) {
    player.vx *= 0.92;
    player.sprinting = false;
  }
  // Can't sprint without energy
  if (player.energy < 12) player.canSprint = false;

  if (player.hp <= 0) respawn(s);
}

/** Back on his feet at his bed or the start, with his things. */
export function respawn(s) {
  const { world, player, ui } = s;
  player.hp = player.maxHp;
  player.energy = player.maxEnergy;
  player.hunger = Math.max(40, player.hunger);
  player.inBoat = false;
  player.grapple = null;
  player.sit = null;
  getOff(world, player);   // the donkey waits, safe
  s.fishing = ui.fishing = null;
  s.bramble?.fallen();
  player.sprinting = false;
  const sp = findSpawn(world, player);
  player.x = sp.x + 0.5;
  player.y = sp.y;
  player.vx = 0;
  player.vy = 0;
  toast(ui, sp.atBed ? 'Respawned at your bed' : 'You collapsed — respawned at spawn');
}
