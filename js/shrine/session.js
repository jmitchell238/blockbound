/**
 * Into a shrine and out again. The outside game is saved, set aside whole, and
 * put back untouched. The only file that knows both sessions.
 *
 * The shrine's game has `noSave`, and `shrine`: { id, room, engine, outside, t,
 * roomT, full, rooms, help, ending, update, leave, reset, goto, solve, helpNow,
 * draw } and what there is to show: beam, banner, hint, closer.
 *
 * `t` is the time of play. Only a `full` run (from room 1 to the end, with no
 * debug jump or solve) can set the best time.
 */
import { WORLD_W, applyWorldSize } from '../core/worldSize.js';
import { makePlayer, updatePlayer } from '../player/index.js';
import { makeInventory } from '../inventory/inventory.js';
import { makeEntityState } from '../entities/mobs.js';
import { saveSession } from '../systems/autosave.js';
import { applyKidsNav, clearKidsQueue, setMoveTarget, kidsQueueMarkers } from '../systems/nav.js';
import { pollInput } from '../input/input.js';
import { spawnBurst, updateParticles } from '../particles/particles.js';
import { save } from '../save/save.js';
import { sfxJump, sfxPickup, sfxPlace, sfxDig, sfxDoor, sfxHatch } from '../audio/audio.js';
import { footsteps } from '../audio/steps.js';
import { toast } from '../ui/toast.js';
import { getSession, swapSession, _finishSession, clearLatchedInput, pressPause } from '../session/GameController.js';
import { SHRINES } from './shrines.js';
import { BLOCK } from '../content/blocks.js';
import { setTile, wrapDeltaX } from '../world/index.js';
import { buildShrine } from './rooms.js';
import {
  makeEngine, resetRoom, stepEngine, tapSprout, tapCrystal, targetAt, sproutPoint, plantCells, beam, clearLine,
  pushable, liftOf, GROW_SECS,
} from './engine.js';
import { frameRoom } from './view.js';
import { makeHelp, follow, ask, HELP_AFTER } from './help.js';

const SHUT = 'Could not save your world, so the door stays shut';
/** The scene at the end: how long, and how soon a tap may skip it. */
export const ENDING_SECS = 4.5;
export const SKIP_AFTER = 1;

/**
 * Where rewards hook in. `done(outside, result)` is called once he is home from
 * a finished shrine, however he got out of the scene: result is
 * { id, time, full, best, newBest, first }. A closed page never gets here, so
 * what must not be lost goes by the record's `done`.
 */
export const shrineHooks = { done: null };

export const inShrine = () => !!getSession()?.shrine;

/** Fingers and queued orders belong to the game they were given in. */
function letGo(input) {
  clearKidsQueue(input);
  clearLatchedInput(input);
  Object.assign(input, {
    pointerDown: false, placeTx: null, placeTy: null, stickX: 0, stickY: 0, pauseToggle: false, helpPressed: false,
    tapPlace: null,
    _stickId: null, _worldId: null, _jumpId: null, _touchJump: false, _touchFlyUp: false, _touchFlyDown: false,
    _touchAttack: false, _kidsMining: false, _panning: false, camUserPanned: false, panFreelookT: 0,
    zoomAbsolute: null, zoomDelta: 0,
  });
}

/**
 * Close what is open out there. What he is doing that lasts — riding, the boat,
 * the rope, things being made, pets — is left exactly as it is.
 */
function putAway(s) {
  const ui = s.ui;
  if (ui.cheatItems) ui.cheatItems = false;
  Object.assign(ui, {
    craftOpen: false, bagOpen: false, creativeOpen: false, awardsOpen: false, lookOpen: false, holdMining: false,
    chestOpen: null, portalOpen: null, folkOpen: null, mapOpen: null, travel: null, signEdit: null,
    pendingPrefab: null, invPick: null, invDrag: null, hoverTip: null, hoverSlot: null, craftPress: null,
    fireworks: null, fishing: null, hoverTx: null, hoverTy: null, moveMarker: null, kidsQueue: [],
  });
  s.fishing = s.talkGoal = s.animalGoal = null;
  s.player.mining = null;
  s.paused = false;
}

