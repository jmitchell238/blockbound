import { W, H, TILE } from '../core/constants.js';
import { HOTBAR_SIZE } from '../inventory/inventory.js';
import { hudLayout, hotbarSlotAt, STICK, attackPad, CHROME } from '../render/hudLayout.js';
import { keyMap, keysFor, actionFor, eventKey } from './keys.js';

/**
 * Controls:
 *  - TAP world  → place / attack / (Kids: walk there)
 *  - HOLD world → mine the block under your finger
 *  - Kids mode: drag to pan free camera
 *  - Thumbstick (lower left), JUMP and HIT (lower right) in both modes
 */

/** Hold this long to dig (short press still places / attacks). */
export const HOLD_MINE_MS = 160;
/** Kids mode: longer hold before dig so little fingers can tap-to-walk. */
export const HOLD_MINE_KIDS_MS = 340;
/** On a chair, bed or slope, where a slow tap must still count as a tap. */
export const HOLD_MINE_TURN_MS = 600;
/** Screen-space drag (stage px) before a press becomes free-camera pan in Kids mode. */
export const PAN_SLOP_PX = 10;
/** Where taps are all there is (a shrine), a press may slide this far and still be one. */
export const TAP_SLIDE_PX = 40;
/** How long free-look lasts after you stop dragging (seconds). */
export const PAN_FREELOOK_SEC = 3.5;

function holdMineThreshold(input) {
  if (input.holdSlow) return HOLD_MINE_TURN_MS;
  return input.controlMode === 'kids' ? HOLD_MINE_KIDS_MS : HOLD_MINE_MS;
}

export function makeInput() {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    jumpPressed: false,
    /** True while on-screen JUMP is held (keyboard Space is polled separately). */
    _touchJump: false,
    stickX: 0,
    stickY: 0,
    mineTx: null,
    mineTy: null,
    placeTx: null,
    placeTy: null,
    /** One-shot place from a short tap */
    tapPlace: null, // { tx, ty }
    pointerDown: false,
    pointerX: 0,
    pointerY: 0,
    pressStart: 0,
    holdMining: false,
    craftToggle: false,
    modeToggle: false, // unused for mine/place; kept for compat
    usePressed: false,
    helpPressed: false,
    pauseToggle: false,
    bagToggle: false,
    attackPressed: false,
    /** Hold Shift (or full stick) to sprint when hunger allows */
    sprint: false,
    /** Creative mode: open block picker */
    creativeToggle: false,
    eatPressed: false,
    /** Drop one from the selected slot, or the whole stack. */
    dropOne: false,
    dropStack: false,
    sortPressed: false,
    turnPressed: false,
    /** Where the mouse is over the picture, in stage units; null elsewhere. */
    mouse: null,
    minimapToggle: false,
    mapToggle: false,
    hudToggle: false,
    /** Mirror of ui.hideHud: hidden hotbar slots must not take clicks. */
    _hudHidden: false,
    /** action id -> key (Options > Controls) */
    bindings: keyMap(),
    /** Creative: toggle fly mode */
    flyToggle: false,
    /** Touch: hold fly up / down pads */
    _touchFlyUp: false,
    _touchFlyDown: false,
    zoomDelta: 0,
    /** Absolute zoom from pinch (applied once per frame, then cleared) */
    zoomAbsolute: null,
    /** True while two-finger pinch is active (suppress mine/place/pan) */
    pinching: false,
    hotbarTap: -1,
    /** A finger or mouse just came down on a hotbar slot (not a key or a slide). */
    hotbarPress: false,
    /** Hotbar slots to step, from the wheel. */
    wheelSteps: 0,
    /** Raw wheel travel in pixels; open menus scroll with it. */
    wheelY: 0,
    _wheelAcc: 0,
    /** Tile under a middle click: { tx, ty } */
    pickTile: null,
    keys: Object.create(null),
    /** 'classic' | 'kids' — set each frame from session */
    controlMode: 'classic',
    /** Kids: walk-to point in world tiles { x, y } */
    moveTarget: null,
    /** Kids free-cam: user has panned (camera won't hard-follow until they walk again) */
    camUserPanned: false,
    /** Seconds of free-look left after a drag (edge-pull disabled) */
    panFreelookT: 0,
    _panning: false,
    _panStartX: 0,
    _panStartY: 0,
    _panLastX: 0,
    _panLastY: 0,
    /**
     * Last pointing device seen ('touch' | 'pen' | 'mouse'). A keyboard press
     * counts as 'mouse'. Drives whether the on-screen pads are drawn AND hit-
     * tested — a touchscreen laptop shouldn't show a JUMP button to someone
     * using the keyboard. null = nothing used yet, fall back to capability.
     */
    lastPointerType: null,
    /** Mirror of ui.showTouch, so hidden pads don't swallow mouse clicks. */
    _touchUI: true,
    _navStuckT: 0,
    _navLastX: null,
    _navLastY: null,
  };
}

