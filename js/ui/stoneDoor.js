/**
 * Touching the Forest Stone: wake the guardian, or go through. Also what a
 * finished Forest Shrine gives back. main.js loads this.
 */
import { showDoor, openShrineDoor } from './shrineDoor.js';
import { stoneHooks, stoneSpot, stoneFoot } from '../interact/forestStone.js';
import { forestHeart, giveForestHeart, lightForestHeart } from '../interact/keepsakes.js';
import { shrineHooks } from '../shrine/session.js';
import { getSession } from '../session/GameController.js';
import { saveSession } from '../systems/autosave.js';
import { clearKidsQueue } from '../systems/nav.js';
import { toast } from './toast.js';

const minutes = (secs) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;

/** Fingers and queued orders are dropped: the window has them now. */
function still(input) {
  clearKidsQueue(input);
  Object.assign(input, { moveTarget: null, pointerDown: false, holdMining: false, tapPlace: null, stickX: 0, stickY: 0 });
}

/** @param near the stone's foot: he wakes beside it. */
async function wake(s, near) {
  const fight = await import('../entities/brambleFight.js');
  // The world may have been left while it loaded.
  if (getSession() !== s || s.bramble?.fighting) return;
  if (s.bramble) fight.dismiss(s);
  const r = fight.wakeBramble(s, Math.random, near);
  if (!r.ok) toast(s.ui, r.why);
}

function go(s) {
  if (getSession() !== s) return;
  const r = openShrineDoor('forest');
  if (!r.ok) toast(s.ui, r.why);
}

export function openStone(s) {
  const spot = stoneSpot(s.world);
  if (!spot || s.shrine) return;
  const meta = s.world.meta;
  const rec = meta.shrines?.forest;
  still(s.input);
  if (forestHeart(meta)) {
    if (!rec?.done) return go(s);
    showDoor({
      title: 'Forest Stone',
      words: [rec.best ? 'Best time: ' + minutes(rec.best) : 'The forest shrine is waiting.'],
      buttons: [['Play again', () => go(s)], ['Not yet']],
    });
    return;
  }
  const buttons = [['Wake him', () => wake(s, stoneFoot(spot))], ['Not yet']];
  if (s.ui.creative) {
    buttons.push(['Skip the fight', () => {
      if (getSession() !== s) return;
      if (s.bramble) s.bramble = s.ui.boss = null;
      giveForestHeart(meta);
      saveSession(s);
      toast(s.ui, 'You got the Forest Heart!');
    }]);
  }
  showDoor({ title: 'Forest Stone', words: ['Old Bramble sleeps here.', 'A stone sword and some armor will help.'], buttons });
}

stoneHooks.touch = openStone;

shrineHooks.done = (outside, result) => {
  if (result.id !== 'forest' || forestHeart(outside.world.meta) !== 'dim') return;
  lightForestHeart(outside.world.meta);
  saveSession(outside);
  toast(outside.ui, 'The Forest Heart shines!');
};

