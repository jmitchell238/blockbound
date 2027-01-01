/**
 * World backup files: what goes in one, and reading one back safely. No DOM.
 *
 * A file is a small JSON header round the worlds (gzipped where the browser
 * can). It is known by MARK, never by its name, and everything in it is treated
 * as untrusted. Only save.js addImportedWorld writes to the device.
 */
import { GAME_NAME, GAME_VERSION, WORLD_H } from '../core/constants.js';
import { library, addImportedWorld } from './save.js';
import { WORLD_SIZE_PRESETS, WORLD_HEIGHTS, WORLD_W, applyWorldSize } from '../core/worldSize.js';
import { DIFFICULTY_IDS, getDifficulty } from '../core/difficulty.js';
import { BLOCK_META } from '../content/blocks.js';
import { WALL_TYPES } from '../content/walls.js';
import { deserializeWorld } from '../world/index.js';
import { deserializeInv } from '../inventory/inventory.js';
import { deserializeEntities } from '../entities/state.js';
import { takeSeat, cleanRecord, activePlayers, MAX_PLAYERS, FIRST } from './characters.js';
import { checksum } from './checksum.js';

export { checksum };

/** Never change these two: every backup ever made is found by them. */
export const MARK = 'world-backup-k7q2';
export const FORMAT = 1;
/** Far more than a full device holds, and small enough to read without trouble. */
export const LIMITS = { file: 25e6, unpacked: 60e6, worlds: 100 };
export const NAME_MAX = 40;

export const MESSAGES = {
  notours: 'That file is not a world backup from this game.',
  damaged: 'That file is damaged or cut short, so it cannot be brought in. Try another copy of it.',
  newer: 'This file is from a newer version. Update the game first.',
  big: 'That file is too big to be a world backup.',
  unpack: 'This device is too old to open that file. Update it, or try another device.',
  room: 'There is no room on this device. Delete a world you do not need, or use another device.',
  unsure: 'The list of worlds on this device could not be read, so nothing was added.',
};

class Refused extends Error {
  constructor(code) { super(code); this.code = code; }
}
const refuse = (code = 'damaged') => { throw new Refused(code); };
const must = (ok) => { if (!ok) refuse(); };

// ------------------------------------------------------------- small tools

