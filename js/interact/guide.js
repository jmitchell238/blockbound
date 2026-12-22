/** The first-day guide: what the steps are, when each is done and what to say. Pure. */
import { BLOCK } from '../content/blocks.js';
import { keyLabel } from '../input/keys.js';
import { progress, TASKS } from './unlocks.js';

const has = (o, k) => !!(o && o[k]);

/** `c`: { got: progress(known), milestones, walked, benchNear, safeAtNight } */
export const STEPS = [
  { id: 'walk', title: 'Take a walk', done: c => c.walked >= 4 },
  { id: 'wood', title: TASKS.wood, done: c => c.got.wood || c.got.planks || c.got.bench },
  { id: 'planks', title: TASKS.planks, done: c => c.got.planks || c.got.bench },
  { id: 'bench', title: 'make a Workbench and place it', done: c => c.got.bench && c.benchNear },
  { id: 'pick', title: 'make a pickaxe', done: c => c.got.pick },
  { id: 'stone', title: TASKS.stone, done: c => c.got.stone },
  { id: 'torch', title: 'make Torches or find Coal', done: c => c.got.torch || c.got.coal },
  {
    id: 'bed',
    title: 'make a bed or shelter before dark',
    done: c => has(c.milestones, 'first_bed') || has(c.milestones, 'survived_night') || c.safeAtNight,
  },
];

export const DONE_SECS = 1.6;

export const newGuide = () => ({ ask: 1, done: [] });

export function startGuide(guide, walkedSoFar) {
  delete guide.ask;
  guide.from = Math.round(walkedSoFar || 0);
}

export const currentStep = (guide) => STEPS.find(s => !guide.done.includes(s.id)) || null;

/**
 * Tick off whatever is now done, in any order. Returns the title to cheer when
 * the step on the card was one of them, else null.
 */
export function guideTick(guide, ctx) {
  const shown = currentStep(guide);
  for (const s of STEPS) {
    if (!guide.done.includes(s.id) && s.done(ctx)) guide.done.push(s.id);
  }
  return shown && guide.done.includes(shown.id) ? shown.title : null;
}

export const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** The recipe this step wants next, or null when it is not a crafting job. */
export function stepRecipe(id, known) {
  const got = progress(known);
  if (id === 'planks') return 'planks';
  if (id === 'bench') return got.bench ? null : 'workbench';
  if (id === 'pick') return got.stick ? 'wood_pick' : 'stick';
  if (id === 'torch') return got.coal && got.stick ? 'torch' : null;
  if (id === 'bed') return 'bed';
  return null;
}

/**
 * The second line on the card, in the words for what the player is using.
 * `o`: { touch, kids, keys, known, slot } where slot is the hotbar place holding a Workbench.
 */
export function guideHow(id, o) {
  const { touch, kids, keys, known } = o;
  const key = (a) => keyLabel(keys[a]);
  const craft = (what) => touch ? `Tap Craft, then ${what}, then CRAFT` : `Press ${key('craft')}, click ${what}, then CRAFT`;
  const got = progress(known);
  const click = touch ? 'tap' : 'click';
  if (id === 'walk') {
    if (!touch) return `Press ${key('left')} or ${key('right')}, ${key('jump')} to jump`;
    return kids ? 'Tap where you want to go' : 'Push the round stick left or right';
  }
  if (id === 'wood') return kids ? `${cap(click)} a tree trunk` : `${touch ? 'Hold a finger' : 'Hold the mouse'} on a tree trunk`;
  if (id === 'planks') return craft('Planks');
  if (id === 'bench') {
    if (!got.bench) return craft('Workbench');
    const pick = o.slot >= 0 && !touch ? `Press ${key('slot' + (o.slot + 1))}` : `${cap(click)} it in your bar`;
    return `${pick}, then ${click} the ground`;
  }
  if (id === 'pick') return got.stick ? 'By your Workbench, ' + lower(craft('Wood Pickaxe')) : craft('Sticks');
  if (id === 'stone') return 'Dig under the dirt for grey rock';
  if (id === 'torch') return got.coal ? craft('Torch') : 'Look for black spots in stone';
  return 'Craft a Bed, or stay under a roof at night';
}

const lower = (t) => t.charAt(0).toLowerCase() + t.slice(1);
