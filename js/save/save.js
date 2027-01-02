/**
 * Multi-world library + per-world payloads (Minecraft-style).
 *
 * library (small): world list meta + settings
 * each world: heavy payload under blockbound-w-<id>
 *
 * `save` is a live façade for the active world + global prefs (session code uses it).
 */
import { withHeldReturned } from '../interact/craftQueue.js';
import { SAVE_KEY, LIBRARY_KEY } from '../core/constants.js';
import { WORLD_W, WORLD_SIZE_PRESETS, WORLD_HEIGHTS, heightOf } from '../core/worldSize.js';
import { serializeWorld } from '../world/index.js';
import { serializeInv } from '../inventory/inventory.js';
import { serializeEntities } from '../entities/state.js';
import { parseSeed, formatSeedDisplay, randomSeed } from '../core/seed.js';
import { getDifficulty } from '../core/difficulty.js';
import { keyMap, changedKeys } from '../input/keys.js';
import { cleanLook } from '../interact/look.js';
import { ensurePlayers, takeSeat } from './characters.js';
import { dropWorldCopies } from './copies.js';
import { readRawWorld, readWorldText, writeWorldText, removeWorldText, setAsideWorld } from './worldStore.js';
import { saveLater, canSaveLater, finishLate } from './lateSave.js';
import { cheatDefault, DEFAULT_PINS, MAX_PINS } from '../content/cheats.js';

function defaultLibrary() {
  return {
    muted: false,
    /** musicOn and soundsOn appear once read or saved; before that `muted` speaks for both. */
    reducedMotion: false,
    /** 'classic' stick | 'kids' tap-to-walk + free camera — kids default on touch */
    controlMode: 'kids',
    /** User picked a mode in Options (don't auto-override) */
    controlModeUserSet: false,
    /** Play-screen toggles (Options). Everything defaults visible. */
    showCoords: true,
    showMinimap: true,
    autoJump: true,
    /** 'auto' | 'sharp' | 'fast' canvas resolution */
    graphics: 'auto',
    /** Keyboard keys changed in Options > Controls: action id -> key. */
    keys: {},
    /** Cheats master switch (defaults OFF). Individual cheats default ON. */
    cheatsEnabled: false,
    /** Per-cheat state: { 'daytime': true, 'heal': true, 'build': true, ... } */
    cheats: {},
    /** Debug menu switch (defaults OFF). */
    debugEnabled: false,
    selectedWorldId: null,
    defaults: {
      difficultyId: 'normal',
      worldSizeId: 'standard',
    },
    /** @type {WorldMeta[]} */
    worlds: [],
  };
}

/**
 * @typedef {Object} WorldMeta
 * @property {string} id
 * @property {string} name
 * @property {number} seed
 * @property {string} seedString
 * @property {string} difficultyId
 * @property {string} worldSizeId
 * @property {number} worldSize
 * @property {number} [worldHeight] only when it is not 128
 * @property {number} createdAt
 * @property {number} lastPlayed
 * @property {number} blocksMined
 * @property {number} distanceWalked
 * @property {number} circumnavigations
 * @property {number} milestones
 * @property {boolean} hasData
 * @property {boolean} [packed] saved squeezed. Only worlds made since 1.9.191 (or
 *   brought in from a file of one) have it; older worlds stay plain for ever.
 */

function emptyPayload() {
  return {
    world: null,
    player: null,
    inv: null,
    ents: null,
    timeOfDay: 0.3,
  };
}

export let library = defaultLibrary();
/** Active world id while playing / loaded for continue */
export let activeWorldId = null;
/** Who holds which record in the loaded world; see takeSeat. */
let seats = { worldId: null, who: null, others: {} };

const knownPlayers = () => (library.players || []).map(p => p.id);

export function saveLibrary() {
  writeLibrary();
}

/** The hero's clothes from the most recently played world that has some. */
function lookFromWorlds() {
  for (const w of listWorlds()) {
    const { payload } = readWorldPayload(w.id);
    const look = payload && payload.player && cleanLook(payload.player.look);
    if (look) return look;
  }
  return null;
}