/** Stand him at the start of the room he is in. */
function toStart(s) {
  const { player, input } = s;
  const { start } = s.shrine.rooms[s.shrine.room];
  Object.assign(player, { x: start.x + 0.5, y: start.y + 0.99, vx: 0, vy: 0, fallDist: 0, fallVy: 0, onGround: false, lift: 0 });
  clearKidsQueue(input);
  input.camUserPanned = false;
  input.panFreelookT = 0;
  frameRoom(s);
}

/** Build the parts of room `i` and put him at its start. */
function showRoom(s, i) {
  const { world, player } = s;
  const sh = s.shrine;
  const staff = sh.engine?.staff;
  sh.room = i;
  sh.engine = makeEngine(world, sh.rooms[i], SHRINES[sh.id].tool);
  if (staff) sh.engine.staff = true;
  // A chest opened stays open for this visit.
  sh.engine.found = !!sh.found[sh.rooms[i].id];
  Object.assign(sh, {
    beam: null, cheer: 0, banner: 3, hint: sh.rooms[i].tip ? 8 : 0, roomT: 0, help: makeHelp(),
  });
  player.mining = null;
  toStart(s);
}

/** The room as it was, and him at its start. The help light keeps its count. */
function reset() {
  const s = getSession();
  if (!s?.shrine || s.shrine.ending) return false;
  resetRoom(s.shrine.engine);
  s.shrine.beam = null;
  Object.assign(s.shrine.help, { at: 0, t: 0 });
  toStart(s);
  return true;
}

/** Debug: jump to another room. Nothing is recorded. */
function goto(i) {
  const s = getSession();
  if (!s?.shrine?.rooms[i] || s.shrine.ending) return false;
  s.shrine.full = false;
  showRoom(s, i);
  return true;
}

/** Debug: the plants grown as they would be, and him beside the door. */
function solve() {
  const s = getSession();
  if (!s?.shrine || s.shrine.ending) return false;
  s.shrine.full = false;
  const { engine } = s.shrine;
  const room = s.shrine.rooms[s.shrine.room];
  resetRoom(engine);
  engine.staff = true;
  engine.lit = [...room.solved];
  for (const p of engine.sprouts) if (p.keeps) engine.woke.add(p.id);
  Object.assign(engine.turn, room.turned);
  for (const b of engine.blocks) {
    const to = room.moved[b.id];
    if (!to) continue;
    setTile(s.world, b.x, b.y, BLOCK.AIR);
    setTile(s.world, to.x, to.y, BLOCK.SHRINE_LOG);
    Object.assign(b, to, { from: to, slid: 1 });
  }
  for (let i = 0; i < 40; i++) stepEngine(engine, GROW_SECS, null);
  const inward = room.exit.x < room.x0 + room.w / 2 ? 1 : -1;
  Object.assign(s.player, { x: room.exit.x + 0.5 + inward * 2, y: room.exit.y + 0.99, vx: 0, vy: 0, lift: 0 });
  clearKidsQueue(s.input);
  return true;
}

/** Debug: the help light, without the wait. */
function helpNow() {
  const sh = getSession()?.shrine;
  if (!sh || sh.ending) return false;
  sh.roomT = Math.max(sh.roomT, HELP_AFTER);
  return true;
}

/** Where the light leaves from: the head of the staff. */
export const staffEye = (p) => ({ x: p.x, y: p.y - 1.1 });

/** What the staff is aimed at on a part, and the cells that never hide it. */
const aimAt = (p) => (p.type === 'crystal' ? { to: { x: p.x + 0.5, y: p.y + 0.5 }, own: [p] }
  : { to: sproutPoint(p), own: plantCells(p) });

/** Could the staff's light reach this part from where he is? */
function sees(s, p) {
  const { to, own } = aimAt(p);
  return clearLine(s.world, staffEye(s.player), to, own);
}

/** The staff on a sprout or crystal: use it, or show what is in the way. */
function cast(s, p) {
  const { engine } = s.shrine;
  const { player } = s;
  const from = staffEye(player);
  const { to, own } = aimAt(p);
  const did = (p.type === 'crystal' ? tapCrystal : tapSprout)(engine, p.id, from);
  const end = did === 'blocked' ? beam(s.world, from, to, own) : to;
  player.facing = to.x < player.x ? -1 : 1;
  s.shrine.beam = { from, to: { x: end.x, y: end.y }, t: 0, did };
  s.shrine.hint = 0;
  if (did === 'lit' || did === 'turned') sfxPickup();
  else if (did === 'woke') sfxHatch();
  else if (did === 'dark') sfxPlace();
  else sfxDig(BLOCK.STONE);
}