/** Zoom limits shared by wheel + pinch (iPad needs a wider range). */
export const ZOOM_MIN = 0.55;
export const ZOOM_MAX = 2.0;

/** Wheel travel that counts as one hotbar step. */
const WHEEL_STEP = 50;

/**
 * Ctrl + wheel (also a trackpad pinch) zooms. Otherwise a mouse notch is one
 * hotbar step, and small trackpad deltas add up to one.
 */
export function handleWheel(input, e) {
  const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
  if (!dy) return;
  if (e.ctrlKey || e.metaKey) {
    input.zoomDelta -= Math.max(-1, Math.min(1, dy / 30));
    return;
  }
  input.wheelY += dy;
  if (Math.sign(dy) !== Math.sign(input._wheelAcc)) input._wheelAcc = 0;
  input._wheelAcc += dy;
  if (Math.abs(input._wheelAcc) >= WHEEL_STEP) {
    input.wheelSteps += Math.sign(input._wheelAcc);
    // A whole notch leaves nothing over, so two notches are never three steps.
    input._wheelAcc = Math.abs(dy) >= WHEEL_STEP ? 0 : input._wheelAcc % WHEEL_STEP;
  }
}

/** Is any key for this action down? */
export function held(input, action) {
  return keysFor(input.bindings, action).some(k => !!input.keys[k]);
}

/** Keys that fire once on press, and the flag each sets. */
const PRESS = {
  craft: 'craftToggle', use: 'usePressed', pause: 'pauseToggle', backpack: 'bagToggle',
  creative: 'creativeToggle', fly: 'flyToggle', jump: 'jumpPressed', eat: 'eatPressed',
  sort: 'sortPressed', turn: 'turnPressed', map: 'mapToggle', minimap: 'minimapToggle', hud: 'hudToggle', help: 'helpPressed',
};

function typing(el) {
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || ''));
}

/** One key press or release. `playing` is false in menus and text panels. */
export function handleKey(input, e, down, playing = true) {
  const k = eventKey(e);
  if (!down) {
    input.keys[k] = false;
    return;
  }
  if (!playing || typing(e.target)) return;
  const action = actionFor(input.bindings, k);
  // Ctrl / Cmd / Alt belong to the browser, except Ctrl with the drop key.
  if (e.ctrlKey || e.metaKey || e.altKey) {
    if (action === 'drop' && e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      input.lastPointerType = 'mouse';
      input.dropStack = true;
    }
    return;
  }
  // Typing means a real keyboard is present — hide the touch pads.
  input.lastPointerType = 'mouse';
  input.keys[k] = true;
  if (!action) return;
  e.preventDefault();
  if (action === 'zoomIn') input.zoomDelta += 1;
  else if (action === 'zoomOut') input.zoomDelta -= 1;
  else if (action === 'attack') input.attackPressed = true;
  else if (action === 'drop') input.dropOne = true;
  // Holding a key down must not flick a window open and shut.
  else if (e.repeat) return;
  else if (PRESS[action]) input[PRESS[action]] = true;
  else if (action.startsWith('slot')) input.hotbarTap = Number(action.slice(4)) - 1;
}