/** Façade used by session code (mirrors active world + prefs) */
export let save = {
  muted: false,
  musicOn: true,
  soundsOn: true,
  reducedMotion: false,
  controlMode: 'kids',
  showCoords: true,
  showMinimap: true,
  autoJump: true,
  difficultyId: 'normal',
  worldSizeId: 'standard',
  worldSize: 4096,
  worldHeight: 128,
  seed: 0,
  seedString: '',
  worldName: '',
  worldId: null,
  hasWorld: false,
  world: null,
  player: null,
  inv: null,
  ents: null,
  timeOfDay: 0.3,
  blocksMined: 0,
  distanceWalked: 0,
  circumnavigations: 0,
  milestones: 0,
  _payload: emptyPayload(),
};

function buildSaveFacade(payload) {
  const meta = activeWorldId
    ? library.worlds.find(w => w.id === activeWorldId)
    : null;
  const p = payload || emptyPayload();
  return {
    muted: library.muted,
    // Saved before there were two switches: a mute turns both off.
    musicOn: library.musicOn ?? !library.muted,
    soundsOn: library.soundsOn ?? !library.muted,
    reducedMotion: library.reducedMotion,
    controlMode: library.controlMode === 'classic' ? 'classic' : 'kids',
    // Absent in libraries saved before v1.9.056 — treat missing as on.
    showCoords: library.showCoords !== false,
    showMinimap: library.showMinimap !== false,
    autoJump: library.autoJump !== false,
    cheatsEnabled: !!library.cheatsEnabled,
    cheats: library.cheats || {},
    difficultyId: (meta && meta.difficultyId) || library.defaults.difficultyId || 'normal',
    worldSizeId: (meta && meta.worldSizeId) || library.defaults.worldSizeId || 'standard',
    worldSize: (meta && meta.worldSize) || 4096,
    worldHeight: heightOf(meta && meta.worldHeight),
    seed: meta ? meta.seed : 0,
    seedString: meta ? meta.seedString : '',
    worldName: meta ? meta.name : '',
    worldId: activeWorldId,
    hasWorld: !!(meta && meta.hasData && p.world),
    world: p.world,
    player: p.player,
    inv: p.inv,
    ents: p.ents,
    timeOfDay: p.timeOfDay != null ? p.timeOfDay : 0.3,
    blocksMined: (meta && meta.blocksMined) || 0,
    distanceWalked: (meta && meta.distanceWalked) || 0,
    circumnavigations: (meta && meta.circumnavigations) || 0,
    milestones: (meta && meta.milestones) || 0,
    _payload: p,
  };
}

function refreshSave() {
  const prevPayload = (save && save._payload) ? save._payload : emptyPayload();
  save = buildSaveFacade(prevPayload);
  return save;
}

function newWorldId() {
  return 'w_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e6).toString(36);
}

function writeLibrary() {
  try {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(library));
  } catch (e) {
    console.warn('[blockbound] library save failed', e);
  }
}

const isPacked = (meta) => !!meta && meta.packed === true;

/** The one place that says how a world is stored. Throws when storage is full. */
export function storeWorldText(meta, id, text) {
  writeWorldText(id, text, { squeezed: isPacked(meta) });
}

function writeWorldPayload(id, payload) {
  try {
    storeWorldText(getWorldMeta(id), id, JSON.stringify(payload));
    return true;
  } catch (e) {
    console.warn('[blockbound] world save failed (quota?)', e);
    return false;
  }
}

/**
 * Read a world payload, distinguishing "not saved yet" from "saved but
 * unreadable". They used to collapse into null, so a truncated payload — what
 * a quota failure or storage eviction leaves behind — loaded as an empty world
 * and autosave overwrote the damaged bytes 12 seconds later. The child's build
 * was then gone for good, with nothing said at any point.
 *
 * @returns {{ payload: object|null, corrupt: boolean, kept?: boolean }}
 */
function readWorldPayload(id) {
  let raw = null;
  try {
    raw = readRawWorld(id);
  } catch (_) {
    // There may well be a world there: nothing may be written over it.
    return { payload: null, corrupt: true, kept: false };
  }
  if (!raw) return { payload: null, corrupt: false };
  try {
    return { payload: JSON.parse(readWorldText(id)), corrupt: false };
  } catch (_) {
    // Copy the bytes aside BEFORE the session can autosave over them. This is
    // the only chance to keep whatever survived.
    let kept = false;
    try {
      kept = setAsideWorld(id, raw);
    } catch (__) {}
    return { payload: null, corrupt: true, kept };
  }
}

