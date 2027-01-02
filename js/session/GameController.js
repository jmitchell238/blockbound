import { isArmour } from '../content/tools.js';
import { putOn, takeOff, wrongPiece, cutDamage, wearArmour } from '../interact/wear.js';
import { cleanLook } from '../interact/look.js';
import { forestHeart, lightForestHeart, stoneFound, findStone } from '../interact/keepsakes.js';
import { stoneHooks, stoneSpot, canSeeStone, stoneWords } from '../interact/forestStone.js';
import { chosenLook } from '../save/characters.js';
import { bodySolid, blocksWay, isPlacedLog, forgetPlacedLog } from '../world/trees.js';
import { isShaped, feetInside } from '../world/shapes.js';
import { CROPS, isSeed } from '../content/crops.js';
import {
  advanceClock, plantSpot, plant, isRipe, harvest, uproot, tendCrops, hurryCrops, seedDrops, wasTall,
} from '../interact/farming.js';
import {
  DAY_LEN, SURFACE_Y, WORLD_H, W, H, SKY_LIMIT, TILE, REACH,
} from '../core/constants.js';
import { WORLD_W, WORLD_HEIGHTS, applyWorldSize, worldSizePreset } from '../core/worldSize.js';
import { getDifficulty, applyStarterKit, creativeGiveCount } from '../core/difficulty.js';
import { isBed, isBedFoot, headOf, BLOCK, BLOCK_META, isCrop, isBench, isLampPost, isLeaves, isLog, isSapling, isGate, isPlatform, isTrapDoor, oakOf, inWood, woodOf, isForestStone } from '../content/blocks.js';
import { recipeKin } from '../content/recipes.js';
import { TOOLS, isTool, isFood, isWeapon } from '../content/tools.js';
import { useCrystal, cleanMaxHp } from '../interact/hearts.js';
import { canPot, potItem, setPot, dropVines, bedSpot, NO_BED_ROOM } from '../interact/decor.js';
import { isBlockItem, tileKey, itemName, ingredientName } from '../content/items.js';
import { WALL_TYPES, wallKind, isWallItem } from '../content/walls.js';
import { planWallTap, applyWall, wallInReach } from '../interact/walls.js';
import {
  generateWorldAsync, deserializeWorld, getTile, getWall, setTile, flushLight, scheduleGravityNear, bedPair,
  wrapDeltaX, wrapX, isSolid, isClimbable, isFixed,
} from '../world/index.js';
import {
  makePlayer, updatePlayer, playerAABB, tryPlace, findSpawn, isAttachableBlock,
} from '../player/index.js';
import {
  makeInventory, addItem, selectedSlot, selectHotbar,
  syncEquippedTool, deserializeInv,
  moveOrSwap, stowToBag, transferSlot, HOTBAR_SIZE, getMeleeWeapon,
  countItem, consumePlaced, wearSelectedTool, pickToHotbar, takeSelected,
} from '../inventory/inventory.js';
import {
  makeWorldMeta, getChest, removeChest, nearInteract, isDoorOpen, toggleDoor,
  getSignText, setSignText, clearSignText,
  tryEat, tryEatBest, trySleep, duskReminder, tryBucket, tryMountBoat, tryDismountBoat, stowBoat,
  unlockMilestone, stationHint,
  setTorchFacing, clearTorchFacing, setLanternMode, clearLanternMode,
} from '../interact/index.js';
import { outdoors, launchFirework, updateFireworks } from '../render/fireworks.js';
import { craftView, craftBatches, materialBatches, maxBatches, missingFor, canFit, nearbyChests, benchUpgrade, upgradeBench, anyWoodRecipe } from '../interact/crafting.js';
import { makeQueue, addJob, cancelJob, endQueue, stepQueue, ITEM_SECS } from '../interact/craftQueue.js';
import { seedKnown, learnFromInventory, unlockMessage, progress } from '../interact/unlocks.js';
import { newGuide, startGuide, guideTick, currentStep, stepRecipe, guideHow, cap, DONE_SECS } from '../interact/guide.js';
import { watchAwards, grantOwned } from '../interact/milestones.js';
import { guideLayout } from '../render/guideLayout.js';
import { SLOP, CARRY_HOLD_MS, swipeDown, swipeMove, swipeUp, swipeStep, swipeTick, stopSwipe } from '../ui/swipe.js';
import { FAMILIES, familyOfItem } from '../content/families.js';
import { isShelteredAir } from '../world/shelter.js';
import {
  sortSlots, quickMove, putMatching, putAway, takeAll, swapSlots, moveSome, toggleStar, itemInfo,
} from '../interact/bagOps.js';
import { chooseTool, wearTool } from '../interact/autoTool.js';
import { betterDig, needPickWords } from '../interact/digging.js';
import { mount, getOff, rideTick, tooSmall, deepWater, rideSpot } from '../entities/riding.js';
import { boatSpot, tappedWater, NEED_WATER, GET_CLOSER } from '../interact/boat.js';
import { isChair, seatProblem, atChair, clearWay, chairBeside, sitDown, standUp, mustRise } from '../interact/sitting.js';
import { updateAnimals, findAnimalAtTile, nearAnimal, useAnimal, animalVerb, likes } from '../entities/animals.js';
import { makeWay } from '../entities/makeWay.js';
import {
  makeEntityState, seedCritters, deserializeEntities, updateDrops, updateCritters,
  updateHostiles, tryMeleeAttack, meleeCheck, spawnDrop,
} from '../entities/state.js';
import { makeParticleSystem, spawnBurst, updateParticles } from '../particles/particles.js';
import { makeInput, pollInput, tileAt } from '../input/input.js';
import { isTurnable, isSlopeKind, autoLeft, turnPlaced } from '../interact/turn.js';
import { renderWorld } from '../render/index.js';
import {
  sfxJump, sfxPlace, sfxHurt, sfxPickup, sfxDoor, sfxSleep, sfxCraft, sfxPortal, sfxSplash, sfxBounce, sfxWhistle, sfxBang, sfxHammer, sfxHatch,
  sfxDig, sfxBreak, sfxPlaceWall, sfxSwing, sfxChest, sfxEat, sfxToolBreak, sfxCreature,
} from '../audio/audio.js';
import { footsteps } from '../audio/steps.js';
import { save, library, activeWorldId, claimSlot, persistSession, setPlayToggle, getAutoTool, getMapHintSeen, setMapHintSeen, isCheatActive } from '../save/save.js';
import { explore, exploredOf, seenReach, isUnderground } from '../interact/explored.js';
import { caught, safely, checkFlags, checkStuck, openWindow, windowFailed, setWindowCloser } from '../core/safety.js';
import { mapLayout, makeView, panView, zoomView, centreOn, minimapTapRect } from '../render/mapView.js';
import { held } from '../input/input.js';
import { keyLabel } from '../input/keys.js';
import { toast } from '../ui/toast.js';
import { updateSurvival } from '../systems/survival.js';
import {
  noteSign, forgetSign, notePlaced, noteCooked, moveIn, syncWalkers, stepWalker, tendHouses, checkResident,
  residents, residentName, walkerNear, walkerAtTile, doTrade, isNight, isMorning, tradesOf, countDay,
} from '../interact/villagers.js';
import { tickVillages } from '../interact/townsfolk.js';
import { onScreen } from '../render/folkDraw.js';
import { planGrapple, hookTarget, startGrapple } from '../interact/grapple.js';
import { updateCamera, clampCamY } from '../systems/camera.js';
import { updateFish, scareFish } from '../entities/fish.js';
import { hatch } from '../entities/spawn.js';
import { isSpawnEgg } from '../content/spawneggs.js';
import {
  ROD, planCast, castSpot, startFishing, lineLost, stepFishing, pull, makeStock, refillStock, rollCatch, landCatch,
} from '../interact/fishing.js';
import { updateWeather } from '../systems/weather.js';
import { updateWorldServices, tickAutosave, saveSession, spillDecor } from '../systems/autosave.js';
import { tickLiquids } from '../world/liquid.js';
import {
  applyKidsNav, setMoveTarget, clearKidsQueue,
  queueMine, queuePlace, queueUse, kidsQueueMarkers,
} from '../systems/nav.js';
import { placePrefab, undoPrefab, liftClear, isBuilt } from '../world/prefab.js';
import { fellTree } from '../world/felling.js';
import {
  isPortal, portalBase, listPortals, registerPortal, setPortalName, breakPortal,
  portalProblem, placeHomePortal, arrivalSpot, PORTAL_NAME_MAX,
} from '../interact/portals.js';
import { getPrefab } from '../content/prefabs.js';
import { applyCheats } from './debugActions.js';
import { ADDITIONS, missingAdditions } from '../world/additions.js';
import { bringNewThings } from './newThings.js';

const WEAK_SPARK = '#77716c';

/** Tile accessors handed to the liquid sim so it needs no world/index import. */
const LIQUID_API = { getTile, setTile };

export let session = null;

export function _finishSession(world, player, inv, timeOfDay, seed, ents, sharedInput, difficultyId) {
  if (!world.meta) world.meta = makeWorldMeta();
  if (!ents) {
    ents = makeEntityState();
    seedCritters(ents, world);
  }
  const diff = getDifficulty(difficultyId);
  player.godMode = !!(diff.creative || diff.invincible);
  player.canSprint = true;
  // Equip whatever the selected hotbar slot holds. inventory.addItem does not
  // sync, and gameUpdate only syncs on a hotbar tap — so a fresh spawn held a
  // pickaxe while inv.tool was still 'hand': HUD read "Tool: Hands" and mining
  // ran at bare-hand power until the player happened to tap a slot.
  syncEquippedTool(inv);
  // What is already owned is old news, not a discovery.
  if (!world.meta.known) seedKnown(world.meta, inv);
  // Single InputState (DIP): app may inject the bound input; no dual-buffer sync.
  const input = sharedInput || makeInput();
  const ui = {
    mode: 'mine',
    craftOpen: false,
    awardsOpen: false,
    awardsScroll: 0,
    awards: [], // earned and waiting for a banner
    awardShown: null, // { id, t }
    guideCard: null, // what the first-day card says now
    craftHit: [],
    craftTab: 'basic',
    craftScroll: 0,
    craftSelected: null, // recipe id
    chestOpen: null, // { x, y, slots }
    portalOpen: null, // { x, y, scroll } of the portal being used
    portalHit: [],
    travel: null, // { t, dur, to: {x, y}, moved } while the swirl runs
    reducedMotion: reducedMotion(),
    chestHit: [],
    bagOpen: false,
    creativeOpen: false,
    creativeHit: [],
    creativeScroll: 0,
    creativeTab: 'all',
    creativeQuery: '',
    invPick: null, // { from: 'hotbar'|'bag'|'chest', i, id, n: part of the stack }
    autoHeld: null, // the tool Auto tool is digging with
    /** Drag ghost: { from, i, id, count, durability, x, y, active } */
    invDrag: null,
    /** Hover tooltip { text, x, y } */
    hoverTip: null,
    /** Double-click tracking { key, t } */
    invClickLast: null,
    toast: '',
    toastT: 0,
    showTouch: false,
    prompt: '',
    zoom: 1,
    hoverTx: null,
    hoverTy: null,
    holdMining: false,
    weather: 0, // 0 clear, 1 rain intensity
    wasNight: false,
    difficultyId: diff.id,
    creative: !!diff.creative,
    seedLabel: 'seed ' + ((save && save.seedString) || seed || ''),
    worldName: (save && save.worldName) || '',
    /** 'classic' | 'kids' — Kids = tap-to-walk + free camera (great for little ones) */
    controlMode: (save && save.controlMode) || 'classic',
    moveMarker: null,
    kidsQueue: [],
    pendingPrefab: null, // prefab id waiting for placement
    signEdit: null, // { x, y, text } while the sign keyboard is open
    lastPrefabUndo: null, // undo array for last prefab placement
    folkOpen: null, // the House Sign list or a villager's chat
    folkHit: [],
    mapOpen: null, // { view, explored } while the big map is up
    mapHit: [],
  };
  const stats = {
    blocksMined: save.blocksMined | 0,
    distanceWalked: save.distanceWalked || 0,
    circumnavigations: save.circumnavigations | 0,
    milestones: save.milestones | 0,
    lastX: player.x,
    wrapAccum: 0,
  };
  const cam = { x: player.x, y: player.y - 0.5, zoom: 1 };
  // The chosen character's clothes, in whichever world.
  if (library.players) player.look = chosenLook(library);
  // Saved in the saddle: put him back, or leave the donkey standing there.
  for (const a of ents.animals || []) {
    if (!a.ridden) continue;
    a.ridden = false;
    if (!player.ride && !player.inBoat) mount(world, player, a);
  }
  return {
    world, player, inv, input, ui, cam, timeOfDay, stats, seed, ents,
    folk: [], folkTend: {}, villageState: [],
    difficultyId: diff.id,
    worldName: (save && save.worldName) || 'World',
    seedString: (save && save.seedString) || String(seed >>> 0),
    saveTimer: 0, lightTimer: 0, hungerTimer: 0,
    // A save made aboard still owes the player a boat if they beach at once.
    _hadBoat: !!player.inBoat,
    particles: makeParticleSystem(),
    paused: false, dead: false,
  };
}

export async function createSession(opts) {
  opts = opts || {};
  let world;
  let player;
  let inv;
  let timeOfDay = 0.28;
  let seed = (Math.random() * 1e9) | 0;
  let ents = null;
  let difficultyId = opts.difficultyId || save.difficultyId || 'normal';
  const additions = opts.additions || ADDITIONS;

  if (opts.continueSave && save.hasWorld && save.world) {
    world = deserializeWorld(save.world);
    if (!world) {
      // A readable world of a height this game does not have is never replaced.
      const { h } = save.world;
      if (h !== undefined && !WORLD_HEIGHTS.includes(h)) throw new Error('This world is from a newer version. Update the game first.');
      applyWorldSize((save.worldSize | 0) || worldSizePreset(save.worldSizeId || 'standard').w, { height: save.worldHeight });
      world = await generateWorldAsync(save.seed || seed, opts.onProgress, additions);
    } else {
      seed = world.seed;
      if (missingAdditions(world.meta, additions).length) world = await bringNewThings(world, additions);
    }
    inv = deserializeInv(save.inv);
    if (save.newHere) applyStarterKit(inv, save.difficultyId || difficultyId);
    timeOfDay = save.timeOfDay != null ? save.timeOfDay : 0.28;
    ents = deserializeEntities(save.ents);
    if (save.otherRider) for (const a of ents.animals || []) a.ridden = false;
    difficultyId = save.difficultyId || difficultyId;
    if (save.player) {
      player = makePlayer(save.player.x, save.player.y);
      player.x = save.player.x;
      player.y = save.player.y;
      player.maxHp = cleanMaxHp(save.player.maxHp);
      player.hp = save.player.hp != null ? save.player.hp : 100;
      player.energy = save.player.energy != null ? save.player.energy : 100;
      player.hunger = save.player.hunger != null ? save.player.hunger : 100;
      player.look = cleanLook(save.player.look);
      player.spawnX = save.player.spawnX != null ? save.player.spawnX : null;
      player.spawnY = save.player.spawnY != null ? save.player.spawnY : null;
      player.inBoat = !!save.player.inBoat;
    } else {
      const sp = findSpawn(world);
      player = makePlayer(sp.x, sp.y);
    }
    if (!ents.critters.length) seedCritters(ents, world);
  } else {
    seed = opts.seed != null ? opts.seed : (save.seed != null ? save.seed : seed);
    seed = (seed >>> 0) || 1;
    const size = worldSizePreset(opts.worldSizeId || save.worldSizeId || 'standard');
    applyWorldSize(size.w, { height: opts.worldHeight ?? save.worldHeight });
    world = await generateWorldAsync(seed, opts.onProgress, additions);
    const sp = findSpawn(world);
    player = makePlayer(sp.x, sp.y);
    inv = makeInventory();
    applyStarterKit(inv, difficultyId);
    if (!world.meta) world.meta = makeWorldMeta();
    seedKnown(world.meta, inv, false);
    world.meta.duskHint = 1;
    if (!getDifficulty(difficultyId).creative) world.meta.guide = newGuide();
    placeHomePortal(world, sp);
    ents = makeEntityState();
    seedCritters(ents, world);
  }

  const made = _finishSession(world, player, inv, timeOfDay, seed, ents, opts.input, difficultyId);
  if (world.meta && !getDifficulty(difficultyId).creative) grantOwned(world.meta, made.stats, null, made);
  made.additions = additions;
  return made;
}

/**
 * Fix corrupt / stuck spawn so caves never open to a blank void.
 * - NaN coords
 * - Embedded in solid rock
 * - Below magma / above sky
 */
export function sanitizePlayerInWorld(world, player) {
  if (!player || !world) return;
  if (!Number.isFinite(player.x)) player.x = WORLD_W / 2;
  if (!Number.isFinite(player.y)) player.y = SURFACE_Y;
  player.x = wrapX(player.x);
  player.y = Math.max(SKY_LIMIT + (player.h || 1.5), Math.min(WORLD_H - 2.5, player.y));
  player.vx = Number.isFinite(player.vx) ? player.vx : 0;
  player.vy = Number.isFinite(player.vy) ? player.vy : 0;

  // Push out of solid (search upward for air feet + head room)
  const px = Math.floor(player.x);
  let y = Math.floor(player.y);
  let guard = 0;
  while (guard++ < 48) {
    const whole = (row) => bodySolid(world, px, row) && !isShaped(getTile(world, px, row));
    // Standing on a half block or a slope is not being stuck in it.
    // Feet right on the top of a tile are standing on it, not stuck in it.
    const feetSolid = bodySolid(world, px, y) && player.y > y + 0.01 && feetInside(world, player.x, y, player.y);
    const waistSolid = whole(y - 1);
    const headSolid = whole(Math.floor(player.y - (player.h || 1.5) + 0.05));
    if (!feetSolid && !waistSolid && !headSolid) break;
    y -= 1;
    player.y = y + 0.02;
    if (y < SKY_LIMIT + 2) {
      const sp = findSpawn(world, player);
      player.x = sp.x + 0.5;
      player.y = sp.y;
      break;
    }
  }
  // Ensure standing on something if floating in void columns
  if (!isSolid(world, px, Math.floor(player.y) + 1)
      && !isSolid(world, px, Math.floor(player.y))) {
    // ok in open cave air
  }
}

export function snapCameraToPlayer(s) {
  if (!s || !s.player || !s.cam) return;
  const p = s.player;
  s.cam.x = Number.isFinite(p.x) ? p.x : 0;
  s.cam.y = Number.isFinite(p.y) ? p.y - 1.2 : SURFACE_Y;
  s.cam.zoom = (s.ui && s.ui.zoom) || 1;
  s.cam.y = clampCamY(s.cam.y);
  s.cam.trip = null;
  if (s.input) {
    s.input.camUserPanned = false;
    s.input._panning = false;
    s.input.moveTarget = null;
    if (s.input.kidsQueue) s.input.kidsQueue.length = 0;
  }
}

export async function enterPlay(continueSave, extra) {
  extra = extra || {};
  // Clear sticky touch state from a previous session (shared appInput)
  if (extra.input) {
    const inp = extra.input;
    inp.pointerDown = false;
    inp.holdMining = false;
    inp._panning = false;
    inp.camUserPanned = false;
    inp.moveTarget = null;
    inp.kidsQueue = [];
    inp.mineTx = null;
    inp.mineTy = null;
    inp.tapPlace = null;
    inp.stickX = 0;
    inp.stickY = 0;
    inp._touchJump = false;
    inp._touchFlyUp = false;
    inp._touchFlyDown = false;
    inp._touchAttack = false;
    inp._kidsMining = false;
  }
  const slot = activeWorldId;
  session = await createSession({
    continueSave: !!continueSave,
    worldSizeId: extra.worldSizeId,
    worldHeight: extra.worldHeight,
    difficultyId: extra.difficultyId,
    seed: extra.seed,
    onProgress: extra.onProgress,
    input: extra.input,
    additions: extra.additions,
  });
  // Apply saved control scheme immediately (pointer events read input.controlMode)
  if (session) {
    claimSlot(session.world, slot);
    const mode = (save && save.controlMode) === 'classic' ? 'classic' : 'kids';
    session.ui.controlMode = mode;
    session.input.controlMode = mode;
    // Apply difficulty flags immediately (don't wait for first gameUpdate frame)
    try {
      const diff = getDifficulty(session.difficultyId);
      session.player.godMode = !!(diff.creative || diff.invincible);
      session.player.canFly = !!diff.creative;
      session.ui.creative = !!diff.creative;
      if (diff.creative) {
        // Creative *allows* flight, it doesn't start in it. Spawning airborne
        // makes tap-to-walk drift through the air instead of walking.
        session.player.flying = false;
        session._flyInited = true;
      }
    } catch (_) {}
    sanitizePlayerInWorld(session.world, session.player);
    snapCameraToPlayer(session);
    exploreStep(session);
    // A Forest Shrine finished while the heart was still dim.
    const woken = session.world.meta?.shrines?.forest?.done && forestHeart(session.world.meta) === 'dim'
      && lightForestHeart(session.world.meta);
    // Local light around spawn so deep caves aren't pure black on load
    try {
      if (session.world) {
        session.world.dirtyLight = true;
        if (!session.world.lightDirtyCols) session.world.lightDirtyCols = new Set();
        session.world.lightDirtyCols.add(wrapX(Math.floor(session.player.x)));
        flushLight(session.world);
      }
    } catch (_) {}
    if (save && save.loadError) {
      // Outranks the welcome line: the player is standing in a fresh world
      // where their build used to be, and needs to know before they build more.
      toast(session.ui, '⚠ Saved world could not be read — a copy was kept');
    } else if (mode === 'kids') {
      toast(session.ui, 'Kids · tap walk · dig · build · Menu is top left');
    } else if (session.ui.creative) {
      toast(session.ui, 'Creative · flying · dig / place by tapping');
    }
    if (woken) toast(session.ui, 'The Forest Heart shines!');
  }
  return session;
}

/** Set the game being played aside for another: the shrine's way in and out. */
export function swapSession(next) {
  session = next;
}

export function enterMenu() {
  // Out of the shrine first, so what gets saved is the real world.
  if (session && session.shrine) session.shrine.leave();
  if (session && !session.noSave) {
    stopCrafting(session);
    try {
      persistSession(
        session.world, session.player, session.inv, session.timeOfDay,
        session.stats, session.ents, session.difficultyId
      );
    } catch (_) {}
  }
  session = null;
}

/**
 * The time to move the game on this frame: the debug menu may hold it, step it
 * one frame at a time, or slow it down.
 */
export function debugDt(s, dt) {
  const d = s.dbg;
  if (!d) return dt;
  if (d.step > 0) {
    d.step--;
    return 1 / 60;
  }
  return d.hold ? 0 : d.slow ? dt * 0.25 : dt;
}

/**
 * Esc, P and the Menu button. An open window is closed first: pausing on top of
 * one hid it behind the overlay and stranded whatever was being carried in it.
 */
export function pressPause() {
  const s = session;
  if (!s) return;
  const { ui } = s;
  // No toast: the Paused window already says it, louder.
  if (!s.shrine && (ui.creativeOpen || ui.bagOpen || ui.chestOpen || ui.craftOpen || ui.portalOpen || ui.folkOpen || ui.awardsOpen || ui.mapOpen)) windowPart(s, () => closeOpenPanel(ui));
  else s.paused = !s.paused;
  if (s.paused && !s.shrine) saveSession(s);
}

/** Seconds between the knocks of a dig. */
const DIG_SECONDS = 0.28;

/** Zoom — wheel (delta) or iPad pinch (absolute). */
export function applyZoom({ input, ui, cam }) {
  if (input.zoomAbsolute != null && Number.isFinite(input.zoomAbsolute)) {
    ui.zoom = Math.max(0.55, Math.min(2.0, input.zoomAbsolute));
    cam.zoom = ui.zoom;
    input.zoomAbsolute = null;
  } else if (input.zoomDelta) {
    ui.zoom = Math.max(0.55, Math.min(2.0, (ui.zoom || 1) + input.zoomDelta * 0.1));
    cam.zoom = ui.zoom;
    input.zoomDelta = 0;
  }
}

