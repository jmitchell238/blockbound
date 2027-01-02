import { W, H, TILE, WORLD_H, SURFACE_Y } from '../core/constants.js';
import { WORLD_W, ROW_DROP } from '../core/worldSize.js';
import { wrapDeltaX } from '../world/index.js';
import { HOTBAR_SLOT, BAR_H, BAR_LIFT } from '../render/hudLayout.js';

/** The part of the screen the bars and the hotbar cover, with a margin. */
const HUD_PX = BAR_H + BAR_LIFT + HOTBAR_SLOT + TILE;

/**
 * Keep the view on the world: the top of the sky down to the top of the
 * bedrock in the middle of the screen. Past that there is only sky or rock, and
 * anyone who can get there can still be seen in the middle.
 */
export function clampCamY(y) {
  return Math.max(0, Math.min(WORLD_H - 2, y));
}

/** Where the middle of him is, which a settled view puts in the middle. */
const bodyY = (p) => p.y - 0.8;

/**
 * How he is moving up or down, measured from where he has been so that the
 * hook, ladders and water count as much as flying. `carry` means he is really
 * travelling, and the view must keep pace; a jump, a step or a bounce never
 * is. Kept on the camera: a new world makes a new one, a teleport clears it,
 * and it is never saved.
 */
function travel(s, dt, halfH) {
  const { player: p, cam } = s;
  let v = cam.trip;
  if (!v || v.player !== p || Math.abs(p.y - v.y) > 4 || Math.abs(wrapDeltaX(v.x, p.x)) > 4) {
    v = cam.trip = { player: p, x: p.x, y: p.y, from: p.y, still: 0, dir: 0, carry: false, follow: false, landing: false, medium: false, aim: bodyY(p) };
  }
  const dx = wrapDeltaX(v.x, p.x);
  const dy = p.y - v.y;
  const moving = dt > 0 && Math.abs(dy) > 0.5 * dt;
  // These go up and down on purpose.
  const medium = !!(p.flying || p.climbing || p.swimming || p.grapple);
  v.still = moving ? 0 : v.still + dt;
  // Letting go of a ladder or stopping flight starts a new count too.
  if (p.onGround || (medium && v.still > 0.25) || (v.medium && !medium)) v.from = p.y;
  // The bottom of a bounce, or a second jump in the air, starts a new count.
  else if (!medium && dy < 0 && v.dir > 0) v.from = v.y;
  if (moving) v.dir = Math.sign(dy);
  // How far counts as travel: always more than a jump, less when zoomed right
  // in, so he does not leave the screen first.
  const long = (most) => Math.max(2.7, Math.min(most, halfH * 0.75));
  if (medium) {
    // Nudges while flying off to one side add up, so those count as travel too.
    const far = Math.abs(p.y - v.from) > (p.flying ? 1.5 : long(3))
      || (!!p.flying && Math.abs(bodyY(p) - cam.y) > halfH * 0.45);
    v.carry = moving && (v.carry || far);
  } else {
    // Only a long way below where he last stood: a jump comes back to it.
    v.carry = !p.onGround && dy > 0 && p.y - v.from > long(4);
  }
  v.medium = medium;
  v.x = p.x;
  v.y = p.y;
  return { v, dx, dy, medium };
}

/** Pull the view after him if he is more than `most` tiles from its middle. */
function keepNear(cam, player, most, dt) {
  const off = bodyY(player) - cam.y;
  if (Math.abs(off) > most) cam.y += (off - Math.sign(off) * most) * Math.min(1, dt * 10);
}

/**
 * Soft lag-follow camera (Blockheads-style).
 * Kids mode: free pan — drag the screen to look around; camera only
 * reels in when the player walks off the edge (or after free-look ends).
 */
export function updateCamera(s, dt) {
  const { player, cam, ui } = s;
  if (!player || !cam) return;
  cam.zoom = (ui && ui.zoom) || cam.zoom || 1;

  // Recover from bad state (NaN cam → blank world)
  if (!Number.isFinite(cam.x) || !Number.isFinite(cam.y)
      || !Number.isFinite(player.x) || !Number.isFinite(player.y)) {
    if (Number.isFinite(player.x)) cam.x = player.x;
    if (Number.isFinite(player.y)) cam.y = player.y - 1.2;
    if (!Number.isFinite(cam.x)) cam.x = 0;
    if (!Number.isFinite(cam.y)) cam.y = SURFACE_Y + 4;
  }

  const ts = TILE * cam.zoom;
  const trip = travel(s, dt, (H / 2) / ts);

  if (ui && ui.controlMode === 'kids') {
    updateKidsCamera(s, dt, trip);
    return;
  }

  // Classic: sit player a bit higher than center; mild velocity look-ahead
  const vx = player.vx || 0;
  const vy = player.vy || 0;
  const targetX = player.x + vx * 0.15;
  // While the view is keeping pace there is no looking ahead up or down, or it
  // would run past him and come back when he stops.
  const ahead = player.flying || trip.v.carry ? 0 : Math.max(-1.2, Math.min(1.8, vy * 0.1));
  const targetY = player.y - 1.55 + ahead;
  // Flying or falling a long way: move as he does, then settle as always.
  if (trip.v.carry) cam.y += trip.dy;
  let dCam = targetX - cam.x;
  if (dCam > WORLD_W / 2) cam.x += WORLD_W;
  if (dCam < -WORLD_W / 2) cam.x -= WORLD_W;
  const follow = Math.min(1, dt * 2.4);
  cam.x += (targetX - cam.x) * follow;
  cam.y += (targetY - cam.y) * follow;
  if (trip.v.carry) keepNear(cam, player, (H / 2) / ts * 0.45, dt);
  // Very fast flying would leave him behind; walking never gets this far back.
  const most = (W / 2) / ts * 0.65;
  const off = wrapDeltaX(cam.x, player.x);
  if (Math.abs(off) > most) cam.x += off - Math.sign(off) * most;
  cam.y = clampCamY(cam.y);
}