function removeWorldPayload(id) {
  try {
    removeWorldText(id);
  } catch (_) {}
}

/** Migrate legacy single-slot save into the library. */
function migrateLegacy() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data) return;

    library.muted = !!data.muted;
    library.reducedMotion = !!data.reducedMotion;
    if (data.difficultyId) library.defaults.difficultyId = data.difficultyId;
    if (data.worldSizeId) library.defaults.worldSizeId = data.worldSizeId;

    if (data.hasWorld && data.world) {
      const id = newWorldId();
      const seed = data.seed || (data.world && data.world.seed) || randomSeed();
      const meta = {
        id,
        name: 'My World',
        seed: seed >>> 0,
        seedString: String(seed >>> 0),
        difficultyId: data.difficultyId || 'normal',
        worldSizeId: data.worldSizeId || 'standard',
        worldSize: data.worldSize || (data.world && data.world.w) || 4096,
        createdAt: Date.now(),
        lastPlayed: Date.now(),
        blocksMined: data.blocksMined | 0,
        distanceWalked: data.distanceWalked || 0,
        circumnavigations: data.circumnavigations | 0,
        milestones: data.milestones | 0,
        hasData: true,
      };
      library.worlds.push(meta);
      library.selectedWorldId = id;
      writeWorldPayload(id, {
        world: data.world,
        player: data.player,
        inv: data.inv,
        ents: data.ents,
        timeOfDay: data.timeOfDay != null ? data.timeOfDay : 0.3,
      });
    }
    writeLibrary();
    // Keep legacy key as backup but mark migrated
    try {
      data._migratedToLibrary = true;
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (_) {}
  } catch (e) {
    console.warn('[blockbound] legacy migrate failed', e);
  }
}

export function loadSave() {
  try {
    const raw = localStorage.getItem(LIBRARY_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      library = Object.assign(defaultLibrary(), data);
      if (!Array.isArray(library.worlds)) library.worlds = [];
      if (!library.defaults) library.defaults = defaultLibrary().defaults;
    } else {
      library = defaultLibrary();
      migrateLegacy();
    }
    if (ensurePlayers(library, lookFromWorlds)) writeLibrary();
  } catch (_) {
    library = defaultLibrary();
    ensurePlayers(library);
  }
  activeWorldId = library.selectedWorldId || (library.worlds[0] && library.worlds[0].id) || null;
  save = buildSaveFacade(emptyPayload());
  // Don't auto-load heavy payload until play — just meta
  const meta = getWorldMeta(activeWorldId);
  if (meta) {
    save.difficultyId = meta.difficultyId;
    save.worldSizeId = meta.worldSizeId;
    save.worldSize = meta.worldSize;
    save.worldHeight = heightOf(meta.worldHeight);
    save.seed = meta.seed;
    save.seedString = meta.seedString;
    save.worldName = meta.name;
    // hasData means a payload exists; session still must loadWorldData before continue
    save.hasWorld = false;
  }
  return save;
}

export function writeSave() {
  // Persist library prefs (muted, selection, defaults) + current meta list
  library.musicOn = save.musicOn !== false;
  library.soundsOn = save.soundsOn !== false;
  // What an older release reads: quiet only when both are off.
  library.muted = !library.musicOn && !library.soundsOn;
  save.muted = library.muted;
  library.reducedMotion = !!save.reducedMotion;
  library.controlMode = save.controlMode === 'classic' ? 'classic' : 'kids';
  library.showCoords = save.showCoords !== false;
  library.showMinimap = save.showMinimap !== false;
  library.autoJump = save.autoJump !== false;
  library.cheatsEnabled = !!save.cheatsEnabled;
  library.cheats = save.cheats || {};
  if (save.difficultyId) library.defaults.difficultyId = save.difficultyId;
  if (save.worldSizeId) library.defaults.worldSizeId = save.worldSizeId;
  if (activeWorldId) library.selectedWorldId = activeWorldId;
  writeLibrary();
}

/** Toggle or set Kids vs Classic controls. Returns new mode. */
export function setControlMode(mode) {
  const next = mode === 'classic' ? 'classic' : 'kids';
  library.controlMode = next;
  library.controlModeUserSet = true;
  save.controlMode = next;
  writeLibrary();
  return next;
}