export function gameUpdate(dt) {
  if (!session) return;
  const s = session;
  // A shrine has its own short update: no farming, survival, cheats or autosave.
  if (s.shrine) return s.shrine.update(s, dt);
  const { world, player, inv, input, ui, cam, stats, ents } = s;
  checkFlags(ui);

  if (ui.toastT > 0) ui.toastT -= dt;

  if (input.pauseToggle) {
    input.pauseToggle = false;
    pressPause();
  }
  if (s.paused || ui.travel || menuOpen(ui)) stopFishing(s);
  // None over an open window.
  if (ui.travel || menuOpen(ui)) ui.fireworks = null;
  else if (!s.paused && ui.fireworks) {
    part('fireworks', () => { if (updateFireworks(ui.fireworks, dt)) sfxBang(); }, () => { ui.fireworks = null; });
  }
  if (s.paused) {
    // Every one-shot handler below this return would otherwise keep its flag
    // set and all fire at once the moment play resumes — press Esc, mash keys,
    // un-pause, and the character would suddenly do all of it.
    clearLatchedInput(input);
    player.grapple = null;
    return;
  }

  // Travelling: nothing else happens until the swirl is over.
  if (ui.travel) {
    clearLatchedInput(input);
    part('travel', () => stepTravel(s, dt), () => { ui.travel = null; });
    return;
  }

  windowPart(s, () => {
    holdForStar(s);
    holdToCarry(s.ui);
    swipeTick(s.ui, dt);
  });
  part('farming', () => farmStep(s, dt));

  s.unlockT = (s.unlockT || 0) - dt;
  if (s.unlockT <= 0) {
    s.unlockT = 0.25;
    part('new recipes', () => announceUnlocks(s));
  }
  part('awards and tour', () => watchProgress(s, dt));

  if (input.mapToggle) {
    input.mapToggle = false;
    if (ui.mapOpen) ui.mapOpen = null;
    else windowPart(s, () => openMap(s), 'mapOpen');
  }
  if (ui.mapOpen && (input.craftToggle || input.bagToggle || input.creativeToggle)) ui.mapOpen = null;
  if (ui.mapOpen) windowPart(s, () => mapKeys(s, dt));

  applyZoom(s);
  // Don't dig / place while pinching
  if (input.pinching) {
    input.mineTx = null;
    input.mineTy = null;
    input.tapPlace = null;
    input.holdMining = false;
  }

  const diff = getDifficulty(s.difficultyId);
  player.godMode = !!(diff.creative || diff.invincible);
  let cheat = {};
  part('cheats', () => { cheat = applyCheats(s, diff.creative); });
  s.timeRate = cheat.stoptime ? 0 : s.dbg && s.dbg.speed != null ? s.dbg.speed : 1;
  // Creative flight, or the Fly cheat
  player.canFly = !!(diff.creative || cheat.fly);
  // A cheat that opened the item window shuts it when turned off.
  if (ui.cheatItems && (!ui.creativeOpen || !isCheatActive('give'))) {
    if (!diff.creative) ui.creativeOpen = false;
    ui.cheatItems = false;
  }
  // Magma burn scales with the same dial that scales mob damage: Creative 0,
  // Easy 0.35, Normal 1, Hard 1.55. No new tuning knob to keep in sync.
  player.hazardMul = diff.creative ? 0 : diff.mobDamageMul;
  player.worn = inv.worn;
  if (!player.canFly) player.flying = false;
  else if (player.flying == null) player.flying = false;
  // Tell the player fly is available — but let them start on the ground, so
  // tap-to-walk walks. Fly opts in.
  if (player.canFly && !s._flyInited) {
    s._flyInited = true;
    toast(ui, 'Fly button to fly · tap the ground to walk');
  }
  input._flyPads = !!(player.canFly && player.flying && ui.showTouch);

  if (ui.portalOpen && (input.craftToggle || input.bagToggle || input.creativeToggle)) ui.portalOpen = null;
  if (ui.folkOpen && (input.craftToggle || input.bagToggle || input.creativeToggle)) ui.folkOpen = null;
  // Each window key opens its own tab, and closes it when pressed again.
  if (input.craftToggle) {
    if (ui.chestOpen) ui.chestOpen = null;
    else if (ui.craftOpen) ui.craftOpen = false;
    else switchMenuTab(s, 'craft');
    input.craftToggle = false;
  }
  if (input.bagToggle) {
    if (ui.chestOpen) ui.chestOpen = null;
    else if (ui.bagOpen) ui.bagOpen = false;
    else switchMenuTab(s, 'bag');
    ui.invPick = null;
    input.bagToggle = false;
  }
  if (input.creativeToggle) {
    input.creativeToggle = false;
    if (diff.creative) {
      ui.creativeOpen = !ui.creativeOpen;
      ui.craftOpen = false;
      ui.bagOpen = false;
      ui.chestOpen = null;
      ui.awardsOpen = false;
      ui.invPick = null;
      if (ui.creativeOpen) ui.creativeScroll = ui.creativeScroll || 0;
    }
  }
  if (input.modeToggle) {
    // Legacy no-op (mine/place is tap vs hold now)
    input.modeToggle = false;
  }
  windowPart(s, () => menuNumberKey(s));
  part('hotbar', () => updateHotbar(s));
  part('keys', () => keyActions(s));
  part('turning', () => turnStep(s, dt));

  // Use / interact (F)
  if (input.usePressed) {
    input.usePressed = false;
    if (ui.mapOpen) ui.mapOpen = null;
    else if (ui.portalOpen) ui.portalOpen = null;
    else if (ui.folkOpen) ui.folkOpen = null;
    else if (ui.awardsOpen) ui.awardsOpen = false;
    else part('using', () => handleUse(s));
  }

  // Attack (X / J / Attack button)
  if (input.attackPressed || input._touchAttack) {
    input.attackPressed = false;
    part('attack', () => doPlayerAttack(s));
  }
  // Gone into a shrine: its rows are in force now, so nothing more runs out here.
  if (session !== s) return;

  // Sync control mode (Options → Kids / Classic)
  ui.controlMode = (save && save.controlMode) || ui.controlMode || 'classic';
  input.controlMode = ui.controlMode;
  // Options toggles — read every frame so Options takes effect without reload.
  ui.showCoords = !save || save.showCoords !== false;
  ui.showMinimap = !save || save.showMinimap !== false;
  player.autoJump = !save || save.autoJump !== false;
  if (ui.controlMode !== 'kids') {
    if (input.moveTarget || (input.kidsQueue && input.kidsQueue.length)) clearKidsQueue(input);
  }

  // Promote long-press → mine; refresh hover after hold state is known
  part('touch', () => pollInput(input, ui.mode, cam));
  // Tap-to-walk sets jump too; this is the player's own.
  input.jumpByHand = input.jump;
  // Kids: run staged walk / dig / build queue
  let kidsNavResult = null;
  if (ui.controlMode === 'kids' && !ui.craftOpen && !ui.bagOpen && !ui.chestOpen && !ui.creativeOpen && !ui.portalOpen && !ui.awardsOpen && !ui.mapOpen) {
    part('queued jobs', () => {
      kidsNavResult = applyKidsNav(player, world, input, dt);
      if (kidsNavResult && kidsNavResult.toast) toast(ui, kidsNavResult.toast);
    }, () => clearKidsQueue(input));
  }
  ui.moveMarker = input.moveTarget;
  ui.stickX = input.stickX;
  ui.stickY = input.stickY;
  ui.attackHeld = !!input._touchAttack;
  ui.kidsQueue = kidsQueueMarkers(input);
  ui.holdMining = !!input.holdMining;
  if (input.holdMining && input.mineTx != null) {
    ui.hoverTx = input.mineTx;
    ui.hoverTy = input.mineTy;
  } else if (input.placeTx != null) {
    ui.hoverTx = input.placeTx;
    ui.hoverTy = input.placeTy;
  } else if (input.tapPlace) {
    ui.hoverTx = input.tapPlace.tx;
    ui.hoverTy = input.tapPlace.ty;
  }

  part('sitting', () => sitStep(s, dt), () => { standUp(player); s.sitGoal = null; });
  part('launching the boat', () => boatStep(s, dt), () => { player.boatHop = null; s.boatGoal = null; });

  const jumped = !!(input.jumpPressed || input.jumpByHand || input.flyToggle);
  if (input.jumpPressed) {
    // Creative: double-tap JUMP toggles fly
    if (player.canFly) {
      if (player._flyTapT > 0) {
        input.flyToggle = true;
        player._flyTapT = 0;
        input.jumpPressed = false;
      } else {
        player._flyTapT = 0.35;
        if (!player.flying) {
          sfxJump();
        }
        input.jumpPressed = false;
      }
    } else {
      sfxJump();
      input.jumpPressed = false;
    }
  }
  if (player._flyTapT > 0) player._flyTapT = Math.max(0, player._flyTapT - dt);

  if (input.flyToggle) {
    // Applied inside updatePlayer; toast here after we know new state post-update
    s._pendingFlyToast = true;
  }

  const windowOpen = menuOpen(ui);
  part('crafting', () => queueTick(s, dt, windowOpen, jumped), () => {
    // A job that cannot go on is given up, and what it took comes back.
    try { stopCrafting(s); } finally { if (s.craftQ) s.craftQ.jobs.length = 0; }
  });

  if (windowOpen) {
    player.grapple = null;
    // Don't mine/place while menus are open (keep pointer flags for UI)
    input.mineTx = null;
    input.mineTy = null;
    input.placeTx = null;
    input.placeTy = null;
    input.tapPlace = null;
    input.holdMining = false;
    s.timeOfDay = (s.timeOfDay + dt * s.timeRate / DAY_LEN * 0.25) % 1;
    part('waiting behind a window', () => workBehindWindow(s, dt));
    tickAutosave(s, dt);
    return;
  }

  if (player.hp <= 0) stopCrafting(s);
  part('hunger and health', () => updateSurvival(s, dt));
  if (player.ride) part('riding', () => rideControls(s, dt));

  // Hold-to-mine only: until hold engages, force mine target clear
  // (placeTx still tracks the finger for tap-place / hover)
  // Kids auto-dig uses mineTx without a finger hold — don't wipe it.
  if (input.pointerDown && !input.holdMining && !input._kidsMining) {
    input.mineTx = null;
    input.mineTy = null;
  } else if (input.holdMining && input.placeTx != null) {
    // Keep mine locked to the held tile
    input.mineTx = input.placeTx;
    input.mineTy = input.placeTy;
  }

  // One tool does this dig: its speed, its wear and whether the ore comes out.
  const target = input.mineTx != null ? getTile(world, input.mineTx, input.mineTy) : null;
  const inHand = selectedSlot(inv);
  const handTool = inHand && isTool(inHand.id) ? inHand.id : null;
  // With something else in hand, the last tool held still digs, if he still has it.
  let digTool = handTool || (countItem(inv, inv.tool) ? inv.tool : 'hand');
  // Auto tool: the right carried tool does this dig. The chosen slot never moves.
  let auto = null;
  if (target != null && !player.godMode && getAutoTool()) {
    auto = chooseTool(inv, target);
    if (auto && (auto.slot === inHand || (handTool && betterDig(handTool, auto.slot.id, target)))) auto = null;
    else if (auto) digTool = auto.slot.id;
  }

  const prevX = player.x;
  const wasFlying = !!player.flying;
  let result = {};
  part('walking', () => { result = updatePlayer(player, world, input, dt, digTool); });
  part('exploring', () => exploreStep(s));
  if (player.ride) {
    part('riding', () => {
      const why = rideTick(world, player, dt);
      if (why) toast(ui, why);
    });
  }
  ui.autoHeld = auto && player.mining ? auto.slot : null;
  // Said as the dig starts, so there is time to stop; not for every block.
  if (s.weakSaid > 0) s.weakSaid -= dt;
  if (result.weak != null && !(s.weakSaid > 0)) {
    toast(ui, needPickWords(result.weak));
    s.weakSaid = 5;
  }
  if (s._pendingFlyToast || (wasFlying !== !!player.flying)) {
    s._pendingFlyToast = false;
    if (player.canFly && wasFlying !== !!player.flying) {
      toast(ui, player.flying
        ? 'Flying · UP & DOWN pads · tap Fly to walk'
        : 'Walking · tap Fly to fly again');
      try {
        const flyBtn = document.getElementById('btnFly');
        if (flyBtn) {
          flyBtn.classList.toggle('is-on', !!player.flying);
          const word = flyBtn.querySelector('.lbl');
          if (word) word.textContent = player.flying ? 'Flying' : 'Fly';
        }
      } catch (_) {}
    }
  }

  let dx = player.x - prevX;
  if (dx > WORLD_W / 2) dx -= WORLD_W;
  if (dx < -WORLD_W / 2) dx += WORLD_W;
  stats.distanceWalked += Math.abs(dx);
  stats.wrapAccum += dx;
  if (Math.abs(stats.wrapAccum) >= WORLD_W) {
    stats.circumnavigations += 1;
    stats.wrapAccum = stats.wrapAccum % WORLD_W;
    unlockMilestone(world.meta, stats, ui, 'loop');
  }

  part('footsteps', () => footsteps(s, dx));
  part('tapping and digging', () => actStep(s, kidsNavResult, result, auto, digTool, dt));
  if (session !== s) return;

  // Entities
  part('dropped items', () => { if (updateDrops(ents, world, player, inv, dt).length) sfxPickup(); });
  const still = !!(s.dbg && s.dbg.freeze);
  if (!still) {
    part('rabbits', () => updateCritters(ents, world, dt));
    part('animals', () => updateAnimals(ents, world, player, inv, dt, s.timeOfDay));
  }
  part('walking to an animal', () => goToAnimal(s));
  part('walking to hit it', () => huntStep(s, dt), () => { s.huntGoal = null; });
  if (!still) part('villagers', () => tickFolk(s, dt));

  // Hostiles (skipped / harmless in creative)
  let hostHits = [];
  if (!still) {
    part('bad guys', () => {
      hostHits = updateHostiles(ents, world, player, dt, s.timeOfDay, ui, {
        hostiles: diff.hostiles && !player.godMode && !cheat.nobad,
        damageMul: diff.mobDamageMul,
      });
    });
  }
  if (s.bramble && !still) part('the guardian', () => s.bramble.step(dt), () => { s.bramble = s.ui.boss = null; });
  for (const hh of hostHits) {
    if (player.godMode || player.safe) break;
    player.hp -= cutDamage(inv.worn, hh.dmg);
    player.invuln = 0.7;
    sfxHurt();
    sfxCreature(hh.kind);
    const label = hh.kind === 'zombie' ? 'Zombie hit!'
      : hh.kind === 'skeleton' ? 'Skeleton hit!'
      : hh.kind === 'wolf' ? 'Wolf bite!'
      : 'Hit!';
    toast(ui, (!player.noWear && wearArmour(inv)) || label);
  }

  part('weather', () => updateWeather(s, dt));
  part('fishing', () => fishStep(s, dt), () => { s.fishing = null; });

  // Recover boat if left on shore
  if (!player.inBoat && s._hadBoat) {
    part('boat', () => {
      if (stowBoat(inv)) toast(ui, 'Picked up boat');
      else dropBoatAtFeet(s);
    });
    s._hadBoat = false;
  }
  if (player.inBoat) s._hadBoat = true;

  part('the Use button', () => promptStep(s));
  part('camera', () => updateCamera(s, dt));
  part('water and lava', () => tickLiquids(world, dt, LIQUID_API));
  updateWorldServices(s, dt);
}

/** One part of the game step failing must not stop the others. */
function part(what, fn, mend) {
  try { fn(); } catch (err) {
    caught(what, err);
    if (mend) safely('mending ' + what, mend);
  }
}

/** The same for the open window's own code, which closes the window. */
function windowPart(s, fn, flag) {
  try { fn(); } catch (err) { windowFailed(s.ui, flag || openWindow(s.ui), err); }
}

