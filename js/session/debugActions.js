/**
 * What the cheats and the debug menu do to a running game. No DOM.
 * Debug-only actions are in debugTools.js, which is loaded when first used.
 */
import { REACH, WORLD_H, SKY_LIMIT } from '../core/constants.js';
import { WORLD_W } from '../core/worldSize.js';
import { BLOCK, isFence } from '../content/blocks.js';
import { SPAWN_EGGS } from '../content/spawneggs.js';
import { RECIPES, BENCH_UPGRADES } from '../content/recipes.js';
import { SWITCH_IDS } from '../content/cheats.js';
import { getCheatsEnabled, isCheatActive } from '../save/save.js';
import { getTile, wrapX, flushLight } from '../world/index.js';
import { blocksWay } from '../world/trees.js';
import { getOff } from '../entities/riding.js';
import { hatch } from '../entities/spawn.js';
import { findSpawn } from '../player/index.js';
import { listPortals, arrivalSpot } from '../interact/portals.js';
import { exploredOf, markRect } from '../interact/explored.js';
import { seedKnown } from '../interact/unlocks.js';
import { craftRules } from '../interact/crafting.js';
import { clampCamY } from '../systems/camera.js';

export const LONG_REACH = 9;
export const RUN_BOOST = 1.6;
const NONE = Object.freeze({});

/** Switch id -> true, for those on. The same empty object when cheats are off. */
export function activeSwitches() {
  if (!getCheatsEnabled()) return NONE;
  const out = {};
  for (const id of SWITCH_IDS) if (isCheatActive(id)) out[id] = true;
  return out;
}

/** Set what the player can do from the switches. Run each frame. */
export function applyCheats(s, creative) {
  // Cheats do nothing in a shrine.
  if (s.shrine) return NONE;
  const c = activeSwitches();
  const p = s.player;
  // Coming out of the air when a switch goes off must not hurt.
  const was = s.cheat || NONE;
  if (((was.fly && !c.fly && !creative) || (was.highjump && !c.highjump)) && !p.onGround) p.softLand = true;
  s.cheat = c;
  p.safe = !!c.nohurt;
  p.fastDig = !!c.fastdig;
  p.runBoost = c.runfast ? RUN_BOOST : 1;
  p.highJump = !!c.highjump;
  p.noFall = !!c.nofall;
  p.endless = !!c.endless;
  p.noWear = !!c.nobreak;
  p.friendly = !!c.friendly;
  p.reach = c.longreach ? LONG_REACH : REACH;
  craftRules.free = !!c.freecraft;
  if (!getCheatsEnabled() || !isCheatActive('weather')) s.weatherSet = null;
  s.world.bright = !!c.lightcaves;
  s.ui.flyButton = !!c.fly;
  return c;
}

/** Morning 0..1 as on the clock: midnight 0, noon 0.5. */
export function setTimeOfDay(s, t) {
  s.timeOfDay = ((t % 1) + 1) % 1;
}

export const WEATHER_KINDS = [null, 'rain', 'snow', 'clear'];

/** `kind` null lets the sky decide again. */
export function setWeather(s, kind, strength = 1) {
  s.weatherSet = kind ? { kind, strength: kind === 'clear' ? 0 : strength } : null;
}

export function nextWeather(s) {
  const now = s.weatherSet ? s.weatherSet.kind : null;
  const next = WEATHER_KINDS[(WEATHER_KINDS.indexOf(now) + 1) % WEATHER_KINDS.length];
  setWeather(s, next);
  return next;
}

export const bedSpot = (s) => findSpawn(s.world, s.player);

/** Can he stand with his feet on top of the block under row `row`? */
function standable(world, x, row) {
  if (row < SKY_LIMIT + 1 || row >= WORLD_H - 2) return false;
  for (const y of [row, row - 1]) {
    const t = getTile(world, x, y);
    if (t === BLOCK.LAVA || t === BLOCK.WATER || blocksWay(world, x, y)) return false;
  }
  const under = getTile(world, x, row + 1);
  return !isFence(under) && blocksWay(world, x, row + 1);
}

/** The nearest dry place to stand near (tx, ty), or null. */
export function standSpot(world, tx, ty, wide = 8, high = 40) {
  tx = Math.floor(tx);
  ty = Math.floor(ty);
  let best = null;
  for (let dx = -wide; dx <= wide; dx++) {
    for (let dy = -high; dy <= high; dy++) {
      const cost = Math.abs(dx) * 2 + Math.abs(dy);
      if (best && cost >= best.cost) continue;
      if (standable(world, wrapX(tx + dx), ty + dy)) best = { x: wrapX(tx + dx) + 0.5, y: ty + dy + 1, cost };
    }
  }
  return best && { x: best.x, y: best.y };
}