export function bindInput(input, canvas, getCam, { playing = () => true } = {}) {
  window.addEventListener('keydown', e => handleKey(input, e, true, playing()));
  window.addEventListener('keyup', e => handleKey(input, e, false));
  // Fingers and mice on the screen buttons count too, for the key letters.
  window.addEventListener('pointerdown', e => { input.lastPointerType = e.pointerType || 'mouse'; }, true);
  canvas.addEventListener('wheel', e => {
    handleWheel(input, e);
    e.preventDefault();
  }, { passive: false });

  // Block browser page-zoom gestures on the game surface (we handle pinch ourselves)
  canvas.addEventListener('gesturestart', e => e.preventDefault());
  canvas.addEventListener('gesturechange', e => e.preventDefault());

  const pointers = new Map();
  let pinchStartDist = 0;
  let pinchStartZoom = 1;

  function stagePos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
      id: e.pointerId,
    };
  }

  // Fingers on the stick, JUMP, HIT, DOWN or hotbar. Kept apart from `pointers` so a
  // thumb on the stick plus a thumb on JUMP is not mistaken for a pinch.
  const pads = new Set();
  // On window, ahead of the open-panel handlers that swallow the canvas events:
  // a thumb lifted over an open bag must still let go of the stick.
  const releasePad = (e) => {
    if (pads.delete(e.pointerId)) handlePointer(input, stagePos(e), 'up', getCam);
  };
  window.addEventListener('pointerup', releasePad, true);
  window.addEventListener('pointercancel', releasePad, true);

  function twoFingerDist() {
    if (pointers.size < 2) return 0;
    const pts = [];
    pointers.forEach(p => pts.push(p));
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  function beginPinch() {
    input.pinching = true;
    pinchStartDist = twoFingerDist();
    const cam = getCam && getCam();
    pinchStartZoom = (cam && cam.zoom) || 1;
    // Cancel any single-finger world press / dig so pinch isn't a false dig
    input.pointerDown = false;
    input.holdMining = false;
    input._panning = false;
    input.mineTx = null;
    input.mineTy = null;
    input.placeTx = null;
    input.placeTy = null;
    input.tapPlace = null;
    input.pressStart = 0;
    input._worldId = null;
  }

  function endPinchIfNeeded() {
    if (pointers.size < 2) {
      input.pinching = false;
      pinchStartDist = 0;
    }
  }

  function applyPinchZoom() {
    if (pointers.size < 2 || pinchStartDist < 12) return;
    const d = twoFingerDist();
    if (d < 12) return;
    const scale = d / pinchStartDist;
    // Continuous absolute zoom from the pinch start (not frame deltas)
    const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, pinchStartZoom * scale));
    input.zoomAbsolute = z;
    const cam = getCam && getCam();
    if (cam) cam.zoom = z;
  }

  canvas.addEventListener('pointerleave', () => { input.mouse = null; });
  canvas.addEventListener('pointerdown', e => {
    input.mouse = e.pointerType === 'mouse' ? stagePos(e) : null;
    // Do NOT setPointerCapture — on iPad it steals taps from HTML chrome buttons
    input.lastPointerType = e.pointerType || 'mouse';
    const p = stagePos(e);
    if (e.button === 1) {
      // Middle click picks the block under the cursor; it never digs or places.
      e.preventDefault();
      const cam = getCam && getCam();
      if (cam) input.pickTile = tileAt(p, cam);
      return;
    }
    if (padAt(input, p)) {
      pads.add(e.pointerId);
      handlePointer(input, p, 'down', getCam);
      return;
    }
    pointers.set(e.pointerId, p);
    if (pointers.size >= 2) {
      beginPinch();
      e.preventDefault();
      return;
    }
    handlePointer(input, p, 'down', getCam);
  });
  canvas.addEventListener('pointermove', e => {
    const p = stagePos(e);
    if (e.pointerType === 'mouse') input.mouse = p;
    if (pads.has(e.pointerId)) {
      handlePointer(input, p, 'move', getCam);
      return;
    }
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, p);
    if (pointers.size >= 2) {
      if (!input.pinching) beginPinch();
      applyPinchZoom();
      e.preventDefault();
      return;
    }
    if (input.pinching) return; // leftover move after pinch ended this frame
    handlePointer(input, p, 'move', getCam);
  });
  /** A world press that ends without being a tap. */
  function dropPress() {
    input.pointerDown = false;
    input.holdMining = false;
    input._panning = false;
    input.mineTx = null;
    input.mineTy = null;
    input.placeTx = null;
    input.placeTy = null;
    input.pressStart = 0;
    input._worldId = null;
  }
  // World fingers too are let go on window: an open window swallows the canvas
  // event, and a mouse let go off the picture never reaches it. Either left the
  // press held: digging on, or the next finger taken for half a pinch.
  window.addEventListener('pointerup', e => {
    if (!pointers.has(e.pointerId)) return;
    const p = stagePos(e);
    const wasPinch = input.pinching || pointers.size >= 2;
    pointers.delete(e.pointerId);
    endPinchIfNeeded();
    if (wasPinch) {
      // Don't fire tap-place when ending a pinch
      e.preventDefault();
      return;
    }
    if (e.target === canvas) handlePointer(input, p, 'up', getCam);
    else dropPress();
  }, true);
  window.addEventListener('pointercancel', e => {
    if (!pointers.delete(e.pointerId)) return;
    endPinchIfNeeded();
    dropPress();
  }, true);

  // While the window is away, nothing says a key or a finger was let go.
  function letGoOfEverything() {
    input.keys = Object.create(null);
    for (const id of pads) handlePointer(input, { x: 0, y: 0, id }, 'up', getCam);
    pads.clear();
    if (pointers.size) dropPress();
    pointers.clear();
    endPinchIfNeeded();
  }
  window.addEventListener('blur', letGoOfEverything);
  const doc = globalThis.document;
  doc?.addEventListener?.('visibilitychange', () => { if (doc.hidden) letGoOfEverything(); });

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  // Stops the middle button starting autoscroll.
  canvas.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });
}