/** What he does where he stands: queued building, digging, taps. */
function actStep(s, kidsNavResult, result, auto, digTool, dt) {
  const { world, player, inv, input, ui, stats, ents } = s;

  // Kids queue: auto-place / auto-use when character arrives
  if (kidsNavResult && kidsNavResult.placed) {
    const { tx, ty, blockId } = kidsNavResult.placed;
    // Prefer the staged block if still in inventory; else current selection if same id
    let placeId = blockId;
    const hasStaged = countItem(inv, placeId) > 0 || player.godMode;
    if (!hasStaged) {
      const slotNow = selectedSlot(inv);
      if (slotNow && isBlockItem(slotNow.id)) placeId = slotNow.id;
      else placeId = null;
    }
    if (isSpawnEgg(blockId)) {
      if (countItem(inv, blockId) > 0 || player.godMode) hatchAt(s, tx, ty, blockId);
      else toast(ui, 'No more of those eggs');
    } else if (isSeed(blockId)) {
      plantSeed(s, tx, ty, blockId);
    } else if (isWallItem(blockId)) {
      const held = selectedSlot(inv);
      // Out of that kind: put up whichever wall is in hand instead.
      const id = countItem(inv, blockId) > 0 || !(held && isWallItem(held.id)) ? blockId : held.id;
      putWall(s, tx, ty, id);
    } else if (placeId != null && isBlockItem(placeId)) {
      const turn = kidsNavResult.placed.left ?? chosenTurn(ui, placeId);
      const placed = placeBlock(s, tx, ty, placeId, turn);
      if (placed === IN_WAY) {
        // Already said who.
      } else if (placed) {
        if (!freeBlocks(player)) consumePlaced(inv, placeId);
        afterPlaced(s, placeId, placed);
      } else {
        toast(ui, (placeId === BLOCK.PORTAL && portalProblem(world, tx, ty))
          || (noBedRoom(world, placeId, tx, ty, turn) ? NO_BED_ROOM : 'Can’t build there'));
      }
    } else {
      toast(ui, 'Need more blocks');
    }
  }
  if (kidsNavResult && kidsNavResult.used) {
    const { tx, ty } = kidsNavResult.used;
    if (isForestStone(getTile(world, tx, ty))) touchStone(s);
    else if (isCrop(getTile(world, tx, ty))) pickCrop(s, tx, ty);
    else if (!openPortalAt(s, tx, ty) && !openHouseAt(s, tx, ty)) handleUse(s, true, tappedHatch(world, tx, ty));
  }

  if (player.mining && Math.random() < dt * 10) {
    const meta = BLOCK_META[getTile(world, player.mining.tx, player.mining.ty)];
    // Too weak a tool only knocks dull grit off it.
    const { weak } = player.mining;
    spawnBurst(s.particles, player.mining.tx + 0.5, player.mining.ty + 0.5,
      weak ? WEAK_SPARK : (meta && meta.color) || '#888', weak ? 1 : 2);
  }

  // A knock for each swing of the tool, until the block gives way.
  if (!player.mining) s.digWait = 0;
  else if (!((s.digWait -= dt) > 0)) {
    s.digWait = DIG_SECONDS;
    sfxDig(getTile(world, player.mining.tx, player.mining.ty));
  }

  if (result.mined) {
    sfxBreak(result.mined.id);
    stats.blocksMined++;
    unlockMilestone(world.meta, stats, ui, 'first_mine');
    if (result.mined.ty > SURFACE_Y + 30) unlockMilestone(world.meta, stats, ui, 'deep_dig');

    const meta = BLOCK_META[result.mined.id];
    spawnBurst(s.particles, result.mined.tx + 0.5, result.mined.ty + 0.5,
      result.mined.weak ? WEAK_SPARK : (meta && meta.color) || '#c4a060', result.mined.weak ? 4 : 10);

    // Every tile this dig clears, for what was resting on it.
    const gone = [{ x: result.mined.tx, y: result.mined.ty }];

    // Drops (floating)
    let dropId = result.mined.weak ? null : meta && meta.drops;
    // An oak trunk under another tree's crown gives that tree's log, unless he placed it.
    const grown = (id, x, y) => id === BLOCK.WOOD && !isPlacedLog(world, x, y);
    if (dropId != null && grown(result.mined.id, result.mined.tx, result.mined.ty)) dropId = result.mined.tree || dropId;
    forgetPlacedLog(world, result.mined.tx, result.mined.ty);
    let dropN = 1;
    if (isLeaves(result.mined.id) && meta && meta.fruitChance && Math.random() < meta.fruitChance) {
      spawnDrop(ents, result.mined.tx + 0.5, result.mined.ty + 0.5, 'apple', 1);
    }
    if (oakOf(result.mined.id) === BLOCK.CHEST) {
      const slots = getChest(world.meta, result.mined.tx, result.mined.ty);
      for (const sl of slots) {
        if (sl) spawnDrop(ents, result.mined.tx + 0.5, result.mined.ty + 0.3, sl.id, sl.count);
      }
      removeChest(world.meta, result.mined.tx, result.mined.ty);
    }
    // Break either half of a door and the whole door goes, leaving one item.
    // A lone half is unusable and cannot be mined into anything sensible.
    const door = oakOf(result.mined.id);
    if (door === BLOCK.DOOR || door === BLOCK.DOOR_TOP) {
      const mx = result.mined.tx;
      const my = result.mined.ty;
      const otherY = door === BLOCK.DOOR ? my - 1 : my + 1;
      const otherWanted = inWood(door === BLOCK.DOOR ? BLOCK.DOOR_TOP : BLOCK.DOOR, woodOf(result.mined.id));
      if (getTile(world, mx, otherY) === otherWanted) {
        setTile(world, mx, otherY, BLOCK.AIR);
        gone.push({ x: mx, y: otherY });
      }
      const baseY = door === BLOCK.DOOR ? my : otherY;
      delete world.meta.openDoors[tileKey(mx, baseY)];
      // The top half has no drop of its own, so breaking it still hands back
      // the door the player built.
      if (door === BLOCK.DOOR_TOP) {
        spawnDrop(ents, mx + 0.5, my + 0.5, inWood(BLOCK.DOOR, woodOf(result.mined.id)), 1);
      }
    }
    // Either half of a wide bed takes the whole bed and hands back one.
    const bed = result.mined.bed;
    if (bed) {
      gone.push({ x: result.mined.tx === bed.x ? bed.fx : bed.x, y: bed.y });
      // The foot has no drop of its own.
      if (isBedFoot(result.mined.id)) spawnDrop(ents, result.mined.tx + 0.5, result.mined.ty + 0.5, bed.id, 1);
    }
    // A gate dug out takes its open state with it, so the next one starts shut.
    if (isGate(result.mined.id)) delete world.meta.openDoors[tileKey(result.mined.tx, result.mined.ty)];
    if (isLampPost(result.mined.id)) {
      const top = result.mined.id === BLOCK.LAMP_TOP;
      const otherY = result.mined.ty + (top ? 1 : -1);
      if (getTile(world, result.mined.tx, otherY) === (top ? BLOCK.LAMP_POST : BLOCK.LAMP_TOP)) {
        setTile(world, result.mined.tx, otherY, BLOCK.AIR);
        gone.push({ x: result.mined.tx, y: otherY });
      }
      if (top) spawnDrop(ents, result.mined.tx + 0.5, result.mined.ty + 0.5, BLOCK.LAMP_POST, 1);
    }
    // Any one cell takes the whole portal and hands back one.
    if (isPortal(result.mined.id)) {
      breakPortal(world, result.mined.tx, result.mined.ty, result.mined.id);
      spawnDrop(ents, result.mined.tx + 0.5, result.mined.ty + 0.5, BLOCK.PORTAL, 1);
    }
    if (oakOf(result.mined.id) === BLOCK.HOUSE_SIGN) forgetSign(world.meta, result.mined.tx, result.mined.ty);
    if (oakOf(result.mined.id) === BLOCK.SIGN) {
      clearSignText(world.meta, result.mined.tx, result.mined.ty);
    }
    if (result.mined.id === BLOCK.PLANT_POT) {
      const has = potItem(world, result.mined.tx, result.mined.ty);
      if (has) spawnDrop(ents, result.mined.tx + 0.5, result.mined.ty + 0.3, has, 1);
      setPot(world, result.mined.tx, result.mined.ty, null);
    }
    if (result.mined.id === BLOCK.TORCH) {
      clearTorchFacing(world.meta, result.mined.tx, result.mined.ty);
    }
    if (result.mined.id === BLOCK.LANTERN) {
      clearLanternMode(world.meta, result.mined.tx, result.mined.ty);
    }
    if (dropId != null) {
      spawnDrop(ents, result.mined.tx + 0.5, result.mined.ty + 0.5, dropId, dropN);
    }

    if (isCrop(result.mined.id)) {
      spillCrop(s, result.mined.tx, result.mined.ty, result.mined.id);
    } else if (isCrop(getTile(world, result.mined.tx, result.mined.ty - 1))) {
      // Its soil is gone.
      spillCrop(s, result.mined.tx, result.mined.ty - 1);
    }
    spillSeeds(s, result.mined, wasTall(world, result.mined.tx, result.mined.ty));
    spillVines(s, result.mined.tx, result.mined.ty);

    // Chop the base of a tree and the whole tree comes down. Anything left
    // hanging in the air reads as the game ignoring the tap.
    if (isLog(result.mined.id)) {
      const felled = fellTree(world, result.mined.tx, result.mined.ty);
      for (const t of felled) {
        const fm = BLOCK_META[t.id];
        spawnBurst(s.particles, t.tx + 0.5, t.ty + 0.5, (fm && fm.color) || '#c4a060', 4);
        if (isLeaves(t.id) && fm && fm.fruitChance && Math.random() < fm.fruitChance) {
          spawnDrop(ents, t.tx + 0.5, t.ty + 0.5, 'apple', 1);
        }
        const gives = grown(t.id, t.tx, t.ty) ? result.mined.tree || fm.drops : fm && fm.drops;
        forgetPlacedLog(world, t.tx, t.ty);
        if (gives != null) spawnDrop(ents, t.tx + 0.5, t.ty + 0.5, gives, 1);
        spillSeeds(s, t, false);
        spillVines(s, t.tx, t.ty);
        gone.push({ x: t.tx, y: t.ty });
      }
      if (felled.length) {
        stats.blocksMined += felled.length;
        if (felled.some(t => isLeaves(t.id))) sfxBreak(BLOCK.LEAVES);
      }
    }
    spillDecor(s, gone);

    if (!player.godMode) {
      const worn = player.noWear ? null : auto ? wearTool(inv, auto) : digTool !== 'hand' ? wearSelectedTool(inv) : null;
      if (auto) syncEquippedTool(inv);
      if (worn) {
        sfxToolBreak();
        toast(ui, worn === 'replaced' ? 'Tool broke! Took a spare' : 'Tool broke!');
      }
    }
  }

  if (result.bounce) sfxBounce();
  if (result.puff) {
    spawnBurst(s.particles, player.x, player.y, '#ffffff', 9);
    sfxJump();
    unlockMilestone(world.meta, stats, ui, 'double_jump');
  }

  if (result.hurt) {
    sfxHurt();
    if (result.fall) toast(ui, (!player.noWear && wearArmour(inv)) || 'Ouch — fall damage!');
  }

  // A new tap is a new idea: he no longer heads for a chair. Seated, he gets
  // up first, and a tap on himself is spent on that.
  if (input.tapPlace) {
    s.sitGoal = s.boatGoal = s.huntGoal = null;
    if (player.sit && tapWhileSeated(s, input.tapPlace.tx, input.tapPlace.ty)) input.tapPlace = null;
  }

  // TAP place (short press) — HOLD digs via mineTx
  if (input.tapPlace) {
    const ptx = input.tapPlace.tx;
    const pty = input.tapPlace.ty;
    input.tapPlace = null;

    // Prefab placement cheat: check first, before any other tap handling
    if (ui.pendingPrefab) {
      const prefab = getPrefab(ui.pendingPrefab);
      ui.pendingPrefab = null;
      if (prefab) {
        // Build away from the player, starting at the tapped column. The tap
        // has to be within reach, so a centred build always lands on top of
        // whoever placed it — a castle is 45 wide and would swallow them.
        const away = wrapDeltaX(player.x, Math.floor(ptx) + 0.5);
        const growDir = Math.abs(away) < 0.5 ? (player.facing || 1) : Math.sign(away);
        const result = placePrefab(world, prefab, Math.floor(ptx), Math.floor(pty), { growDir });
        if (result.ok) {
          sfxPlace();
          // Store undo for a single undo action
          ui.lastPrefabUndo = result.undo;
          liftClear(world, player);
          toast(ui, prefab.name + ' built!');
        } else {
          toast(ui, result.reason || 'Can\'t build there');
        }
      }
      return; // Consume the tap; don't continue to other handlers
    }

    // Old Bramble is big: a tap anywhere on it is a swing at it.
    if (s.bramble?.tapped(ptx, pty)) {
      swingAt(s, s.bramble.b);
    } else if (s.fishing && !findMobAtTile(ents, player, ptx, pty)) {
      // With the line out, a tap anywhere is the pull.
      pullLine(s);
    } else {
    const slot = selectedSlot(inv);
    const tid = getTile(world, ptx, pty);
    // A tapped chair, bed or slope is what Turn works on next.
    const had = ui.turnTarget;
    ui.turnTarget = isTurnable(tid) ? { x: wrapX(ptx), y: pty, left: TURN_PICKED } : null;
    // Tapped again, it is let go of.
    if (had && ui.turnTarget && had.x === ui.turnTarget.x && had.y === pty) ui.turnTarget = null;
    // Prefer combat when the tap is on/near a mob (click enemy to hit — no Attack button required)
    let mobAtTap = findMobAtTile(ents, player, ptx, pty);
    const tileMeta = BLOCK_META[tid];
    const tapDist = Math.hypot(wrapDeltaX(player.x, ptx + 0.5), (player.y - 0.8) - (pty + 0.5));
    // Doors / chests / beds / etc. — tap to use (no Use button on touch)
    const canInteractTap = !!(tileMeta && tileMeta.interact && tapDist <= 2.8);

    const kids = ui.controlMode === 'kids';
    let animal = mobAtTap && mobAtTap.hostile ? null : findAnimalAtTile(ents, ptx, pty, inv, world.meta.clock);
    // With a block to put there, a harmless creature is not the target: it
    // will hop aside. Friends, and food it likes, are dealt with as ever.
    if ((mobAtTap || animal) && !(mobAtTap && mobAtTap.hostile) && !player.inBoat
        && !(animal && (animal.tame || likes(animal.kind, slot && slot.id)))
        && slot && isBlockItem(slot.id)
        && tryPlace(player, world, ptx, pty, slot.id, chosenTurn(ui, slot.id), true)) {
      mobAtTap = animal = null;
    }
    // A wall goes up behind a harmless creature: nobody has to move.
    if ((mobAtTap || animal) && !(mobAtTap && mobAtTap.hostile) && !player.inBoat
        && !(animal && animal.tame) && slot && isWallItem(slot.id)
        && (kids || wallInReach(player, ptx, pty))) {
      const plan = planWallTap(world, ptx, pty, slot.id);
      if (plan && (plan.action !== 'none' || (input.kidsQueue || []).length)) mobAtTap = animal = null;
    }

    if (!(mobAtTap && mobAtTap.hostile) && folkTap(s, ptx, pty)) {
      // Handled: a chat, or he is on his way over.
    } else if (eggTap(s, ptx, pty, slot, mobAtTap)) {
      // Handled: hatched (beside whatever is there), or he is on his way over.
    } else if (animal && animalTap(s, animal)) {
      // Handled: fed, gave something, or he is on his way over.
    } else if (!mobAtTap && !animal && !player.inBoat && isForestStone(tid)) {
      stoneTap(s, ptx, pty);
    } else if (!mobAtTap && !animal && !canInteractTap && slot && slot.id === ROD && !player.ride
        && castAt(s, planCast(world, player, ptx, pty))) {
      // Handled: cast, or told why not.
    } else if (!mobAtTap && !player.inBoat && potTap(s, ptx, pty, slot)) {
      // Handled: a plant went into a pot, or came out.
    } else if (!mobAtTap && !player.inBoat && cropTap(s, ptx, pty, slot)) {
      // Handled: planted, picked, or said how it is getting on.
    } else if (!mobAtTap && !player.inBoat && wallTap(s, ptx, pty, slot)) {
      // Handled: a wall went up, came down, or was queued.
    } else if (!mobAtTap && !animal && !player.inBoat && seatTap(s, ptx, pty, slot)) {
      // Handled: sat down, is on his way, or was told why not.
    } else if (!mobAtTap && !animal && slot && slot.id === 'grapple_hook' && blocksWay(world, ptx, pty)
        && !(tileMeta && tileMeta.interact)) {
      // With the hook in hand a tap on a block means hook, never dig.
      throwHook(s, planGrapple(world, player, ptx, pty));
    } else if (kids) {
      // ── Kids command staging (Blockheads-style queue) ──
      // Tap far/near anything to queue work; character walks and does it.
      if ((mobAtTap || (animal && !animal.tame)) && tapDist < 2.8) {
        swingAt(s, mobAtTap || animal);
      } else if (tileMeta && tileMeta.interact) {
        const base = portalBase(world, ptx, pty);
        const r = queueUse(input, ptx, base ? base.y : pty);
        toast(ui, r === 'cancel' ? 'Canceled use' : r === 'full' ? 'Too many jobs' : 'Will use that');
      } else if (slot && slot.id === 'boat') {
        boatTap(s, ptx, pty);
      } else if (player.inBoat) {
        handleUse(s, true);
      } else if (slot && (slot.id === 'bucket' || slot.id === 'bucket_water')) {
        const r = tryBucket(inv, world, player, ptx, pty);
        if (r) {
          if (r.ok) { sfxSplash(); toast(ui, r.msg); }
          else toast(ui, r.reason);
        } else {
          setMoveTarget(input, ptx, pty);
        }
      } else if (slot && slot.id === BLOCK.PORTAL && tid === BLOCK.AIR && portalProblem(world, ptx, pty)) {
        toast(ui, portalProblem(world, ptx, pty));
      } else if (slot && (tid === BLOCK.AIR || tid === BLOCK.WATER) && !(input.kidsQueue || []).length
          && noBedRoom(world, slot.id, ptx, pty, chosenTurn(ui, slot.id))) {
        // Queued jobs may be about to make the room, so only with none.
        toast(ui, NO_BED_ROOM);
      } else if (slot && isBlockItem(slot.id) && (tid === BLOCK.AIR || tid === BLOCK.WATER
          || isAttachableBlock(slot.id))) {
        // Stage a build (or cancel if same tile already staged)
        // If already in reach, place immediately for snappy building
        if (tapDist <= (player.reach || REACH)) {
          const placed = placeBlock(s, ptx, pty, slot.id, chosenTurn(ui, slot.id));
          if (placed === IN_WAY) {
            // Already said who.
          } else if (placed) {
            if (!freeBlocks(player)) consumePlaced(inv, slot.id);
            afterPlaced(s, slot.id, placed);
          } else {
            const r = queuePlace(input, ptx, pty, slot.id, chosenTurn(ui, slot.id));
            toast(ui, r === 'cancel' ? 'Canceled build' : r === 'full' ? 'Too many jobs' : 'Will build there');
          }
        } else {
          const r = queuePlace(input, ptx, pty, slot.id, chosenTurn(ui, slot.id));
          toast(ui, r === 'cancel' ? 'Canceled build' : r === 'full' ? 'Too many jobs' : 'Will build there');
        }
      } else if (!(slot && slot.id === ROD) && tid !== BLOCK.AIR && tid !== BLOCK.WATER && BLOCK_META[tid]
          && BLOCK_META[tid].mine > 0 && BLOCK_META[tid].mine < 50) {
        // Stage dig on solid blocks (tap again to cancel). A tap never digs what
        // somebody built: that takes a hold.
        const r = isFixed(world, ptx, pty) ? 'fixed' : isBuilt(world, ptx, pty) && !mineQueued(input, ptx, pty)
          ? 'built' : queueMine(input, world, ptx, pty);
        if (r === 'fixed') toast(ui, 'The Forest Stone stands on this');
        else if (r === 'built') {
          if (ui.turnTarget) toast(ui, 'Press Turn · hold it to dig it up');
          else if (!isTurnable(tid)) toast(ui, 'Hold it to dig it up');
        } else if (r === 'set') {
          if (!ui._kidsMineToast) {
            ui._kidsMineToast = true;
            toast(ui, 'Will dig that — tap more to queue');
          }
        } else if (r === 'cancel') {
          toast(ui, 'Canceled dig');
        } else if (r === 'full') {
          toast(ui, 'Too many jobs');
        }
      } else if (slot && isArmour(slot.id) && tapDist < 1.5) {
        wearHeld(s);
      } else if (slot && slot.id === 'heart_crystal' && tapDist < 1.5) {
        useHeldCrystal(s);
      } else if (slot && slot.id === 'firework' && tapDist < 1.5) {
        useFirework(s);
      } else if (slot && isFood(slot.id) && tapDist < 1.5) {
        const ate = tryEat(inv, player);
        if (ate && ate.ok) {
          sfxEat();
          toast(ui, ateWords(ate.food));
        }
      } else if (isHostileNearPlayer(ents, player, 2.2) && tapDist < 2.5) {
        doPlayerAttack(s);
      } else {
        // Walk there
        const r = setMoveTarget(input, ptx, pty);
        if (r === 'set' && !ui._kidsGoToast) {
          ui._kidsGoToast = true;
          toast(ui, 'Walking there — tap blocks to dig · pick blocks to build');
        } else if (r === 'cancel') {
          toast(ui, 'Canceled walk');
        }
      }
    } else if (mobAtTap || (animal && !animal.tame)) {
      swingAt(s, mobAtTap || animal);
    } else if (canInteractTap) {
      if (!openPortalAt(s, ptx, pty) && !openHouseAt(s, ptx, pty)) handleUse(s, true, tappedHatch(world, ptx, pty));
    } else if (slot && slot.id === 'boat') {
      boatTap(s, ptx, pty);
    } else if (player.inBoat && (tid === BLOCK.AIR || tid === BLOCK.WATER || isSolid(world, ptx, pty))) {
      handleUse(s, true);
    } else if (slot && (slot.id === 'bucket' || slot.id === 'bucket_water')) {
      const r = tryBucket(inv, world, player, ptx, pty);
      if (r) {
        if (r.ok) { sfxSplash(); toast(ui, r.msg); }
        else toast(ui, r.reason);
      }
    } else if (slot && isBlockItem(slot.id)) {
      let placed = placeBlock(s, ptx, pty, slot.id, chosenTurn(ui, slot.id));
      if (placed === IN_WAY) placed = false;
      else if (!placed && slot.id === BLOCK.PORTAL) toast(ui, portalProblem(world, ptx, pty) || 'Too far away');
      if (!placed && noBedRoom(world, slot.id, ptx, pty, chosenTurn(ui, slot.id))) toast(ui, NO_BED_ROOM);
      if (placed) {
        if (!freeBlocks(player)) consumePlaced(inv, slot.id);
        afterPlaced(s, slot.id, placed);
      }
    } else if (slot && isArmour(slot.id) && !isHostileNearPlayer(ents, player, 2.8)) {
      wearHeld(s);
    } else if (slot && slot.id === 'heart_crystal' && !isHostileNearPlayer(ents, player, 2.8)) {
      useHeldCrystal(s);
    } else if (slot && slot.id === 'firework' && !isHostileNearPlayer(ents, player, 2.8)) {
      useFirework(s);
    } else if (slot && isFood(slot.id) && tid !== BLOCK.AIR && tid !== BLOCK.WATER) {
      // ignore
    } else if (slot && isFood(slot.id)) {
      const ate = tryEat(inv, player);
      if (ate && ate.ok) {
        sfxEat();
        toast(ui, ateWords(ate.food));
        unlockMilestone(world.meta, stats, ui, 'fed');
      }
    } else if (
      tid === BLOCK.AIR || tid === BLOCK.WATER || isLeaves(tid)
      || (slot && isTool(slot.id))
      || !slot
    ) {
      if (isHostileNearPlayer(ents, player, 2.8) || (slot && isWeapon(slot.id))) {
        doPlayerAttack(s);
      }
    }
    }
  }

  // Gravity after mine
  if (result.mined) {
    scheduleGravityNear(world, result.mined.tx, result.mined.ty, 8);
  }
}

function promptStep(s) {
  const { world, player, inv, input, ui, ents } = s;

  // Interact prompt + big touch action (iPad has no F / X keys)
  const hit = nearInteract(world, world.meta, player.x, player.y);
  const slot = selectedSlot(inv);
  const touch = !!ui.showTouch;
  const kids = ui.controlMode === 'kids';
  const hostileNear = isHostileNearPlayer(ents, player, 2.8);

  const berth = slot && slot.id === 'boat' && !player.ride && !player.inBoat ? boatSpot(world, player) : null;

  // Context button for pure touch: Use / Eat / Hit / Boat
  ui.touchAct = null;
  const chat = talkTarget(s, hit);
  if (touch || kids) {
    if (player.sit) {
      ui.touchAct = slot && isFood(slot.id) ? { kind: 'eat', label: 'Eat' } : { kind: 'use', label: 'Get up' };
    } else if (player.ride) {
      ui.touchAct = { kind: 'use', label: 'Get off' };
    } else if (s.fishing) {
      ui.touchAct = s.fishing.state === 'bite' ? { kind: 'eat', label: 'Pull!' } : { kind: 'use', label: 'Reel in' };
    } else if (chat) {
      ui.touchAct = { kind: 'use', label: 'Talk' };
    } else if (hit) {
      let label = 'Use';
      if (hit.kind === 'door') label = isDoorOpen(world.meta, hit.x, hit.y) ? 'Close' : 'Open';
      else if (hit.kind === 'chest') label = 'Chest';
      else if (hit.kind === 'bed') label = 'Sleep';
      else if (hit.kind === 'furnace') label = 'Smelt';
      else if (hit.kind === 'campfire') label = 'Warm';
      else if (hit.kind === 'craft') label = 'Craft';
      else if (hit.kind === 'portal') label = 'Travel';
      else if (hit.kind === 'house') label = 'Check';
      else if (hit.kind === 'foreststone') label = 'Touch';
      ui.touchAct = { kind: 'use', label };
    } else if (ripeNear(world, player)) {
      ui.touchAct = { kind: 'use', label: 'Pick' };
    } else if (slot && isSpawnEgg(slot.id)) {
      ui.touchAct = { kind: 'use', label: 'Hatch' };
    } else if (!player.inBoat && animalPrompt(s)) {
      ui.touchAct = { kind: 'use', label: animalPrompt(s) };
    } else if (slot && slot.id === ROD && castSpot(world, player)) {
      ui.touchAct = { kind: 'use', label: 'Cast' };
    } else if (player.inBoat) {
      ui.touchAct = { kind: 'use', label: 'Leave' };
    } else if (berth && berth.ok) {
      ui.touchAct = { kind: 'use', label: 'Launch', boat: true };
    } else if (slot && slot.id === 'grapple_hook' && hookTarget(world, player, input.up)) {
      ui.touchAct = { kind: 'use', label: 'Hook' };
    } else if (slot && slot.id === 'heart_crystal') {
      ui.touchAct = { kind: 'use', label: 'Use' };
    } else if (slot && slot.id === 'firework') {
      ui.touchAct = { kind: 'use', label: 'Launch' };
    } else if (slot && isFood(slot.id)) {
      ui.touchAct = { kind: 'eat', label: 'Eat' };
    } else if (chairForUse(s)) {
      ui.touchAct = { kind: 'use', label: 'Sit' };
    } else if (hostileNear && !ui.showTouch) { // touch has its own HIT button
      ui.touchAct = { kind: 'attack', label: 'Hit' };
    }
  }

  if (s.fishing) {
    const bite = s.fishing.state === 'bite';
    ui.prompt = bite ? (touch ? 'Pull! Tap now' : 'Pull! F or click now')
      : 'Wait for the float to dip';
  } else if (kids) {
    // Only say something when there IS something to say. The idle "tap to walk"
    // line sat permanently across the middle of the play area and repeated the
    // KIDS MODE chip word for word.
    // Queued jobs say nothing here: the line covered him and the block, and the marks show them.
    const onHatch = !chat && hit && hit.kind === 'door' && isTrapDoor(hit.id);
    ui.prompt = ui.touchAct ? (onHatch ? ui.touchAct.label + ' trap door · tap it or the button'
      : 'Tap ' + ui.touchAct.label + ' button · or tap the world')
      : berth ? (berth.why === NEED_WATER ? 'Tap water to launch the boat' : berth.why) : null;
  } else if (player.sit) {
    ui.prompt = touch ? 'Tap Get up, or tap away' : slot && isFood(slot.id) ? 'F · Eat' : 'F · Get up';
  } else if (player.ride) {
    ui.prompt = touch ? 'Tap Get off to climb down' : 'F · Get off';
  } else if (chat) {
    ui.prompt = touch ? 'Tap Talk' : 'F / Tap · Talk';
  } else if (hit) {
    ui.prompt = touch
      ? (hit.kind === 'door' && isTrapDoor(hit.id)
        ? (isDoorOpen(world.meta, hit.x, hit.y) ? 'Close' : 'Open') + ' trap door · tap it or the button'
        : 'Tap ' + (ui.touchAct ? ui.touchAct.label : 'Use') + ' or tap the block')
      : ((hit.kind === 'door' ? 'F / Tap · ' + (isDoorOpen(world.meta, hit.x, hit.y) ? 'Close ' : 'Open ') + (isTrapDoor(hit.id) ? 'trap door' : isGate(hit.id) ? 'gate' : 'door')
        : hit.kind === 'chest' ? 'F / Tap · Open chest'
        : hit.kind === 'bed' ? 'F / Tap · Sleep'
        : hit.kind === 'furnace' ? 'F / Tap · Furnace'
        : hit.kind === 'campfire' ? 'F / Tap · Warm up'
        : hit.kind === 'craft' ? 'F / Tap · Craft'
        : hit.kind === 'portal' ? 'F / Tap · Portal'
        : hit.kind === 'house' ? 'F / Tap · Check the house'
        : hit.kind === 'foreststone' ? 'F / Tap · Touch the stone'
        : 'F / Tap · Use'));
  } else if (!touch && slot && isSpawnEgg(slot.id) && !ripeNear(world, player)) {
    ui.prompt = 'F / Tap · Hatch';
  } else if (!touch && animalPrompt(s)) {
    ui.prompt = 'F / Tap · ' + animalPrompt(s);
  } else if (touch) {
    ui.prompt = ui.touchAct
      ? ('Tap ' + ui.touchAct.label)
      : berth ? berth.why
      : slot && slot.id === ROD ? 'Tap water to cast'
      : slot && isWallItem(slot.id) ? 'Tap to put up a wall · tap it again to take it down'
      : slot && isSeed(slot.id) ? 'Tap grass or dirt to plant'
      : slot && isSpawnEgg(slot.id) ? 'Tap a spot to hatch it'
      : (slot && isBlockItem(slot.id)
        ? 'Tap to place · hold to dig · stick to move'
        : 'Stick to move · hold to dig · tap enemies');
  } else {
    ui.prompt = ripeNear(world, player) ? 'F / Tap · Pick'
      : slot && slot.id === ROD ? 'F / Tap water · Cast'
      : berth ? (berth.ok ? 'F / Tap water · Launch boat' : berth.why)
      : player.inBoat ? 'F · Leave boat'
      : slot && isFood(slot.id) ? 'F · Eat'
      : chairForUse(s) ? 'F / Tap · Sit'
      : slot && isWallItem(slot.id) ? 'Tap to put up a wall · tap it again to take it down'
      : slot && isSeed(slot.id) ? 'Tap grass or dirt to plant'
      : slot && (slot.id === 'bucket' || slot.id === 'bucket_water') ? 'Tap to use bucket'
      : slot && isAttachableBlock(slot.id) ? 'Tap wall/floor to place · hold to dig'
      : slot && isBlockItem(slot.id) ? 'Tap empty tile to place · hold to dig'
      : 'Hold to dig · tap enemies to fight';
  }
}

/** Endless Blocks, and Creative: putting something down uses nothing up. */
const freeBlocks = (player) => !!(player.godMode || player.endless);
/** Seconds of growth Fast Crops adds each second. */
const FAST_CROP_SECS = 60;

/** The world clock follows the sun, so sleeping and menus count as they should. */
function farmStep(s, dt) {
  const gone = s._clockAt == null ? 0 : (s.timeOfDay - s._clockAt + 1) % 1;
  if (s._clockAt != null) countDay(s.world.meta, s._clockAt, s.timeOfDay);
  s._clockAt = s.timeOfDay;
  advanceClock(s.world, gone * DAY_LEN);
  // With the Stop Time cheat the sun holds still but things still grow.
  if (s.cheat && s.cheat.stoptime) advanceClock(s.world, dt);
  remindAtDusk(s);
  s.tendT = (s.tendT || 0) - dt;
  if (s.tendT > 0) return;
  s.tendT = 1;
  if (s.cheat && s.cheat.fastcrops) hurryCrops(s.world, s.player.x, FAST_CROP_SECS);
  for (const p of tendCrops(s.world, s.player.x, !!(s.dbg && s.dbg.dry))) dropAll(s, p.x, p.y, p.drops);
}

function remindAtDusk(s) {
  const meta = s.world.meta;
  if (!meta.duskHint) return;
  const hasBed = !!(meta.milestones && meta.milestones.first_bed) || s.player.spawnX != null
    || s.inv.hotbar.concat(s.inv.bag).some(slot => slot && isBed(slot.id));
  const words = duskReminder(meta, s.timeOfDay, s.ui.creative, hasBed);
  if (words) toast(s.ui, words);
}

function dropAll(s, x, y, drops) {
  for (const [id, n] of drops) spawnDrop(s.ents, x + 0.5, y + 0.5, id, n);
}

function potTap(s, tx, ty, slot) {
  const { world, player, inv, ui } = s;
  if (getTile(world, tx, ty) !== BLOCK.PLANT_POT) return false;
  const has = potItem(world, tx, ty);
  const give = slot && slot.id !== 'hand' ? slot.id : null;
  if (!has && !canPot(give)) return false;
  if (has && give != null && !canPot(give)) {
    toast(ui, 'Use an empty hand to take the plant out');
    return true;
  }
  if (Math.hypot(wrapDeltaX(player.x, tx + 0.5), (player.y - 0.8) - (ty + 0.5)) > 4.2) {
    toast(ui, 'Get closer to the pot');
  } else if (has && give != null) {
    toast(ui, 'The pot is full');
  } else if (has) {
    if (!freeBlocks(player) && addItem(inv, has, 1) !== 0) toast(ui, 'Your bag is full');
    else { setPot(world, tx, ty, null); sfxPickup(); }
  } else {
    setPot(world, tx, ty, give);
    if (!freeBlocks(player)) consumePlaced(inv, give);
    sfxPlace(BLOCK.PLANT_POT);
  }
  return true;
}

function spillCrop(s, x, y, was) {
  dropAll(s, x, y, uproot(s.world, x, y, was));
}

function spillVines(s, x, y) {
  for (const row of dropVines(s.world, x, y)) spawnDrop(s.ents, x + 0.5, row + 0.5, BLOCK.VINE, 1);
}

function spillSeeds(s, at, tall) {
  dropAll(s, at.tx, at.ty, seedDrops(at.id, tall).map(id => [id, 1]));
}