/** Put him at feet position (x, y) at once, safely, with the view on him. */
export function moveTo(s, x, y) {
  const { world, player, cam, ui, input } = s;
  if (player.ride) getOff(world, player);
  Object.assign(player, {
    x: wrapX(x), y: Math.max(SKY_LIMIT + player.h, Math.min(WORLD_H - 2, y)), vx: 0, vy: 0, fallDist: 0, fallVy: 0,
    inBoat: false, flying: false, mining: null, grapple: null, softLand: true,
  });
  s._hadBoat = false;
  s.fishing = ui.fishing = null;
  ui.travel = ui.portalOpen = null;
  if (input) {
    input.moveTarget = null;
    input.camUserPanned = false;
    if (input.kidsQueue) input.kidsQueue.length = 0;
  }
  if (!world.lightDirtyCols) world.lightDirtyCols = new Set();
  world.lightDirtyCols.add(wrapX(Math.floor(player.x)));
  world.dirtyLight = true;
  flushLight(world);
  cam.x = player.x;
  cam.y = clampCamY(player.y - 1.2);
  cam.trip = null;
}

export function goHome(s) {
  const at = findSpawn(s.world, s.player);
  moveTo(s, at.x + 0.5, at.y);
  return at.atBed ? 'Home at your bed' : 'Back at the start';
}

/** Where "Go to a Place" can take him: the start, his bed, villages and portals. */
export function places(s) {
  const { world, player } = s;
  const out = [];
  const start = findSpawn(world);
  out.push({ id: 'start', name: 'The Start', x: start.x, y: start.y });
  const home = findSpawn(world, player);
  if (home.atBed) out.push({ id: 'home', name: 'Your Bed', x: home.x, y: home.y });
  (world.meta.villages || []).forEach((v, i) => out.push({ id: 'village' + i, name: 'Village ' + (i + 1), x: v.cx, y: v.g }));
  for (const p of listPortals(world)) out.push({ id: 'portal' + p.key, name: p.name, x: p.x, y: p.y, portal: true });
  return out;
}

export function goPlace(s, place) {
  const at = place.portal ? arrivalSpot(s.world, place.x, place.y) : standSpot(s.world, place.x, place.y);
  if (!at) return 'That place is blocked';
  moveTo(s, at.x, at.y);
  return 'Now at ' + place.name;
}

export function showAllMap(s) {
  const exp = exploredOf(s.world, s.player);
  markRect(exp, 0, 0, WORLD_W - 1, WORLD_H - 1);
  return 'The whole map is filled in';
}

export function unlockAllRecipes(s) {
  const meta = s.world.meta;
  if (!meta.known) seedKnown(meta, s.inv);
  for (const r of [...RECIPES, ...BENCH_UPGRADES]) {
    meta.known[r.out[0]] = 1;
    for (const [id] of r.in) meta.known[id] = 1;
  }
  meta.fresh = Object.create(null);
  return 'Every recipe is in Craft now';
}

export function clearBadGuys(s) {
  const n = s.ents.hostiles.length;
  s.ents.hostiles.length = 0;
  return n ? 'Sent ' + n + ' monsters away' : 'There are no monsters about';
}

/** Hatch a creature just in front of him, or behind if there is no room. */
export function hatchNear(s, id) {
  const { world, player, ents } = s;
  if (!SPAWN_EGGS[id]) return { ok: false, msg: 'Nothing to hatch' };
  const face = player.facing < 0 ? -1 : 1;
  let r = null;
  for (const dx of [2 * face, -2 * face, 3 * face, 0]) {
    r = hatch(ents, world, id, Math.floor(player.x + dx), Math.floor(player.y - 1), 6);
    if (r.ok) break;
  }
  return r;
}

/** The window of every item (the Creative list), in any world. */
export function openItems(s) {
  const ui = s.ui;
  ui.craftOpen = ui.bagOpen = ui.awardsOpen = false;
  ui.chestOpen = ui.portalOpen = ui.folkOpen = ui.mapOpen = null;
  ui.invPick = null;
  ui.creativeOpen = true;
  ui.cheatItems = true;
}