/** Which on-screen control is under `p`: 'hotbar', 'attack', 'jump', 'down', 'stick' or null. */
export function padAt(input, p) {
  // Pads that aren't drawn must not be hit-testable, or a mouse click on the
  // lower-right world would silently jump instead of digging.
  const padsOn = !input._hudHidden && input._touchUI !== false && input.lastPointerType !== 'mouse';
  // Kids tap the world to walk and dig, so there the stick claims only its own
  // circle; Classic keeps the whole corner.
  const inStick = padsOn && (input.controlMode === 'kids' || input._tapsOnly
    ? Math.hypot(p.x - STICK.x, p.y - (H - STICK.up)) < STICK.r + 14
    : p.x < 145 + CHROME.left && p.y > H - 245 - CHROME.bottom);
  // The pads stand in from the safe area, and so do their zones.
  const w = W - CHROME.right;
  const h = H - CHROME.bottom;
  // Slightly larger hit zone matching the bright JUMP pad
  const inJump = padsOn && p.x > w - 130 && p.y > h - 235 && p.y < h - 85;
  // Creative fly: DOWN pad to the LEFT of JUMP (keeps clear of hotbar)
  const inFlyDown = !!input._flyPads && padsOn
    && p.x > w - 220 && p.x < w - 130
    && p.y > h - 220 && p.y < h - 100;
  const hit = attackPad(input._flyPads);
  const inAttack = padsOn && !input._noBar && Math.hypot(p.x - (W - hit.right), p.y - (H - hit.up)) < hit.r + 4;
  const inHotbar = !input._hudHidden && !input._noBar && p.y > h - 70;
  // Stick + jump only — HTML chrome buttons are separate DOM and don't need a canvas dead-zone.
  // (A wide dead-zone here blocked mining/placing on the lower world.)
  return inHotbar ? 'hotbar' : inAttack ? 'attack' : inJump ? 'jump' : inFlyDown ? 'down' : inStick ? 'stick' : null;
}