/** A ripe crop within arm's reach, for the use key. */
function ripeNear(world, player) {
  let best = null;
  let bestD = 1.8;
  for (let dy = -2; dy <= 1; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const x = wrapX(Math.floor(player.x) + dx);
      const y = Math.floor(player.y - 0.5) + dy;
      const id = getTile(world, x, y);
      const d = Math.hypot(wrapDeltaX(player.x, x + 0.5), (player.y - 0.5) - (y + 0.5));
      if (isCrop(id) && !isSapling(id) && d <= bestD && isRipe(world, x, y)) {
        best = { x, y };
        bestD = d;
      }
    }
  }
  return best;
}

function pickCrop(s, tx, ty) {
  const { world, inv, ui } = s;
  const x = wrapX(Math.floor(tx));
  const y = Math.floor(ty);
  const r = harvest(inv, world, x, y);
  if (!r.ok) {
    toast(ui, r.why);
    return;
  }
  sfxPickup();
  spawnBurst(s.particles, x + 0.5, y + 0.5, '#7dd35a', 8);
  unlockMilestone(world.meta, s.stats, ui, 'first_crop');
  toast(ui, 'Picked ' + r.got.map(([id, n]) => n + ' ' + itemName(id)).join(', '));
  syncEquippedTool(inv);
}

function plantSeed(s, tx, ty, seed) {
  const { world, player, inv, ui } = s;
  if (countItem(inv, seed) < 1 && !player.godMode) {
    toast(ui, 'No more ' + itemName(seed));
    return;
  }
  const spot = plantSpot(world, tx, ty);
  if (!spot || !plant(world, spot.x, spot.y, seed)) {
    toast(ui, 'Plant on grass or dirt');
    return;
  }
  if (!freeBlocks(player)) consumePlaced(inv, seed);
  sfxPlace(BLOCK.DIRT);
  spawnBurst(s.particles, spot.x + 0.5, spot.y + 0.9, '#8b5a2b', 5);
  syncEquippedTool(inv);
}

/** A tap on a crop, or with a seed in hand. False when it means something else. */
function cropTap(s, tx, ty, slot) {
  const { world, player, input, ui } = s;
  const x = wrapX(Math.floor(tx));
  const y = Math.floor(ty);
  const id = getTile(world, x, y);
  const kids = ui.controlMode === 'kids';
  if (isCrop(id)) {
    if (slot && isWallItem(slot.id)) return false;
    if (!isSapling(id) && isRipe(world, x, y)) {
      if (wallInReach(player, x, y)) pickCrop(s, x, y);
      else if (kids) toast(ui, queueUse(input, x, y) === 'cancel' ? 'Canceled' : 'Will pick that');
      else toast(ui, 'Too far away');
    } else {
      toast(ui, !isSapling(id) ? BLOCK_META[id].name + ': still growing'
        : isRipe(world, x, y) ? 'Sapling needs more room to grow' : 'Sapling: still growing');
      // Walking through a field must not stop at every plant.
      if (kids) setMoveTarget(input, x, y);
    }
    return true;
  }
  if (!slot || !isSeed(slot.id)) return false;
  const spot = plantSpot(world, x, y);
  if (!spot) return false;
  const near = wallInReach(player, spot.x, spot.y);
  const queued = kids && (input.kidsQueue || []).some(a => a.kind === 'place' && a.tx === spot.x && a.ty === spot.y);
  if (near && !queued) plantSeed(s, spot.x, spot.y, slot.id);
  else if (kids) {
    const r = queuePlace(input, spot.x, spot.y, slot.id);
    toast(ui, r === 'cancel' ? 'Canceled planting' : r === 'full' ? 'Too many jobs' : 'Will plant there');
  } else toast(ui, 'Too far away');
  return true;
}

/** Long enough to never expire in play, and finite so it survives a JSON save. */
const BOAT_DROP_LIFE = 1e9;
/** How long he is drawn hopping from where he stood into the boat. */
const BOAT_HOP_SEC = 0.3;

const menuOpen = (ui) => !!(ui.craftOpen || ui.bagOpen || ui.chestOpen || ui.creativeOpen
  || ui.portalOpen || ui.folkOpen || ui.awardsOpen || ui.mapOpen || ui.signEdit);

function stopFishing(s) {
  s.fishing = null;
  s.ui.fishing = null;
}

/** False when the tap was not about water. */
function castAt(s, plan) {
  if (!plan) return false;
  const { player, inv, ui, input } = s;
  if (!plan.ok) { toast(ui, plan.why); return true; }
  clearKidsQueue(input);
  input.moveTarget = null;
  player.vx = 0;
  player.facing = wrapDeltaX(player.x, plan.tx + 0.5) < 0 ? -1 : 1;
  s.fishing = ui.fishing = startFishing(plan, inv, player);
  scareFish(s.ents, plan.tx + 0.5, plan.ty, 2);
  sfxPlace();
  return true;
}

/** A tap, a click or F while the line is out. */
function pullLine(s) {
  const f = s.fishing;
  const what = pull(f);
  if (!what) return;
  stopFishing(s);
  if (what === 'early') { toast(s.ui, 'Not yet! Wait for the float to dip'); return; }
  const { world, player, inv, ui, stats, ents } = s;
  const got = rollCatch(f, s.fishStock);
  const { rest, worn } = landCatch(inv, f, got, player.noWear);
  syncEquippedTool(inv);
  if (rest > 0) {
    spawnDrop(ents, player.x, player.y - 0.5, got.id, rest);
    ents.drops[ents.drops.length - 1].life = BOAT_DROP_LIFE;
  }
  if (got.type === 'fish') {
    unlockMilestone(world.meta, stats, ui, 'first_catch');
    if (got.kind === 'blue') unlockMilestone(world.meta, stats, ui, 'big_blue');
  }
  let msg = got.type === 'fish'
    ? (got.kind === 'blue' ? 'A Big Blue Fish! That is two fish!'
      : got.kind === 'orange' ? 'You caught an Orange Fish!' : 'You caught a Silver Fish!')
    : got.type === 'treasure' ? 'Treasure! ' + itemName(got.id) + '!'
    : 'You fished up: ' + itemName(got.id) + (got.shy ? '. The fish are shy, wait a bit.' : '.');
  if (rest > 0) msg += ' Bag full, it is at your feet.';
  if (worn) {
    sfxToolBreak();
    msg += worn === 'replaced' ? ' Took a spare rod.' : ' Your rod wore out.';
  }
  // Said here, or the new-recipe line would cover the catch.
  const found = learnFromInventory(world.meta, inv);
  if (found.length && !ui.creative) msg += ' ' + unlockMessage(found);
  toast(ui, msg);
  sfxSplash();
  sfxPickup();
  spawnBurst(s.particles, f.tx + 0.5, f.ty + 0.1, '#dff4ff', 10);
  scareFish(ents, f.tx + 0.5, f.ty);
}

function fishStep(s, dt) {
  const { world, player, inv, ui, ents } = s;
  if (!(s.dbg && s.dbg.freeze)) updateFish(ents, world, player, dt);
  // Jumping in frightens them.
  const wet = !!(player.swimming || player.inBoat);
  if (wet && !s.wasWet) scareFish(ents, player.x, player.y);
  s.wasWet = wet;
  refillStock(s.fishStock || (s.fishStock = makeStock()), dt);
  const f = s.fishing;
  if (!f) return;
  if (lineLost(f, world, inv, player)) { stopFishing(s); return; }
  const what = stepFishing(f, dt, ui.controlMode === 'kids');
  if (what === 'bite') {
    sfxSplash();
    spawnBurst(s.particles, f.tx + 0.5, f.ty + 0.1, '#dff4ff', 8);
  } else if (what === 'missed') {
    stopFishing(s);
    toast(ui, 'It got away. Try again!');
  }
}

function dropBoatAtFeet(s) {
  spawnDrop(s.ents, s.player.x, s.player.y - 0.5, 'boat', 1);
  s.ents.drops[s.ents.drops.length - 1].life = BOAT_DROP_LIFE;
  toast(s.ui, 'Bag full - boat is on the ground');
}

export function handleUse(s, tapped, want) {
  if (s.fishing && !tapped) { pullLine(s); return; }
  // F and the big button: eat what is in hand, otherwise get up.
  if (s.player.sit && !tapped) {
    const held = selectedSlot(s.inv);
    if (held && isFood(held.id)) eatSelected(s);
    else standUp(s.player);
    return;
  }
  // F and the big button get off; a tap on a thing still uses it.
  if (s.player.ride && !tapped) { getOff(s.world, s.player); return; }
  const { world, player, inv, ui, stats } = s;
  // Prefer eat if food selected and no interact
  const hit = want && want.hatch ? { ...want.hatch, kind: 'door', id: getTile(world, want.hatch.x, want.hatch.y) }
    : nearInteract(world, world.meta, player.x, player.y);

  const chat = !tapped && talkTarget(s, hit);
  if (chat) {
    openTalk(s, chat);
    return;
  }
  if (hit && hit.kind === 'house') {
    openHouseAt(s, hit.x, hit.y);
    return;
  }
  if (hit && hit.kind === 'foreststone') {
    touchStone(s);
    return;
  }
  if (hit && hit.kind === 'door' && isTrapDoor(hit.id)) {
    workHatch(s, hit.x, hit.y);
    return;
  }
  if (hit && hit.kind === 'door') {
    const open = toggleDoor(world.meta, hit.x, hit.y);
    sfxDoor(open);
    toast(ui, (isGate(hit.id) ? 'Gate ' : 'Door ') + (open ? 'opened' : 'closed'));
    return;
  }
  if (hit && hit.kind === 'portal') {
    openPortalAt(s, hit.x, hit.y);
    return;
  }
  if (hit && hit.kind === 'sign') {
    // The editor is DOM, not canvas: a child needs the device's own keyboard,
    // and there is no on-canvas one to give them.
    ui.signEdit = { x: hit.x, y: hit.y, text: getSignText(world.meta, hit.x, hit.y) };
    return;
  }
  if (hit && hit.kind === 'chest') {
    const found = !!(world.meta.treasure && world.meta.treasure[tileKey(hit.x, hit.y)]);
    if (found) unlockMilestone(world.meta, stats, ui, 'treasure');
    delete world.meta.treasure[tileKey(hit.x, hit.y)];
    closeWindows(ui);
    ui.chestOpen = { x: hit.x, y: hit.y, slots: getChest(world.meta, hit.x, hit.y) };
    sfxChest();
    toast(ui, 'Chest open — move items with taps');
    return;
  }
  if (hit && hit.kind === 'bed') {
    if (player.ride) { toast(ui, 'Get off the donkey to sleep'); return; }
    const r = trySleep(player, world, s.timeOfDay, { x: hit.x, y: hit.y }, hit.id);
    if (r.ok) {
      s.timeOfDay = r.timeOfDay;
      if (typeof sfxSleep === 'function') sfxSleep(); else sfxCraft();
      // Counted first, so their banners do not cover the sleep message.
      unlockMilestone(world.meta, stats, ui, 'first_bed');
      unlockMilestone(world.meta, stats, ui, 'survived_night');
      if (hit.id === BLOCK.GOLD_BED) unlockMilestone(world.meta, stats, ui, 'gold_bed');
      // Hatched mobs are gone by morning, as the night ones are.
      s.ents.hostiles = s.ents.hostiles.filter(h => !h.egg);
      toast(ui, r.msg);
    } else {
      toast(ui, r.reason || 'Can\'t sleep');
    }
    return;
  }
  if (hit && hit.kind === 'campfire') {
    player.hp = Math.min(player.maxHp, player.hp + 8);
    player.energy = Math.min(player.maxEnergy, player.energy + 25);
    player.hunger = Math.min(player.maxHunger, player.hunger + 5);
    sfxCraft();
    toast(ui, 'Warmed by the campfire');
    unlockMilestone(world.meta, stats, ui, 'first_campfire');
    return;
  }
  if (hit && (hit.kind === 'furnace' || hit.kind === 'craft')) {
    closeWindows(ui);
    ui.craftOpen = true;
    resetCraft(ui);
    if (hit.kind === 'furnace') {
      ui.craftTab = 'smelt';
      toast(ui, 'Furnace — smelt ores into ingots');
    } else {
      // Full workbench: show everything, start on tools
      ui.craftTab = 'all';
      ui.benchAt = { x: hit.x, y: hit.y };
      toast(ui, itemName(hit.id) + ' — all recipes');
    }
    return;
  }

  const ripe = ripeNear(world, player);
  if (ripe) {
    pickCrop(s, ripe.x, ripe.y);
    return;
  }

  // The use button or F, with an egg in hand: just ahead of him.
  const held = selectedSlot(inv);
  if (!tapped && held && isSpawnEgg(held.id)) {
    hatchAt(s, player.x + (player.facing < 0 ? -1.6 : 1.6), player.y - 0.5, held.id, 3);
    return;
  }

  const animal = !player.inBoat && nearAnimal(s.ents, player, s.inv, world.meta.clock);
  if (animal && doAnimal(s, animal)) return;

  if (!tapped && !player.ride && selectedSlot(inv) && selectedSlot(inv).id === ROD) {
    const plan = castSpot(world, player);
    if (plan) { castAt(s, plan); return; }
  }

  // Boat
  if (player.ride) {
    const held = selectedSlot(inv);
    if (held && held.id === 'boat') { toast(ui, 'Get off the donkey first'); return; }
  } else if (player.inBoat) {
    const left = tryDismountBoat(player, inv);
    if (left) {
      // Cleared here so the shore recovery in gameUpdate can't hand out a second.
      s._hadBoat = false;
      if (left.stowed) toast(ui, 'Left the boat');
      else dropBoatAtFeet(s);
      return;
    }
  } else {
    const holding = selectedSlot(inv) && selectedSlot(inv).id === 'boat';
    const boat = launchBoat(s, want);
    if (boat) {
      if (!boat.ok && holding) toast(ui, boat.reason);
      if (boat.ok || holding) return;
    }
  }

  const chair = !tapped && chairForUse(s);
  if (chair) {
    goSit(s, chair.x, chair.y);
    return;
  }

  if (!tapped && selectedSlot(inv) && selectedSlot(inv).id === 'grapple_hook') {
    const plan = hookTarget(world, player, s.input && s.input.up);
    throwHook(s, plan || { ok: false, why: 'Face a high block to hook it' });
    return;
  }

  if (wearHeld(s) || useHeldCrystal(s) || useFirework(s)) return;
  eatSelected(s);
}

function throwHook(s, plan) {
  const { world, player, ui, input, stats } = s;
  if (!plan.ok) { toast(ui, plan.why); return; }
  clearKidsQueue(input);
  input.moveTarget = null;
  startGrapple(player, plan);
  sfxPlace();
  unlockMilestone(world.meta, stats, ui, 'first_hook');
}

function eatSelected(s) {
  const ate = tryEat(s.inv, s.player);
  if (ate) announceMeal(s, ate);
}

function announceMeal(s, ate) {
  const { world, ui, stats } = s;
  if (ate.ok) {
    sfxEat();
    toast(ui, ateWords(ate.food));
    unlockMilestone(world.meta, stats, ui, 'fed');
  } else toast(ui, ate.reason);
}

const ateWords = (food) => (food.leaves ? 'Drank ' : 'Ate ') + food.name;

/** Feed it or take its gift. False when there is nothing gentle to do. */
function doAnimal(s, a) {
  const r = useAnimal(s.ents, s.world, a, s.inv, s.player);
  if (!r) return false;
  if (r.ride) return rideDonkey(s, a);
  if (r.ok) { sfxPickup(); sfxCreature(a.kind); }
  if (r.msg) toast(s.ui, r.msg);
  return true;
}

/** While the guardian is up, the stone only says so. */
function touchStone(s) {
  if (s.bramble?.fighting) toast(s.ui, 'Old Bramble is awake!');
  else stoneHooks.touch?.(s);
}

/** A tap on the Forest Stone: touched when near, and in Kids mode a walk over first. */
function stoneTap(s, tx, ty) {
  const { world, player, input, ui } = s;
  const spot = stoneSpot(world);
  if (!spot) return;
  if (Math.abs(wrapDeltaX(player.x, spot.x + 1.5)) <= 3 && Math.abs(player.y - 1 - (spot.y + 1.5)) <= 2.5) touchStone(s);
  else if (ui.controlMode === 'kids') {
    // To the foot of its middle, wherever on it the finger fell.
    const r = queueUse(input, wrapX(spot.x + 1), spot.y + 2);
    toast(ui, r === 'cancel' ? 'Canceled' : r === 'full' ? 'Too many jobs' : 'Will go to the stone');
  } else toast(ui, 'Too far away');
}

