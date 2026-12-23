/**
 * Into a shrine and out again. The outside game is saved, set aside whole, and
 * put back untouched. The only file that knows both sessions.
 *
 * The shrine's game has `noSave`, and `shrine`: { id, room, engine, outside, t,
 * rooms, update, leave }.
 */
import { W, H, TILE } from '../core/constants.js';
import { WORLD_W, applyWorldSize } from '../core/worldSize.js';
import { makePlayer, updatePlayer } from '../player/index.js';
import { makeInventory } from '../inventory/inventory.js';
import { makeEntityState } from '../entities/mobs.js';
import { saveSession } from '../systems/autosave.js';
import { updateCamera } from '../systems/camera.js';
import { applyKidsNav, clearKidsQueue, setMoveTarget, kidsQueueMarkers } from '../systems/nav.js';
import { pollInput } from '../input/input.js';
import { updateParticles } from '../particles/particles.js';
import { save } from '../save/save.js';
import { sfxJump } from '../audio/audio.js';
import { toast } from '../ui/toast.js';
import { getSession, swapSession, _finishSession, applyZoom, clearLatchedInput } from '../session/GameController.js';
import { SHRINES } from './shrines.js';
import { buildShrine } from './rooms.js';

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
  const { player, input, cam } = s;
  const { start } = s.shrine.rooms[s.shrine.room];
  Object.assign(player, { x: start.x + 0.5, y: start.y + 0.99, vx: 0, vy: 0, fallDist: 0, fallVy: 0, onGround: false });
  clearKidsQueue(input);
  input.camUserPanned = false;
  input.panFreelookT = 0;
  cam.x = player.x;
  cam.y = player.y - 1.5;
  keepInRoom(s);
}

/** @returns {{ ok: boolean, why?: string }} */
export function enterShrine(id, room = 0) {
  const outside = getSession();
  const shrine = SHRINES[id];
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
    s.shrine = { id, room, engine: null, outside, t: 0, rooms, update: updateShrine, leave: leaveShrine };
    Object.assign(s.ui, {
      shrine: true, showMinimap: false, showCoords: false, zoom: outside.ui.zoom, controlMode: outside.ui.controlMode,
      showTouch: outside.ui.showTouch,
    });
    s.cam.zoom = outside.ui.zoom || 1;
  } catch (e) {
    console.warn('[blockbound] shrine', e);
    applyWorldSize(outside.world.w);
    return { ok: false, why: 'The door will not open' };
  }
  putAway(outside);
  letGo(outside.input);
  swapSession(s);
  toStart(s);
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

/** Hold the view on the room, with space below it for the thumbs. */
function keepInRoom(s) {
  const { cam } = s;
  const room = s.shrine.rooms[s.shrine.room];
  const ts = TILE * (cam.zoom || 1);
  const clamp = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
  const halfW = W / 2 / ts;
  const halfH = H / 2 / ts;
  cam.x = clamp(cam.x, room.x0 - 1 + halfW, room.x0 + room.w + 1 - halfW);
  cam.y = clamp(cam.y, room.y0 - 3 + halfH, room.y0 + room.h + 5 - halfH);
}

export function updateShrine(s, dt) {
  const { world, player, input, ui, cam } = s;
  if (ui.toastT > 0) ui.toastT -= dt;
  if (input.pauseToggle) {
    input.pauseToggle = false;
    s.paused = !s.paused;
  }
  if (s.paused) {
    clearLatchedInput(input);
    return;
  }
  s.shrine.t += dt;
  applyZoom(s);
  const kids = save.controlMode !== 'classic';
  ui.controlMode = input.controlMode = kids ? 'kids' : 'classic';
  player.autoJump = save.autoJump !== false;
  if (!kids && (input.moveTarget || input.kidsQueue?.length)) clearKidsQueue(input);
  pollInput(input, ui.mode, cam);
  input.jumpByHand = input.jump;
  if (input.jumpPressed) sfxJump();

  // Windows, the bag, digging and building have no place here. A tap only walks.
  const tap = input.tapPlace;
  const jump = input.jump;
  clearLatchedInput(input);
  input.jump = jump;
  input.placeTx = input.placeTy = null;
  if (kids) {
    if (tap) setMoveTarget(input, tap.tx, tap.ty);
    applyKidsNav(player, world, input, dt);
  }
  input.mineTx = input.mineTy = null;
  updatePlayer(player, world, input, dt);

  const room = s.shrine.rooms[s.shrine.room];
  const fx = Math.floor(player.x) % WORLD_W;
  const fy = Math.floor(player.y - 0.05);
  if (room.pits.some(p => p.x === fx && p.y === fy)) toStart(s);

  updateParticles(s.particles, dt);
  updateCamera(s, dt);
  keepInRoom(s);
  ui.moveMarker = input.moveTarget;
  ui.kidsQueue = kidsQueueMarkers(input);
  ui.stickX = input.stickX;
  ui.stickY = input.stickY;
}