export function handlePointer(input, p, phase, getCam) {
  const kids = input.controlMode === 'kids';
  const pad = phase === 'down' ? padAt(input, p) : null;

  if (phase === 'down') {
    if (pad === 'hotbar') {
      // Same geometry the renderer draws — these numbers used to be a second,
      // drifted copy (slot 40 / gap 4 vs the drawn 42 / 5), which selected the
      // wrong slot near the edges. Still swallow the tap either way: falling
      // through would place a block behind the tray.
      const i = hotbarSlotAt(W, H, HOTBAR_SIZE, p.x, p.y);
      if (i >= 0) {
        input.hotbarTap = i;
        input.hotbarPress = true;
      }
      // Held: sliding along the tray picks as it goes.
      input._hotbarId = p.id;
      input._hotbarAt = i;
      return;
    }
    if (pad === 'attack') {
      // Held: swings again each time the cooldown allows.
      input._attackId = p.id;
      input._touchAttack = true;
      input.attackPressed = true; // so a tap shorter than a frame still swings
      return;
    }
    if (pad === 'jump') {
      input._jumpId = p.id;
      input._touchJump = true;
      input.jump = true;
      input.jumpPressed = true;
      input._touchFlyUp = true;
      return;
    }
    if (pad === 'down') {
      input._flyDownId = p.id;
      input._touchFlyDown = true;
      input.down = true;
      return;
    }
    if (pad === 'stick') {
      input._stickId = p.id;
      // Taking the stick ends a look-around, so the camera follows him again.
      input.camUserPanned = false;
      input.panFreelookT = 0;
      updateStick(input, p);
      return;
    }

    // World press — may become hold-mine, free-cam pan (kids), or tap-place/go
    input.pointerDown = true;
    input.holdMining = false;
    input._panning = false;
    input.pressStart = performance.now();
    input.pointerX = p.x;
    input.pointerY = p.y;
    input._panStartX = p.x;
    input._panStartY = p.y;
    input._panLastX = p.x;
    input._panLastY = p.y;
    input._worldId = p.id;
    input._slid = 0;
    if (input._tapsOnly) input._pressAt = pointAt(p, getCam());
    mapPointerToTile(input, p, getCam());
    // Don't mine yet until hold threshold
    input.mineTx = null;
    input.mineTy = null;
  }

  if (phase === 'move') {
    if (input._hotbarId === p.id) {
      // Only the sideways position counts, so a finger that drifts up or down keeps picking.
      const L = hudLayout(W, H, HOTBAR_SIZE);
      const i = hotbarSlotAt(W, H, HOTBAR_SIZE, p.x, L.hy + 1);
      if (i >= 0 && i !== input._hotbarAt) {
        input.hotbarTap = i;
        input._hotbarAt = i;
        input.hotbarPress = false;
      }
    }
    if (input._stickId === p.id) updateStick(input, p);
    if (input._worldId === p.id && input.pointerDown && input._tapsOnly) {
      input._slid = Math.max(input._slid, Math.hypot(p.x - input._panStartX, p.y - input._panStartY));
    } else if (input._worldId === p.id && input.pointerDown) {
      input.pointerX = p.x;
      input.pointerY = p.y;

      // Kids free camera: drag to pan the world (Blockheads-style)
      // Drag always wins over hold-to-mine so looking around is easy for little fingers.
      if (kids && !input.pinching) {
        const drag = Math.hypot(p.x - input._panStartX, p.y - input._panStartY);
        if (input._panning || drag > PAN_SLOP_PX) {
          if (!input._panning) {
            input._panning = true;
            input._panLastX = p.x;
            input._panLastY = p.y;
            // Cancel dig if it already started
            input.holdMining = false;
            input._kidsMining = false;
          }
          const cam = getCam();
          if (cam) {
            const ts = Math.max(8, TILE * ((cam.zoom) || 1));
            const ddx = (p.x - input._panLastX) / ts;
            const ddy = (p.y - input._panLastY) / ts;
            // Finger moves the world with it (drag map like Google Maps)
            if (Number.isFinite(ddx) && Number.isFinite(ddy)) {
              cam.x -= ddx;
              cam.y -= ddy;
            }
          }
          input._panLastX = p.x;
          input._panLastY = p.y;
          input.camUserPanned = true;
          input.panFreelookT = PAN_FREELOOK_SEC;
          // Cancel any mine / place intent while panning
          input.mineTx = null;
          input.mineTy = null;
          input.placeTx = null;
          input.placeTy = null;
          input.tapPlace = null;
          return;
        }
      }

      mapPointerToTile(input, p, getCam());
      // If already hold-mining, keep mine target updated
      if (input.holdMining) {
        input.mineTx = input.placeTx;
        input.mineTy = input.placeTy;
      }
    }
  }

  if (phase === 'up') {
    if (input._hotbarId === p.id) input._hotbarId = null;
    if (input._stickId === p.id) {
      input.stickX = 0;
      input.stickY = 0;
      input._stickId = null;
    }
    if (input._worldId === p.id) {
      const held = performance.now() - (input.pressStart || 0);
      const tx = input.placeTx;
      const ty = input.placeTy;
      const wasPan = input._panning;

      const holdLim = holdMineThreshold(input);
      if (input._tapsOnly) {
        // However long it was held, the spot first touched is the one meant.
        const at = input._pressAt;
        if (input._slid <= TAP_SLIDE_PX && at) input.tapPlace = { tx: Math.floor(at.x), ty: Math.floor(at.y), ...at };
        input._pressAt = null;
      } else if (!wasPan && !input.holdMining && held < holdLim && tx != null && ty != null) {
        // Short tap → place / interact / (kids) walk-to
        input.tapPlace = { tx, ty };
      }

      if (wasPan) {
        // Keep free-look for a few seconds after releasing the drag
        input.panFreelookT = PAN_FREELOOK_SEC;
        input.camUserPanned = true;
      }

      input.pointerDown = false;
      input.holdMining = false;
      input._panning = false;
      input.mineTx = null;
      input.mineTy = null;
      input.placeTx = null;
      input.placeTy = null;
      input.pressStart = 0;
      input._worldId = null;
    }
    if (input._touchAttack && input._attackId === p.id) input._touchAttack = false;
    // End touch jump (and clear sticky jump if this release is the jump pad)
    if (input._touchJump && input._jumpId === p.id) {
      input._touchJump = false;
      input._touchFlyUp = false;
      // Only clear jump if Space isn't still held — pollInput will re-apply keys
      if (!held(input, 'jump')) input.jump = false;
    }
    if (input._touchFlyDown && input._flyDownId === p.id) {
      input._touchFlyDown = false;
      if (!held(input, 'down')) input.down = false;
    }
  }
}