/** A tap on an animal: at once when close, and in Kids mode a walk over first. */
/** Before he moves: getting off with down+jump, and what a rider cannot do. */
function rideControls(s, dt) {
  const { world, player, ui, input } = s;
  const down = input.down || input.stickY > 0.55;
  const queued = input.kidsQueue && input.kidsQueue.length;
  if (input.flyToggle && player.canFly) { getOff(world, player); return; }
  if (down && input.jump && !queued) {
    getOff(world, player);
    input.jump = false;
    player.jumpBuf = 0;
    return;
  }
  s.rideSayT = Math.max(0, (s.rideSayT || 0) - dt);
  if (s.rideSayT > 0) return;
  const ix = Math.abs(input.stickX) > 0.2 ? Math.sign(input.stickX) : (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let say = null;
  if (ix && player.onGround && tooSmall(world, player, ix)) say = 'The donkey does not fit';
  else if (ix && deepWater(world, player.x + ix * 0.7, player.y)) say = 'The donkey will not go into deep water';
  else if ((input.up || down) && isClimbable(world, Math.floor(player.x), Math.floor(player.y - 0.5))) say = 'Get off the donkey to climb';
  if (say) { toast(ui, say); s.rideSayT = 8; }
}

function rideDonkey(s, a) {
  const { world, player, ui, input } = s;
  if (player.ride) return true;
  if (player.inBoat) toast(ui, 'Get out of the boat first');
  else if (!mount(world, player, a)) toast(ui, 'The donkey does not fit here');
  else {
    clearKidsQueue(input);
    player.mining = null;
    player.grapple = null;
    sfxCreature('donkey');
    toast(ui, ui.showTouch ? 'Tap Get off to climb down' : 'F to get off');
  }
  return true;
}

function animalTap(s, a) {
  const { player, ui, inv, world } = s;
  const gentle = a.tame || animalVerb(a, inv, world.meta.clock) === 'Feed';
  if (!gentle) {
    // Hunting takes a weapon: a stray tap must not cost a child the sheep.
    const held = selectedSlot(inv);
    if (held && isWeapon(held.id) && !a.fed) return false;
    toast(ui, a.kind === 'chicken' ? 'Hold some seeds to feed it'
      : a.kind === 'donkey' ? 'Hold a Carrot to feed it'
      : a.kind === 'redpanda' ? 'Hold some Bamboo to feed it' : 'Hold some Wheat to feed it');
    return true;
  }
  if (Math.hypot(wrapDeltaX(player.x, a.x), player.y - a.y) < 2.8) return doAnimal(s, a);
  if (ui.controlMode !== 'kids') {
    toast(ui, 'Get closer');
    return true;
  }
  walkToAnimal(s, a);
  return true;
}

function walkToAnimal(s, a) {
  clearKidsQueue(s.input);
  setMoveTarget(s.input, Math.floor(a.x), Math.floor(a.y - 0.5));
  s.animalGoal = { a, order: s.input.kidsQueue[0] };
}

/** Walking to an animal that may wander; any other order calls it off. */
function goToAnimal(s) {
  const goal = s.animalGoal;
  if (!goal) return;
  const { player, input, ents } = s;
  const a = goal.a;
  const d = Math.hypot(wrapDeltaX(player.x, a.x), player.y - a.y);
  const going = (input.kidsQueue || []).includes(goal.order);
  if (!ents.animals.includes(a)) {
    s.animalGoal = null;
  } else if (d < 2.2) {
    s.animalGoal = null;
    if (going) clearKidsQueue(input);
    doAnimal(s, a);
  } else if (!going) {
    s.animalGoal = null;
  } else if (Math.abs(wrapDeltaX(goal.order.x, a.x)) > 2) {
    walkToAnimal(s, a);
  }
}

function animalPrompt(s) {
  const a = nearAnimal(s.ents, s.player, s.inv, s.world.meta.clock);
  return a && animalVerb(a, s.inv, s.world.meta.clock);
}

/** Hatch a spawn egg at a tile. Creative never runs out, as with blocks. */
function hatchAt(s, tx, ty, id, down) {
  const { world, player, inv, ui, ents } = s;
  const r = hatch(ents, world, id, Math.floor(tx), Math.floor(ty), down);
  if (r.ok) {
    if (!freeBlocks(player)) consumePlaced(inv, id);
    sfxHatch();
    spawnBurst(s.particles, r.x, r.y - 0.4, '#fff6dc', 14);
    syncEquippedTool(inv);
  }
  if (r.msg) toast(ui, r.msg);
}

/** A tap with a spawn egg in hand. False when the tap means something else. */
function eggTap(s, tx, ty, slot, mobAtTap) {
  if (!slot || !isSpawnEgg(slot.id) || (mobAtTap && mobAtTap.hostile)) return false;
  const { world, player, input, ui } = s;
  const tid = getTile(world, tx, ty);
  if (isCrop(tid) || (BLOCK_META[tid] && BLOCK_META[tid].interact)) return false;
  const kids = ui.controlMode === 'kids';
  const queued = kids && (input.kidsQueue || []).some(a => a.kind === 'place' && a.tx === wrapX(tx) && a.ty === ty);
  if (!queued && wallInReach(player, tx, ty)) hatchAt(s, tx, ty, slot.id);
  else if (kids) {
    const r = queuePlace(input, tx, ty, slot.id);
    toast(ui, r === 'cancel' ? 'Canceled hatching' : r === 'full' ? 'Too many jobs' : 'Will hatch there');
  } else toast(ui, 'Too far away');
  return true;
}

/** Eat, drop, sort, map and hide-the-screen keys. */
function keyActions(s) {
  const { inv, input, ui, player } = s;
  const menu = !!(ui.craftOpen || ui.bagOpen || ui.chestOpen || ui.creativeOpen || ui.portalOpen || ui.folkOpen || ui.awardsOpen || ui.mapOpen);
  if (input.eatPressed && !menu) {
    const ate = tryEatBest(inv, player);
    if (!ate) toast(ui, 'No food in your backpack');
    else announceMeal(s, ate);
  }
  if ((input.dropOne || input.dropStack) && !menu) dropSelected(s, input.dropStack);
  if (input.sortPressed && ui.bagOpen) {
    sortSlots(inv.bag);
    ui.invPick = null;
    ui.invDrag = null;
    sfxPlace();
    toast(ui, 'Backpack sorted');
  }
  if (input.minimapToggle) toast(ui, setPlayToggle('showMinimap') ? 'Map on' : 'Map off');
  if (input.hudToggle) ui.hideHud = !ui.hideHud;
  input.eatPressed = input.dropOne = input.dropStack = false;
  input.sortPressed = input.minimapToggle = input.hudToggle = false;
}

/** Seconds a tapped thing stays picked for Turn, and tiles he may be from it. */
const TURN_PICKED = 10;
const TURN_FAR = 12;

const mineQueued = (input, x, y) => (input.kidsQueue || [])
  .some((a) => a.kind === 'mine' && wrapX(a.tx) === wrapX(x) && a.ty === y);

/** Seconds of walking straight at a chair before it is given up (no tap-to-walk). */
const SIT_WALK_SEC = 3;
const NO_WAY_TO_SEAT = 'Can’t get to that chair';

function sitNow(s, x, y) {
  const { world, player, ui, input } = s;
  s.sitGoal = null;
  input.moveTarget = null;
  input.left = input.right = false;
  clearKidsQueue(input);
  sitDown(world, player, x, y);
  const diff = getDifficulty(s.difficultyId);
  // Said once in a world, and only where there is anything to rest from.
  if (!world.meta.sat && !(diff.creative || diff.invincible)) {
    world.meta.sat = 1;
    toast(ui, 'Resting: energy and hearts come back faster');
  }
}

/** Sit on the chair at (x, y): at once when beside it, else walk over first. */
function goSit(s, x, y) {
  const { world, player, ui, input } = s;
  x = wrapX(x);
  s.sitGoal = null;
  if (player.ride) { toast(ui, 'Get off the donkey to sit'); return; }
  const why = seatProblem(world, player, x, y);
  if (why) { toast(ui, why); return; }
  if (atChair(player, x, y)) { sitNow(s, x, y); return; }
  if (ui.controlMode === 'kids') {
    clearKidsQueue(input);
    setMoveTarget(input, x, y);
    s.sitGoal = { x, y, t: 0, order: input.kidsQueue[0] };
  } else if (Math.hypot(wrapDeltaX(player.x, x + 0.5), player.y - 0.8 - (y + 0.5)) > 2.8) {
    toast(ui, 'Walk closer to sit');
  } else if (!clearWay(world, player, x, y)) {
    toast(ui, NO_WAY_TO_SEAT);
  } else s.sitGoal = { x, y, t: 0 };
}

/** The chair F or the big button sits him on: none while what he holds has its own use. */
function chairForUse(s) {
  const slot = selectedSlot(s.inv);
  const id = slot && slot.id;
  if (s.player.ride || s.player.inBoat || (id && (isFood(id) || isArmour(id) || isSpawnEgg(id)
    || id === 'grapple_hook' || id === 'heart_crystal' || id === 'firework' || id === 'boat'))) return null;
  return chairBeside(s.world, s.player);
}

/** A tap on a chair with nothing to put down in hand. */
function seatTap(s, x, y, slot) {
  if (!isChair(getTile(s.world, x, y)) || (slot && isBlockItem(slot.id))) return false;
  goSit(s, x, y);
  return true;
}

/** True when the tap was only about getting up; otherwise it goes on as usual. */
function tapWhileSeated(s, x, y) {
  const { world, player, inv, ui, ents } = s;
  const seat = player.sit;
  const him = wrapX(x) === seat.x && (y === seat.y || y === seat.y - 1);
  const slot = selectedSlot(inv);
  const tid = getTile(world, x, y);
  // A tap that eats leaves him in his chair.
  if (slot && isFood(slot.id) && !findMobAtTile(ents, player, x, y) && !findAnimalAtTile(ents, x, y, inv, world.meta.clock)
      && (him || ((tid === BLOCK.AIR || tid === BLOCK.WATER)
        && (ui.controlMode !== 'kids' || Math.hypot(wrapDeltaX(player.x, x + 0.5), player.y - 0.8 - (y + 0.5)) < 1.5)))) {
    eatSelected(s);
    return true;
  }
  standUp(player);
  return him;
}

/** Once a frame: get up if need be, or carry on to the chair he was sent to. */
function sitStep(s, dt) {
  const { world, player, input, ui } = s;
  // Keys do not move him behind a window.
  const byHand = !menuOpen(ui) && !!(input.left || input.right || input.up || input.down || input.jump || input.jumpPressed
    || input.flyToggle || Math.abs(input.stickX || 0) > 0.25 || Math.abs(input.stickY || 0) > 0.25);
  if (player.sit) {
    const busy = byHand || input._touchAttack || (input.kidsQueue || []).length || (s.craftQ && s.craftQ.steer);
    if (busy || mustRise(world, player)) standUp(player);
    else {
      player.sit.t += dt;
      player.facing = player.sit.left ? -1 : 1;
      player.vx = 0;
    }
  }
  const goal = s.sitGoal;
  if (!goal) return;
  if (!isChair(getTile(world, goal.x, goal.y)) || player.ride) { s.sitGoal = null; return; }
  if (goal.order && orderDropped(s, goal, dt)) return;
  // With tap-to-walk the steering is its own: it drops the order when he takes over.
  if (!goal.order && byHand) { s.sitGoal = null; return; }
  if (menuOpen(ui)) return;
  if (atChair(player, goal.x, goal.y) && !seatProblem(world, player, goal.x, goal.y)) {
    sitNow(s, goal.x, goal.y);
    return;
  }
  goal.t += dt;
  if (goal.order) return;
  if (goal.t > SIT_WALK_SEC) {
    s.sitGoal = null;
    toast(ui, NO_WAY_TO_SEAT);
  } else {
    const dx = wrapDeltaX(player.x, goal.x + 0.5);
    input.right = dx > 0;
    input.left = dx < 0;
  }
}

/** Aboard, if it can be from here. Null when the boat is not in his hand. */
function launchBoat(s, want) {
  const { world, player, inv, ui, stats, input } = s;
  const boat = tryMountBoat(inv, player, world, want);
  if (!boat || !boat.ok) return boat;
  // Anything still queued would steer the boat straight back ashore.
  s.boatGoal = null;
  clearKidsQueue(input);
  standUp(player);
  player.boatHop = { dx: wrapDeltaX(player.x, boat.from.x), dy: boat.from.y - player.y, t: 0 };
  unlockMilestone(world.meta, stats, ui, 'first_boat');
  toast(ui, boat.msg);
  sfxPlace();
  return boat;
}

/** A tap with the boat in hand. A tap on water picks that water. */
function boatTap(s, x, y) {
  const { world, player, ui, input } = s;
  if (player.ride || player.inBoat) { handleUse(s, true); return; }
  const dx = wrapDeltaX(player.x, x + 0.5);
  const side = Math.sign(Math.round(wrapDeltaX(Math.floor(player.x) + 0.5, x + 0.5)));
  const top = tappedWater(world, x, y);
  const kids = ui.controlMode === 'kids';
  if (top == null) {
    // Dry ground: far off, little ones mean to walk there.
    if (kids && Math.hypot(dx, player.y - 0.8 - (y + 0.5)) > 2.8) setMoveTarget(input, x, y);
    else handleUse(s, true, { side });
    return;
  }
  const water = { x: wrapX(x), top };
  const boat = launchBoat(s, { side, water });
  if (boat.ok) return;
  if (boat.reason !== NEED_WATER) toast(ui, boat.reason);
  else if (kids) {
    clearKidsQueue(input);
    setMoveTarget(input, x, top);
    s.boatGoal = { ...water, order: input.kidsQueue[0] };
  } else toast(ui, Math.abs(dx) > 2.8 ? GET_CLOSER : NEED_WATER);
}

/** Once a frame: ease the hop aboard, and launch once he has walked to the water. */
function boatStep(s, dt) {
  const { world, player, inv, ui } = s;
  const hop = player.boatHop;
  if (hop && ((hop.t += dt) >= BOAT_HOP_SEC || !player.inBoat)) player.boatHop = null;
  const goal = s.boatGoal;
  if (!goal) return;
  const slot = selectedSlot(inv);
  if (!slot || slot.id !== 'boat' || player.ride || player.inBoat || getTile(world, goal.x, goal.top) !== BLOCK.WATER) {
    s.boatGoal = null;
    return;
  }
  if (orderDropped(s, goal, dt) || menuOpen(ui)) return;
  if (!player.onGround && !player.swimming) return;
  const side = Math.sign(wrapDeltaX(player.x, goal.x + 0.5));
  launchBoat(s, { side, water: goal });
}

/** He was told something else on the way, or the walk was given up: forget the goal. */
function orderDropped(s, goal, dt) {
  const queue = s.input.kidsQueue || [];
  // The order ends a moment before he has landed; a lost one is forgotten.
  goal.gone = queue.includes(goal.order) ? 0 : (goal.gone || 0) + dt;
  const { input } = s;
  // With the order gone the walking has stopped, so any steering now is his own.
  const byHand = goal.gone > 0 && !!(input.left || input.right || input.up || input.down
    || Math.abs(input.stickX || 0) > 0.25 || Math.abs(input.stickY || 0) > 0.25);
  if (!byHand && queue.every((a) => a === goal.order) && goal.gone <= 0.5) return false;
  if (s.boatGoal === goal) s.boatGoal = null;
  if (s.sitGoal === goal) s.sitGoal = null;
  return true;
}

const IN_WAY = 'in the way';

/** What follows any block going down, however it was asked for. */
function afterPlaced(s, id, placed) {
  const { world, ui, stats } = s;
  const { tx, ty } = placed;
  const first = (name) => unlockMilestone(world.meta, stats, ui, name);
  sfxPlace(id);
  spawnBurst(s.particles, tx + 0.5, ty + 0.5, BLOCK_META[id]?.color || '#fff', 5);
  if (id === BLOCK.TORCH) {
    setTorchFacing(world.meta, tx, ty, placed.attach || 'floor');
    first('first_torch');
  }
  if (id === BLOCK.LANTERN) {
    setLanternMode(world.meta, tx, ty, placed.attach || 'hang');
    first('first_lantern');
  }
  if (oakOf(id) === BLOCK.CHEST) getChest(world.meta, tx, ty);
  notePlaced(world.meta, id, tx, ty);
  if (isBed(id)) first('first_bed');
  if (id === BLOCK.FURNACE) first('first_furnace');
  if (id === BLOCK.CAMPFIRE) first('first_campfire');
  if (oakOf(id) === BLOCK.PLATFORM) first('first_platform');
  scheduleGravityNear(world, tx, ty, 6);
}

/** tryPlace, after whatever harmless is there has hopped out of the way. */
function placeBlock(s, tx, ty, id, turn) {
  const { world, player, ui } = s;
  if (player.placeCooldown > 0) return false;
  const plan = tryPlace(player, world, tx, ty, id, turn, true);
  if (!plan) return false;
  const way = makeWay(s.ents, s.folk, world, plan.cells);
  if (way.why) {
    toast(ui, way.why);
    return IN_WAY;
  }
  way.go();
  return tryPlace(player, world, tx, ty, id, turn);
}

/** A bed with nowhere to go from a tap on this tile, wherever he stands. */
const noBedRoom = (world, id, x, y, turn) => isBed(id) && !bedSpot(world, Math.floor(x), Math.floor(y), turn);

/** The way chosen with Turn for this kind of thing, if it was. */
const chosenTurn = (ui, id) => (ui.turnChoice && ui.turnChoice.id === id ? ui.turnChoice.left : undefined);

/** Is any body inside tile (tx, ty)? A trap door never shuts on one. */
function bodyInTile(s, tx, ty) {
  return turnBodies(s).some((b) => Math.abs(wrapDeltaX(tx + 0.5, b.x)) < 0.5 + b.w / 2 - 0.02
    && b.y > ty + 0.02 && b.y - b.h < ty + 1 - 0.02);
}

/** Open or shut the trap door at (x, y); standing on one, he drops through. */
function workHatch(s, x, y) {
  const { world, player, ui } = s;
  if (isDoorOpen(world.meta, x, y) && bodyInTile(s, x, y)) {
    toast(ui, 'Something is in the way.');
    return;
  }
  const open = toggleDoor(world.meta, x, y);
  const off = wrapDeltaX(x + 0.5, player.x);
  if (open && Math.abs(player.y - y) < 0.06 && Math.abs(off) < 0.5) {
    // Wholly over the hole, or the floor beside it would still hold him.
    const box = playerAABB(player);
    const room = Math.max(0, 0.5 - (box.right - box.left) / 2 - 0.01);
    player.x = wrapX(x + 0.5 + Math.max(-room, Math.min(room, off)));
  }
  sfxDoor(open);
  toast(ui, 'Trap door ' + (open ? 'opened' : 'closed'));
}

/** What a use on tile (x, y) should ask for: a tapped trap door is that one, not the nearest. */
const tappedHatch = (world, x, y) => (isTrapDoor(getTile(world, x, y)) ? { hatch: { x: wrapX(x), y: Math.floor(y) } } : undefined);

/** Bodies a turned slope must not close on. */
function turnBodies(s) {
  const b = playerAABB(s.player);
  const list = [{ x: (b.left + b.right) / 2, y: b.bottom, w: b.right - b.left, h: b.bottom - b.top }];
  for (const e of [...(s.ents.critters || []), ...(s.ents.animals || []), ...(s.ents.hostiles || []), ...(s.folk || [])]) {
    list.push({ x: e.x, y: e.y, w: e.w || 0.9, h: e.h || 1.6 });
  }
  return list;
}

/**
 * The Turn key and button. They flip the placed thing he points at with a mouse
 * or last tapped, and otherwise the way the thing in his hand will go down.
 */
export function turnStep(s, dt = 0) {
  const { world, player, inv, input, ui, cam } = s;
  const slot = selectedSlot(inv);
  const held = slot && isTurnable(slot.id) ? slot.id : null;
  if (ui.turnChoice && ui.turnChoice.id !== held) ui.turnChoice = null;
  const menu = !!(ui.craftOpen || ui.bagOpen || ui.chestOpen || ui.creativeOpen || ui.portalOpen
    || ui.folkOpen || ui.awardsOpen || ui.mapOpen);
  const away = (t) => Math.hypot(wrapDeltaX(player.x, t.x + 0.5), player.y - player.h * 0.5 - (t.y + 0.5));
  const inReach = (t) => away(t) <= (player.reach || REACH);
  let hover = null;
  if (input.lastPointerType === 'mouse' && input.mouse) {
    const at = tileAt(input.mouse, cam);
    hover = { x: wrapX(at.tx), y: at.ty };
  }
  // A finger resting on something built: a little longer than usual before it digs.
  const at = input.pointerDown && input.placeTx != null ? { x: wrapX(input.placeTx), y: input.placeTy } : null;
  const wall = !!at && !!slot && isWallItem(slot.id) && (planWallTap(world, at.x, at.y, slot.id) || {}).action === 'take';
  const built = !!at && isBuilt(world, at.x, at.y);
  input.holdSlow = (built || wall) && input.lastPointerType !== 'mouse';
  if ((built || wall) && input.holdMining && !menu) {
    ui.turnTarget = null;
    if (wall) {
      if (inReach(at)) putWall(s, at.x, at.y, slot.id);
    } else if (ui.controlMode === 'kids' && !inReach(at) && !mineQueued(input, at.x, at.y)) {
      // Held but out of reach, with the tap controls he walks over and digs it.
      if (queueMine(input, world, at.x, at.y) === 'set') toast(ui, 'Will dig that');
    }
  }
  const picked = ui.turnTarget;
  if (picked && ((picked.left -= dt) <= 0 || away(picked) > TURN_FAR || !isTurnable(getTile(world, picked.x, picked.y)))) {
    ui.turnTarget = null;
  }
  // Under the mouse, or what he tapped, near or a little way off (a roof is seldom in reach).
  const pointed = hover && isTurnable(getTile(world, hover.x, hover.y)) && inReach(hover) ? hover : null;
  const target = menu ? null : pointed || ui.turnTarget;
  // The way it would go down at a cell, or with no cell in mind.
  const way = (id, at, facing = player.facing) => chosenTurn(ui, id)
    ?? autoLeft(world, id, at ? at.x : null, at ? at.y : null, facing);

  if (input.turnPressed && !menu) {
    if (target) {
      const r = turnPlaced(world, target.x, target.y, turnBodies(s));
      if (r === 'blocked') toast(ui, 'Someone is in the way');
      else if (r) {
        sfxPlace();
        if (ui.turnTarget) ui.turnTarget.left = TURN_PICKED;
        // Turning it is not digging it.
        const q = input.kidsQueue || [];
        const i = q.findIndex((a) => a.kind === 'mine' && wrapX(a.tx) === target.x && a.ty === target.y);
        if (i >= 0) {
          q.splice(i, 1);
          input.moveTarget = null;
          input.mineTx = input.mineTy = null;
          input._kidsMining = false;
        }
      }
    } else if (held != null) {
      const left = !way(held, hover);
      ui.turnChoice = { id: held, left };
      for (const a of input.kidsQueue || []) if (a.kind === 'place' && a.blockId === held) a.left = left;
      toast(ui, 'It will face ' + (left ? 'left' : 'right'));
    }
  }
  input.turnPressed = false;

  ui.turnShow = !menu && !!(target || held != null);
  ui.turnHeld = held == null ? null : { id: held, left: way(held, hover) };
  // Faint pictures of what is about to go down, each the way it will face.
  const ghosts = [];
  const ghost = (id, x, y, left, turn, facing, box) => {
    if (isBed(id)) {
      // Both tiles, where it would really go.
      const at = bedSpot(world, x, y, turn, facing, box);
      if (at) ghosts.push({ id, x: at.x, y, left: at.left, fx: at.fx });
      return;
    }
    const t = getTile(world, x, y);
    if (t === BLOCK.AIR || t === BLOCK.WATER) ghosts.push({ id, x, y, left });
  };
  const cell = input.pointerDown && input.placeTx != null ? { x: wrapX(input.placeTx), y: input.placeTy } : hover;
  if (held != null && !menu && cell && inReach(cell)) {
    ghost(held, cell.x, cell.y, way(held, cell), chosenTurn(ui, held), player.facing, playerAABB(player));
  }
  for (const a of input.kidsQueue || []) {
    if (a.kind !== 'place' || !isTurnable(a.blockId)) continue;
    const toward = wrapDeltaX(player.x, a.tx + 0.5) < 0 ? -1 : 1;
    const facing = isSlopeKind(a.blockId) || isBed(a.blockId) ? toward : player.facing;
    ghost(a.blockId, a.tx, a.ty, a.left ?? autoLeft(world, a.blockId, a.tx, a.ty, facing), a.left, facing);
  }
  ui.turnGhosts = ghosts;
  // A wide bed is marked round both halves.
  const wide = target && bedPair(world, target.x, target.y);
  // No frame round the chair he is sitting on.
  const seat = player.sit && target && target.x === player.sit.x && target.y === player.sit.y;
  ui.turnMark = wide ? { x: wide.left ? wide.fx : wide.x, y: target.y, w: 2 } : seat ? null : target;
}

/** Use a Heart Crystal from any slot, saying what happened. */
function useCrystalAt(s, arr, i) {
  const r = useCrystal(s.player, arr, i);
  if (!r) return false;
  if (r.ok) {
    sfxCraft();
    syncEquippedTool(s.inv);
    unlockMilestone(s.world.meta, s.stats, s.ui, 'heart_crystal');
    toast(s.ui, 'One more heart! You have ' + r.hearts);
  } else toast(s.ui, r.reason);
  return true;
}

function useHeldCrystal(s) {
  return useCrystalAt(s, s.inv.hotbar, s.inv.selected);
}

/** Put on the armour in hand. False when the hand holds something else. */
function wearHeld(s) {
  const { inv, ui } = s;
  const held = selectedSlot(inv);
  if (!held || !isArmour(held.id)) return false;
  const name = itemName(held.id);
  putOn(inv, inv.hotbar, inv.selected);
  syncEquippedTool(inv);
  sfxPickup();
  toast(ui, 'Wearing ' + name);
  return true;
}

/** Seconds before he can pick a thrown thing up again. */
const DROP_WAIT = 2;

/** Throw from the selected slot, in front of him. */
function dropSelected(s, all) {
  const { inv, ents, player, ui } = s;
  const held = selectedSlot(inv);
  if (held && held.fav) {
    toast(ui, 'Starred things are not dropped');
    return;
  }
  const out = takeSelected(inv, all);
  if (!out) return;
  spawnDrop(ents, player.x, player.y - 1.2, out.id, out.count);
  const d = ents.drops[ents.drops.length - 1];
  const facing = player.facing < 0 ? -1 : 1;
  Object.assign(d, {
    x: player.x, vx: facing * 9, vy: -3, thrown: true, wait: DROP_WAIT,
    // Tools and the boat are one of a kind: they never time out.
    life: isTool(out.id) || out.id === 'boat' ? BOAT_DROP_LIFE : 300,
  });
  if (out.durability != null) d.durability = out.durability;
  syncEquippedTool(inv);
  sfxPlace();
}

function putWall(s, tx, ty, itemId) {
  const { world, player, inv, ui } = s;
  if (!wallInReach(player, tx, ty)) {
    toast(ui, 'Too far away');
    return;
  }
  const r = applyWall(inv, world, tx, ty, itemId, freeBlocks(player));
  if (!r.ok) {
    toast(ui, r.why);
    return;
  }
  if (r.action === 'take') sfxPickup();
  else {
    sfxPlaceWall(wallKind(itemId));
    unlockMilestone(world.meta, s.stats, ui, 'back_wall');
  }
  spawnBurst(s.particles, Math.floor(tx) + 0.5, Math.floor(ty) + 0.5, WALL_TYPES[wallKind(itemId)].color, 4);
  syncEquippedTool(inv);
}

/** A tap with a wall in hand. False when the tap means something else. */
function wallTap(s, tx, ty, slot) {
  if (!slot || !isWallItem(slot.id)) return false;
  const { world, player, input, ui } = s;
  const plan = planWallTap(world, tx, ty, slot.id);
  if (!plan) return false;
  if (plan.action === 'take' && !(input.kidsQueue || []).some(a => a.kind === 'place' && a.tx === Math.floor(tx) && a.ty === Math.floor(ty))) {
    toast(ui, 'Hold it to take it down');
    return true;
  }
  if (ui.controlMode === 'kids') {
    // Queued jobs may be about to build the neighbour this one needs.
    const waiting = !!(input.kidsQueue && input.kidsQueue.length);
    // Tapping a queued cell again cancels it, even once he has walked close.
    const queued = waiting && input.kidsQueue.some(a => a.kind === 'place' && a.tx === Math.floor(tx) && a.ty === Math.floor(ty));
    if (queued || !wallInReach(player, tx, ty) || (plan.action === 'none' && waiting)) {
      const r = queuePlace(input, tx, ty, slot.id);
      toast(ui, r === 'cancel' ? 'Canceled build' : r === 'full' ? 'Too many jobs' : 'Will build there');
      return true;
    }
  } else if (!wallInReach(player, tx, ty)) {
    return true;
  }
  putWall(s, tx, ty, slot.id);
  return true;
}

/** Hotbar taps, wheel steps and middle-click picks. */
function updateHotbar(s) {
  const { world, inv, input, ui } = s;
  const menu = !!(ui.craftOpen || ui.bagOpen || ui.chestOpen || ui.creativeOpen || ui.portalOpen || ui.folkOpen || ui.awardsOpen || ui.mapOpen);

  if (input.hotbarTap >= 0) {
    // Tapping the food you already hold eats it; touch has no F key.
    const eat = input.hotbarPress && !menu && input.hotbarTap === inv.selected;
    selectHotbar(inv, input.hotbarTap);
    syncEquippedTool(inv);
    input.hotbarTap = -1;
    if (eat) eatSelected(s);
  }
  input.hotbarPress = false;

  // While a menu is open the wheel belongs to it: wheelY is left for it to read.
  if (input.wheelSteps && !menu) {
    const n = inv.hotbar.length;
    selectHotbar(inv, ((inv.selected + input.wheelSteps) % n + n) % n);
    syncEquippedTool(inv);
  }
  input.wheelSteps = 0;
  if (!menu) input.wheelY = 0;

  if (input.pickTile) {
    const { tx, ty } = input.pickTile;
    input.pickTile = null;
    const id = getTile(world, tx, ty);
    if (!menu && id !== BLOCK.AIR && !isForestStone(id)) {
      const drops = BLOCK_META[id] && BLOCK_META[id].drops;
      const item = isCrop(id) ? CROPS[id].seed
        : oakOf(id) === BLOCK.DOOR_TOP ? inWood(BLOCK.DOOR, woodOf(id)) : isBedFoot(id) ? headOf(id) : id === BLOCK.LAMP_TOP ? BLOCK.LAMP_POST : isPortal(id) ? BLOCK.PORTAL : id;
      pickToHotbar(inv, [item, drops].filter(v => v != null));
    } else if (!menu && getWall(world, tx, ty)) {
      pickToHotbar(inv, [WALL_TYPES[getWall(world, tx, ty)].item]);
    }
  }
}

export function gameRender(ctx) {
  if (!session) return;
  const s = session;
  // Any touchscreen (iPad reports fine pointer sometimes — also check maxTouchPoints)
  let canTouch;
  try {
    canTouch = !!(navigator.maxTouchPoints > 0
      || window.matchMedia('(pointer: coarse)').matches
      || window.matchMedia('(hover: none)').matches);
  } catch (_) {
    canTouch = true;
  }
  // Capability alone over-reports: touchscreen laptops get a JUMP pad nobody
  // wants. Follow the device actually in use — mouse or keyboard hides the
  // pads, the next finger tap brings them back.
  const lastPtr = s.input && s.input.lastPointerType;
  s.ui.showTouch = canTouch && lastPtr !== 'mouse';
  // Only a keyboard can bring the screen back, so a finger does too.
  if (s.ui.hideHud && lastPtr === 'touch') s.ui.hideHud = false;
  if (s.input) {
    s.input._touchUI = s.ui.showTouch;
    s.input._hudHidden = !!s.ui.hideHud;
    s.input._noBar = !!s.ui.shrine;
    // Nothing to dig or look round at in a shrine, so every press is a tap.
    s.input._tapsOnly = !!s.ui.shrine;
    s.ui.slotKeys = s.inv.hotbar.map((_, i) => keyLabel(s.input.bindings['slot' + (i + 1)]));
  }
  // Number labels on the hotbar only where there are number keys to press.
  s.ui.keyHints = lastPtr === 'mouse' || (!lastPtr && !canTouch);
  s.ui.frozen = !!s.paused;
  if (!s.ui.bagOpen) s.ui.lookOpen = false;
  s.ui.look = s.player.look;
  s.ui.folk = s.folk;
  s.ui.keep = forestHeart(s.world.meta);
  if (!s.ui.bagOpen) s.ui.keepLook = false;
  checkFlags(s.ui);
  s.ui.drawn = null;
  // A shrine paints itself, so nothing outside the room is ever painted.
  if (s.shrine?.draw) s.shrine.draw(ctx, s);
  else {
    try {
      renderWorld(ctx, s.world, s.player, s.inv, s.cam, s.timeOfDay, s.ui, s.particles, s.ents);
    } finally {
      // Even if the drawing stopped short, a window with no ✕ must not stay.
      checkStuck(s.ui);
    }
  }
  // The Paused window itself is page buttons over this (main.js).
  if (s.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, W, H);
  }
}

export function getInvArray(s, from) {
  if (from === 'hotbar') return s.inv.hotbar;
  if (from === 'bag') return s.inv.bag;
  if (from === 'worn') return s.inv.worn;
  if (from === 'chest' && s.ui.chestOpen) return s.ui.chestOpen.slots;
  return null;
}

function hitTest(hits, x, y) {
  if (!hits) return null;
  // Later hits drawn on top — search reverse
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
  }
  return null;
}

function activeMenuHits(ui) {
  if (ui.creativeOpen) return ui.creativeHit || [];
  if (ui.bagOpen) return ui.bagHit || [];
  if (ui.chestOpen) return ui.chestHit || [];
  if (ui.craftOpen) return ui.craftHit || [];
  return [];
}