const sumOf = (e) => checksum(JSON.stringify([e.meta, e.players, e.save]));

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromBase64(text) {
  let s;
  try { s = atob(text); } catch (_) { refuse(); }
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Run bytes through a gzip stream, giving up the moment `limit` is passed. */
async function pipe(bytes, stream, limit = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    let step;
    try { step = await reader.read(); } catch (_) { refuse(); }
    if (step.done) break;
    size += step.value.length;
    if (size > limit) {
      reader.cancel().catch(() => {});
      refuse('big');
    }
    parts.push(step.value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const BANNED = ['__proto__', 'constructor', 'prototype'];

/**
 * Drop keys that could reach an object's insides, and refuse numbers that are
 * not finite. True when something was dropped.
 */
function scrub(root) {
  let dropped = false;
  const todo = [root];
  while (todo.length) {
    const o = todo.pop();
    if (!o || typeof o !== 'object') continue;
    for (const k of Object.keys(o)) {
      if (BANNED.includes(k)) { delete o[k]; dropped = true; continue; }
      const v = o[k];
      if (typeof v === 'number') must(Number.isFinite(v));
      else if (v && typeof v === 'object') todo.push(v);
    }
  }
  return dropped;
}

/** A world's name, fit to show and to keep. */
export function cleanWorldName(raw, fallback = 'World') {
  const s = typeof raw === 'string'
    ? raw.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim() : '';
  return cut(s, NAME_MAX) || fallback;
}
/** At most `max` long as a text box counts it, never splitting an emoji. */
function cut(s, max) {
  let out = '';
  for (const ch of s) {
    if (out.length + ch.length > max) break;
    out += ch;
  }
  return out.trim();
}

/** The name, or the name with ' (2)' and so on when it is taken. */
export function freeName(name, taken) {
  const used = new Set(taken);
  if (!used.has(name)) return name;
  const base = name.replace(/ \(\d{1,3}\)$/, '') || name;
  for (let n = 2; ; n++) {
    const end = ' (' + n + ')';
    const next = cut(base, NAME_MAX - end.length) + end;
    if (!used.has(next)) return next;
  }
}

export function fileName(worldName, when = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  const safe = String(worldName || '').normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 30).replace(/^-+|-+$/g, '');
  const day = `${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())}`;
  // Plain text: iPad's share sheet and file picker both take it.
  return `${GAME_NAME.toLowerCase()}-${safe || 'World'}-${day}.txt`;
}

/** 'today', 'yesterday', '3 days ago' or 'never', by the calendar. */
export function backedUpWhen(at, now = Date.now()) {
  if (!Number.isFinite(at) || at <= 0) return 'never';
  const day = (t) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
  const days = day(now) - day(at);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days + ' days ago';
}

// ------------------------------------------------------------- checking one world

const num = (v) => v == null || Number.isFinite(v);
const text = (v, max) => v == null || (typeof v === 'string' && v.length <= max);
const list = (v, max, each) => v == null || (Array.isArray(v) && v.length <= max && v.every(each));
const map = (v, each) => v == null || (isObj(v) && Object.values(v).every(each));

const knownItem = (id) => (Number.isInteger(id) ? has(BLOCK_META, id)
  : typeof id === 'string' && /^[a-z0-9_-]{1,40}$/i.test(id) && !(id in {}));
const slot = (s) => s == null || (isObj(s) && knownItem(s.id) && num(s.count) && num(s.durability));
const slots = (v) => list(v, 64, slot);

function checkRuns(rle, cells, known) {
  must(Array.isArray(rle) && rle.length % 2 === 0);
  let total = 0;
  for (let k = 0; k < rle.length; k += 2) {
    const n = rle[k + 1];
    must(known(rle[k]) && Number.isInteger(n) && n > 0 && n <= 65535);
    total += n;
  }
  must(total === cells);
}

function checkWorld(w) {
  must(isObj(w) && Number.isFinite(w.seed) && WORLD_HEIGHTS.includes(w.h));
  must(WORLD_SIZE_PRESETS.some(p => p.w === w.w));
  const cells = w.w * w.h;
  checkRuns(w.rle, cells, id => Number.isInteger(id) && has(BLOCK_META, id));
  if (w.walls != null) checkRuns(w.walls, cells, id => id === 0 || (Number.isInteger(id) && has(WALL_TYPES, id)));
  for (const row of [w.surface, w.biome]) {
    if (row != null) must(Array.isArray(row) && row.length === w.w && row.every(Number.isFinite));
  }
  if (w.meta == null) return;
  const m = w.meta;
  must(isObj(m));
  for (const k of ['openDoors', 'chests', 'treasure', 'milestones', 'torchFacing', 'turned', 'lanternMode', 'liquid',
    'signText', 'portals', 'crops', 'pots', 'fresh', 'known', 'added', 'villagers', 'guide', 'shrines']) {
    must(m[k] == null || isObj(m[k]));
  }
  must(map(m.chests, v => Array.isArray(v) && slots(v)));
  must(map(m.signText, v => typeof v === 'string' && v.length <= 1000));
  must(map(m.portals, v => isObj(v) && text(v.name, 200)));
  must(map(m.crops, v => Array.isArray(v) && v.length <= 8 && v.every(num)));
  must(map(m.pots, knownItem));
  must(list(m.villages, 500, v => isObj(v) && text(v.name, 200) && list(v.folk, 100, f => isObj(f) && text(f.name, 200))));
  if (m.villagers) must(list(m.villagers.list, 200, isObj) && (m.villagers.signs == null || isObj(m.villagers.signs)));
  if (m.guide) must(list(m.guide.done, 500, () => true));
  must(text(m.explored, 200000) && num(m.clock));
}

function checkRecord(r) {
  must(isObj(r));
  if (r.player != null) {
    must(isObj(r.player));
    for (const k of ['x', 'y', 'hp', 'energy', 'hunger', 'maxHp', 'spawnX', 'spawnY']) must(num(r.player[k]));
  }
  if (r.inv != null) {
    const i = r.inv;
    must(isObj(i) && slots(i.hotbar) && slots(i.bag) && slots(i.worn) && num(i.selected) && text(i.tool, 40));
  }
}

const SEAT = /^[A-Za-z0-9_~]{1,60}$/;
const seatId = (v) => typeof v === 'string' && SEAT.test(v) && !(v in {});

function checkPayload(p) {
  must(isObj(p));
  checkWorld(p.world);
  checkRecord(p);
  must(p.who == null || seatId(p.who));
  if (p.others != null) {
    must(isObj(p.others) && Object.keys(p.others).length <= 60);
    for (const [k, v] of Object.entries(p.others)) {
      must(seatId(k));
      checkRecord(v);
    }
  }
  must(num(p.timeOfDay));
  if (p.ents == null) return;
  const e = p.ents;
  must(isObj(e));
  const thing = (t) => isObj(t) && num(t.x) && num(t.y) && text(t.k, 40) && text(t.kind, 40) && text(t.n, 100);
  for (const k of ['critters', 'hostiles', 'pets', 'hatched', 'hfish']) must(list(e[k], 20000, thing));
  must(list(e.drops, 20000, d => thing(d) && knownItem(d.id) && num(d.count) && num(d.life) && num(d.durability)));
}

/**
 * The save text, checked. It comes back exactly as given unless it carried keys
 * that had to be dropped.
 */
export function checkSave(saveText) {
  let data;
  try { data = JSON.parse(saveText); } catch (_) { refuse(); }
  must(isObj(data));
  const dropped = scrub(data);
  checkPayload(data);
  return { data, text: dropped ? JSON.stringify(data) : saveText };
}

/**
 * Open the world the way Play does, then throw the result away. The running
 * game and the world being played are not touched.
 */
export function proveOpens(data) {
  const width = WORLD_W;
  const height = WORLD_H;
  try {
    const copy = JSON.parse(JSON.stringify(data));
    const seat = takeSeat(copy, FIRST, null);
    const records = [seat.mine, ...Object.values(seat.others)].filter(Boolean);
    must(deserializeWorld(copy.world));
    for (const r of records) deserializeInv(r.inv);
    deserializeEntities(copy.ents);
  } catch (e) {
    if (e instanceof Refused) throw e;
    console.warn('[blockbound] backup would not open', e);
    refuse();
  } finally {
    applyWorldSize(width, { height });
  }
}

const safeInt = (v, max = 1e12) => (Number.isFinite(v) && v > 0 ? Math.min(v, max) : 0);

/** A world list entry built afresh from known fields only. */
function cleanMeta(raw, world) {
  must(isObj(raw));
  const preset = WORLD_SIZE_PRESETS.find(p => p.id === raw.worldSizeId);
  must(preset && preset.w === raw.worldSize && preset.w === world.w);
  must(DIFFICULTY_IDS.includes(raw.difficultyId));
  must(Number.isFinite(raw.seed));
  const seed = raw.seed >>> 0;
  const out = {
    name: cleanWorldName(raw.name),
    seed,
    seedString: (typeof raw.seedString === 'string' && cut(raw.seedString, 64)) || String(seed),
    difficultyId: raw.difficultyId,
    worldSizeId: preset.id,
    worldSize: preset.w,
    // The save's own height, whatever the file's list entry says.
    ...(world.h !== 128 ? { worldHeight: world.h } : {}),
    createdAt: safeInt(raw.createdAt, 8.64e15),
    lastPlayed: safeInt(raw.lastPlayed, 8.64e15),
    blocksMined: Math.floor(safeInt(raw.blocksMined)),
    distanceWalked: safeInt(raw.distanceWalked),
    circumnavigations: Math.floor(safeInt(raw.circumnavigations)),
    milestones: Math.floor(safeInt(raw.milestones)),
  };
  if (seatId(raw.lastBy)) out.lastBy = raw.lastBy;
  if (raw.packed === true) out.packed = true;
  return out;
}

function openEntry(raw) {
  must(isObj(raw) && typeof raw.save === 'string' && Array.isArray(raw.players));
  must(raw.sum === sumOf(raw));
  const { data, text: saveText } = checkSave(raw.save);
  const meta = cleanMeta(raw.meta, data.world);
  must(raw.players.length <= 60);
  const players = raw.players.map(p => {
    must(isObj(p) && seatId(p.id));
    return cleanRecord(p);
  });
  proveOpens(data);
  return { meta, save: saveText, players };
}

// ------------------------------------------------------------- making a file

/** Everyone who has a seat in this world. */
function seatedIds(data) {
  const ids = new Set(Object.keys(isObj(data.others) ? data.others : {}).map(k => k.replace(/~+$/, '')));
  if (data.player || data.inv) ids.add(typeof data.who === 'string' && data.who ? data.who : FIRST);
  return ids;
}

/** One world ready to pack: its list entry, save text and the people in it. */
export function entryFor(meta, saveText, libraryPlayers) {
  const data = JSON.parse(saveText);
  const w = data.world;
  const preset = WORLD_SIZE_PRESETS.find(p => p.w === w.w) || {};
  const ids = seatedIds(data);
  const out = {
    meta: {
      name: cleanWorldName(meta.name),
      seed: (meta.seed ?? w.seed) >>> 0,
      seedString: String(meta.seedString || (meta.seed ?? w.seed) >>> 0),
      difficultyId: getDifficulty(meta.difficultyId).id,
      worldSizeId: preset.id,
      worldSize: preset.w,
      ...(w.h !== 128 && WORLD_HEIGHTS.includes(w.h) ? { worldHeight: w.h } : {}),
      createdAt: meta.createdAt || 0,
      lastPlayed: meta.lastPlayed || 0,
      blocksMined: meta.blocksMined || 0,
      distanceWalked: meta.distanceWalked || 0,
      circumnavigations: meta.circumnavigations || 0,
      milestones: meta.milestones || 0,
      ...(meta.lastBy ? { lastBy: meta.lastBy } : {}),
      ...(meta.packed === true ? { packed: true } : {}),
    },
    players: (libraryPlayers || []).filter(p => ids.has(p.id)),
    save: saveText,
  };
  out.sum = sumOf(out);
  return out;
}

async function encode(entries, now, gzip) {
  const body = JSON.stringify({ worlds: entries });
  const data = gzip ? toBase64(await pipe(new TextEncoder().encode(body), new CompressionStream('gzip'))) : body;
  return JSON.stringify({
    mark: MARK, format: FORMAT, version: GAME_VERSION, made: now, count: entries.length, gz: gzip, data,
  });
}

/**
 * Pack worlds into one file's text, then read it back and compare. A world that
 * would not come back in is left out and named.
 * @param {{meta, save}[]} worlds  save is the world's save text, or null
 * @returns {{ok:boolean, text?:string, packed:number[], left:string[]}}
 *   packed: which of `worlds` are in the file
 */
export async function packBackup(worlds, players, { now = Date.now(), gzip = typeof CompressionStream === 'function' } = {}) {
  const entries = [];
  const packed = [];
  const left = [];
  worlds.forEach((w, i) => {
    try {
      const entry = entryFor(w.meta, w.save, players);
      openEntry(entry);
      entries.push(entry);
      packed.push(i);
    } catch (e) {
      console.warn('[blockbound] left out of the backup', e);
      left.push(cleanWorldName(w.meta && w.meta.name));
    }
  });
  if (!entries.length) return { ok: false, packed, left };
  const file = await encode(entries, now, gzip);
  const back = await unwrap(file);
  const same = back.length === entries.length
    && back.every((e, i) => e.save === entries[i].save && e.sum === entries[i].sum && sumOf(e) === e.sum);
  if (!same || new Blob([file]).size > LIMITS.file) return { ok: false, packed: [], left };
  return { ok: true, text: file, packed, left };
}

// ------------------------------------------------------------- reading a file

const HEAD = JSON.stringify({ mark: MARK }).slice(0, -1);

const newerThan = (a, b) => {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
};

/** The file's list of world entries, unchecked. */
async function unwrap(file, limits = LIMITS) {
  if (file.length > limits.file) refuse('big');
  let head;
  try {
    head = JSON.parse(file);
  } catch (_) {
    // Ours but broken, or cut off before the mark was finished.
    refuse(file.length > 8 && (file.startsWith(HEAD) || HEAD.startsWith(file)) ? 'damaged' : 'notours');
  }
  if (!isObj(head) || head.mark !== MARK) refuse('notours');
  must(Number.isInteger(head.format) && head.format >= 1);
  if (head.format > FORMAT) refuse('newer');
  must(typeof head.version === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(head.version));
  if (newerThan(head.version, GAME_VERSION)) refuse('newer');
  must(typeof head.data === 'string' && typeof head.gz === 'boolean');
  let body = head.data;
  if (head.gz) {
    if (typeof DecompressionStream !== 'function') refuse('unpack');
    body = new TextDecoder().decode(await pipe(fromBase64(head.data), new DecompressionStream('gzip'), limits.unpacked));
  }
  if (body.length > limits.unpacked) refuse('big');
  let inner;
  try { inner = JSON.parse(body); } catch (_) { refuse(); }
  must(isObj(inner) && Array.isArray(inner.worlds) && inner.worlds.length === head.count);
  must(head.count > 0 && head.count <= limits.worlds);
  return inner.worlds;
}

/**
 * Read and check a whole file. Each world stands alone.
 * @returns {Promise<{ok:false, code:string, why:string} |
 *   {ok:true, worlds:({ok:true, meta, save, players} | {ok:false, name, why})[]}>}
 */
export async function readBackup(file, limits = LIMITS) {
  let entries;
  try {
    entries = await unwrap(file, limits);
  } catch (e) {
    const code = e instanceof Refused ? e.code : 'damaged';
    if (!(e instanceof Refused)) console.warn('[blockbound] backup unreadable', e);
    return { ok: false, code, why: MESSAGES[code] };
  }
  const worlds = entries.map(raw => {
    try {
      return { ok: true, ...openEntry(raw) };
    } catch (e) {
      if (!(e instanceof Refused)) console.warn('[blockbound] world in backup unreadable', e);
      return {
        ok: false,
        name: cleanWorldName(raw && raw.meta && raw.meta.name),
        why: 'This world is damaged in the file.',
      };
    }
  });
  if (!worlds.some(w => w.ok)) return { ok: false, code: 'damaged', why: MESSAGES.damaged };
  return { ok: true, worlds };
}

// ------------------------------------------------------------- people

/**
 * Who has to be added for this world, and who takes the last player's seat.
 * People already here are never changed. With no room, someone is added put
 * away, so their things are kept and can be brought back later.
 * @returns {{add: object[], added: string[], putAway: string[], who: string|null}}
 */
export function planPeople(lib, data, filePlayers) {
  const known = new Set((lib.players || []).map(p => p.id));
  const add = [];
  const added = [];
  const putAway = [];
  let room = MAX_PLAYERS - activePlayers(lib).length;
  const seated = seatedIds(data);
  for (const p of filePlayers) {
    if (known.has(p.id) || !seated.has(p.id) || add.some(a => a.id === p.id)) continue;
    const next = { ...p };
    if (!next.removed && room > 0) {
      room--;
      added.push(next.name);
    } else if (!next.removed) {
      next.removed = true;
      putAway.push(next.name);
    }
    add.push(next);
  }
  // The one now playing takes over from a last player who cannot be shown.
  let who = null;
  const last = typeof data.who === 'string' && data.who ? data.who : FIRST;
  const me = lib.playerId;
  const newcomer = add.find(p => p.id === last);
  const hidden = !known.has(last) && (!newcomer || newcomer.removed);
  if (hidden && (data.player || data.inv) && me && !has(isObj(data.others) ? data.others : {}, me)) {
    who = me;
    // Nobody needs adding for a seat that has been handed on.
    const i = add.findIndex(p => p.id === last && !has(data.others || {}, last));
    if (i >= 0) {
      const gone = putAway.indexOf(add[i].name);
      if (gone >= 0) putAway.splice(gone, 1);
      add.splice(i, 1);
    }
  }
  return { add, added, putAway, who };
}

/** Add one checked world from readBackup as a new world on this device. */
export function bringIn(world) {
  const data = JSON.parse(world.save);
  const plan = planPeople(library, data, world.players);
  const meta = { ...world.meta, name: freeName(world.meta.name, library.worlds.map(w => w.name)) };
  let save = world.save;
  if (plan.who) {
    data.who = meta.lastBy = plan.who;
    save = JSON.stringify(data);
  }
  return { ...addImportedWorld({ meta, save, players: plan.add }), name: meta.name, ...plan };
}