/** Options > Auto tool. Until it is chosen, on in Kids mode and off with the stick. */
export function getAutoTool() {
  return typeof library.autoTool === 'boolean' ? library.autoTool : save.controlMode !== 'classic';
}

export function setAutoTool(on) {
  library.autoTool = !!on;
  writeLibrary();
  return library.autoTool;
}

export const GRAPHICS_MODES = ['auto', 'sharp', 'fast'];

export function getGraphics() {
  return GRAPHICS_MODES.includes(library.graphics) ? library.graphics : 'auto';
}

export function setGraphics(mode) {
  library.graphics = GRAPHICS_MODES.includes(mode) ? mode : 'auto';
  writeLibrary();
  return library.graphics;
}

/** The one-time line about the big map. */
export const getMapHintSeen = () => !!library.mapHint;

export function setMapHintSeen() {
  if (library.mapHint) return;
  library.mapHint = true;
  writeLibrary();
}

/** action id -> key, defaults filled in. */
export function getKeys() {
  return keyMap(library.keys);
}

export function setKeys(map) {
  library.keys = changedKeys(map);
  writeLibrary();
}

/** Play-screen toggles that Options can turn off. */
export const PLAY_TOGGLES = ['showCoords', 'showMinimap', 'autoJump'];

/** @param {'showCoords'|'showMinimap'|'autoJump'} key */
export function getPlayToggle(key) {
  return library[key] !== false;
}

/**
 * Flip a play-screen toggle and persist it. Returns the new value.
 * @param {'showCoords'|'showMinimap'|'autoJump'} key
 * @param {boolean} [value] omit to toggle
 */
export function setPlayToggle(key, value) {
  if (!PLAY_TOGGLES.includes(key)) return false;
  const next = value === undefined ? !getPlayToggle(key) : !!value;
  library[key] = next;
  save[key] = next;
  writeLibrary();
  return next;
}

/**
 * Cheats master switch (two-level gate). Master defaults OFF.
 * Returns the current enabled state.
 */
export function getCheatsEnabled() {
  return !!library.cheatsEnabled;
}

/**
 * Toggle or set the master cheats switch. Returns the new state.
 * @param {boolean} [value] omit to toggle
 */
export function setCheatsEnabled(value) {
  const next = value === undefined ? !getCheatsEnabled() : !!value;
  library.cheatsEnabled = next;
  save.cheatsEnabled = next;
  writeLibrary();
  return next;
}

/**
 * Get the enabled state of a specific cheat. Buttons start ON (so flipping
 * master on immediately shows them); switches that change play start OFF.
 * @param {string} id
 */
export function getCheat(id) {
  const val = library.cheats && library.cheats[id];
  return val === undefined ? cheatDefault(id) : !!val;
}

/**
 * Toggle or set a specific cheat. Returns the new state.
 * @param {string} id
 * @param {boolean} [value] omit to toggle
 */
export function setCheat(id, value) {
  if (!library.cheats) library.cheats = {};
  const next = value === undefined ? !getCheat(id) : !!value;
  library.cheats[id] = next;
  save.cheats = library.cheats;
  writeLibrary();
  return next;
}

/**
 * The complete cheat gate: true only when master is ON and individual cheat is ON.
 * @param {string} id
 */
export function isCheatActive(id) {
  return getCheatsEnabled() && getCheat(id);
}

/** The cheat buttons pinned to the play screen. */
export function getPins() {
  return Array.isArray(library.cheatPins) ? library.cheatPins.slice(0, MAX_PINS) : DEFAULT_PINS.slice();
}

/** Pin or unpin. False when there is no room for another. */
export function togglePin(id) {
  const pins = getPins();
  const at = pins.indexOf(id);
  if (at >= 0) pins.splice(at, 1);
  else if (pins.length >= MAX_PINS) return false;
  else pins.push(id);
  library.cheatPins = pins;
  writeLibrary();
  return true;
}

export const getDebugEnabled = () => !!library.debugEnabled;

export function setDebugEnabled(on) {
  library.debugEnabled = !!on;
  writeLibrary();
  return library.debugEnabled;
}

export function getControlMode() {
  return (save && save.controlMode) === 'classic' ? 'classic' : 'kids';
}