function slotLabel(slotOrId) {
  if (slotOrId == null) return '';
  if (typeof slotOrId === 'object') {
    const n = itemName(slotOrId.id);
    return slotOrId.count > 1 ? n + ' ×' + slotOrId.count : n;
  }
  return itemName(slotOrId);
}

function giveCreativeItem(inv, id) {
  const count = creativeGiveCount(id);
  const left = addItem(inv, id, count);
  if (isTool(id)) {
    for (const arr of [inv.hotbar, inv.bag]) {
      for (const s of arr) {
        if (s && s.id === id && s.durability == null && TOOLS[id]) {
          s.durability = TOOLS[id].durability;
        }
      }
    }
  }
  syncEquippedTool(inv);
  return { count, left, got: count - left };
}

/** Destroy held / picked inventory stack (creative void). */
function voidInvPick(s) {
  const ui = s.ui;
  if (!ui.invPick) return false;
  const arr = getInvArray(s, ui.invPick.from);
  if (!arr || !arr[ui.invPick.i]) {
    ui.invPick = null;
    return false;
  }
  const name = slotLabel(arr[ui.invPick.i]);
  const { i, n } = ui.invPick;
  ui.invPick = null;
  if (!voidSlot(ui, arr, i, n)) return true;
  syncEquippedTool(s.inv);
  sfxPlace();
  toast(ui, 'Removed ' + name);
  return true;
}

function voidInvDrag(s) {
  const ui = s.ui;
  const d = ui.invDrag;
  if (!d) return false;
  const arr = getInvArray(s, d.from);
  if (arr && arr[d.i]) {
    const name = slotLabel(arr[d.i]);
    if (voidSlot(ui, arr, d.i, d.n)) {
      syncEquippedTool(s.inv);
      sfxPlace();
      toast(ui, 'Removed ' + name);
    }
  }
  ui.invDrag = null;
  ui.invPick = null;
  return true;
}

function voidSlot(ui, arr, i, n) {
  if (arr[i].fav) {
    toast(ui, 'Starred things are not thrown away');
    return false;
  }
  if (n && n < arr[i].count) arr[i].count -= n;
  else arr[i] = null;
  return true;
}

/** Long enough that a slow tap is still a tap. */
const STAR_HOLD_MS = 500;

function starSlot(s, from, i) {
  const ui = s.ui;
  const arr = getInvArray(s, from);
  if (!arr || !arr[i]) return;
  toast(ui, toggleStar(arr[i]) ? 'Starred: it stays put' : 'Star taken off');
  sfxPickup();
  ui.invPick = null;
  ui.invDrag = null;
  ui.invClickLast = null;
  ui.hoverTip = null;
}

/** A finger held still on something in the Creative list lifts it, ready to carry. */
function holdToCarry(ui) {
  const d = ui.invDrag;
  if (d && d.give && d.touch && !d.active && performance.now() - d.t0 >= CARRY_HOLD_MS) d.lifted = true;
}

/** A finger held still on a slot stars it. */
function holdForStar(s) {
  const ui = s.ui;
  const d = ui.invDrag;
  if (!d || !d.touch || d.active || d.give || performance.now() - d.t0 < STAR_HOLD_MS) return;
  if (!(ui.bagOpen || ui.chestOpen || ui.creativeOpen)) return;
  starSlot(s, d.from, d.i);
  ui.swallowUp = true;
}

/** The slot array the pick came from, or null if what was picked has gone. */
function pickSource(s) {
  const pick = s.ui.invPick;
  const arr = pick && getInvArray(s, pick.from);
  const slot = arr && arr[pick.i];
  return slot && (!pick.id || slot.id === pick.id) ? arr : null;
}

/** Put `n` of the picked stack on a slot; the rest stays in hand. */
function placeSome(s, fromArr, arr, i, n) {
  const ui = s.ui;
  const pick = ui.invPick;
  const held = Math.min(pick.n || fromArr[pick.i].count, fromArr[pick.i].count);
  const wrong = wrongPiece(s.inv, fromArr, pick.i, arr, i);
  if (wrong) {
    toast(ui, wrong);
    return;
  }
  const moved = moveSome(fromArr, pick.i, arr, i, n);
  if (!moved) {
    toast(ui, 'Pick an empty slot for those');
    return;
  }
  sfxPickup();
  if (held - moved <= 0 || !fromArr[pick.i]) ui.invPick = null;
  else pick.n = held - moved;
  syncEquippedTool(s.inv);
}

/** Right-click: with nothing held take half, else put one down. */
export function handleInvRightClick(s, from, i) {
  const ui = s.ui;
  const arr = getInvArray(s, from);
  if (!arr) return;
  ui.invClickLast = null;
  const fromArr = pickSource(s);
  if (!fromArr) {
    const slot = arr[i];
    ui.invPick = slot ? { from, i, id: slot.id, n: slot.count > 1 ? Math.ceil(slot.count / 2) : undefined } : null;
    return;
  }
  const pick = ui.invPick;
  if (pick.from === from && pick.i === i) {
    // Back onto its own stack: one fewer in hand.
    const held = Math.min(pick.n || arr[i].count, arr[i].count);
    if (held <= 1) ui.invPick = null;
    else pick.n = held - 1;
    return;
  }
  placeSome(s, fromArr, arr, i, 1);
}

/** The Half button: hold half of what is in hand. */
function halvePick(s) {
  const arr = pickSource(s);
  if (!arr) return;
  const pick = s.ui.invPick;
  pick.n = Math.ceil(Math.min(pick.n || arr[pick.i].count, arr[pick.i].count) / 2);
}

function putAwayNearby(s) {
  const { world, player, inv, ui } = s;
  const chests = nearbyChests(world, player.x, player.y);
  if (!chests.length) {
    toast(ui, 'No chest close by');
    return;
  }
  const { moved, left } = putAway(inv, chests);
  if (moved) sfxPlace();
  toast(ui, moved
    ? 'Put away ' + moved + (moved === 1 ? ' item' : ' items') + (left ? '. No room for ' + left : '')
    : left ? 'Those chests are full' : 'No chest close by has these');
}

/**
 * Double-click auto-move: hotbar ↔ bag, or creative give.
 * @returns {boolean} handled
 */
export function handleInvDoubleClick(s, from, i) {
  const arr = getInvArray(s, from);
  if (!arr || !arr[i]) return false;
  const inv = s.inv;
  const ui = s.ui;

  // A Heart Crystal is used on the spot.
  if (!ui.chestOpen && (from === 'hotbar' || from === 'bag') && useCrystalAt(s, arr, i)) {
    ui.invPick = null;
    return true;
  }

  // A piece of armour goes on, or comes off.
  if (from === 'worn' || (!ui.chestOpen && (from === 'hotbar' || from === 'bag') && isArmour(arr[i].id))) {
    const moved = from === 'worn' ? takeOff(inv, i) : putOn(inv, arr, i);
    if (moved) {
      sfxPickup();
      syncEquippedTool(inv);
    } else toast(ui, 'Backpack full');
    ui.invPick = null;
    return true;
  }

  // Creative catalog double-click is handled separately (give)
  if (from === 'hotbar') {
    if (stowToBag(inv, i)) {
      sfxPickup();
      toast(ui, '→ Backpack');
      syncEquippedTool(inv);
      ui.invPick = null;
      return true;
    }
    toast(ui, 'Backpack full');
    return true;
  }
  if (from === 'bag') {
    if (transferSlot(inv.bag, i, inv.hotbar)) {
      sfxPickup();
      toast(ui, '→ Hotbar');
      syncEquippedTool(inv);
      ui.invPick = null;
      return true;
    }
    toast(ui, 'Hotbar full');
    return true;
  }
  if (from === 'chest') {
    // Prefer hotbar, then bag
    if (transferSlot(arr, i, inv.hotbar) || transferSlot(arr, i, inv.bag)) {
      sfxPickup();
      toast(ui, 'Took item');
      ui.invPick = null;
      return true;
    }
  }
  return false;
}

export function handleInvSlotClick(s, from, i, opts) {
  opts = opts || {};
  const ui = s.ui;
  const arr = getInvArray(s, from);
  if (!arr) return;

  // Double-click auto-move
  if (opts.doubleClick) {
    handleInvDoubleClick(s, from, i);
    return;
  }

  // First tap: pick up if slot has item, or clear pick
  if (!ui.invPick) {
    if (!arr[i]) {
      // empty — nothing
      return;
    }
    ui.invPick = { from, i, id: arr[i].id };
    return;
  }

  // Same slot → cancel
  if (ui.invPick.from === from && ui.invPick.i === i) {
    ui.invPick = null;
    return;
  }

  const fromArr = pickSource(s);
  if (!fromArr) {
    ui.invPick = null;
    return;
  }

  if (ui.invPick.n && ui.invPick.n < fromArr[ui.invPick.i].count) {
    placeSome(s, fromArr, arr, i, ui.invPick.n);
    return;
  }

  const wrong = wrongPiece(s.inv, fromArr, ui.invPick.i, arr, i);
  if (wrong) {
    toast(ui, wrong);
    return;
  }
  if (moveOrSwap(fromArr, ui.invPick.i, arr, i)) {
    sfxPickup();
    ui.invPick = null;
    syncEquippedTool(s.inv);
  } else {
    toast(ui, 'Can\'t move there');
  }
}

export function stowHotbarToBag(s) {
  let moved = 0;
  // Stow from end of hotbar (keep selected tool if possible)
  for (let i = 0; i < HOTBAR_SIZE; i++) {
    if (i === s.inv.selected) continue;
    const slot = s.inv.hotbar[i];
    if (slot && !slot.fav && stowToBag(s.inv, i)) moved++;
  }
  if (moved) {
    sfxPlace();
    toast(s.ui, 'Stowed ' + moved + ' stack' + (moved > 1 ? 's' : '') + ' in backpack');
  } else {
    toast(s.ui, 'Nothing to stow (or backpack full)');
  }
}

/**
 * Close whichever canvas panel is open. Since the chrome row hides behind a
 * panel, the ✕ was the only way out on touch — tapping the dimmed area
 * outside is the gesture people already expect, and costs no new UI.
 */
/**
 * Drop one-shot input flags that would otherwise queue up while paused.
 * Held state (movement keys, sprint) is deliberately left alone — it re-reads
 * from the keyboard every frame anyway.
 */
export function clearLatchedInput(input) {
  input.craftToggle = false;
  input.mapToggle = false;
  input.bagToggle = false;
  input.creativeToggle = false;
  input.modeToggle = false;
  input.flyToggle = false;
  input.usePressed = false;
  input.attackPressed = false;
  input.jumpPressed = false;
  input.eatPressed = false;
  input.dropOne = false;
  input.dropStack = false;
  input.sortPressed = false;
  input.turnPressed = false;
  input.minimapToggle = false;
  input.hudToggle = false;
  input.jump = false;
  input.hotbarTap = -1;
  input.hotbarPress = false;
  input.wheelSteps = 0;
  input.wheelY = 0;
  input.pickTile = null;
  input.tapPlace = null;
  input.holdMining = false;
  input.mineTx = null;
  input.mineTy = null;
}

function closeOpenPanel(ui) {
  stopSwipe(ui);
  if (ui.creativeOpen) ui.creativeOpen = false;
  else if (ui.bagOpen) ui.bagOpen = false;
  else if (ui.chestOpen) ui.chestOpen = null;
  else if (ui.craftOpen) ui.craftOpen = false;
  else if (ui.portalOpen) ui.portalOpen = null;
  else if (ui.folkOpen) ui.folkOpen = null;
  ui.mapOpen = null;
  ui.awardsOpen = false;
  letGo(ui);
}

/** Nothing stays picked up: it never left its slot. */
function letGo(ui) {
  ui.invPick = null;
  ui.hoverTip = null;
  ui.hoverSlot = null;
  ui.craftPress = null;
  ui.invDrag = null;
}

/** Close a window that threw, forgetting everything about how it was left. */
function closeBroken(ui, win) {
  safely('letting go of a swipe', () => stopSwipe(ui));
  ui[win.flag] = win.off;
  letGo(ui);
  Object.assign(ui, {
    familyOpen: null, craftFamily: null, craftSelected: null, craftCountFor: null, craftBack: [], craftTab: 'all',
    craftScroll: 0, creativeScroll: 0, awardsScroll: 0, creativeQuery: '', lookOpen: false, cheatItems: false,
    invClickLast: null, panelRect: null, swallowUp: false,
  });
  if (!session) return;
  clearLatchedInput(session.input);
  session.input.pointerDown = false;
  session.input._touchAttack = false;
  session.input.stickX = session.input.stickY = 0;
}
setWindowCloser(closeBroken);

/** Before F or a tap opens a window of its own: never one on top of another. */
function closeWindows(ui) {
  closeOpenPanel(ui);
  ui.creativeOpen = ui.craftOpen = ui.bagOpen = false;
  ui.chestOpen = ui.portalOpen = ui.folkOpen = null;
}

/** A newly opened Craft tab starts at the top with the first thing that can be made. */
function resetCraft(ui) {
  stopSwipe(ui);
  ui.craftScroll = 0;
  ui.craftSelected = null;
  ui.craftCountFor = null;
  ui.craftBack = [];
  ui.craftPress = null;
  ui.benchAt = null;
}

function announceUnlocks(s) {
  const meta = s.world.meta;
  if (!meta) return;
  const found = learnFromInventory(meta, s.inv);
  if (s.ui.creative) {
    meta.fresh = Object.create(null);
    return;
  }
  if (found.length) toast(s.ui, unlockMessage(found));
  if (s.ui.craftOpen && meta.fresh) {
    for (const id in meta.fresh) meta.fresh[id] = 2;
  }
}

/** True while some recipe has been unlocked and the Craft menu not yet opened. */
export function hasNewRecipes() {
  const fresh = session && session.world.meta && session.world.meta.fresh;
  return !!fresh && Object.values(fresh).includes(1);
}

/** 1-8 over (or holding) a slot swaps it with that hotbar slot. */
function menuNumberKey(s) {
  const ui = s.ui;
  const n = s.input.hotbarTap;
  if (n < 0 || !(ui.bagOpen || ui.chestOpen || ui.creativeOpen)) return;
  const at = ui.invPick || ui.hoverSlot;
  const arr = at && getInvArray(s, at.from);
  if (!arr || (at.from === 'hotbar' && at.i === n) || (!arr[at.i] && !s.inv.hotbar[n])) return;
  const wrong = wrongPiece(s.inv, arr, at.i, s.inv.hotbar, n);
  if (wrong) {
    toast(s.ui, wrong);
    return;
  }
  swapSlots(arr, at.i, s.inv.hotbar, n);
  s.input.hotbarTap = -1;
  ui.invPick = null;
  ui.invDrag = null;
  ui.hoverTip = null;
  syncEquippedTool(s.inv);
  sfxPickup();
}

function switchMenuTab(s, tab) {
  const ui = s.ui;
  ui.bagOpen = tab === 'bag';
  ui.lookOpen = false;
  ui.craftOpen = tab === 'craft';
  ui.creativeOpen = tab === 'creative';
  ui.chestOpen = null;
  ui.mapOpen = null;
  ui.awardsOpen = false;
  ui.invPick = null;
  ui.invDrag = null;
  ui.hoverTip = null;
  ui.hoverSlot = null;
  if (tab === 'craft') resetCraft(ui);
}

/** Scroll whichever menu list is open; trackpads add up small steps. */
export function gameMenuWheel(deltaY, x, y, pinch) {
  if (session) windowPart(session, () => menuWheel(deltaY, x, y, pinch));
}

function menuWheel(deltaY, x, y, pinch) {
  const ui = session.ui;
  if (ui.mapOpen) return mapWheel(session, deltaY, x, y, pinch);
  ui.wheelAcc = (ui.wheelAcc || 0) + Math.max(-50, Math.min(50, deltaY));
  if (Math.abs(ui.wheelAcc) < 50) return;
  const dir = Math.sign(ui.wheelAcc);
  ui.wheelAcc = 0;
  ui.hoverTip = null;
  if (ui.awardsOpen) stepList(ui, ui, 'awardsScroll', dir);
  else if (ui.portalOpen) stepList(ui, ui.portalOpen, 'scroll', dir);
  else if (ui.craftOpen) stepList(ui, ui, 'craftScroll', dir);
  else if (ui.creativeOpen) stepList(ui, ui, 'creativeScroll', dir);
}

/** The Craft tab: the grid scrolls by dragging, everything acts on release. */
function craftPointer(s, x, y, phase, opts) {
  const ui = s.ui;
  if (swipePointer(ui, x, y, phase, opts)) return true;
  const h = hitTest(ui.craftHit, x, y);
  if (phase === 'down') {
    ui.craftPress = true;
    return true;
  }
  if (phase === 'move') {
    if (h && h.kind === 'select') {
      const r = craftView(s.inv, s.world, s.player, ui, ui.creative).all.find(row => row.recipe.id === h.id);
      setHoverTip(ui, r && 'recipe' + r.recipe.id, r && { id: r.recipe.out[0], text: r.recipe.name, x, y, at: h });
    } else if (h && h.kind === 'family' && h.fam !== ui.craftFamily) {
      setHoverTip(ui, 'family' + h.fam, { id: h.out, text: familyTip(h.fam, h.ids.length), x, y, at: h });
    } else {
      ui.hoverTip = null;
    }
    return true;
  }
  if (ui.craftPress) gameClickCraft(x, y);
  ui.craftPress = false;
  return true;
}

/**
 * The finger-scrolling every list shares. True when the event is its own, so
 * nothing under the pointer may act on it.
 */
function swipePointer(ui, x, y, phase, opts, carry = false) {
  const at = { id: (opts && opts.id) || 0, now: performance.now() };
  if (phase === 'down') {
    const got = swipeDown(ui, x, y, { ...at, mouse: !(opts && opts.touch) });
    // Stopping a glide, or a second finger during a scroll, does nothing else.
    return got === 'stop' || got === 'other';
  }
  if (phase === 'move') {
    const got = swipeMove(ui, x, y, { ...at, carry });
    if (!got) return false;
    if (got === 'scroll') {
      ui.hoverTip = null;
      ui.invDrag = null;
      ui.craftPress = false;
    }
    return true;
  }
  const swiped = swipeUp(ui, at);
  if (swiped) ui.swiped = true;
  return swiped;
}

const familyTip = (fam, n) => FAMILIES.find(f => f.id === fam).name + ' (' + n + ')';

/** Open a family, or shut it; its slot stays where it was on screen. */
function toggleFamily(ui, list, h) {
  const key = list === 'craft' ? 'craftFamily' : 'familyOpen';
  ui[key] = ui[key] === h.fam ? null : h.fam;
  ui.familyReveal = { list, fam: h.fam, row: h.row };
  ui.hoverTip = null;
  // No name tag over the tray that just opened.
  ui.swiped = true;
}

/** A family's slot shows what was last used from it. */
function usedFromFamily(ui, id) {
  const family = familyOfItem(id);
  if (family) (ui.familyLast || (ui.familyLast = {}))[family.id] = id;
}

/** One whole row for a button or a notch of the wheel. */
function stepList(ui, holder, name, dir) {
  swipeStep(ui, () => holder[name] || 0, (v) => { holder[name] = v; }, dir);
}

// ---------------------------------------------------------------- villagers

/** Moving in, moving out and strolling. */
function tickFolk(s, dt) {
  const { world, player, ui, cam, stats, folk } = s;
  const meta = world.meta;
  const morning = isMorning(s.timeOfDay);
  // Only as morning breaks, so at most one newcomer a day.
  if (morning && s._morning === false) {
    const come = moveIn(world);
    if (come) {
      toast(ui, 'Good morning! ' + residentName(come.kind) + ' has moved in.');
      unlockMilestone(meta, stats, ui, 'first_villager');
      if (residents(meta).length >= 4) unlockMilestone(meta, stats, ui, 'all_villagers');
    }
  }
  s._morning = morning;
  const stone = !stoneFound(meta) && stoneSpot(world);
  if (stone && canSeeStone(stone, player)) {
    findStone(meta);
    toast(ui, 'You found the Forest Stone!');
  }
  const news = tendHouses(world, s.folkTend, dt);
  if (news) toast(ui, news.text);
  syncWalkers(world, folk);
  const village = tickVillages(world, player, folk, s.ents, s.villageState);
  if (village) {
    toast(ui, 'You found ' + village.name + '!');
    unlockMilestone(meta, stats, ui, 'first_village');
  }
  const ts = TILE * (cam.zoom || 1);
  const night = isNight(s.timeOfDay);
  for (const v of folk) try {
    // Nobody walks off in the middle of a chat.
    if (ui.folkOpen && ui.folkOpen.resident === v.resident) continue;
    stepWalker(world, v, dt, { night, player, seen: onScreen(cam, ts, v) });
  } catch (err) { caught('a villager', err); }
  walkToTalk(s);
}

/** The villager F or the big button would talk to, unless something else is closer. */
function talkTarget(s, hit) {
  if (s.player.ride || s.player.inBoat) return null;
  const near = walkerNear(s.folk, s.player.x, s.player.y);
  if (!near) return null;
  if (hit && Math.hypot(wrapDeltaX(s.player.x, hit.x + 0.5), (s.player.y - 0.8) - (hit.y + 0.5)) + 0.3 < near.dist) return null;
  return near.walker;
}

function openTalk(s, walker) {
  const ui = s.ui;
  if (!walker.resident.village) {
    checkResident(s.world, walker.resident);
    if (!residents(s.world.meta).includes(walker.resident)) return;
  }
  walker.facing = wrapDeltaX(walker.x, s.player.x) < 0 ? -1 : 1;
  s._said = (s._said | 0) + 1;
  closeWindows(ui);
  // Now and then a villager tells of the stone.
  const tale = s._said % 3 === 2 ? stoneWords(s.world, s.player) : null;
  ui.folkPress = null;
  ui.folkHit = [];
  ui.folkOpen = { type: 'talk', kind: walker.kind, resident: walker.resident, line: s._said,
    // The wares stay as they were when the chat opened.
    day: s.world.meta.day || 0, say: tale };
}

function openHouseAt(s, x, y) {
  if (oakOf(getTile(s.world, x, y)) !== BLOCK.HOUSE_SIGN) return false;
  noteSign(s.world.meta, wrapX(x), y);
  closeWindows(s.ui);
  s.ui.folkPress = null;
  s.ui.folkHit = [];
  s.ui.folkOpen = { type: 'house', x: wrapX(x), y, report: null, at: 0 };
  return true;
}

/** A tap on a villager: talk when close, otherwise walk over first. */
function folkTap(s, tx, ty) {
  const v = walkerAtTile(s.folk, tx, ty);
  if (!v || s.player.ride || s.player.inBoat) return false;
  if (Math.hypot(wrapDeltaX(s.player.x, v.x), s.player.y - v.y) <= 3) {
    clearKidsQueue(s.input);
    openTalk(s, v);
  } else if (s.ui.controlMode === 'kids') {
    clearKidsQueue(s.input);
    setMoveTarget(s.input, Math.floor(v.x), v.y - 1);
    s.talkGoal = { v, order: s.input.kidsQueue[0] };
  } else toast(s.ui, 'Walk closer to talk');
  return true;
}

function walkToTalk(s) {
  const goal = s.talkGoal;
  if (!goal) return;
  const going = (s.input.kidsQueue || []).includes(goal.order);
  if (!s.folk.includes(goal.v)) s.talkGoal = null;
  else if (Math.hypot(wrapDeltaX(s.player.x, goal.v.x), s.player.y - goal.v.y) <= 2) {
    s.talkGoal = null;
    if (going) clearKidsQueue(s.input);
    openTalk(s, goal.v);
  } else if (!going) s.talkGoal = null;
}

/** Buttons in these windows act on release over the one pressed. */
function folkPointer(s, x, y, phase) {
  const ui = s.ui;
  const h = hitTest(ui.folkHit, x, y);
  const key = h ? h.kind + h.i : null;
  if (phase === 'down') { ui.folkPress = key; return true; }
  if (phase !== 'up') return true;
  const pressed = ui.folkPress;
  ui.folkPress = null;
  if (!h || key !== pressed) return true;
  if (h.kind === 'close') ui.folkOpen = null;
  else if (h.kind === 'trade') {
    const trade = tradesOf(ui.folkOpen.resident, ui.folkOpen.day)[h.i];
    const why = doTrade(s.inv, trade, itemName);
    if (why) toast(ui, why);
    else {
      sfxCraft();
      toast(ui, 'You got ' + trade.get[1] + ' ' + itemName(trade.get[0]) + '!');
      syncEquippedTool(s.inv);
    }
  }
  return true;
}

/** Open the portal window for the portal owning (x, y). False if none does. */
function openPortalAt(s, x, y) {
  const { world, ui } = s;
  const base = portalBase(world, x, y);
  if (!base) return false;
  if (!listPortals(world).some(p => p.x === base.x && p.y === base.y)) registerPortal(world, base.x, base.y);
  closeWindows(ui);
  ui.portalPress = null;
  ui.toastT = 0; // "Will use that" has been done
  ui.portalOpen = { x: base.x, y: base.y, scroll: 0 };
  sfxDoor();
  return true;
}

const TRAVEL_SEC = 0.8;
const BLOCKED = 'That portal is blocked. Dig some room beside it';

function reducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { return false; }
}

