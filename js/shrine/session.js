/**
 * Into a shrine and out again. The outside game is saved, set aside whole, and
 * put back untouched. The only file that knows both sessions.
 *
 * The shrine's game has `noSave`, and `shrine`: { id, room, engine, outside, t,
 * rooms, update, leave, reset, goto, solve, draw } and what there is to show:
 * beam, banner, hint, closer.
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
import { sfxJump, sfxPickup, sfxPlace, sfxMine, sfxDoor, sfxHatch } from '../audio/audio.js';
import { toast } from '../ui/toast.js';
import { getSession, swapSession, _finishSession, clearLatchedInput } from '../session/GameController.js';
import { SHRINES } from './shrines.js';
import { BLOCK } from '../content/blocks.js';
import { setTile } from '../world/index.js';
import { buildShrine } from './rooms.js';
import {
  makeEngine, resetRoom, stepEngine, tapSprout, tapCrystal, targetAt, sproutPoint, plantCells, beam, clearLine,
  pushable, liftOf, GROW_SECS,
} from './engine.js';
import { frameRoom } from './view.js';

const SHUT = 'Could not save your world, so the door stays shut';

export const inShrine = () => !!getSession()?.shrine;

/** Fingers and queued orders belong to the game they were given in. */
function letGo(input) {
  clearKidsQueue(input);
  clearLatchedInput(input);
  Object.assign(input, {
    pointerDown: false, placeTx: null, placeTy: null, stickX: 0, stickY: 0, pauseToggle: false,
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
  // The last door has nowhere to go yet.
  sh.engine.shut = i === sh.rooms.length - 1;
  if (staff) sh.engine.staff = true;
  // A chest opened stays open for this visit.
  sh.engine.found = !!sh.found[sh.rooms[i].id];
  Object.assign(sh, { beam: null, cheer: 0, banner: 3, hint: sh.rooms[i].tip ? 8 : 0, atEnd: false });
  player.mining = null;
  toStart(s);
}

/** The room as it was, and him at its start. */
function reset() {
  const s = getSession();
  if (!s?.shrine) return false;
  resetRoom(s.shrine.engine);
  s.shrine.beam = null;
  toStart(s);
  return true;
}

/** Debug: jump to another room. Nothing is recorded. */
function goto(i) {
  const s = getSession();
  if (!s?.shrine?.rooms[i]) return false;
  showRoom(s, i);
  return true;
}

/** Debug: the plants grown as they would be, and him beside the door. */
function solve() {
  const s = getSession();
  if (!s?.shrine) return false;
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
  else sfxMine();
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
 * Write how far he has got into the world outside and save it. Everything wraps
 * by the width in force, so the outside one is put on while it is written.
 */
function record(s, room) {
  const { outside, id } = s.shrine;
  const meta = outside.world.meta;
  const was = meta.shrines?.[id];
  if (room <= (was?.room || 0)) return;
  meta.shrines = { ...meta.shrines, [id]: { ...was, room } };
  const inside = s.world.w;
  let ok = false;
  try {
    applyWorldSize(outside.world.w);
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
}

/** @returns {{ ok: boolean, why?: string }} */
export function enterShrine(id, asked) {
  const outside = getSession();
  const shrine = SHRINES[id];
  // Without a room asked for, he goes on from the one he got to.
  const room = asked ?? Math.min(outside?.world.meta?.shrines?.[id]?.room || 0, (shrine?.rooms.length || 1) - 1);
  if (!outside || outside.noSave || outside.shrine || !shrine || !shrine.rooms[room]) {
    return { ok: false, why: 'The door will not open' };
  }
  if (!saveSession(outside)) {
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
      update: updateShrine, leave: leaveShrine, reset, goto, solve, draw: null,
    };
    Object.assign(s.ui, {
      shrine: true, showMinimap: false, showCoords: false, controlMode: outside.ui.controlMode,
      showTouch: outside.ui.showTouch,
    });
  } catch (e) {
    console.warn('[blockbound] shrine', e);
    applyWorldSize(outside.world.w);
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
  const { outside } = s.shrine;
  // Before anything of the outside runs: everything wraps by this.
  applyWorldSize(outside.world.w);
  letGo(s.input);
  swapSession(outside);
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
    s.paused = !s.paused;
  }
  if (s.paused) {
    clearLatchedInput(input);
    return;
  }
  sh.t += dt;
  zoomRoom(s);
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
  updatePlayer(player, world, input, dt);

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
  if (did.end && !sh.atEnd) sfxDoor();
  sh.atEnd = !!did.end;

  const room = sh.rooms[sh.room];
  const fx = Math.floor(player.x) % WORLD_W;
  const fy = Math.floor(player.y - 0.05);
  if (room.pits.some(p => p.x === fx && p.y === fy)) reset();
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