/**
 * For the keyboard: the nearest sprout or crystal he can see, or the nearest at
 * all. One right above or below him counts as close, however high it is.
 */
function nearest(s) {
  const { engine } = s.shrine;
  const from = staffEye(s.player);
  const far = (p) => {
    const { to, own } = aimAt(p);
    const seen = engine.lit.includes(p.id) || clearLine(s.world, from, to, own);
    const across = Math.abs(to.x - from.x);
    return (across < 1 ? across : Math.hypot(across, to.y - from.y)) + (seen ? 0 : 1000);
  };
  return [...engine.sprouts, ...engine.crystals].filter(p => !engine.woke.has(p.id)).sort((a, b) => far(a) - far(b))[0];
}

const NOT_KEPT = 'Could not save your progress. This device is full.';

/**
 * Change the shrine's record in the world outside and save it. Everything wraps
 * by the width in force, so the outside one is put on while it is written.
 * `change` gives the new record from the old, or null to leave it.
 */
function write(s, change) {
  const { outside, id } = s.shrine;
  const meta = outside.world.meta;
  const next = change(meta.shrines?.[id]);
  if (!next) return true;
  meta.shrines = { ...meta.shrines, [id]: next };
  const inside = s.world.w;
  let ok = false;
  try {
    applyWorldSize(outside.world.w, { height: outside.world.h });
    ok = saveSession(outside);
  } catch (e) {
    console.warn('[blockbound] shrine progress', e);
  } finally {
    applyWorldSize(inside, { shrine: true });
  }
  if (!ok && !s.shrine.warned) {
    s.shrine.warned = true;
    toast(s.ui, NOT_KEPT);
  }
  return ok;
}

/** How far he has got. */
const record = (s, room) => write(s, was => (room > (was?.room || 0) ? { ...was, room } : null));

/**
 * Through the last door. All is written before the scene starts, so nothing
 * that happens during it can lose anything. `room` goes back to 0: the next
 * visit starts at the beginning.
 */
function finish(s) {
  const sh = s.shrine;
  const time = Math.max(0.1, Math.round(sh.t * 10) / 10);
  const result = { id: sh.id, time, full: sh.full, best: null, newBest: false, first: false };
  const kept = write(s, (was) => {
    result.first = !was?.done;
    result.newBest = sh.full && !(was?.best <= time);
    result.best = result.newBest ? time : was?.best || null;
    return { ...was, room: 0, done: 1, ...(result.newBest ? { best: time } : {}) };
  });
  sh.ending = { t: 0, kept, result };
  Object.assign(sh, { beam: null, banner: 0, hint: 0, cheer: 0 });
  Object.assign(s.ui, { moveMarker: null, kidsQueue: [] });
  clearKidsQueue(s.input);
  const { exit } = sh.rooms[sh.room];
  for (const color of ['#ffd23f', '#fff4b0', '#8fd45c']) spawnBurst(s.particles, exit.x + 0.5, exit.y, color, 14);
  sfxHatch();
}

/** The scene plays itself; a tap goes home once it has been seen a moment. */
function updateEnding(s, dt) {
  const { input } = s;
  const { ending } = s.shrine;
  const tapped = !!(input.tapPlace || input.usePressed || input.jumpPressed);
  input.tapPlace = null;
  input.helpPressed = false;
  clearLatchedInput(input);
  const was = ending.t;
  ending.t += dt;
  // The heart piece lights.
  if (was < 0.7 && ending.t >= 0.7) sfxPickup();
  updateParticles(s.particles, dt);
  if (ending.t >= ENDING_SECS || (tapped && was >= SKIP_AFTER)) leaveShrine();
}

/**
 * What a visit has to ask first: a finished shrine left part way through a
 * second go. { room } he got to, or null when the door just opens.
 */
export function doorChoice(id) {
  const rec = getSession()?.world.meta?.shrines?.[id];
  const room = rec?.done && rec.room;
  return room > 0 && room < SHRINES[id]?.rooms.length ? { room } : null;
}