/**
 * iPad / phones: prefer Kids controls unless the player chose Classic in Options.
 * Call once after loadSave().
 */
export function preferKidsOnTouch() {
  let coarse = false;
  try {
    coarse = !!(navigator.maxTouchPoints > 0
      || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches));
  } catch (_) {}
  if (!coarse) return getControlMode();
  if (library.controlModeUserSet) return getControlMode();
  // Touch device, never chose — force Kids
  library.controlMode = 'kids';
  save.controlMode = 'kids';
  writeLibrary();
  return 'kids';
}

export function listWorlds() {
  return library.worlds.slice().sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));
}

export function getWorldMeta(id) {
  return library.worlds.find(w => w.id === id) || null;
}

export function selectWorld(id) {
  finishLate();
  // Read afresh at the next save: whoever is playing may have changed.
  seats = { worldId: null, who: null, others: {} };
  activeWorldId = id || null;
  library.selectedWorldId = activeWorldId;
  writeLibrary();
  refreshSave();
  const meta = getWorldMeta(id);
  save.hasWorld = !!(meta && meta.hasData);
  return meta;
}

/**
 * Load full world payload into `save` for enterPlay(continue).
 * @returns {boolean}
 */
export function loadWorldData(id) {
  const meta = getWorldMeta(id);
  if (!meta) return false;
  finishLate();
  activeWorldId = id;
  library.selectedWorldId = id;
  const read = readWorldPayload(id);
  const payload = read.payload || emptyPayload();
  ensurePlayers(library);
  const seat = takeSeat(payload, library.playerId, knownPlayers());
  const mine = seat.mine || { player: null, inv: null };
  seats = { worldId: id, who: library.playerId, others: seat.others };
  save = buildSaveFacade();
  save._payload = {
    world: payload.world || null,
    player: mine.player || null,
    inv: mine.inv || null,
    ents: payload.ents || null,
    timeOfDay: payload.timeOfDay != null ? payload.timeOfDay : 0.3,
  };
  save.world = save._payload.world;
  save.player = save._payload.player;
  save.inv = save._payload.inv;
  save.ents = save._payload.ents;
  save.timeOfDay = save._payload.timeOfDay;
  save.hasWorld = !!save.world;
  // Someone who has not been here starts at the world's start with the kit.
  save.newHere = !seat.mine;
  // A donkey left with a rider belongs to whoever was on it.
  save.otherRider = seat.switched;
  save.seed = meta.seed;
  save.seedString = meta.seedString;
  save.difficultyId = meta.difficultyId;
  save.worldSizeId = meta.worldSizeId;
  save.worldSize = meta.worldSize;
  // The save's own height counts, whatever the list says.
  const height = save.world ? save.world.h : undefined;
  save.worldHeight = heightOf(height ?? meta.worldHeight);
  save.worldName = meta.name;
  save.worldId = id;
  // Surfaced by the session so the player hears about it instead of quietly
  // being handed a brand new world where their build used to be.
  save.loadError = read.corrupt;
  // A height this game does not have: made by a newer one, most likely.
  save.tooNew = height !== undefined && !WORLD_HEIGHTS.includes(height);
  // No copy could be kept, so playing here would write over what is left of it.
  save.mustNotOpen = save.tooNew || (read.corrupt && !read.kept);
  if (read.corrupt) meta.loadFailed = true;
  save.blocksMined = meta.blocksMined | 0;
  save.distanceWalked = meta.distanceWalked || 0;
  save.circumnavigations = meta.circumnavigations | 0;
  save.milestones = meta.milestones | 0;
  writeLibrary();
  return !!save.world;
}

/**
 * Create a new world meta entry (generation happens in session).
 * @param {object} opts
 * @param {string} opts.name
 * @param {string|number} [opts.seedInput]
 * @param {string} [opts.difficultyId]
 * @param {string} [opts.worldSizeId]
 * @param {number} [opts.worldHeight] 128 unless asked
 */
