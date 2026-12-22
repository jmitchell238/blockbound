/** Extra hearts from Heart Crystals. Pure. */
export const HEART_HP = 10;
export const BASE_HP = 100;
export const MAX_EXTRA = 5;
export const TOP_HP = BASE_HP + MAX_EXTRA * HEART_HP;

/** A saved maximum, kept in range. Old saves have none. */
export const cleanMaxHp = (v) => (v > BASE_HP ? Math.min(TOP_HP, v) : BASE_HP);

/** Use the crystal in slot `arr[i]`. At the limit nothing is used up. */
export function useCrystal(player, arr, i) {
  const s = arr[i];
  if (!s || s.id !== 'heart_crystal') return null;
  if (player.maxHp >= TOP_HP) return { ok: false, reason: 'You already have all your hearts' };
  s.count -= 1;
  if (s.count <= 0) arr[i] = null;
  player.maxHp = Math.min(TOP_HP, player.maxHp + HEART_HP);
  player.hp = Math.min(player.maxHp, player.hp + HEART_HP);
  return { ok: true, hearts: player.maxHp / HEART_HP };
}