/**
 * `asked` is the debug menu's room. `again` starts over, forgetting how far a
 * second go had got (never `done` or `best`).
 * @returns {{ ok: boolean, why?: string }}
 */
export function enterShrine(id, asked, { again = false } = {}) {
  const outside = getSession();
  const shrine = SHRINES[id];
  const meta = outside?.world.meta;
  // Without a room asked for, he goes on from the one he got to.
  const room = asked ?? (again ? 0 : Math.min(meta?.shrines?.[id]?.room || 0, (shrine?.rooms.length || 1) - 1));
  if (!outside || outside.noSave || outside.shrine || !shrine || !shrine.rooms[room]) {
    return { ok: false, why: 'The door will not open' };
  }
  const before = meta.shrines;
  if (again && before?.[id]) meta.shrines = { ...before, [id]: { ...before[id], room: 0 } };
  if (!saveSession(outside)) {
    if (again) meta.shrines = before;
    toast(outside.ui, SHUT);
    return { ok: false, why: SHUT };
  }

  let s;
  try {
    const { world, rooms } = buildShrine(shrine);
    const was = outside.player;
    const player = makePlayer(rooms[room].start.x, rooms[room].start.y);
    s = _finishSession(world, player, makeInventory(), 0.5, world.seed, makeEntityState(), outside.input, 'normal');
    // Same face, same hearts. Nothing in here moves them.
    Object.assign(player, shrine.physics, {
      look: was.look, hp: was.hp, maxHp: was.maxHp, hunger: was.hunger, energy: was.energy,
      safe: true, noFall: true,
    });
    s.noSave = true;
    s.shrine = {
      id, room, engine: null, outside, t: 0, rooms, closer: 1, found: {},
      full: asked == null && room === 0, ending: null, warned: false,
      update: updateShrine, leave: leaveShrine, reset, goto, solve, helpNow, draw: null,
    };
    Object.assign(s.ui, {
      shrine: true, showMinimap: false, showCoords: false, controlMode: outside.ui.controlMode,
      showTouch: outside.ui.showTouch,
    });
  } catch (e) {
    console.warn('[blockbound] shrine', e);
    applyWorldSize(outside.world.w, { height: outside.world.h });
    return { ok: false, why: 'The door will not open' };
  }
  putAway(outside);
  letGo(outside.input);
  swapSession(s);
  showRoom(s, room);
  // Its pictures are only fetched once someone goes in.
  import('../render/shrineDraw.js').then(m => { if (s.shrine) s.shrine.draw = m.drawShrine; })
    .catch(e => console.warn('[blockbound] shrine pictures', e));
  return { ok: true };
}

export function leaveShrine() {
  const s = getSession();
  if (!s?.shrine) return false;
  const { outside, ending } = s.shrine;
  // Before anything of the outside runs: everything wraps by this.
  applyWorldSize(outside.world.w, { height: outside.world.h });
  letGo(s.input);
  swapSession(outside);
  if (ending) {
    if (!ending.kept) toast(outside.ui, NOT_KEPT);
    try {
      shrineHooks.done?.(outside, ending.result);
    } catch (e) {
      console.warn('[blockbound] shrine rewards', e);
    }
  }
  return true;
}

/** Which way he is being walked, as updatePlayer reads it. */
function walking(input) {
  if (Math.abs(input.stickX) > 0.2) return Math.sign(input.stickX);
  return (input.right ? 1 : 0) - (input.left ? 1 : 0);
}

/** Pinch and wheel only ever come closer: the whole room is the farthest view. */
function zoomRoom(s) {
  const { input, cam } = s;
  const sh = s.shrine;
  if (input.zoomAbsolute != null && Number.isFinite(input.zoomAbsolute)) sh.closer = input.zoomAbsolute / (sh.fit || 1);
  else if (input.zoomDelta) sh.closer += input.zoomDelta * 0.1;
  input.zoomAbsolute = null;
  input.zoomDelta = 0;
  sh.closer = Math.max(1, Math.min(2, sh.closer));
  frameRoom(s);
  s.ui.zoom = cam.zoom;
}