export function updateStick(input, p) {
  const dx = (p.x - STICK.x) / 48;
  const dy = (p.y - (H - STICK.up)) / 48;
  const len = Math.hypot(dx, dy) || 1;
  const m = Math.min(1, len);
  input.stickX = (dx / len) * m;
  input.stickY = (dy / len) * m;
}

/** The place in the world under a point of the screen, in tiles. */
export function pointAt(p, cam) {
  const ts = TILE * ((cam && cam.zoom) || 1);
  return { x: cam.x + (p.x - W / 2) / ts, y: cam.y + (p.y - H / 2) / ts };
}

export function tileAt(p, cam) {
  const { x, y } = pointAt(p, cam);
  return { tx: Math.floor(x), ty: Math.floor(y) };
}

export function mapPointerToTile(input, p, cam) {
  const { tx, ty } = tileAt(p, cam);
  // placeTx always tracks finger tile; mineTx only while hold-mining
  input.placeTx = tx;
  input.placeTy = ty;
  if (input.holdMining) {
    input.mineTx = tx;
    input.mineTy = ty;
  }
}

/**
 * Call each frame: promote long press to mining.
 */
export function updateHoldMine(input) {
  if (!input.pointerDown || input.holdMining || input._panning || input.pinching || input._tapsOnly) return;
  if (!input.pressStart) return;
  if (performance.now() - input.pressStart >= holdMineThreshold(input)) {
    input.holdMining = true;
    input.mineTx = input.placeTx;
    input.mineTy = input.placeTy;
  }
}

export function pollInput(input, mode, cam) {
  input.left = held(input, 'left');
  input.right = held(input, 'right');
  input.up = held(input, 'up');
  input.down = !!(held(input, 'down') || input._touchFlyDown);
  // Jump key held OR on-screen JUMP held — never latch from previous frame
  // (old bug: jump = space || jump → infinite bunny-hop after one press)
  input.jump = !!(held(input, 'jump') || input._touchJump || input._touchFlyUp);
  input.sprint = held(input, 'sprint');
  // Steering by hand ends a look around, by keys and pads as by the stick.
  const steering = input.left || input.right || input.up || input.down || input.jump
    || Math.hypot(input.stickX || 0, input.stickY || 0) > 0.25;
  if (steering && !input._panning) {
    input.camUserPanned = false;
    input.panFreelookT = 0;
  }
  updateHoldMine(input);
}