export function createWorldEntry(opts) {
  opts = opts || {};
  finishLate();
  const parsed = parseSeed(opts.seedInput);
  const sizeId = opts.worldSizeId || library.defaults.worldSizeId || 'standard';
  const preset = WORLD_SIZE_PRESETS.find(p => p.id === sizeId) || WORLD_SIZE_PRESETS[1];
  const diffId = opts.difficultyId || library.defaults.difficultyId || 'normal';
  const name = (opts.name && String(opts.name).trim()) || defaultWorldName();
  const id = newWorldId();
  const meta = {
    id,
    name,
    seed: parsed.seed,
    seedString: parsed.seedString || String(parsed.seed),
    difficultyId: getDifficulty(diffId).id,
    worldSizeId: preset.id,
    worldSize: preset.w,
    ...(heightOf(opts.worldHeight) !== 128 ? { worldHeight: heightOf(opts.worldHeight) } : {}),
    createdAt: Date.now(),
    lastPlayed: Date.now(),
    blocksMined: 0,
    distanceWalked: 0,
    circumnavigations: 0,
    milestones: 0,
    hasData: false,
    packed: true,
  };
  library.worlds.push(meta);
  library.selectedWorldId = id;
  library.defaults.difficultyId = meta.difficultyId;
  library.defaults.worldSizeId = meta.worldSizeId;
  activeWorldId = id;
  writeLibrary();
  ensurePlayers(library);
  seats = { worldId: id, who: library.playerId, others: {} };

  save = buildSaveFacade();
  save._payload = emptyPayload();
  save.world = null;
  save.player = null;
  save.inv = null;
  save.ents = null;
  save.hasWorld = false;
  save.seed = meta.seed;
  save.seedString = meta.seedString;
  save.difficultyId = meta.difficultyId;
  save.worldSizeId = meta.worldSizeId;
  save.worldSize = meta.worldSize;
  save.worldHeight = heightOf(meta.worldHeight);
  save.worldName = meta.name;
  save.worldId = id;
  return meta;
}

function defaultWorldName() {
  const n = library.worlds.length + 1;
  return 'New World' + (n > 1 ? ' ' + n : '');
}

export function renameWorld(id, name) {
  const meta = getWorldMeta(id);
  if (!meta) return false;
  const n = String(name || '').trim();
  if (!n) return false;
  meta.name = n.slice(0, 40);
  writeLibrary();
  if (activeWorldId === id) refreshSave();
  return true;
}

export function deleteWorld(id) {
  const idx = library.worlds.findIndex(w => w.id === id);
  if (idx < 0) return false;
  library.worlds.splice(idx, 1);
  removeWorldPayload(id);
  dropWorldCopies(id);
  if (activeWorldId === id) {
    activeWorldId = library.worlds[0] ? library.worlds[0].id : null;
    library.selectedWorldId = activeWorldId;
    save = buildSaveFacade();
    save._payload = emptyPayload();
    save.world = null;
    save.hasWorld = false;
  }
  writeLibrary();
  return true;
}

/** A world's list entry and its save text as stored, for a backup file. */
export function worldForBackup(id) {
  const meta = getWorldMeta(id);
  if (!meta) return null;
  // The file must not be older than the last save the game asked for.
  finishLate();
  let text = null;
  try {
    text = readWorldText(id);
  } catch (e) {
    console.warn('[blockbound] world unreadable', e);
    // Handed on as stored, so that the backup leaves it out and names it
    // rather than calling it a world never played.
    try { text = readRawWorld(id); } catch (_) {}
  }
  return { meta, save: text };
}

export function markBackedUp(ids, at = Date.now()) {
  for (const meta of library.worlds) if (ids.includes(meta.id)) meta.backedUpAt = at;
  writeLibrary();
}

/**
 * Add a world read from a backup file, always as a new one. The world is
 * written and read back before the list names it; if anything fails, only what
 * was written here is taken out again and nothing else has changed.
 * @returns {{ok:true, id:string} | {ok:false, why:'room'|'unsure'}}
 */
export function addImportedWorld({ meta, save: text, players = [] }) {
  let id = null;
  try {
    const stored = localStorage.getItem(LIBRARY_KEY);
    // A list that cannot be read must not be written over.
    if (stored) {
      try { JSON.parse(stored); } catch (_) { return { ok: false, why: 'unsure' }; }
    }
    let free;
    do free = newWorldId(); while (getWorldMeta(free) || readRawWorld(free) != null);
    id = free;
    storeWorldText(meta, id, text);
    if (readWorldText(id) !== text) throw new Error('read back differs');
    const next = {
      ...library,
      worlds: [...library.worlds, { ...meta, id, hasData: true }],
      players: [...(library.players || []), ...players],
      selectedWorldId: id,
    };
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(next));
    library = next;
  } catch (e) {
    console.warn('[blockbound] world not brought in', e);
    if (id) removeWorldPayload(id);
    return { ok: false, why: 'room' };
  }
  selectWorld(id);
  return { ok: true, id };
}