export function updateShrine(s, dt) {
  const { world, player, input, ui, cam } = s;
  const sh = s.shrine;
  if (ui.toastT > 0) ui.toastT -= dt;
  if (input.pauseToggle) {
    input.pauseToggle = false;
    pressPause();
  }
  if (s.paused) {
    clearLatchedInput(input);
    input.helpPressed = false;
    return;
  }
  zoomRoom(s);
  if (sh.ending) return updateEnding(s, dt);
  // Time out of sight is not time playing.
  if (!globalThis.document?.hidden) {
    sh.t += dt;
    sh.roomT += dt;
  }
  if (!sh.help.ready && sh.roomT >= HELP_AFTER) {
    sh.help.ready = true;
    sfxPickup();
  }
  if (sh.help.t > 0) sh.help.t -= dt;
  if (input.helpPressed) {
    input.helpPressed = false;
    // Its words take the place of the room's own.
    if (ask(sh.help)) sh.hint = sh.banner = 0;
  }
  if (sh.banner > 0) sh.banner -= dt;
  if (sh.hint > 0) sh.hint -= dt;
  if (sh.cheer > 0) sh.cheer -= dt;
  if (sh.beam && (sh.beam.t += dt) > 0.6) sh.beam = null;
  const kids = save.controlMode !== 'classic';
  ui.controlMode = input.controlMode = kids ? 'kids' : 'classic';
  player.autoJump = save.autoJump !== false;
  if (!kids && (input.moveTarget || input.kidsQueue?.length)) clearKidsQueue(input);
  pollInput(input, ui.mode, cam);
  input.jumpByHand = input.jump;
  if (input.jumpPressed) sfxJump();

  // Windows, the bag, digging and building have no place here. A tap is the
  // staff on a sprout, and anywhere else it walks.
  let tap = input.tapPlace;
  const use = input.usePressed;
  const jump = input.jump;
  clearLatchedInput(input);
  input.jump = jump;
  input.placeTx = input.placeTy = null;
  if (sh.engine.staff) {
    const p = tap && targetAt(sh.engine, tap.x ?? tap.tx + 0.5, tap.y ?? tap.ty + 0.5, q => sees(s, q));
    if (p) {
      cast(s, p);
      tap = null;
    } else if (use) {
      const near = nearest(s);
      if (near) cast(s, near);
    }
  }
  if (kids) {
    if (tap) setMoveTarget(input, tap.tx, tap.ty);
    applyKidsNav(player, world, input, dt);
  }
  input.mineTx = input.mineTy = null;
  const ix = walking(input);
  // Pushing beats hopping up: only a jump by hand climbs a log that can move.
  if (pushable(sh.engine, player, ix, 0.35)) {
    player.autoJump = false;
    input.jump = input.jumpByHand;
  }
  const wasX = player.x;
  updatePlayer(player, world, input, dt);
  footsteps(s, wrapDeltaX(wasX, player.x));

  const did = stepEngine(sh.engine, dt, player, ix);
  if (did.took) {
    sfxPickup();
    sh.hint = 6;
  }
  if (did.opened || did.door) sfxDoor();
  // Found: a little cheer. Nothing is carried out of the shrine yet.
  if (did.chest) {
    const { x, y } = sh.engine.chest;
    sh.found[sh.rooms[sh.room].id] = true;
    sfxHatch();
    for (const color of ['#ffd23f', '#fff4b0', '#8fd45c']) spawnBurst(s.particles, x + 0.5, y + 0.4, color, 10);
    sh.cheer = 4;
  }
  // Riding, he is drawn where the root has got to.
  const low = liftOf(sh.engine, player);
  if (low != null) player.lift = low;
  follow(sh.help, sh.engine, player);

  const room = sh.rooms[sh.room];
  const fx = Math.floor(player.x) % WORLD_W;
  const fy = Math.floor(player.y - 0.05);
  if (room.pits.some(p => p.x === fx && p.y === fy)) reset();
  else if (did.through && sh.room === sh.rooms.length - 1) finish(s);
  else if (did.through) {
    showRoom(s, sh.room + 1);
    record(s, sh.room);
  }

  updateParticles(s.particles, dt);
  frameRoom(s);
  ui.moveMarker = input.moveTarget;
  ui.kidsQueue = kidsQueueMarkers(input);
  ui.stickX = input.stickX;
  ui.stickY = input.stickY;
}
