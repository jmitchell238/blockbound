/**
 * Players (people) and their characters (looks), kept in the library beside the
 * worlds. In a world, each player has their own things and place; characters
 * only change how a player looks. Pure: callers write the library.
 */
import { cleanLook } from '../interact/look.js';

export const MAX_PLAYERS = 6;
export const SLOTS = 3;
export const NAME_MAX = 14;
/** Owns everything saved before there were players. */
export const FIRST = 'p1';
export const SLOT_NAMES = ['Look 1', 'Look 2', 'Look 3'];

export function cleanName(raw, fallback) {
  const s = typeof raw === 'string'
    ? raw.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim() : '';
  // By code point, so an emoji is never cut in half.
  return [...s].slice(0, NAME_MAX).join('').trim() || fallback;
}

function cleanChar(raw, slot) {
  if (!raw || typeof raw !== 'object') return null;
  return { name: cleanName(raw.name, SLOT_NAMES[slot]), look: cleanLook(raw.look) };
}

function cleanPlayer(raw, n) {
  const chars = [];
  for (let i = 0; i < SLOTS; i++) chars.push(cleanChar(raw.chars && raw.chars[i], i));
  if (!chars.some(Boolean)) chars[0] = { name: SLOT_NAMES[0], look: null };
  let chosen = raw.chosen | 0;
  if (!chars[chosen]) chosen = chars.findIndex(Boolean);
  const out = { id: raw.id, name: cleanName(raw.name, 'Player ' + n), chars, chosen };
  if (raw.removed) out.removed = true;
  return out;
}

/**
 * Make library.players and library.playerId sound. A library from before there
 * were players gets Player 1, wearing `firstLook()`.
 * @returns {boolean} true when the library changed and should be written
 */
export function ensurePlayers(lib, firstLook) {
  const before = JSON.stringify([lib.players, lib.playerId]);
  const seen = new Set();
  const list = [];
  for (const p of Array.isArray(lib.players) ? lib.players : []) {
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id || seen.has(p.id)) continue;
    seen.add(p.id);
    list.push(cleanPlayer(p, list.length + 1));
  }
  if (!seen.has(FIRST)) {
    const look = list.length ? null : firstLook && firstLook();
    // Put back as removed if others exist, so nothing it owns is orphaned.
    list.unshift(cleanPlayer({
      id: FIRST, name: 'Player 1', chars: [{ name: SLOT_NAMES[0], look }], removed: list.length > 0,
    }, 1));
  }
  if (list.every(p => p.removed)) delete list[0].removed;
  lib.players = list;
  const cur = list.find(p => p.id === lib.playerId);
  if (!cur || cur.removed) lib.playerId = list.find(p => !p.removed).id;
  return JSON.stringify([lib.players, lib.playerId]) !== before;
}

export const playerById = (lib, id) => (lib.players || []).find(p => p.id === id) || null;
export const activePlayers = (lib) => (lib.players || []).filter(p => !p.removed);
export const removedPlayers = (lib) => (lib.players || []).filter(p => p.removed);
export const currentPlayer = (lib) => playerById(lib, lib.playerId);
/** A character record from outside, made sound. The caller checks its id. */
export const cleanRecord = (raw) => cleanPlayer(raw, 1);

export const chosenChar = (player) => (player && player.chars[player.chosen]) || null;
export const chosenLook = (lib) => {
  const c = chosenChar(currentPlayer(lib));
  return c ? c.look : null;
};

export function choosePlayer(lib, id) {
  const p = playerById(lib, id);
  if (!p || p.removed) return false;
  lib.playerId = id;
  return true;
}

/** A new player with one character, who becomes the one playing. Null when full. */
export function addPlayer(lib, name, char, rnd = Math.random) {
  if (activePlayers(lib).length >= MAX_PLAYERS) return null;
  let id;
  do id = 'p_' + Math.floor(rnd() * 1e9).toString(36); while (playerById(lib, id));
  const p = cleanPlayer({
    id, name: cleanName(name, 'Player ' + (lib.players.length + 1)), chars: [char],
  }, lib.players.length + 1);
  lib.players.push(p);
  lib.playerId = id;
  return p;
}

export function renamePlayer(lib, id, name) {
  const p = playerById(lib, id);
  if (!p) return false;
  p.name = cleanName(name, p.name);
  return true;
}

/** Hide a player. Their things stay in every world. The last one cannot go. */
export function removePlayer(lib, id) {
  const p = playerById(lib, id);
  if (!p || p.removed || activePlayers(lib).length <= 1) return false;
  p.removed = true;
  if (lib.playerId === id) lib.playerId = activePlayers(lib)[0].id;
  return true;
}

export function restorePlayer(lib, id) {
  const p = playerById(lib, id);
  if (!p || !p.removed || activePlayers(lib).length >= MAX_PLAYERS) return false;
  delete p.removed;
  return true;
}

export function chooseSlot(player, slot) {
  if (!player || !player.chars[slot]) return false;
  player.chosen = slot;
  return true;
}

/** Fill or change a slot. */
export function setChar(player, slot, char) {
  if (!player || !(slot >= 0 && slot < SLOTS)) return false;
  const old = player.chars[slot];
  player.chars[slot] = cleanChar({
    name: cleanName(char.name, old ? old.name : SLOT_NAMES[slot]), look: char.look,
  }, slot);
  return true;
}

export const canClear = (player, slot) => !!(player && player.chars[slot]
  && player.chars.filter(Boolean).length > 1);

export function clearSlot(player, slot) {
  if (!canClear(player, slot)) return false;
  player.chars[slot] = null;
  if (player.chosen === slot) player.chosen = player.chars.findIndex(Boolean);
  return true;
}

const isRecord = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Split a world payload for player `id`: their own record, and everyone else's.
 * A missing or damaged owner is the first player. Nobody's record is dropped.
 * @returns {{ mine: {player, inv}|null, others: object, switched: boolean }}
 */
export function takeSeat(payload, id, knownIds) {
  const p = isRecord(payload) ? payload : {};
  const others = {};
  if (isRecord(p.others)) {
    for (const [k, v] of Object.entries(p.others)) if (isRecord(v)) others[k] = v;
  }
  if (p.player || p.inv) {
    let owner = typeof p.who === 'string' && p.who ? p.who : FIRST;
    if (knownIds && !knownIds.includes(owner) && !others[FIRST]) owner = FIRST;
    // Two records under one name: keep the older one aside rather than over it.
    if (others[owner]) others[owner + '~'] = others[owner];
    others[owner] = { player: p.player || null, inv: p.inv || null };
  }
  const mine = Object.prototype.hasOwnProperty.call(others, id) ? others[id] : null;
  delete others[id];
  const before = typeof p.who === 'string' && p.who ? p.who : FIRST;
  return { mine, others, switched: before !== id };
}