/** Which slot each world being played belongs to. */
const slotOf = new WeakMap();

/** From now on this world is only ever saved into this slot. */
export function claimSlot(world, id) {
  if (world && id) slotOf.set(world, id);
}

/** False when saving now would put this world over a different one. */
export const ownsActiveSlot = (world) => !slotOf.has(world) || slotOf.get(world) === activeWorldId;

/**
 * Persist current session into the active world slot.
 */
export function persistSession(world, player, inv, timeOfDay, stats, ents, difficultyId) {
  if (!ownsActiveSlot(world)) {
    console.warn('[blockbound] another world is picked; not saved over it');
    return false;
  }
  // Materials on the bench are saved as still his.
  return withHeldReturned(inv, ents, () => writeSession(world, player, inv, timeOfDay, stats, ents, difficultyId));
}

/** The save text's object for the active world. */
function makePayload(world, player, inv, timeOfDay, ents) {
  if (seats.worldId !== activeWorldId) {
    ensurePlayers(library);
    const read = readWorldPayload(activeWorldId);
    const seat = takeSeat(read.payload, library.playerId, knownPlayers());
    seats = { worldId: activeWorldId, who: library.playerId, others: seat.others };
  }
  // `player` and `inv` are whoever played last; everyone else is under `others`.
  return {
    world: serializeWorld(world),
    player: {
      x: player.x,
      y: player.y,
      hp: player.hp,
      energy: player.energy,
      hunger: player.hunger,
      ...(player.maxHp > 100 ? { maxHp: player.maxHp } : {}),
      spawnX: player.spawnX,
      spawnY: player.spawnY,
      inBoat: !!player.inBoat,
      ...(player.look ? { look: player.look } : {}),
    },
    inv: serializeInv(inv),
    ents: ents ? serializeEntities(ents) : null,
    timeOfDay,
    who: seats.who,
    ...(Object.keys(seats.others).length ? { others: seats.others } : {}),
  };
}

/** Exactly what saving now would write, as text, without writing it. */
export function sessionSaveText(world, player, inv, timeOfDay, ents) {
  return withHeldReturned(inv, ents, () => JSON.stringify(makePayload(world, player, inv, timeOfDay, ents)));
}

/**
 * Put a spare copy back as the world's save. False when it could not be
 * written; the save on disk is then as it was.
 */
export function writeRestoredSave(id, text, stats) {
  const meta = getWorldMeta(id);
  if (!meta) return false;
  try {
    storeWorldText(meta, id, text);
  } catch (e) {
    console.warn('[blockbound] restore failed (quota?)', e);
    return false;
  }
  Object.assign(meta, stats, { hasData: true, saveFailed: false });
  seats = { worldId: null, who: null, others: {} };
  writeLibrary();
  return true;
}

/**
 * The regular save. A packed world that already has a save is squeezed in the
 * background: then this answers 'later', and `done(ok)` hears how the write went
 * unless something newer made it unwanted. Otherwise it saves on the spot, as
 * persistSession does.
 * @param {{wanted: () => boolean, done: (ok: boolean) => void}} late
 */
export function persistRegular(world, player, inv, timeOfDay, stats, ents, difficultyId, { wanted, done }) {
  const meta = getWorldMeta(activeWorldId);
  if (!ownsActiveSlot(world) || !(isPacked(meta) && meta.hasData && canSaveLater())) {
    return persistSession(world, player, inv, timeOfDay, stats, ents, difficultyId);
  }
  // Text now, while the bench is handed back; it is the world as of this moment.
  const { text, record } = withHeldReturned(inv, ents, () => {
    const next = prepareSave(world, player, inv, timeOfDay, stats, ents, difficultyId);
    return { text: JSON.stringify(next.payload), record: next.record };
  });
  const id = meta.id;
  saveLater({
    id,
    text,
    wanted: () => activeWorldId === id && !!getWorldMeta(id) && wanted(),
    write: () => storeWorldText(getWorldMeta(id), id, text),
    done: (ok) => { record(ok); done(ok); },
  });
  return 'later';
}