function startTravel(s, x, y) {
  stopCrafting(s);
  const { world, player, ui, input } = s;
  if (player.inBoat) { toast(ui, 'Get out of the boat first'); return; }
  if (!arrivalSpot(world, x, y)) { toast(ui, BLOCKED); return; }
  ui.portalOpen = null;
  clearKidsQueue(input);
  clearLatchedInput(input);
  player.mining = null;
  sfxPortal();
  s.player.grapple = null;
  ui.travel = { t: 0, dur: TRAVEL_SEC, to: { x, y }, moved: false };
  if (reducedMotion()) {
    arrive(s, ui.travel.to);
    ui.travel = null;
  }
}

function stepTravel(s, dt) {
  const trip = s.ui.travel;
  trip.t += dt;
  // Move under the cover of the swirl, when the screen is hidden.
  if (!trip.moved && trip.t >= trip.dur / 2) {
    trip.moved = true;
    arrive(s, trip.to);
  }
  if (trip.t >= trip.dur) s.ui.travel = null;
}

function arrive(s, to) {
  const { world, player, ui } = s;
  const spot = arrivalSpot(world, to.x, to.y);
  if (!spot) { toast(ui, BLOCKED); return; }
  // The donkey comes too if there is room; if not it waits where it was.
  let at = spot;
  if (player.ride) {
    const wide = rideSpot(world, to.x, to.y);
    if (wide) at = wide;
    else {
      getOff(world, player);
      s.donkeyLeft = true;
    }
  }
  player.grapple = null;
  player.x = at.x;
  player.y = at.y;
  if (player.ride) Object.assign(player.ride, { x: at.x, y: at.y + 0.01, homeX: at.x, safe: { x: at.x, y: Math.round(at.y) } });
  player.vx = 0;
  player.vy = 0;
  player.fallDist = 0;
  player.fallVy = 0;
  player.onGround = true;
  player.flying = false;
  player.mining = null;
  // Face out, away from a wall right beside the arch.
  const left = isSolid(world, to.x - 1, to.y);
  const right = isSolid(world, to.x + 2, to.y);
  player.facing = right && !left ? -1 : left && !right ? 1 : player.facing || 1;
  // Light the place before the swirl lifts.
  if (!world.lightDirtyCols) world.lightDirtyCols = new Set();
  world.lightDirtyCols.add(wrapX(to.x));
  world.dirtyLight = true;
  flushLight(world);
  snapCameraToPlayer(s);
  const name = listPortals(world).find(p => p.x === to.x && p.y === to.y);
  if (s.donkeyLeft) toast(ui, 'No room for the donkey. It waits behind');
  else if (name) toast(ui, name.name);
  s.donkeyLeft = false;
  unlockMilestone(world.meta, s.stats, ui, 'portal_travel');
}

/** Achievements: drag to scroll, buttons act on release. */
function awardsPointer(s, x, y, phase, opts) {
  const ui = s.ui;
  if (swipePointer(ui, x, y, phase, opts)) return true;
  const h = hitTest(ui.awardsHit, x, y);
  const key = h ? h.kind + (h.dir || '') : null;
  if (phase === 'down') {
    ui.awardsPress = { key };
    return true;
  }
  if (phase === 'move') return true;
  const press = ui.awardsPress;
  ui.awardsPress = null;
  if (phase !== 'up' || !press || !h || key !== press.key) return true;
  if (h.kind === 'close') ui.awardsOpen = false;
  else if (h.kind === 'scroll') stepList(ui, ui, 'awardsScroll', h.dir);
  return true;
}

export function openAwards() {
  try {
    return openAwardsNow();
  } catch (err) {
    windowFailed(session.ui, 'awardsOpen', err);
    return undefined;
  }
}

function openAwardsNow() {
  if (!session) return;
  closeWindows(session.ui);
  session.ui.awardsOpen = true;
  session.ui.awardsScroll = 0;
  session.ui.awardsPress = null;
  session.paused = false;
}

/** A tap on the guide card. False leaves it to the world underneath. */
export function guideTap(x, y) {
  try {
    return guideTapNow(x, y);
  } catch (err) {
    caught('tour card', err);
    return false;
  }
}

function guideTapNow(x, y) {
  const s = session;
  if (!s || s.paused || s.ui.hideHud) return false;
  // The little queue on the play screen: tap a picture to stop that one.
  const queued = hitTest(s.ui.queueHit || [], x, y);
  if (queued) {
    cancelCraft(s, queued.i);
    s.ui.queueHit = [];
    return true;
  }
  if (!s.ui.guideCard || !s.world.meta.guide) return false;
  const L = guideLayout(W, H, s.ui.guideCard.ask);
  const inside = (r) => !!r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  if (!inside(L.card)) return false;
  if (inside(L.yes)) startGuide(s.world.meta.guide, s.stats.distanceWalked);
  else if (inside(L.no) || inside(L.close)) {
    delete s.world.meta.guide;
    s.ui.guideCard = null;
  }
  return true;
}

// ------------------------------------------------------------------ big map

/** Note what he can see. It only does work when he crosses into another block. */
function exploreStep(s) {
  const { world, player, cam } = s;
  if (!world.meta || !world.surface) return;
  const ts = TILE * (cam.zoom || 1);
  const reach = seenReach(W / 2 / ts, H / 2 / ts, isUnderground(world, player.x, player.y));
  explore(exploredOf(world, player), s.seen || (s.seen = {}), player.x, player.y, reach);
}

function openMap(s) {
  const { world, player, ui, input } = s;
  closeOpenPanel(ui);
  ui.creativeOpen = ui.craftOpen = ui.bagOpen = false;
  ui.chestOpen = ui.portalOpen = ui.folkOpen = null;
  exploreStep(s);
  const explored = exploredOf(world, player);
  const L = mapLayout(W, H);
  ui.mapOpen = { explored, view: makeView(explored, player, L.area), pts: new Map(), press: null };
  ui.panelRect = L.win;
  ui.mapHit = [];
  clearKidsQueue(input);
  input.moveTarget = null;
  setMapHintSeen();
}

/** A tap on the small map. False when the tap is not for it. */
export function mapTap(x, y) {
  try {
    return mapTapNow(x, y);
  } catch (err) {
    windowFailed(session.ui, 'mapOpen', err);
    return false;
  }
}

function mapTapNow(x, y) {
  const s = session;
  if (!s || s.paused) return false;
  const ui = s.ui;
  if (ui.travel || ui.hideHud || ui.showMinimap === false || menuOpen(ui)) return false;
  const r = minimapTapRect(W);
  if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) return false;
  openMap(s);
  return true;
}

/** Once ever, after a first walk, say that there is a big map. */
function mapHint(s) {
  const { ui, stats } = s;
  if (getMapHintSeen() || ui.toastT > 0 || (stats.distanceWalked || 0) < 60) return;
  const small = ui.showMinimap !== false;
  if (!small && ui.showTouch) return;
  toast(ui, small ? 'Tap the small map to see where you have been'
    : 'Press ' + keyLabel(s.input.bindings.map) + ' for the big map');
  setMapHintSeen();
}

/** Zoom keys and the walking keys move the map. */
function mapKeys(s, dt) {
  const { world, input, ui } = s;
  const view = ui.mapOpen.view;
  const area = mapLayout(W, H).area;
  if (input.zoomDelta) zoomView(view, Math.sign(input.zoomDelta), world.w, area);
  input.zoomDelta = 0;
  const dx = (held(input, 'left') ? 1 : 0) - (held(input, 'right') ? 1 : 0);
  const dy = (held(input, 'up') ? 1 : 0) - (held(input, 'down') ? 1 : 0);
  if (dx || dy) panView(view, dx * 320 * dt, dy * 320 * dt, world.w, area);
}

function mapWheel(s, deltaY, x, y, pinch) {
  const ui = s.ui;
  // A trackpad pinch sends many small steps; a wheel notch is one.
  ui.wheelAcc = (ui.wheelAcc || 0) + Math.max(-50, Math.min(50, deltaY * (pinch ? 5 : 1)));
  if (Math.abs(ui.wheelAcc) < 50) return;
  const dir = -Math.sign(ui.wheelAcc);
  ui.wheelAcc = 0;
  zoomView(ui.mapOpen.view, dir, s.world.w, mapLayout(W, H).area, x, y);
}

