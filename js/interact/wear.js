/** Worn armour: what goes where, how much it takes off a hit, and how it wears. Pure. */
import { TOOLS, isArmour } from '../content/tools.js';

export const WORN_SIZE = 4;                 // hat, top, trousers, boots
const PER_SHIELD = 0.04;
const MAX_SHIELDS = 16;                     // a full diamond set; never much over half
const LOW = 0.15;

const REFUSE = [
  'Only a helmet goes there', 'Only a chestplate goes there',
  'Only leggings go there', 'Only armor boots go there',
];

/** The worn slot an item belongs in, or -1. */
export function slotFor(id) {
  return isArmour(id) ? TOOLS[id].armour.slot : -1;
}

/** Why moving from[i] to to[j] is not allowed (either way round of a swap), or null. */
export function wrongPiece(inv, from, i, to, j) {
  if (to === inv.worn && from[i] && slotFor(from[i].id) !== j) return REFUSE[j];
  if (from === inv.worn && to !== inv.worn && to[j] && slotFor(to[j].id) !== i) return REFUSE[i];
  if (from === inv.worn && to === inv.worn && i !== j) return REFUSE[j];
  return null;
}

/** Wear arr[i], swapping with whatever is worn there. Returns 1 if it went on. */
export function putOn(inv, arr, i) {
  const s = arr[i];
  const w = s ? slotFor(s.id) : -1;
  if (w < 0 || arr === inv.worn) return 0;
  arr[i] = inv.worn[w];
  inv.worn[w] = s;
  return 1;
}

/** Back into the backpack, else the hotbar. Returns 0 when both are full. */
export function takeOff(inv, w) {
  const s = inv.worn[w];
  if (!s) return 0;
  for (const arr of [inv.bag, inv.hotbar]) {
    const free = arr.indexOf(null);
    if (free < 0) continue;
    arr[free] = s;
    inv.worn[w] = null;
    return 1;
  }
  return 0;
}

export function shieldCount(worn) {
  if (!worn) return 0;
  let n = 0;
  let metal = null;
  let same = 0;
  for (const s of worn) {
    const a = s && TOOLS[s.id] && TOOLS[s.id].armour;
    if (!a) continue;
    n += a.shields;
    if (!a.metal) continue;
    metal = metal || a.metal;
    if (a.metal === metal) same++;
  }
  if (same === WORN_SIZE) n += 1;           // a matching set
  return Math.min(MAX_SHIELDS, n);
}

/** Damage from an enemy or a fall after armour. Magma and hunger never come here. */
export function cutDamage(worn, dmg) {
  return dmg * (1 - PER_SHIELD * shieldCount(worn));
}

/** One hit taken: each worn piece loses a use. Returns a line to say, or null. */
export function wearArmour(inv) {
  let say = null;
  inv.worn.forEach((s, w) => {
    const t = s && TOOLS[s.id];
    if (!t || !t.armour) return;
    s.durability = (s.durability != null ? s.durability : t.durability) - 1;
    if (s.durability <= 0) {
      inv.worn[w] = null;
      say = 'Your ' + t.name + ' broke!';
    } else if (s.durability === Math.floor(t.durability * LOW) && !say) {
      say = 'Your ' + t.name + ' is nearly worn out';
    }
  });
  return say;
}