/**
 * A save of the active world, ready to write: its payload, and `record(ok)` to
 * put in the list and in `save` what writing it came to.
 */
function prepareSave(world, player, inv, timeOfDay, stats, ents, difficultyId) {
  const id = activeWorldId;
  const payload = makePayload(world, player, inv, timeOfDay, ents);
  // All read now: the game goes on while a background save is away.
  const at = Date.now();
  const who = seats.who;
  const seed = world.seed;
  const size = world.w || WORLD_W;
  const height = payload.world.h;
  const counts = stats && {
    blocksMined: stats.blocksMined | 0,
    distanceWalked: stats.distanceWalked || 0,
    circumnavigations: stats.circumnavigations | 0,
    milestones: stats.milestones | 0,
  };
  const record = (ok) => {
    const meta = getWorldMeta(id);
    if (!meta) return;
    // Never downgrade on failure: the previous good payload is still on disk, and
    // clearing hasData would make the library forget the world has any data.
    if (ok) meta.hasData = true;
    meta.saveFailed = !ok;
    if (ok) meta.lastBy = who;
    meta.lastPlayed = at;
    meta.seed = seed;
    if (!meta.seedString) meta.seedString = String(seed >>> 0);
    meta.worldSize = size;
    const preset = WORLD_SIZE_PRESETS.find(p => p.w === meta.worldSize);
    if (preset) meta.worldSizeId = preset.id;
    if (height !== 128) meta.worldHeight = height;
    else delete meta.worldHeight;
    if (difficultyId) meta.difficultyId = difficultyId;
    if (counts) Object.assign(meta, counts);
    writeLibrary();

    save._payload = {
      world: payload.world,
      player: payload.player,
      inv: payload.inv,
      ents: payload.ents,
      timeOfDay,
    };
    save.hasWorld = true;
    save.world = payload.world;
    save.player = payload.player;
    save.inv = payload.inv;
    save.ents = payload.ents;
    save.timeOfDay = timeOfDay;
    save.seed = meta.seed;
    save.seedString = meta.seedString;
    save.difficultyId = meta.difficultyId;
    save.worldSizeId = meta.worldSizeId;
    save.worldSize = meta.worldSize;
    save.worldHeight = heightOf(meta.worldHeight);
    save.worldName = meta.name;
    if (counts) Object.assign(save, counts);
  };
  return { payload, record };
}

function writeSession(world, player, inv, timeOfDay, stats, ents, difficultyId) {
  if (!activeWorldId) {
    // Create a slot if somehow missing
    createWorldEntry({
      name: 'World',
      seedInput: world && world.seed,
      difficultyId: difficultyId || 'normal',
      worldSizeId: library.defaults.worldSizeId,
      worldHeight: world && world.h,
    });
  }
  if (!getWorldMeta(activeWorldId)) return;

  const { payload, record } = prepareSave(world, player, inv, timeOfDay, stats, ents, difficultyId);
  const ok = writeWorldPayload(activeWorldId, payload);
  record(ok);
  // Callers need to know: a failed write is otherwise invisible.
  return ok;
}

/** Short line for world cards — never includes seed (seed lives in Edit). */
export function worldSummaryLine(meta) {
  if (!meta) return '';
  const diff = getDifficulty(meta.difficultyId);
  const size = WORLD_SIZE_PRESETS.find(p => p.id === meta.worldSizeId);
  const when = meta.lastPlayed ? formatRelativeTime(meta.lastPlayed) : '';
  return [
    diff.name,
    size ? size.name : (meta.worldSize + 'w'),
    when,
  ].filter(Boolean).join(' · ');
}

function formatRelativeTime(ts) {
  const sec = Math.max(0, (Date.now() - ts) / 1000);
  if (sec < 60) return 'just now';
  if (sec < 3600) return Math.floor(sec / 60) + 'm ago';
  if (sec < 86400) return Math.floor(sec / 3600) + 'h ago';
  if (sec < 86400 * 14) return Math.floor(sec / 86400) + 'd ago';
  try {
    return new Date(ts).toLocaleDateString();
  } catch (_) {
    return '';
  }
}

export { formatSeedDisplay, parseSeed };