/**
 * Free camera for Kids mode.
 * - Drag pans the map (applied live in input.js)
 * - While dragging / free-look timer: no auto-follow, no edge pull
 * - After free-look ends: soft edge-follow keeps the child on-screen
 * - Auto-walk gently tracks only if they haven't panned
 * - Travelling up or down brings him to the middle, and finishes after he stops
 */
function updateKidsCamera(s, dt, { v, dy: moved, medium }) {
  const { player, cam, ui, input } = s;
  const zoom = cam.zoom || 1;
  const ts = TILE * zoom;
  const halfW = (W / 2) / ts;
  const halfH = (H / 2) / ts;

  // Tick free-look timer (set by drag pan)
  if (input) {
    if (input._panning) {
      // Keep free-look alive the whole time a finger is dragging
      input.panFreelookT = Math.max(input.panFreelookT || 0, 0.5);
    } else if (input.panFreelookT > 0) {
      input.panFreelookT = Math.max(0, input.panFreelookT - dt);
    }
  }

  const freelook = !!(input && (input._panning || (input.panFreelookT || 0) > 0));

  // Keep cam.x in a sane wrap band near the player (coordinate hygiene only)
  let dx = wrapDeltaX(cam.x, player.x);
  if (Math.abs((player.x - cam.x) - dx) > 1) {
    cam.x = player.x - dx;
    dx = wrapDeltaX(cam.x, player.x);
  }

  // Free-look: leave the camera where they dragged it
  if (freelook) {
    v.follow = false;
    cam.y = clampCamY(cam.y);
    if (ui) ui.cam = cam;
    return;
  }

  // Soft safe rectangle — only pull when near leaving the view
  const edgeX = halfW * 0.72; // more room before auto-reel
  // Asymmetric vertical dead zone: allow upward drift (doesn't interfere with
  // jumping), but keep the player well clear of the bottom HUD. Downward edge
  // accounts for the hotbar + bars + margin so the player's sprite is fully
  // visible above the UI.
  const edgeY_up = halfH * 0.72;
  const edgeY_down = HUD_PX / ts; // convert to game tiles
  // Flying, a long fall, a ladder or a swim. It counts as moving again after a
  // look around. `aim` follows him only while he travels and where he lands, so
  // a jump or a hill while the view is still settling does not move it.
  if (v.carry) {
    v.follow = v.landing = true;
    if (input) input.camUserPanned = false;
  }
  if (input && input.camUserPanned) v.follow = false;
  if (v.carry || medium || (v.landing && player.onGround)) {
    v.aim = bodyY(player);
    if (player.onGround) v.landing = false;
  }
  if (v.follow) {
    if (v.carry) cam.y += moved;
    cam.y += (v.aim - cam.y) * Math.min(1, dt * 3);
    if (v.carry) keepNear(cam, player, halfH * 0.45, dt);
    else if (Math.abs(v.aim - cam.y) < 0.02) {
      cam.y = v.aim;
      v.follow = false;
    }
  }

  // Walking up or down a mountain: come to him, so that the next ledge above
  // and the drop below are both on screen. A jump on the spot moves nothing.
  const onHigh = !!ROW_DROP && player.y < SURFACE_Y - 12;
  if (onHigh && player.onGround && Math.abs(player.vx || 0) > 0.6 && !(input && input.camUserPanned)) {
    keepNear(cam, player, halfH * 0.25, dt);
  }

  let pullX = 0;
  let pullY = 0;
  if (dx > edgeX) pullX = dx - edgeX;
  else if (dx < -edgeX) pullX = dx + edgeX;

  const dy = (player.y - 0.8) - cam.y;
  if (dy > edgeY_down) pullY = dy - edgeY_down;
  else if (dy < -edgeY_up) pullY = dy + edgeY_up;

  // Soft edge pull (slow so it doesn't feel locked)
  const edgePull = Math.min(1, dt * 2.2);
  cam.x += pullX * edgePull;
  cam.y += pullY * edgePull;

  // While walking (and they haven't dragged), tighten the horizontal box so a
  // long walk can't leave the character hugging the screen edge. Still a box
  // pull, never a re-center: kids jump and place a block under themselves, and
  // a centering camera yanks the view out from under that. Vertical stays on
  // the wide edge pull and on real travel above, so jumping alone never moves
  // the camera.
  //
  // Two things were wrong here. It only engaged while a tap-to-walk target was
  // set, so nothing else moved the camera; and a pure proportional pull settles
  // at a *constant* error rather than catching up — at walking speed the
  // character parked ~6 tiles off-centre on an 11.4-tile half-screen and stayed
  // there. Matching the walker's speed first removes that standing error, so
  // the box edge is where they actually end up.
  const walking = Math.abs(player.vx || 0) > 0.6;
  if (walking && !(input && input.camUserPanned)) {
    const walkEdge = halfW * 0.28;
    const wd = wrapDeltaX(cam.x, player.x);
    let walkPull = 0;
    if (wd > walkEdge) walkPull = wd - walkEdge;
    else if (wd < -walkEdge) walkPull = wd + walkEdge;
    if (walkPull !== 0) {
      cam.x += (player.vx || 0) * dt;              // keep pace — no drift
      cam.x += walkPull * Math.min(1, dt * 3.0);   // then close the gap
    }
  }

  // If player issues a new walk target, allow soft follow again
  // (camUserPanned cleared when setMoveTarget runs)

  cam.y = clampCamY(cam.y);
  if (ui) ui.cam = cam;
}