/** Drag pans, two fingers zoom, buttons act on release over the one pressed. */
function mapPointer(s, x, y, phase, opts) {
  const ui = s.ui;
  const m = ui.mapOpen;
  const id = (opts && opts.id) || 0;
  const area = mapLayout(W, H).area;
  const h = hitTest(ui.mapHit, x, y);
  const two = () => {
    const [a, b] = [...m.pts.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  };
  if (phase === 'cancel') {
    m.pts.clear();
    m.press = null;
  } else if (phase === 'down') {
    if (h) m.press = { id, kind: h.kind };
    else if (x >= area.x && x <= area.x + area.w && y >= area.y && y <= area.y + area.h) {
      // A mouse is one pointer: anything still held was let go out of sight.
      if (!(opts && opts.touch) || m.pts.size > 1) m.pts.clear();
      m.pts.set(id, { x, y });
      m.spread = m.pts.size === 2 ? two().d : 0;
    }
  } else if (phase === 'move') {
    const p = m.pts.get(id);
    if (!p) return true;
    const before = m.pts.size === 2 ? two() : null;
    const dx = x - p.x;
    const dy = y - p.y;
    p.x = x;
    p.y = y;
    if (!before) panView(m.view, dx, dy, s.world.w, area);
    else {
      const now = two();
      panView(m.view, now.x - before.x, now.y - before.y, s.world.w, area);
      const r = m.spread > 20 ? now.d / m.spread : 1;
      if (r > 1.3 || r < 0.77) {
        zoomView(m.view, r > 1 ? 1 : -1, s.world.w, area, now.x, now.y);
        m.spread = now.d;
      }
    }
  } else if (phase === 'up') {
    m.pts.delete(id);
    const press = m.press;
    if (!press || press.id !== id) return true;
    m.press = null;
    if (!h || h.kind !== press.kind) return true;
    if (h.kind === 'close') ui.mapOpen = null;
    else if (h.kind === 'me') centreOn(m.view, s.player, s.world.w, area);
    else zoomView(m.view, h.kind === 'in' ? 1 : -1, s.world.w, area);
  }
  return true;
}

/** Banners, the things achievements watch for, and the guide card. */
function watchProgress(s, dt) {
  const { world, player, inv, ui, stats, ents } = s;
  const meta = world.meta;
  // A banner waits its turn: never over a message.
  if (!ui.awardShown && ui.awards.length) ui.awardShown = { id: ui.awards.shift(), t: 3 };
  ui.bannerOff = !!(ui.toastT > 0 || ui.craftOpen || ui.bagOpen || ui.chestOpen || ui.creativeOpen
    || ui.portalOpen || ui.folkOpen || ui.awardsOpen || ui.mapOpen);
  if (ui.awardShown && !ui.bannerOff) {
    ui.awardShown.t -= dt;
    if (ui.awardShown.t <= 0) ui.awardShown = null;
  }
  if (!ui.creative) watchAwards(meta, stats, ui, { inv, ents, player });
  ui.guideCard = guideFor(s, dt);
  mapHint(s);
}

function benchNear(world, player) {
  const px = Math.floor(player.x);
  const py = Math.floor(player.y);
  for (let y = py - 5; y <= py + 4; y++) {
    for (let x = px - 8; x <= px + 8; x++) if (isBench(getTile(world, wrapX(x), y))) return true;
  }
  return false;
}

function guideFor(s, dt) {
  const { world, player, inv, ui, stats, input } = s;
  const meta = world.meta;
  const guide = meta.guide;
  if (!guide || ui.creative || ui.signEdit) return null;
  if (guide.ask) return { ask: true };
  const cheer = guideTick(guide, {
    got: progress(meta.known),
    milestones: meta.milestones,
    walked: (stats.distanceWalked || 0) - (guide.from || 0),
    benchNear: !guide.done.includes('bench') && !!(meta.known && progress(meta.known).bench) && benchNear(world, player),
    safeAtNight: !!ui.wasNight && isShelteredAir(world, wrapX(Math.floor(player.x)), Math.floor(player.y - 1)),
  });
  if (cheer) s.guideCheer = { title: '\u2713 ' + cap(cheer), t: DONE_SECS };
  if (s.guideCheer) {
    s.guideCheer.t -= dt;
    if (s.guideCheer.t > 0) return { title: s.guideCheer.title, how: 'Well done!', done: true };
    s.guideCheer = null;
  }
  const step = currentStep(guide);
  if (!step) {
    // All done: the field goes, so the save is as if there had never been a guide.
    delete meta.guide;
    toast(ui, 'You finished the tour. Have fun!');
    return null;
  }
  const slot = inv.hotbar.findIndex(t => t && isBench(t.id));
  const recipe = stepRecipe(step.id, meta.known);
  return {
    title: cap(step.title),
    how: guideHow(step.id, {
      touch: ui.showTouch, kids: ui.controlMode === 'kids', keys: input.bindings, known: meta.known, slot,
    }),
    arrow: recipe ? { recipe } : step.id === 'bench' && slot >= 0 ? { slot } : null,
  };
}

/** Buttons in the portal window act on release over the one pressed. */
function portalPointer(s, x, y, phase, opts) {
  const ui = s.ui;
  if (swipePointer(ui, x, y, phase, opts)) {
    ui.portalPress = null;
    return true;
  }
  const h = hitTest(ui.portalHit, x, y);
  const key = h ? [h.kind, h.x0, h.y0, h.dir].join() : null;
  if (phase === 'down') { ui.portalPress = key; return true; }
  if (phase !== 'up') return true;
  const pressed = ui.portalPress;
  ui.portalPress = null;
  if (!h || key !== pressed) return true;
  if (h.kind === 'close') ui.portalOpen = null;
  else if (h.kind === 'scroll') stepList(ui, ui.portalOpen, 'scroll', h.dir);
  else if (h.kind === 'go') startTravel(s, h.x0, h.y0);
  else if (h.kind === 'rename') {
    // The sign keyboard: a real text box, so a tablet raises its own.
    const p = listPortals(s.world).find(q => q.x === h.x0 && q.y === h.y0);
    if (p) ui.signEdit = { x: p.x, y: p.y, text: p.name, portal: true, max: PORTAL_NAME_MAX };
  }
  return true;
}

function chooseRecipe(s, id) {
  const ui = s.ui;
  ui.craftSelected = id;
  ui.craftCountFor = null;
  const fresh = s.world.meta.fresh;
  if (!fresh) return;
  // Looking at one wood of a thing is looking at it.
  for (const key of recipeKin(id)) delete fresh[key];
}

/**
 * Choose a recipe from a hint or an ingredient and bring its tile into view.
 * With `anyWood`, whichever wood of it he can best make.
 */
function jumpToRecipe(s, id, anyWood) {
  const ui = s.ui;
  if (anyWood) id = anyWoodRecipe(s.inv, s.world, s.player, ui, ui.creative, id);
  ui.craftTab = 'all';
  ui.craftCanOnly = false;
  chooseRecipe(s, id);
  // The grid brings it into view, opening its family, when next drawn.
  stopSwipe(ui);
  ui.craftJump = true;
}

function doCraft(s, recipe, count) {
  const { ui, inv, world, player } = s;
  const chests = nearbyChests(world, player.x, player.y);
  const miss = missingFor(inv, chests, recipe, count);
  if (miss.length) {
    const m = miss[0];
    toast(ui, 'Need ' + (m.need - m.have) + ' more ' + ingredientName(m.id, m.exact));
    return;
  }
  if (!craftBatches(inv, chests, recipe, count)) {
    // Materials were checked above, so the only refusal left is no room.
    toast(ui, 'Your bag is full!');
    return;
  }
  sfxCraft();
  noteCooked(world.meta, recipe);
  toast(ui, '✓ Made ' + recipe.name + (count > 1 ? ' (' + count + ' times)' : '') + '!');
  syncEquippedTool(inv);
  unlockMilestone(world.meta, s.stats, ui, 'first_craft');
  if (isTool(recipe.out[0])) unlockMilestone(world.meta, s.stats, ui, 'first_tool');
}

// ---------------------------------------------------------------- the queue

function queueCtx(s, busy) {
  const { world, player, inv, ents } = s;
  return { world, player, inv, busy, drop: (id, n) => spawnDrop(ents, player.x, player.y - 0.5, id, n) };
}

/** Line something up for him to make. Materials are only taken as he works. */
function orderCraft(s, recipe, count) {
  const { ui, inv, world, player } = s;
  const chests = nearbyChests(world, player.x, player.y);
  const miss = missingFor(inv, chests, recipe, count)[0];
  if (miss) {
    toast(ui, 'Need ' + (miss.need - miss.have) + ' more ' + ingredientName(miss.id, miss.exact));
    return;
  }
  if (!canFit(inv, chests, recipe, count)) {
    toast(ui, 'Your bag is full!');
    return;
  }
  const q = s.craftQ || (s.craftQ = makeQueue());
  if (!addJob(q, s, recipe, count)) {
    toast(ui, 'That is enough to do for now!');
    return;
  }
  ui.craftQueue = q;
  sfxHammer();
}

/** Drop the whole queue. Nothing is lost: unfinished materials go back. */
function stopCrafting(s) {
  if (s.craftQ) endQueue(s.craftQ, queueCtx(s));
  s.player.working = null;
  s.ui.work = null;
}

function cancelCraft(s, i) {
  const job = s.craftQ && cancelJob(s.craftQ, i, queueCtx(s));
  if (job) toast(s.ui, 'Stopped making ' + job.recipe.name);
  if (s.craftQ && !s.craftQ.jobs.length) {
    s.player.working = null;
    s.ui.work = null;
  }
}

function queueTick(s, dt, windowOpen, jumped) {
  const { world, player, inv, input, ui, stats } = s;
  const q = s.craftQ;
  player.working = null;
  ui.work = null;
  if (!q || !q.jobs.length) return;
  // Keys do not move him behind a window, so only a hit counts there.
  const busy = player.invuln > 0 || (!windowOpen && !!(jumped || input.left || input.right || input.up || input.down
    || Math.abs(input.stickX || 0) > 0.25 || Math.abs(input.stickY || 0) > 0.25
    || input.holdMining || (input.kidsQueue && input.kidsQueue.length)
    || player.grapple || player.ride || (player.inBoat && Math.abs(player.vx) > 0.5)));
  for (const e of stepQueue(q, dt, queueCtx(s, busy))) {
    if (e.type === 'away') toast(ui, 'Too far away — stopped making things');
    else if (e.type === 'stopped') toast(ui, e.why + ' — stopped ' + e.recipe.name);
    else if (e.type === 'hit') {
      sfxHammer();
      const x = e.at ? e.at.x + 0.5 : player.x + player.facing * 0.5;
      const y = e.at ? e.at.y + 0.1 : player.y - 0.9;
      spawnBurst(s.particles, x, y, '#ffd85a', 3);
    } else if (e.type === 'made') {
      sfxCraft();
      noteCooked(world.meta, e.recipe);
      syncEquippedTool(inv);
      unlockMilestone(world.meta, stats, ui, 'first_craft');
      if (isTool(e.recipe.out[0])) unlockMilestone(world.meta, stats, ui, 'first_tool');
      // "New recipe" news outranks "made".
      if (e.last && !(ui.toastT > 0 && /new recipe/i.test(ui.toast))) toast(ui, '✓ Made ' + e.recipe.name + (e.total > 1 ? ' (' + e.total + ' times)' : '') + '!');
    }
  }
  if (q.steer) {
    input.left = q.steer < 0;
    input.right = q.steer > 0;
    player.facing = q.steer;
  }
  if (q.work) {
    const at = q.work;
    if (at.x != null) {
      const dx = wrapDeltaX(player.x, at.x + 0.5);
      if (Math.abs(dx) > 0.1) player.facing = Math.sign(dx);
    }
    // Facing-local angle of the hammer arm: forward and a little down.
    player.working = 0.6;
    ui.work = { x: at.x, y: at.y, frac: Math.min(1, q.prog / ITEM_SECS), px: player.x, py: player.y };
  }
}

/** The world waits behind a window, but he still walks to his bench and settles. */
function workBehindWindow(s, dt) {
  const { player, world, input } = s;
  updateParticles(s.particles, dt);
  const q = s.craftQ;
  if (!q || !q.jobs.length) return;
  const falling = !player.onGround && !player.swimming && !player.flying && !player.ride && !player.inBoat;
  if (!q.steer && Math.abs(player.vx) < 0.05 && !(player.invuln > 0) && !falling) return;
  const idle = {
    ...input, left: q.steer < 0, right: q.steer > 0, up: false, down: false, jump: false, jumpByHand: false,
    stickX: 0, stickY: 0, mineTx: null, mineTy: null, flyToggle: false, sprint: false,
  };
  updatePlayer(player, world, idle, dt, 1);
  updateCamera(s, dt);
}

/** Make the bench in reach one level better. */
function doUpgrade(s) {
  const { ui, inv, world, player } = s;
  const up = benchUpgrade(world, player, ui.benchAt);
  if (!up) return;
  const chests = nearbyChests(world, player.x, player.y);
  const miss = missingFor(inv, chests, up)[0];
  if (miss) {
    toast(ui, 'Need ' + (miss.need - miss.have) + ' more ' + ingredientName(miss.id, miss.exact));
    return;
  }
  if (!upgradeBench(inv, chests, world, up)) return;
  sfxCraft();
  ui.craftSelected = null;
  ui.benchAt = { x: up.x, y: up.y };
  spawnBurst(s.particles, up.x + 0.5, up.y + 0.5, '#ffd85a', 12);
  toast(ui, '✓ Now a ' + up.name + '!');
  syncEquippedTool(inv);
  if (up.out[0] === BLOCK.BENCH3) unlockMilestone(world.meta, s.stats, ui, 'bench_three');
}

/** Use the firework in hand, if he holds one. */
function useFirework(s) {
  const { world, player, inv, ui, stats } = s;
  const slot = selectedSlot(inv);
  if (!slot || slot.id !== 'firework') return false;
  const list = ui.fireworks || (ui.fireworks = []);
  if (!outdoors(world, player)) toast(ui, 'Go outside to set it off');
  else if (launchFirework(list, player.x + player.facing, player.y)) {
    if (!freeBlocks(player)) consumePlaced(inv, slot.id);
    sfxWhistle();
    unlockMilestone(world.meta, stats, ui, 'first_firework');
  } else toast(ui, 'Wait for one to finish');
  return true;
}

/** True when the point is outside the panel currently drawn. */
function outsidePanel(ui, x, y) {
  const r = ui.panelRect;
  if (!r) return false;
  return x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h;
}

/**
 * Unified pointer handler for open inventory / creative / chest / craft menus.
 * phase: 'down' | 'move' | 'up'
 */
export function gameUiPointer(x, y, phase, opts) {
  try {
    return uiPointer(x, y, phase, opts);
  } catch (err) {
    windowFailed(session.ui, openWindow(session.ui), err);
    // The tap was the window's: it must not reach the world behind.
    return true;
  }
}

function uiPointer(x, y, phase, opts) {
  const handled = menuPointer(x, y, phase, opts);
  // An item may just have moved, so look again at what is under the pointer.
  // Not after a swipe: nothing was pointed at.
  if (phase === 'up' && session && handled) {
    if (!session.ui.swiped) menuPointer(x, y, 'move');
    session.ui.swiped = false;
  }
  return handled;
}

/**
 * The name under an item. It shows for a while and goes; only pointing at a
 * different item brings it back.
 */
function setHoverTip(ui, key, tip) {
  if (!tip) {
    ui.hoverTip = null;
    ui.hoverKey = null;
    return;
  }
  const t0 = key === ui.hoverKey ? ui.hoverT0 : performance.now();
  ui.hoverKey = key;
  ui.hoverT0 = t0;
  ui.hoverTip = { ...tip, t0 };
}

function menuPointer(x, y, phase, opts) {
  if (!session) return false;
  const s = session;
  const ui = s.ui;
  const inv = s.inv;
  const menuOpen = !!(ui.creativeOpen || ui.bagOpen || ui.chestOpen || ui.craftOpen || ui.portalOpen || ui.folkOpen || ui.awardsOpen
    || ui.mapOpen);
  if (!menuOpen) {
    ui.hoverTip = null;
    ui.invDrag = null;
    return false;
  }

  if (phase === 'cancel') {
    ui.invDrag = null;
    stopSwipe(ui);
    return true;
  }
  if (phase === 'down') ui.swallowUp = false;

  // Tap outside the panel to dismiss. Never while an item is mid-drag or
  // picked up, or a fumbled drop would close the panel under the player.
  if (phase === 'down' && !ui.invDrag && !ui.invPick && outsidePanel(ui, x, y)) {
    closeOpenPanel(ui);
    return true;
  }

  if (ui.mapOpen) return mapPointer(s, x, y, phase, opts);
  if (ui.awardsOpen) return awardsPointer(s, x, y, phase, opts);
  if (ui.portalOpen) return portalPointer(s, x, y, phase, opts);
  if (ui.folkOpen) return folkPointer(s, x, y, phase);

  if (ui.craftOpen && !ui.bagOpen && !ui.creativeOpen && !ui.chestOpen) return craftPointer(s, x, y, phase, opts);

  // The mouse drags things here as it always has; it has the wheel for scrolling.
  if (ui.creativeOpen && !(phase === 'down' && !(opts && opts.touch))) {
    const d = ui.invDrag;
    // Only a thing in the list can be carried off by a sideways or held finger.
    if (swipePointer(ui, x, y, phase, opts, !!(d && d.give))) {
      // A press that only stopped a glide, or scrolled, leaves no tap behind it.
      if (phase === 'down') ui.swallowUp = true;
      if (phase !== 'move') ui.invDrag = null;
      return true;
    }
  }

  const hits = activeMenuHits(ui);
  const h = hitTest(hits, x, y);

  // ——— MOVE: tooltips + drag follow ———
  if (phase === 'move') {
    // Tooltip
    ui.hoverSlot = h && h.kind === 'slot' ? { from: h.from, i: h.i } : null;
    if (h && h.kind === 'family' && h.fam !== ui.familyOpen) {
      setHoverTip(ui, 'family' + h.fam, { id: h.id, text: familyTip(h.fam, h.ids.length), x, y, at: h });
    } else if (h && (h.kind === 'slot' || h.kind === 'give')) {
      let slot = null;
      if (h.kind === 'give') slot = { id: h.id, count: 1 };
      else {
        const arr = getInvArray(s, h.from);
        slot = arr && arr[h.i];
      }
      setHoverTip(ui, slot && [h.kind, h.from, h.i, slot.id].join(), slot && { id: slot.id, text: slotLabel(slot), sub: itemInfo(slot), x, y, at: h });
    } else if (ui.invPick && !(h && h.kind === 'half')) {
      const arr = getInvArray(s, ui.invPick.from);
      const slot = arr && arr[ui.invPick.i];
      const held = slot && { ...slot, count: Math.min(ui.invPick.n || slot.count, slot.count) };
      setHoverTip(ui, held && 'held' + held.id + held.count, held && { id: held.id, text: slotLabel(held) + ' (click to place)', x, y });
    } else {
      setHoverTip(ui, null, null);
    }

    if (ui.invDrag) {
      const dx = x - ui.invDrag.originX;
      const dy = y - ui.invDrag.originY;
      // A held finger wobbles more than a mouse does.
      if (!ui.invDrag.active && Math.hypot(dx, dy) > (ui.invDrag.touch ? (ui.invDrag.give ? SLOP : 14) : 8)) {
        ui.invDrag.active = true;
        ui.invPick = null; // drag takes over click-click
      }
      ui.invDrag.x = x;
      ui.invDrag.y = y;
    }
    return true;
  }

  // ——— DOWN: begin potential drag / click ———
  if (phase === 'down') {
    if (h && h.kind === 'slot' && opts && opts.shift) {
      const chest = ui.chestOpen && ui.chestOpen.slots;
      if (quickMove(inv, chest, h.from, h.i)) {
        sfxPickup();
        syncEquippedTool(inv);
      }
      ui.invPick = null;
      ui.invDrag = null;
      ui.invClickLast = null;
      ui.swallowUp = true;
      return true;
    }
    if (h && h.kind === 'slot' && opts && (opts.alt || opts.right)) {
      ui.invDrag = null;
      if (opts.alt) starSlot(s, h.from, h.i);
      else handleInvRightClick(s, h.from, h.i);
      ui.swallowUp = true;
      return true;
    }
    if (h && h.kind === 'slot') {
      const arr = getInvArray(s, h.from);
      const slot = arr && arr[h.i];
      if (slot) {
        ui.invDrag = {
          from: h.from,
          i: h.i,
          id: slot.id,
          count: slot.count,
          durability: slot.durability,
          originX: x,
          originY: y,
          x,
          y,
          active: false,
          touch: !!(opts && opts.touch),
          t0: performance.now(),
        };
        const pick = ui.invPick;
        if (pick && pick.n && pick.from === h.from && pick.i === h.i && pick.n < slot.count) {
          ui.invDrag.n = ui.invDrag.count = pick.n;
        }
      } else {
        ui.invDrag = null;
      }
    } else if (h && (h.kind === 'give' || h.kind === 'family')) {
      ui.invDrag = {
        from: 'creative',
        i: -1,
        id: h.id,
        count: creativeGiveCount(h.id),
        originX: x,
        originY: y,
        x,
        y,
        active: false,
        t0: performance.now(),
        give: true,
        touch: !!(opts && opts.touch),
      };
    } else {
      ui.invDrag = null;
    }
    return true;
  }

  // ——— UP: complete click, drag-drop, double-click ———
  if (phase === 'up') {
    if (ui.swallowUp) {
      ui.swallowUp = false;
      return true;
    }
    const drag = ui.invDrag;
    const wasDragging = !!(drag && drag.active);
    ui.invDrag = null;

    // Drag-drop completion
    if (wasDragging && drag) {
      // Drop on inventory slot
      if (h && h.kind === 'slot') {
        if (drag.give) {
          // Dragged from creative catalog → place into slot
          usedFromFamily(ui, drag.id);
          const arr = getInvArray(s, h.from);
          if (arr) {
            const n = creativeGiveCount(drag.id);
            if (!arr[h.i]) {
              arr[h.i] = { id: drag.id, count: n };
              if (isTool(drag.id) && TOOLS[drag.id]) arr[h.i].durability = TOOLS[drag.id].durability;
              sfxPickup();
              toast(ui, '+ ' + itemName(drag.id));
              syncEquippedTool(inv);
            } else if (arr[h.i].id === drag.id && !isTool(drag.id) && arr[h.i].count < 99) {
              arr[h.i].count = Math.min(99, arr[h.i].count + n);
              sfxPickup();
            } else {
              // stack into inv any free slot
              const r = giveCreativeItem(inv, drag.id);
              if (r.got > 0) { sfxPickup(); toast(ui, '+ ' + itemName(drag.id)); }
              else toast(ui, 'Inventory full');
            }
          }
        } else {
          const fromArr = getInvArray(s, drag.from);
          const toArr = getInvArray(s, h.from);
          if (fromArr && toArr && fromArr[drag.i]) {
            const same = fromArr === toArr && drag.i === h.i;
            const wrong = !same && wrongPiece(inv, fromArr, drag.i, toArr, h.i);
            if (wrong) {
              toast(ui, wrong);
              ui.invPick = null;
              return true;
            }
            const part = drag.n && drag.n < fromArr[drag.i].count;
            if (same ? false : part ? moveSome(fromArr, drag.i, toArr, h.i, drag.n) : moveOrSwap(fromArr, drag.i, toArr, h.i)) {
              sfxPickup();
              syncEquippedTool(inv);
            }
          }
        }
        ui.invPick = null;
        return true;
      }

      // Drop on creative catalog / void while holding inventory item → destroy
      if (!drag.give && (h && (h.kind === 'give' || h.kind === 'family' || h.kind === 'void') || (ui.creativeOpen && !h))) {
        // recreate drag state briefly for void
        ui.invDrag = drag;
        voidInvDrag(s);
        return true;
      }

      // Drop creative item onto empty panel → add to inventory
      if (drag.give && ui.creativeOpen) {
        usedFromFamily(ui, drag.id);
        const r = giveCreativeItem(inv, drag.id);
        if (r.got > 0) {
          sfxPickup();
          toast(ui, '+ ' + itemName(drag.id) + (r.got > 1 ? ' ×' + r.got : ''));
        } else toast(ui, 'Inventory full');
        return true;
      }

      return true;
    }

    // Non-drag click handling
    if (!h) {
      // Click empty creative backdrop with a picked inv item → void
      if (ui.creativeOpen && ui.invPick && (ui.invPick.from === 'hotbar' || ui.invPick.from === 'bag')) {
        voidInvPick(s);
        return true;
      }
      return true;
    }

    if (h.kind === 'close') {
      if (ui.creativeOpen) ui.creativeOpen = false;
      else if (ui.bagOpen) ui.bagOpen = false;
      else if (ui.chestOpen) ui.chestOpen = null;
      else if (ui.craftOpen) ui.craftOpen = false;
      ui.invPick = null;
      ui.hoverTip = null;
      return true;
    }
    if (h.kind === 'wtab') {
      switchMenuTab(s, h.tab);
      return true;
    }
    if (h.kind === 'sort' || h.kind === 'match' || h.kind === 'takeall') {
      const chest = ui.chestOpen && ui.chestOpen.slots;
      if (h.kind === 'sort') {
        sortSlots(inv.bag);
        sfxPlace();
        toast(ui, 'Backpack sorted');
      } else if (chest) {
        const moved = h.kind === 'match' ? putMatching(inv, chest) : takeAll(inv, chest);
        if (moved) sfxPickup();
        toast(ui, h.kind === 'match'
          ? (moved ? 'Put ' + moved + ' in the chest' : 'Nothing to add')
          : (moved ? 'Took ' + moved : chest.some(Boolean) ? 'Your bag is full!' : 'The chest is empty'));
      }
      ui.invPick = null;
      syncEquippedTool(inv);
      return true;
    }
    if (h.kind === 'keepsake') {
      ui.keepLook = !ui.keepLook;
      ui.invPick = null;
      return true;
    }
    ui.keepLook = false;
    if (h.kind === 'look') {
      // main.js puts the wardrobe over the game.
      ui.lookOpen = true;
      ui.invPick = null;
      return true;
    }
    if (h.kind === 'put') {
      putAwayNearby(s);
      ui.invPick = null;
      syncEquippedTool(inv);
      return true;
    }
    if (h.kind === 'half') {
      halvePick(s);
      return true;
    }
    if (h.kind === 'ctab') {
      ui.creativeTab = h.tab;
      ui.creativeQuery = '';
      ui.creativeScroll = 0;
      ui.familyOpen = null;
      stopSwipe(ui);
      return true;
    }
    if (h.kind === 'scroll') {
      stepList(ui, ui, 'creativeScroll', h.dir);
      return true;
    }
    if (h.kind === 'family') {
      toggleFamily(ui, 'creative', h);
      return true;
    }
    if (h.kind === 'stow') {
      stowHotbarToBag(s);
      return true;
    }
    if (h.kind === 'void') {
      if (ui.invPick) voidInvPick(s);
      return true;
    }

    // Creative give (click)
    if (h.kind === 'give') {
      // Holding inv item + click catalog → delete held item
      if (ui.invPick && (ui.invPick.from === 'hotbar' || ui.invPick.from === 'bag')) {
        voidInvPick(s);
        return true;
      }
      // Double-click give
      const key = 'give:' + h.id;
      const now = performance.now();
      const last = ui.invClickLast;
      const dbl = last && last.key === key && (now - last.t) < 380;
      ui.invClickLast = { key, t: now };
      const times = dbl ? 2 : 1;
      let gotTotal = 0;
      usedFromFamily(ui, h.id);
      for (let n = 0; n < times; n++) {
        const r = giveCreativeItem(inv, h.id);
        gotTotal += r.got;
        if (r.got <= 0) break;
      }
      if (gotTotal > 0) {
        sfxPickup();
        toast(ui, '+ ' + itemName(h.id) + (gotTotal > 1 ? ' ×' + gotTotal : ''));
      } else toast(ui, 'Inventory full');
      return true;
    }

    if (h.kind === 'slot') {
      const key = h.from + ':' + h.i;
      const now = performance.now();
      const last = ui.invClickLast;
      const dbl = last && last.key === key && (now - last.t) < 380;
      ui.invClickLast = { key, t: now };
      handleInvSlotClick(s, h.from, h.i, { doubleClick: dbl });
      return true;
    }

    return true;
  }

  return true;
}

/** @deprecated use gameUiPointer — kept for craft-only path */
export function gameClickCraft(x, y) {
  if (!session) return false;
  const ui = session.ui;
  const inv = session.inv;
  // Prefer unified handler for inv menus
  if (ui.creativeOpen || ui.bagOpen || ui.chestOpen) {
    return gameUiPointer(x, y, 'up');
  }

  if (!ui.craftOpen) return false;

  if (outsidePanel(ui, x, y)) {
    closeOpenPanel(ui);
    return true;
  }

  const hits = ui.craftHit || [];
  // Later hits are drawn on top.
  const h = hitTest(hits, x, y);
  if (!h) return true; // swallow clicks while open
  const s = session;
  if (h.kind === 'close') {
    ui.craftOpen = false;
  } else if (h.kind === 'queued') {
    cancelCraft(s, h.i);
  } else if (h.kind === 'wtab') {
    if (h.tab !== 'craft') switchMenuTab(s, h.tab);
  } else if (h.kind === 'tab') {
    ui.craftTab = h.tab;
    ui.craftScroll = 0;
    ui.craftSelected = null;
    ui.craftBack = [];
    ui.craftFamily = null;
    stopSwipe(ui);
  } else if (h.kind === 'canOnly') {
    ui.craftCanOnly = !ui.craftCanOnly;
    ui.craftScroll = 0;
  } else if (h.kind === 'scroll') {
    stepList(ui, ui, 'craftScroll', h.dir);
  } else if (h.kind === 'family') {
    toggleFamily(ui, 'craft', h);
    // Opening shows what the slot stood for in the panel as well.
    if (ui.craftFamily === h.fam) {
      ui.craftBack = [];
      chooseRecipe(s, h.id);
    }
  } else if (h.kind === 'select') {
    ui.craftBack = [];
    if (h.family) usedFromFamily(ui, h.out);
    chooseRecipe(s, h.id);
  } else if (h.kind === 'wood') {
    ui.craftWood = h.wood;
    chooseRecipe(s, h.id);
  } else if (h.kind === 'upgrade') {
    ui.craftBack = [];
    ui.craftSelected = h.id;
  } else if (h.kind === 'doUpgrade') {
    doUpgrade(s);
  } else if (h.kind === 'next') {
    ui.craftBack = [];
    jumpToRecipe(s, h.id, true);
  } else if (h.kind === 'ingredient') {
    const from = craftView(inv, s.world, s.player, ui, ui.creative).selected;
    if (from) (ui.craftBack || (ui.craftBack = [])).push(from.recipe.id);
    jumpToRecipe(s, h.id, h.anyWood);
  } else if (h.kind === 'back') {
    const id = ui.craftBack && ui.craftBack.pop();
    if (id) jumpToRecipe(s, id);
  } else if (h.kind === 'minus' || h.kind === 'plus' || h.kind === 'max') {
    const view = craftView(inv, s.world, s.player, ui, ui.creative);
    if (!view.selected) return true;
    const recipe = view.selected.recipe;
    const most = Math.max(1, materialBatches(inv, view.chests, recipe));
    let n = view.count + (h.kind === 'plus' ? 1 : -1);
    if (h.kind === 'max') n = maxBatches(inv, view.chests, recipe);
    ui.craftCountFor = recipe.id;
    ui.craftCount = Math.max(1, Math.min(most, n));
  } else if (h.kind === 'craft') {
    if (!h.stationOk) {
      toast(ui, stationHint(h.recipe.station) || 'Need a station');
    } else {
      const count = ui.craftCountFor === h.recipe.id ? ui.craftCount : 1;
      // Creative makes things at once.
      if (ui.creative) doCraft(s, h.recipe, count);
      else orderCraft(s, h.recipe, count);
    }
  }
  return true;
}

/** True if a hostile is close enough that a swing should connect. */
export function isHostileNearPlayer(ents, player, range) {
  range = range == null ? 2.8 : range;
  if (!ents || !ents.hostiles) return false;
  for (const h of ents.hostiles) {
    if (Math.hypot(wrapDeltaX(player.x, h.x), (player.y - 0.5) - h.y) < range) return true;
  }
  return false;
}

/**
 * Tap hit-test: is the tapped tile on/near a living mob (hostiles first, then critters)?
 * Lets the player click an enemy to attack without the Attack button.
 */
export function findMobAtTile(ents, player, tx, ty) {
  if (!ents) return null;
  const lists = [ents.hostiles, ents.critters];
  let best = null;
  let bestD = 1.65;
  for (const list of lists) {
    if (!list) continue;
    for (const m of list) {
      // Mob body occupies roughly [feet-h, feet] vertically and ~w around x
      const mx = m.x;
      const my = m.y - (m.h || 1) * 0.5;
      const d = Math.hypot(wrapDeltaX(tx + 0.5, mx), (ty + 0.5) - my);
      const reach = 0.95 + (m.w || 0.6) * 0.5;
      if (d < reach && d < bestD) {
        bestD = d;
        best = m;
      }
    }
  }
  // Also accept "near player + near tap" for hostiles slightly off-tile
  if (!best && ents.hostiles) {
    for (const h of ents.hostiles) {
      const toPlayer = Math.hypot(wrapDeltaX(player.x, h.x), (player.y - 0.5) - h.y);
      const toTap = Math.hypot(wrapDeltaX(tx + 0.5, h.x), (ty + 0.5) - (h.y - (h.h || 1) * 0.5));
      if (toPlayer < 3.2 && toTap < 2.0) return h;
    }
  }
  return best;
}

const TOO_FAR_HIT = 'Too far to hit';
/** Longest he walks to reach what was tapped: a step over, never a chase. */
const HUNT_SEC = 2;

const meleeTo = (s, e) => (e === s.bramble?.b ? s.bramble.reach()
  : meleeCheck(s.world, s.player, getMeleeWeapon(s.inv), e, !e.hostile));

function faceTo(player, e) {
  const dx = wrapDeltaX(player.x, e.x);
  if (Math.abs(dx) > 0.05) player.facing = Math.sign(dx);
}

/** Ground to walk on all the way to column x: no lava, no magma, no drop of more than a step. */
function safeWalk(world, player, x) {
  const dx = wrapDeltaX(player.x, x);
  const feet = Math.floor(player.y - 0.05);
  const from = Math.floor(player.x);
  const cols = Math.abs(Math.floor(player.x + dx) - from);
  for (let i = 1; i <= cols; i++) {
    const col = from + Math.sign(dx) * i;
    let floor = false;
    for (let y = feet - 1; y <= feet + 2 && !floor; y++) {
      const id = getTile(world, col, y);
      if (id === BLOCK.LAVA || id === BLOCK.MAGMA) return false;
      floor = id === BLOCK.WATER || isPlatform(id) || bodySolid(world, col, y);
    }
    if (!floor) return false;
  }
  return true;
}

/** A tap on a creature: turn to it and swing. Kids mode first walks the last bit. */
function swingAt(s, e) {
  const { player, input, ui } = s;
  faceTo(player, e);
  const can = meleeTo(s, e);
  if (ui.controlMode !== 'kids' || can === 'hit') return doPlayerAttack(s);
  // A friend on the way to being one is left alone.
  if (e.tame || e.fed) return;
  // Only along the level: he is not sent down a pit or up a tower after it.
  if (can === 'blocked' || player.inBoat || Math.abs(e.y - player.y) > 1.2) {
    toast(ui, can === 'blocked' ? 'Can’t reach it' : TOO_FAR_HIT);
    return;
  }
  if (!safeWalk(s.world, player, e.x)) { toast(ui, TOO_FAR_HIT); return; }
  clearKidsQueue(input);
  setMoveTarget(input, Math.floor(e.x), Math.floor(e.y - 0.5));
  s.huntGoal = { e, order: input.kidsQueue[0], t: 0 };
}

/** Once a frame: swing on getting there; any other order or steering calls it off. */
function huntStep(s, dt) {
  const goal = s.huntGoal;
  if (!goal) return;
  const { player, input, ents, ui } = s;
  const { e } = goal;
  const steering = !!(input.left || input.right) && !(input.kidsQueue || []).includes(goal.order);
  if (menuOpen(ui)) return;
  const there = e === s.bramble?.b || [ents.hostiles, ents.critters, ents.animals].some(l => l && l.includes(e));
  if (steering || !there || e.tame || e.fed) {
    s.huntGoal = null;
    return;
  }
  const going = (input.kidsQueue || []).includes(goal.order);
  if (meleeTo(s, e) === 'hit') {
    if (player.attackCd > 0) return;
    s.huntGoal = null;
    if (going) clearKidsQueue(input);
    faceTo(player, e);
    doPlayerAttack(s);
  } else if (!going || (goal.t += dt) > HUNT_SEC) {
    s.huntGoal = null;
    if (going) clearKidsQueue(input);
    toast(ui, TOO_FAR_HIT);
  }
}

export function doPlayerAttack(s) {
  const { player, inv, ents, world, ui, stats } = s;
  if (player.attackCd > 0) return;
  const diff = getDifficulty(s.difficultyId);
  const held = selectedSlot(inv);
  const result = tryMeleeAttack(player, inv, ents, world, diff.playerDamageMul);
  sfxSwing();
  if (result.hits > 0) sfxDig(BLOCK.WHITE_WOOL);
  if (held && isTool(held.id) && selectedSlot(inv) !== held) sfxToolBreak();
  s.bramble?.struck();
  if (result.hits > 0) {
    const col = result.fist ? '#ffcc88' : '#fff';
    spawnBurst(s.particles, player.x + player.facing * 0.8, player.y - 0.7, col, result.fist ? 8 : 6);
    if (result.kills > 0) {
      toast(ui, result.fist ? 'Punched out!' : 'Monster defeated!');
      unlockMilestone(world.meta, stats, ui, 'first_kill');
    }
  }
  const tool = getMeleeWeapon(inv);
  if (tool && tool.weapon) unlockMilestone(world.meta, stats, ui, 'first_sword');
}

/**
 * Cheat: instantly set time to morning.
 * (build cheat in a follow-up issue bb-bkv)
 */
/**
 * The times of day the clock cheat steps through.
 *
 * `t` runs 0..1 over a full cycle, with midnight at 0 and noon at 0.5 — the
 * same phase the sky and the sun's height are derived from, so these land where
 * they say they do.
 */
export const TIME_PHASES = [
  { id: 'morning', name: 'Morning', icon: '🌅', t: 0.33 },
  { id: 'midday', name: 'Midday', icon: '☀️', t: 0.5 },
  { id: 'evening', name: 'Evening', icon: '🌇', t: 0.75 },
  { id: 'night', name: 'Night', icon: '🌙', t: 0.0 },
];

/**
 * Cheat: step the clock to the next time of day.
 *
 * It used to jump to morning and only ever morning, so there was no way to go
 * and look at the dark. Tapping cycles morning → midday → evening → night,
 * which needs no menu — the button is the picker.
 *
 * @returns {{id:string,name:string,icon:string,t:number}|null} the phase now set
 */
/** Index of the listed phase a clock value is nearest to. The clock wraps. */
export function nearestTimePhase(t) {
  const cur = ((t % 1) + 1) % 1;
  let nearest = 0;
  let best = Infinity;
  for (let i = 0; i < TIME_PHASES.length; i++) {
    const raw = Math.abs(TIME_PHASES[i].t - cur);
    const d = Math.min(raw, 1 - raw);
    if (d < best) {
      best = d;
      nearest = i;
    }
  }
  return nearest;
}

/**
 * The phase after whichever one the clock is nearest to, so a tap always moves
 * time forward instead of sticking wherever it last landed.
 */
export function nextTimePhase(t) {
  return TIME_PHASES[(nearestTimePhase(t) + 1) % TIME_PHASES.length];
}

export function cheatSetDaytime() {
  if (!session) return null;
  const next = nextTimePhase(session.timeOfDay);
  session.timeOfDay = next.t;
  toast(session.ui, next.icon + ' ' + next.name);
  return next;
}

/**
 * Cheat: refill player hp, hunger, energy.
 */
export function cheatHealFeed() {
  if (!session || !session.player) return;
  session.player.hp = session.player.maxHp;
  session.player.hunger = session.player.maxHunger;
  session.player.energy = session.player.maxEnergy;
  // burning is a countdown in seconds, not a flag — survival.js decays it.
  session.player.burning = 0;
  toast(session.ui, 'All better!');
}

/**
 * Begin prefab placement: set pending state and wait for a tap.
 */
export function beginPrefabPlacement(prefabId) {
  if (!session) return;
  session.ui.pendingPrefab = prefabId;
  const name = getPrefab(prefabId)?.name;
  toast(session.ui, name ? 'Tap where to build the ' + name : 'Tap where to build!');
}

/**
 * Cancel a pending prefab placement.
 */
export function cancelPrefabPlacement() {
  if (!session) return;
  session.ui.pendingPrefab = null;
}

/**
 * Undo the last prefab placement.
 */
export function undoLastPrefab() {
  if (!session) return;
  if (!session.ui.lastPrefabUndo) {
    toast(session.ui, 'Nothing to undo');
    return;
  }
  const { world, ui } = session;
  for (const b of undoPrefab(world, ui.lastPrefabUndo)) spawnDrop(session.ents, b.x + 0.5, b.y + 0.5, b.id, 1);
  spillDecor(session, ui.lastPrefabUndo);
  ui.lastPrefabUndo = null;
  toast(session.ui, 'Build undone');
}

/**
 * Commit what a child typed onto the sign that is currently open.
 * Passing null just closes the editor without changing anything.
 */
export function commitSignText(text) {
  if (!session || !session.ui.signEdit) return;
  const { x, y, portal } = session.ui.signEdit;
  session.ui.signEdit = null;
  if (text == null) return;
  if (portal) {
    const name = setPortalName(session.world, x, y, text);
    if (name) toast(session.ui, 'Named ' + name);
    return;
  }
  const written = setSignText(session.world.meta, x, y, text);
  toast(session.ui, written ? 'Sign written' : 'Sign cleared');
}

/** The sign waiting on the keyboard, or null. */
export function pendingSignEdit() {
  return (session && session.ui.signEdit) || null;
}

export function getSession() {
  return session;
}
