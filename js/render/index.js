import {
  W, H, TILE, WORLD_H, SURFACE_Y,
} from '../core/constants.js';
import { WORLD_W } from '../core/worldSize.js';
import { getDifficulty, creativeCatalog } from '../core/difficulty.js';
import { BLOCK, BLOCK_META, isPlatform } from '../content/blocks.js';
import { FOOD, isTool, isFood, isWeapon } from '../content/tools.js';
import { itemName, isBlockItem } from '../content/items.js';
import { hudLayout, STICK, attackPad } from './hudLayout.js';
import {
  wrapX, wrapDeltaX, getTile, getLight, getRenderLight, sampleLight, lightToBrightness, isSolid,
} from '../world/index.js';
import {
  isRoofSolidId, isCaveOpenTile, isShelteredAir, caveAirColor,
  inferCaveWallId, caveWallColor, wallNoise2D, normalizeWallId,
} from '../world/shelter.js';
// re-export for tests / tooling
export {
  isRoofSolidId, isCaveOpenTile, isShelteredAir, caveAirColor,
  inferCaveWallId, caveWallColor, wallNoise2D, normalizeWallId,
} from '../world/shelter.js';
import { textures, getCubeTex, getTileTex, getSoftTex, getItemIcon } from '../textures/textures.js';
import { drawEntities } from '../entities/draw.js';
import { drawParticles } from '../particles/particles.js';
import { HOTBAR_SIZE, BAG_SIZE, canCraft, bagUsed, countItem } from '../inventory/inventory.js';
import {
  CRAFT_TABS, recipesInTab, missingMaterials, stationHint,
  stationAvailable, getChest, getTorchFacing, getLanternMode, isDoorOpen, getSignText,
} from '../interact/index.js';
import { chestPanelLayout } from './chestLayout.js';
import { drawFurniturePiece, drawTorchSprite, drawLanternSprite } from './furniture.js';
import { itemGrip } from './items.js';
import { drawItemCached } from './iconCache.js';
import { drawHero } from './hero/draw.js';
import { SX, SY } from './scale.js';
import { makeRegionWatch } from './perf.js';
import {
  getPatch, getWallPatch, patchCell, neighbourMask, mipFor, mod, blendRank, getEdgeTile,
  getFringe, FRINGE_PAD, FRINGE_H, getLeafPiece, getLeafKnot, LEAF_PAD, getWaterStrip, WATER_DEPTHS,
  getShadowPiece, getFeatherPiece, getGlassPiece, drawGlint,
} from './tiles.js';
import { drawCelestial, drawClouds, drawParallax, drawRain, drawVignette } from './sky.js';
// The sky lives in sky.js; re-exported so callers and tests keep one import.
export {
  celestialPos, celestialAlpha, drawCelestial, drawClouds, drawParallax, drawRain, biomeWeights,
} from './sky.js';

// Re-export layout for tests
export { chestPanelLayout };

/**
 * High-quality 2.5D Blockheads-style renderer:
 * textured cubes, ambient occlusion, clouds, day/night, sprite player.
 */

/**
 * Outdoor sky palette.
 * Clear day = blue. Rain = gray overcast. Night = deep blue-black.
 * @param {number} weather 0 clear … 1 heavy rain
 */
export function skyColors(timeOfDay, weather) {
  const t = timeOfDay;
  const day = Math.sin(t * Math.PI * 2 - Math.PI / 2) * 0.5 + 0.5;
  // Clear blue daytime (not beige)
  let top = lerpColor('#0a1028', '#3a7ec8', day);
  let mid = lerpColor('#101830', '#6aabe8', day);
  let bot = lerpColor('#182038', '#a8d0f5', Math.min(1, day * 1.1));
  const rise = Math.max(0, 1 - Math.abs(t - 0.25) * 11);
  const set = Math.max(0, 1 - Math.abs(t - 0.75) * 11);
  let warm = Math.max(rise, set);
  const rain = Math.max(0, Math.min(1, weather || 0));
  // Rain kills sunset warmth and washes sky gray
  if (rain > 0.08) {
    warm *= 1 - rain * 0.9;
    const grayTop = lerpColor('#1a1e28', '#5a6570', day);
    const grayMid = lerpColor('#222830', '#7a8490', day);
    const grayBot = lerpColor('#2a3038', '#9aa4b0', day);
    top = mixHex(top, grayTop, rain * 0.92);
    mid = mixHex(mid, grayMid, rain * 0.92);
    bot = mixHex(bot, grayBot, rain * 0.88);
  }
  return {
    top: mixHex(top, '#ff7a3a', warm * 0.45),
    mid: mixHex(mid, '#ffb04a', warm * 0.32),
    bot: mixHex(bot, '#ffd8a8', warm * 0.22),
    day,
    warm,
    sunAngle: t,
    rain,
  };
}

export function lerpColor(a, b, t) { return mixHex(a, b, t); }

export function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}

export function mixHex(a, b, t) {
  t = Math.max(0, Math.min(1, t));
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A.r + (B.r - A.r) * t, A.g + (B.g - A.g) * t, A.b + (B.b - A.b) * t);
}

export function shadeHex(hex, mul) {
  const c = hexToRgb(hex);
  return rgbToHex(c.r * mul, c.g * mul, c.b * mul);
}

export function renderWorld(ctx, world, player, inv, cam, timeOfDay, ui, particles, ents) {
  const weather = (ui && ui.weather) || 0;
  let sky;
  try {
    sky = skyColors(timeOfDay, weather);
  } catch (_) {
    sky = { top: '#0a1028', mid: '#101830', bot: '#1a2838', day: 0.5, warm: 0 };
  }

  // Guard bad camera/zoom (NaN → blank world on iPad)
  if (!cam || !Number.isFinite(cam.x) || !Number.isFinite(cam.y)) {
    cam = cam || {};
    cam.x = (player && Number.isFinite(player.x)) ? player.x : 0;
    cam.y = (player && Number.isFinite(player.y)) ? player.y - 1 : 40;
  }
  let zoom = (cam && cam.zoom) || (ui && ui.zoom) || 1;
  if (!Number.isFinite(zoom) || zoom < 0.3) zoom = 1;
  const ts = TILE * zoom;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'low';

  // Sunsets want purple, rose and peach; blending blue straight to orange is mud.
  const dome = sky.warm > 0 ? {
    ...sky,
    top: mixHex(sky.top, '#4d479c', sky.warm * 0.75),
    mid: mixHex(sky.mid, '#e87f98', sky.warm * 0.7),
    bot: mixHex(sky.bot, '#ffb865', sky.warm * 0.8),
  } : sky;

  // Always draw outdoor sky first — cave air paints dark ON TOP per-tile.
  // (Full-screen black mode was stuck on and blanked the outdoors.)
  try {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, dome.top);
    g.addColorStop(0.36, dome.mid);
    g.addColorStop(0.62, dome.bot);
    g.addColorStop(1, mixHex(dome.bot, sky.warm > 0.1 ? '#ff9a8a' : '#eaf6ff', sky.warm > 0.1 ? sky.warm * 0.5 : sky.day * 0.4));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (!allUnderground(world, cam, ts)) {
      if (weather < 0.45) drawCelestial(ctx, sky, timeOfDay);
      drawClouds(ctx, cam.x, sky, timeOfDay, weather);
      // Scenery sinks a little as you climb and rises as you dig.
      const surf = (world.surface && world.surface[wrapX(Math.floor(cam.x))]) || SURFACE_Y;
      const lift = Math.max(-26, Math.min(40, (surf - cam.y) * ts * 0.12));
      drawParallax(ctx, cam.x, sky.day, { world, sky: dome, lift });
    }
  } catch (_) {
    ctx.fillStyle = '#1a2830';
    ctx.fillRect(0, 0, W, H);
  }

  const tilesX = Math.ceil(W / ts) + 3;
  const tilesY = Math.ceil(H / ts) + 3;
  const startTX = Math.floor(cam.x - W / (2 * ts)) - 1;
  const startTY = Math.floor(cam.y - H / (2 * ts)) - 1;

  let emitters = [];
  const now = performance.now();
  try {
    emitters = collectEmitters(world, startTX, startTY, tilesX, tilesY);
  } catch (_) {
    emitters = [];
  }

  // Fancy world draw — fully isolated. On any failure, fall back to flat colors
  // so iPad never sits on a blank sky with a "dead" game.
  let worldOk = false;
  try {
    try {
      drawSeamlessTerrain(ctx, world, cam, ts, startTX, startTY, tilesX, tilesY, sky, emitters, now, player);
    } catch (err) {
      console.warn('[blockbound] terrain', err);
      drawSimpleTerrainFallback(ctx, world, cam, ts, startTX, startTY, tilesX, tilesY);
    }

    const deferred = [];
    for (let ty = startTY; ty <= startTY + tilesY; ty++) {
      if (ty < 0 || ty >= WORLD_H) continue;
      for (let tx = startTX; tx <= startTX + tilesX; tx++) {
        const wx = wrapX(tx);
        const id = getTile(world, wx, ty);
        if (id === BLOCK.AIR || isTerrainBlock(id) || isLayerBlock(id)) continue;
        const meta = BLOCK_META[id];
        const sx = (tx - cam.x) * ts + W / 2;
        const sy = (ty - cam.y) * ts + H / 2;
        let lvl = 8;
        try {
          lvl = (
            sampleLight(world, wx + 0.2, ty + 0.2)
            + sampleLight(world, wx + 0.8, ty + 0.2)
            + sampleLight(world, wx + 0.2, ty + 0.8)
            + sampleLight(world, wx + 0.8, ty + 0.8)
          ) * 0.25;
        } catch (_) {}
        const fl = emitterFlickerAt(wx + 0.5, ty + 0.5, emitters, now);
        if (lvl > 2) lvl = Math.min(15, lvl * (0.92 + 0.1 * fl));
        let dayMul = lightToBrightness(lvl, { ambient: 0.08 });
        try {
          const sheltered = shelteredNow(world, wx, ty);
          const nearSurface = !sheltered && ty <= (world.surface[wx] || SURFACE_Y) + 1;
          if (nearSurface && lvl >= 8) {
            const skyMul = 0.2 + 0.8 * sky.day;
            dayMul = Math.max(dayMul, skyMul * lightToBrightness(lvl, { ambient: 0.15 }));
          }
        } catch (_) {}
        const ao = 0;
        if (meta && !meta.solid && id !== BLOCK.WORKBENCH) {
          deferred.push({ sx, sy, id, dayMul, wx, ty, ao });
        } else {
          try { drawBlock(ctx, sx, sy, ts, id, dayMul, wx, ty, ao, world); }
          catch (_) { fillTileColor(ctx, sx, sy, ts, id); }
        }
      }
    }
    for (const d of deferred) {
      try { drawBlock(ctx, d.sx, d.sy, ts, d.id, d.dayMul, d.wx, d.ty, d.ao, world); }
      catch (_) { fillTileColor(ctx, d.sx, d.sy, ts, d.id); }
    }
    worldOk = true;
  } catch (err) {
    console.warn('[blockbound] world draw failed — simple fallback', err);
    drawSimpleTerrainFallback(ctx, world, cam, ts, startTX, startTY, tilesX, tilesY);
  }

  // Characters, items and menus are few draws, so they get the good filter.
  ctx.imageSmoothingQuality = 'high';

  // Soft torch glows outdoors only
  try {
    const px = wrapX(Math.floor(player.x));
    const py = Math.floor(player.y - player.h * 0.5);
    if (!isShelteredAir(world, px, py)) {
      drawEmitterBlooms(ctx, world, cam, ts, emitters, now);
    }
  } catch (_) {}

  // Hover outline
  try {
    if (ui && ui.hoverTx != null && ui.hoverTy != null) {
      const htx = nearestViewX(cam.x, ui.hoverTx);
      const hsx = (htx - cam.x) * ts + W / 2;
      const hsy = (ui.hoverTy - cam.y) * ts + H / 2;
      ctx.save();
      ctx.strokeStyle = (ui.hoverTx != null && ui.holdMining)
        ? 'rgba(255,200,100,0.9)'
        : 'rgba(140,210,255,0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(hsx + 1, hsy + 1, ts - 2, ts - 2);
      ctx.restore();
    }
  } catch (_) {}

  // Mining crack overlay
  try {
    if (player.mining) {
      const tx = nearestViewX(cam.x, player.mining.tx);
      const sx = (tx - cam.x) * ts + W / 2;
      const sy = (player.mining.ty - cam.y) * ts + H / 2;
      const p = Math.min(1, player.mining.progress / player.mining.need);
      drawCrack(ctx, sx, sy, ts, p);
    }
  } catch (_) {}

  // Sign words go on after the terrain: a sign is a label, and a label that
  // half a block covers up is no label at all.
  try { drawSignText(ctx, world, cam, ts, startTX, startTY, tilesX, tilesY); } catch (_) {}

  try { if (ents) drawEntities(ctx, ents, cam, ts); } catch (_) {}
  try { if (particles) drawParticles(ctx, particles, cam, ts); } catch (_) {}

  try {
    drawPlayer(ctx, player, cam, ts, inv, !!(ui && ui.frozen));
  } catch (err) {
    // Absolute last-resort player so the world never looks empty
    try {
      const sx = (player.x - cam.x) * ts + W / 2;
      const sy = (player.y - cam.y) * ts + H / 2;
      ctx.fillStyle = '#ee6c4d';
      ctx.fillRect(sx - 8, sy - 28, 16, 28);
      ctx.fillStyle = '#e8c49a';
      ctx.fillRect(sx - 6, sy - 36, 12, 10);
    } catch (_) {}
  }
  try {
    if (ui && ui.kidsQueue && ui.kidsQueue.length) drawKidsQueue(ctx, ui.kidsQueue, cam, ts);
    else if (ui && ui.moveMarker) drawMoveMarker(ctx, ui.moveMarker, cam, ts);
  } catch (_) {}
  if (!worldOk && ui) {
    ui.toast = ui.toast || 'Simple graphics mode';
    if (ui.toastT < 0.5) ui.toastT = 2;
  }

  // Rain only under open sky (not in caves / dug-outs)
  if (ui && ui.weather > 0.05) {
    const px = wrapX(Math.floor(player.x));
    const py = Math.floor(player.y - player.h * 0.5);
    if (!isShelteredAir(world, px, py)) {
      drawRain(ctx, ui.weather, cam, timeOfDay, { precip: ui.precip, world, ts });
    }
  }

  // Soft screen-edge vignette only outdoors at night
  if (sky.day < 0.55) {
    const px = wrapX(Math.floor(player.x));
    const py = Math.floor(player.y - player.h * 0.5);
    if (!isShelteredAir(world, px, py)) drawVignette(ctx, (0.55 - sky.day) * 0.75);
  }

  // The title screen wants the world and nothing on top of it.
  if (ui && ui.bare) return;

  // HUD + menus always last — isolated so a world-draw glitch cannot hide Craft/Bag
  try {
    drawHUD(ctx, player, inv, world, cam, ui, sky);
  } catch (err) {
    console.warn('[blockbound] HUD', err);
  }
  try {
    if (ui.chestOpen) drawChestPanel(ctx, inv, ui);
    if (ui.bagOpen) drawBagPanel(ctx, inv, ui);
    if (ui.creativeOpen) drawCreativePanel(ctx, inv, ui);
    if (ui.craftOpen) drawCraftPanel(ctx, inv, world, player, ui);
    if (ui.bagOpen || ui.creativeOpen || ui.chestOpen) {
      drawInvDragGhost(ctx, ui);
      drawHoverTip(ctx, ui);
    }
  } catch (err) {
    console.warn('[blockbound] menu panel', err);
    try {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(W * 0.1, H * 0.2, W * 0.8, H * 0.5);
      ctx.fillStyle = '#7dffa0';
      ctx.font = '700 18px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('Menu glitch — tap ☰ Menu', W / 2, H / 2);
    } catch (_) {}
  }
}

/** Drawn into the lit world layer, so the per-tile block pass skips them. */
function isLayerBlock(id) {
  return id === BLOCK.WATER || id === BLOCK.LEAVES || id === BLOCK.GLASS || id === BLOCK.LADDER
    || id === BLOCK.LAVA;
}

/** True when every visible cell is below ground, so no sky can show. */
function allUnderground(world, cam, ts) {
  if (!world || !world.surface) return false;
  const top = Math.floor(cam.y - H / (2 * ts)) - 1;
  const half = Math.ceil(W / (2 * ts)) + 1;
  for (let tx = Math.floor(cam.x) - half; tx <= cam.x + half; tx++) {
    if (world.surface[wrapX(tx)] >= top - 1) return false;
  }
  return true;
}

export function nearestViewX(camX, tileX) {
  const base = wrapX(tileX);
  let best = base;
  let bestD = Infinity;
  for (let k = -1; k <= 1; k++) {
    const c = base + k * WORLD_W;
    const d = Math.abs(c + 0.5 - camX);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

/** True when a canvas/image source is safe for drawImage (avoids iOS InvalidStateError). */
export function isDrawable(img) {
  if (!img) return false;
  try {
    if (typeof img.complete === 'boolean' && !img.complete) return false;
    if (img.naturalWidth != null && img.naturalWidth === 0 && img.tagName === 'IMG') return false;
    if (img.width === 0 || img.height === 0) return false;
    return true;
  } catch (_) {
    return false;
  }
}

function fillTileColor(ctx, sx, sy, ts, id) {
  const meta = BLOCK_META[id];
  ctx.fillStyle = (meta && meta.color) || '#6a6a72';
  ctx.fillRect(sx, sy, ts + 0.5, ts + 0.5);
}

/** Flat-color world when textured pipeline fails (keeps Easy/Creative playable on iPad). */
function drawSimpleTerrainFallback(ctx, world, cam, ts, startTX, startTY, tilesX, tilesY) {
  for (let ty = startTY; ty <= startTY + tilesY; ty++) {
    if (ty < 0 || ty >= WORLD_H) continue;
    for (let tx = startTX; tx <= startTX + tilesX; tx++) {
      const wx = wrapX(tx);
      const id = getTile(world, wx, ty);
      if (id === BLOCK.AIR || id === BLOCK.WATER) {
        if (id === BLOCK.WATER) {
          const sx = (tx - cam.x) * ts + W / 2;
          const sy = (ty - cam.y) * ts + H / 2;
          ctx.fillStyle = 'rgba(58,143,212,0.65)';
          ctx.fillRect(sx, sy, ts + 0.5, ts + 0.5);
        }
        continue;
      }
      const sx = (tx - cam.x) * ts + W / 2;
      const sy = (ty - cam.y) * ts + H / 2;
      fillTileColor(ctx, sx, sy, ts, id);
    }
  }
}

/** Pulsing “go here” marker for Kids tap-to-walk. */
export function drawMoveMarker(ctx, marker, cam, ts) {
  if (!marker) return;
  const vx = nearestViewX(cam.x, marker.x - 0.5) + 0.5;
  const sx = W / 2 + (vx - cam.x) * ts;
  const sy = H / 2 + (marker.y - cam.y) * ts;
  const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 180);
  ctx.save();
  ctx.strokeStyle = `rgba(125, 255, 160, ${0.35 + 0.45 * pulse})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, ts * (0.35 + 0.08 * pulse), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = `rgba(125, 255, 160, ${0.2 + 0.15 * pulse})`;
  ctx.beginPath();
  ctx.arc(sx, sy, ts * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7dffa0';
  ctx.font = '700 14px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('▼', sx, sy - ts * 0.45);
  ctx.restore();
}

/**
 * Draw staged Kids jobs: walk (green), dig (orange), build (blue), use (purple).
 * Active (first) job pulses harder.
 */
export function drawKidsQueue(ctx, queue, cam, ts) {
  if (!queue || !queue.length) return;
  const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 160);
  ctx.save();
  for (let i = 0; i < queue.length; i++) {
    const a = queue[i];
    const active = i === 0;
    const vx = nearestViewX(cam.x, a.tx) + 0.5;
    const sx = W / 2 + (vx - cam.x) * ts;
    const sy = H / 2 + (a.ty + 0.5 - cam.y) * ts;
    let stroke = '125,255,160';
    let icon = '▼';
    if (a.kind === 'mine') { stroke = '255,170,70'; icon = '⛏'; }
    else if (a.kind === 'place') { stroke = '100,190,255'; icon = '+'; }
    else if (a.kind === 'use') { stroke = '200,140,255'; icon = '✋'; }
    else if (a.kind === 'go') { stroke = '125,255,160'; icon = '▼'; }

    const alpha = active ? (0.4 + 0.5 * pulse) : 0.35;
    const pad = active ? 2 + pulse * 2 : 1;

    // Tile highlight
    ctx.strokeStyle = `rgba(${stroke},${alpha})`;
    ctx.lineWidth = active ? 3 : 2;
    ctx.strokeRect(sx - ts / 2 + 2, sy - ts / 2 + 2, ts - 4, ts - 4);

    ctx.fillStyle = `rgba(${stroke},${active ? 0.18 + 0.1 * pulse : 0.1})`;
    ctx.fillRect(sx - ts / 2 + 2, sy - ts / 2 + 2, ts - 4, ts - 4);

    // Icon badge
    ctx.fillStyle = `rgba(8,16,12,0.75)`;
    ctx.beginPath();
    ctx.arc(sx, sy - ts * 0.55 - pad, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgb(${stroke})`;
    ctx.font = active ? '700 13px system-ui' : '600 11px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(icon, sx, sy - ts * 0.55 - pad);
    // Queue index for multi-job clarity
    if (queue.length > 1) {
      ctx.font = '700 10px system-ui';
      ctx.fillStyle = '#fff';
      ctx.fillText(String(i + 1), sx, sy + ts * 0.28);
    }
  }
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
}

/** Soft ambient occlusion — very light so it doesn't outline every tile. */
export function blockAO(world, x, y) {
  let s = 0;
  if (isSolid(world, x - 1, y)) s += 0.012;
  if (isSolid(world, x + 1, y)) s += 0.012;
  if (isSolid(world, x, y - 1)) s += 0.01;
  if (isSolid(world, x, y + 1)) s += 0.015;
  return Math.min(0.05, s);
}

/**
 * The world layer: cave walls, water, continuous terrain, leaves and glass,
 * composed in device pixels and then lit by one smooth light field.
 */
let _terrainCvs = null;
let _terrainCtx = null;
let _tLightField = null;
let _tLightFieldCtx = null;

/** Grow light a little further into solid ground than the flood fill reaches. */
const SPREAD_STEP = 2.2;
const SPREAD_PASSES = 4;
const GRID_PAD = 5;
/** Light samples per tile. */
const RES = 3;

function smooth01(t) {
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return t * t * (3 - 2 * t);
}

function isWetId(id) { return id === BLOCK.WATER; }

/** Terrain edges stay square against these; everything else counts as air. */
function coversTerrain(id, side) {
  if (id === BLOCK.WOOD) return side !== 1;
  return isTerrainBlock(id) || id === BLOCK.WATER || id === BLOCK.LAVA || id === BLOCK.GLASS;
}

function hasFringe(id, above) {
  if (id !== BLOCK.GRASS && id !== BLOCK.SNOW) return false;
  if (above === BLOCK.WOOD || above === BLOCK.LEAVES) return true;
  return !coversTerrain(above, 1);
}

const NONE = [0, 0, 0, 0];
const SIDE_STEPS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

/**
 * Blockheads-style continuous terrain: material patches sampled by world
 * position, rounded where they meet air, under a smooth light multiply.
 *
 * The parts that hold still are painted once onto a canvas a little larger than
 * the view and slid along; water, swaying leaves, lava and light go on live.
 */
function drawSeamlessTerrain(ctx, world, cam, ts, startTX, startTY, tilesX, tilesY, sky, emitters, now, player) {
  if (!_terrainCvs) {
    _terrainCvs = document.createElement('canvas');
    _terrainCtx = _terrainCvs.getContext('2d');
    _tLightField = document.createElement('canvas');
    _tLightFieldCtx = _tLightField.getContext('2d', { willReadFrequently: true });
  }
  const DW = Math.max(1, Math.round(W * SX));
  const DH = Math.max(1, Math.round(H * SY));
  if (_terrainCvs.width !== DW || _terrainCvs.height !== DH) {
    _terrainCvs.width = DW;
    _terrainCvs.height = DH;
  }
  const tctx = _terrainCtx;
  tctx.imageSmoothingEnabled = true;
  // 'high' costs a frame or two here; art is pre-mipped so bilinear is enough.
  tctx.imageSmoothingQuality = 'low';

  const get = (x, y) => getTile(world, wrapX(x), y);
  const c = staticLayer(world, cam, ts, DW, DH, get);
  // Everything in the world layer is placed from the cache origin, so what is
  // painted live lines up with what was painted earlier, to the device pixel.
  const bx = Math.round(((c.ox - cam.x) * ts + W / 2) * SX);
  const by = Math.round(((c.oy - cam.y) * ts + H / 2) * SY);
  const onScreen = (t) => t.x + bx < DW + t.w && t.x + bx + 2 * t.w > 0
    && t.y + by < DH + t.h && t.y + by + 2 * t.h > 0;
  const water = c.water.filter(onScreen);
  const leaves = c.leaves.filter(onScreen);

  if (water.length) {
    tctx.clearRect(0, 0, DW, DH);
    tctx.setTransform(1, 0, 0, 1, bx, by);
    // Water and the rock behind it lie under the ground and its grass.
    drawCaveWalls(tctx, world, water, c.sheltered, get, c.tilePx);
    drawWaterTiles(tctx, water, get, now);
    tctx.drawImage(c.cvs, 0, 0);
  } else {
    tctx.globalCompositeOperation = 'copy';
    tctx.drawImage(c.cvs, bx, by);
    tctx.globalCompositeOperation = 'source-over';
    tctx.setTransform(1, 0, 0, 1, bx, by);
  }
  if (leaves.length) drawLeaves(tctx, leaves, get, now, 1, c.steps);
  drawDecor(tctx, c.decor.filter(onScreen), get);
  tctx.setTransform(1, 0, 0, 1, 0, 0);

  drawLight(world, cam, ts, startTX, startTY, tilesX, tilesY, sky, emitters, now, player, c);

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(_terrainCvs, 0, 0);
  ctx.restore();

  const molten = c.molten.filter(onScreen);
  if (molten.length) drawMolten(ctx, molten, get, now, bx, by);
}

/** Spare tiles painted round the view, so walking rarely means repainting. */
const CACHE_MARGIN = 2;
/** Cache pixels past which the margin shrinks: iPad canvas memory is tight. */
const CACHE_BUDGET = 7e6;

let _static = null;

/** Shelter as last worked out for the view. Only good for tiles on screen. */
function shelteredNow(world, wx, ty) {
  return _static && _static.world === world ? _static.sheltered(wx, ty) : isShelteredAir(world, wx, ty);
}

/** The still part of the world layer, repainted only when it has to be. */
function staticLayer(world, cam, ts, DW, DH, get) {
  if (!_static) {
    const cvs = document.createElement('canvas');
    _static = {
      cvs, cctx: cvs.getContext('2d'), world: null, shelter: new Map(),
      tiles: makeRegionWatch(), lit: makeRegionWatch(), tileRev: 0, lightRev: 0,
    };
    _static.sheltered = (wx, ty) => {
      const key = ty * 65536 + wx;
      let v = _static.shelter.get(key);
      if (v === undefined) {
        v = isShelteredAir(_static.world, wx, ty);
        _static.shelter.set(key, v);
      }
      return v;
    };
  }
  const c = _static;
  const firstX = Math.floor(cam.x - W / (2 * ts)) - 1;
  const firstY = Math.floor(cam.y - H / (2 * ts)) - 1;
  const lastX = Math.floor(cam.x + W / (2 * ts)) + 1;
  const lastY = Math.floor(cam.y + H / (2 * ts)) + 1;

  // While a pinch is changing the zoom every frame repaints, so paint no spare.
  const zooming = c.ts !== ts;
  let stale = zooming || c.world !== world || c.sx !== SX || c.sy !== SY || c.dw !== DW || c.dh !== DH
    || c.worldW !== WORLD_W
    || firstX < c.ox || lastX >= c.ox + c.cols || firstY < c.oy || lastY >= c.oy + c.rows;
  const spanX = lastX - firstX + 2;
  const spanY = lastY - firstY + 2;
  let margin = zooming ? 0 : CACHE_MARGIN;
  while (margin > 1 && (spanX + 2 * margin) * ts * SX * (spanY + 2 * margin) * ts * SY > CACHE_BUDGET) margin--;
  if (stale) {
    if (c.world !== world) c.shelter.clear();
    c.world = world;
    c.worldW = WORLD_W;
    c.ts = ts;
    c.sx = SX;
    c.sy = SY;
    c.dw = DW;
    c.dh = DH;
    c.ox = firstX - margin;
    c.oy = firstY - margin;
    c.cols = spanX + 2 * margin;
    c.rows = spanY + 2 * margin;
  }

  // Shelter looks up to the sky and 12 tiles sideways, light a little further.
  const x0 = c.ox - 16;
  const w = c.cols + 32;
  if (c.tiles(world.tiles, WORLD_W, x0, 0, w, c.oy + c.rows + 12)) {
    c.tileRev++;
    c.shelter.clear();
    stale = true;
  }
  if (c.lit(world.light, WORLD_W, x0, 0, w, c.oy + c.rows + 12)) c.lightRev++;
  if (stale) paintStaticLayer(c, world, get);
  return c;
}

function paintStaticLayer(c, world, get) {
  const { ox, oy, cols, rows, sheltered } = c;
  const tilePx = c.ts * SX;
  // Tile edges are snapped to whole device pixels: no seams, no shimmer.
  const X = (tx) => Math.round((tx - ox) * tilePx);
  const Y = (ty) => Math.round((ty - oy) * c.ts * SY);
  const cw = Math.max(1, X(ox + cols));
  const ch = Math.max(1, Y(oy + rows));
  const tctx = c.cctx;
  if (c.cvs.width !== cw || c.cvs.height !== ch) {
    c.cvs.width = cw;
    c.cvs.height = ch;
  } else {
    tctx.clearRect(0, 0, cw, ch);
  }
  tctx.imageSmoothingEnabled = true;
  tctx.imageSmoothingQuality = 'low';
  c.tilePx = tilePx;

  const vis = [];
  for (let ty = oy; ty < oy + rows; ty++) {
    if (ty < 0 || ty >= WORLD_H) continue;
    const y = Y(ty);
    const h = Y(ty + 1) - y;
    for (let tx = ox; tx < ox + cols; tx++) {
      const x = X(tx);
      const wx = wrapX(tx);
      vis.push({ tx, ty, wx, id: getTile(world, wx, ty), x, y, w: X(tx + 1) - x, h });
    }
  }
  c.water = vis.filter(t => isWetId(t.id));
  c.leaves = vis.filter(t => t.id === BLOCK.LEAVES);
  c.decor = vis.filter(t => t.id === BLOCK.GLASS || t.id === BLOCK.LADDER);
  c.molten = vis.filter(t => t.id === BLOCK.LAVA || t.id === BLOCK.MAGMA);
  c.steps = leafSteps(c.leaves, get);

  drawCaveWalls(tctx, world, vis.filter(t => !isWetId(t.id)), sheltered, get, tilePx);

  // —— Terrain ——
  for (const t of vis) {
    const { id, tx, ty, wx, x, y, w, h } = t;
    if (!isTerrainBlock(id)) continue;
    const cell = patchCell(wx, ty);
    if (id === BLOCK.WOOD) {
      drawTrunk(tctx, t, cell, get);
      continue;
    }
    const patch = getPatch(id);
    if (!patch) {
      fillTileColor(tctx, x, y, w, id);
      continue;
    }
    const mask = neighbourMask(get, tx, ty, coversTerrain);
    const rank = blendRank(id);
    let blends = NONE;
    if (rank) {
      for (let s = 0; s < 4; s++) {
        const other = get(tx + SIDE_STEPS[s][0], ty + SIDE_STEPS[s][1]);
        if (other === id || !isTerrainBlock(other) || blendRank(other) <= rank) continue;
        if (blends === NONE) blends = [0, 0, 0, 0];
        blends[s] = other === BLOCK.GRASS ? BLOCK.DIRT : other;
      }
    }
    if (mask || blends !== NONE) {
      const piece = getEdgeTile(id, cell.u, cell.v, mask, blends);
      if (piece) {
        tctx.drawImage(piece, x, y, w, h);
        continue;
      }
    }
    const m = mipFor(patch, tilePx);
    tctx.drawImage(m.img, cell.u * m.size, cell.v * m.size, m.size, m.size, x, y, w, h);
  }

  // Grass and snow caps drape over whatever is below, so they go on last.
  for (const t of vis) {
    const { id, tx, ty, wx, x, y, w, h } = t;
    if (!hasFringe(id, get(tx, ty - 1))) continue;
    let ends = 0;
    if (!(get(tx - 1, ty) === id && hasFringe(id, get(tx - 1, ty - 1))) && !coversTerrain(get(tx - 1, ty), 8)) ends |= 1;
    if (!(get(tx + 1, ty) === id && hasFringe(id, get(tx + 1, ty - 1))) && !coversTerrain(get(tx + 1, ty), 2)) ends |= 2;
    const piece = getFringe(id, mod(wx * 7 + ty * 3, 4), ends);
    const m = mipFor(piece, tilePx);
    const padX = w * FRINGE_PAD;
    const padY = h * FRINGE_PAD;
    // A small lift keeps the blades within a tenth of a tile of the collision top.
    tctx.drawImage(m.img, x - padX, y - padY + h * 0.02, w + padX * 2, h * (FRINGE_H + FRINGE_PAD));
  }

  // The leaves at the back never move; the clumps in front are drawn live.
  drawLeaves(tctx, c.leaves, get, 0, 0, c.steps);
}

/**
 * Painted rock behind dug-out cells. Shelter rules decide where; the light
 * field decides how bright.
 */
function drawCaveWalls(tctx, world, vis, sheltered, get, tilePx) {
  const open = (tx, ty) => isCaveOpenTile(get(tx, ty)) && sheltered(wrapX(tx), ty);
  const walled = [];
  for (const t of vis) {
    const { id, tx, ty, wx } = t;
    let need;
    if (isTerrainBlock(id)) {
      // Rounded corners and narrow trunks show what is behind them.
      need = (id === BLOCK.WOOD && sheltered(wx, ty))
        || (neighbourMask(get, tx, ty, coversTerrain) !== 0
          && (open(tx, ty - 1) || open(tx + 1, ty) || open(tx, ty + 1) || open(tx - 1, ty)));
    } else {
      // Furniture underground stands against rock too, not against open sky.
      need = sheltered(wx, ty);
    }
    if (need) walled.push(t);
  }

  for (const t of walled) {
    const { tx, ty, wx, x, y, w, h } = t;
    const wallId = inferCaveWallId(world, wx, ty);
    const patch = getWallPatch(wallId);
    if (patch) {
      const cell = patchCell(wx, ty);
      const m = mipFor(patch, tilePx);
      tctx.drawImage(m.img, cell.u * m.size, cell.v * m.size, m.size, m.size, x, y, w, h);
    } else {
      const col = caveWallColor(wallId, 8, 1, wallNoise2D(tx, ty) * 2 - 1);
      tctx.fillStyle = 'rgb(' + col.r + ',' + col.g + ',' + col.b + ')';
      tctx.fillRect(x, y, w, h);
    }
  }

  for (const t of walled) {
    const { id, tx, ty, x, y, w, h } = t;
    if (isTerrainBlock(id)) continue;
    let shade = 0;
    let fade = 0;
    for (let s = 0; s < 4; s++) {
      const nx = tx + SIDE_STEPS[s][0];
      const ny = ty + SIDE_STEPS[s][1];
      const other = get(nx, ny);
      if (isTerrainBlock(other)) shade |= 1 << s;
      // Where the wall gives way to daylight, soften the cut.
      else if (isCaveOpenTile(other) && !sheltered(wrapX(nx), ny)) fade |= 1 << s;
    }
    if (shade) tctx.drawImage(getShadowPiece(shade), x, y, w, h);
    if (fade) {
      tctx.globalCompositeOperation = 'destination-out';
      tctx.drawImage(getFeatherPiece(fade), x, y, w, h);
      tctx.globalCompositeOperation = 'source-over';
    }
  }
}

function drawWaterTiles(tctx, vis, get, now) {
  let strip = null;
  for (const t of vis) {
    if (!isWetId(t.id)) continue;
    const { tx, ty, x, y, w, h } = t;
    strip = strip || getWaterStrip();
    let depth = 0;
    while (depth < WATER_DEPTHS - 1 && isWetId(get(tx, ty - depth - 1))) depth++;
    const above = get(tx, ty - 1);
    const surface = !isWetId(above) && !isTerrainBlock(above);
    if (!surface) {
      tctx.drawImage(strip, 0, depth * 32 + 0.5, 4, 31, x, y, w, h);
      continue;
    }
    // The wave is a function of world position, so it runs on unbroken.
    const time = now * 0.0022;
    const wave = (f) => y + h * (0.11 + 0.045 * Math.sin((tx + f) * 2.1 + time)
      + 0.025 * Math.sin((tx + f) * 4.7 - time * 1.4));
    const line = () => {
      tctx.beginPath();
      tctx.moveTo(x, wave(0));
      for (let k = 1; k <= 6; k++) tctx.lineTo(x + (w * k) / 6, wave(k / 6));
    };
    line();
    tctx.lineTo(x + w, y + h);
    tctx.lineTo(x, y + h);
    tctx.closePath();
    tctx.save();
    tctx.clip();
    tctx.drawImage(strip, 0, 0.5, 4, 31, x, y, w, h);
    tctx.restore();
    tctx.strokeStyle = 'rgba(225,248,255,0.92)';
    tctx.lineWidth = Math.max(1, h * 0.075);
    line();
    tctx.stroke();
    if (wallNoise2D(tx * 3.7, ty * 1.3) < 0.62) continue;
    tctx.strokeStyle = 'rgba(180,230,255,0.55)';
    tctx.lineWidth = Math.max(1, h * 0.045);
    tctx.lineCap = 'round';
    const gx = x + w * (0.2 + 0.4 * wallNoise2D(tx, ty) + 0.08 * Math.sin(time + tx));
    tctx.beginPath();
    tctx.moveTo(gx, y + h * 0.42);
    tctx.lineTo(gx + w * 0.26, y + h * 0.42);
    tctx.stroke();
  }
}

/** Trunks are narrower than their tile and flare where they root. */
function drawTrunk(tctx, t, cell, get) {
  const { tx, ty, x, y, w, h } = t;
  const patch = getPatch(BLOCK.WOOD);
  if (!patch) {
    fillTileColor(tctx, x, y, w, BLOCK.WOOD);
    return;
  }
  const left = get(tx - 1, ty) === BLOCK.WOOD;
  const right = get(tx + 1, ty) === BLOCK.WOOD;
  const u0 = cell.u * 128;
  const v0 = cell.v * 128;
  if (left || right) {
    // Stacked logs side by side fill the whole tile, or a wall would have gaps.
    tctx.drawImage(patch, u0 + 9, v0, 110, 128, x, y, w, h);
    return;
  }
  const below = get(tx, ty + 1);
  if (below !== BLOCK.WOOD && isTerrainBlock(below)) {
    tctx.fillStyle = '#653d22';
    for (const dir of [-1, 1]) {
      const edge = x + w * (dir < 0 ? 0.09 : 0.91);
      tctx.beginPath();
      tctx.moveTo(edge - dir * w * 0.1, y + h * 0.55);
      tctx.quadraticCurveTo(edge, y + h * 0.86, edge + dir * w * 0.17, y + h);
      tctx.lineTo(edge - dir * w * 0.2, y + h);
      tctx.closePath();
      tctx.fill();
    }
  }
  tctx.drawImage(patch, u0, v0, 128, 128, x, y, w, h);
}

/** Where two clumps of leaves meet at a corner, a knot hides the notch. */
function leafSteps(leaves, get) {
  const leaf = (tx, ty) => get(tx, ty) === BLOCK.LEAVES;
  const steps = [];
  for (const { tx, ty, x, y, w, h } of leaves) {
    for (const d of [-1, 1]) {
      for (const e of [-1, 1]) {
        if (leaf(tx + d, ty + e) && leaf(tx + d, ty) && get(tx, ty + e) === BLOCK.AIR) {
          steps.push([x + (d > 0 ? w : 0) - d * w * 0.1, y + (e > 0 ? h : 0) + e * h * 0.1, w]);
        }
      }
    }
  }
  return steps;
}

/** One layer of leaves. Only the lit clumps sway; the silhouette behind stays put. */
function drawLeaves(tctx, leaves, get, now, layer, steps) {
  const knot = steps.length ? mipFor(getLeafKnot(layer), steps[0][2]).img : null;
  for (const [x, y, w] of steps) tctx.drawImage(knot, x - w / 2, y - w / 2, w, w);
  for (const t of leaves) {
    const { tx, ty, wx, x, y, w, h } = t;
    if (t.sides === undefined) t.sides = neighbourMask(get, tx, ty, (id) => id === BLOCK.LEAVES);
    const piece = getLeafPiece(layer, t.sides, mod(wx * 13 + ty * 7, 4));
    const m = mipFor(piece, w);
    const sway = layer ? Math.sin(now * 0.0013 + tx * 0.55 + ty * 0.35) * w * 0.028 : 0;
    tctx.drawImage(m.img, x - w * LEAF_PAD + sway, y - h * LEAF_PAD,
      w * (1 + LEAF_PAD * 2), h * (1 + LEAF_PAD * 2));
  }
}

/** Glass and ladders: lit with the ground they stand on. */
function drawDecor(tctx, decor, get) {
  for (const t of decor) {
    const { id, tx, ty, x, y, w, h } = t;
    if (id === BLOCK.GLASS) {
      tctx.drawImage(getGlassPiece(neighbourMask(get, tx, ty, (n) => n === BLOCK.GLASS)), x, y, w, h);
      drawGlint(tctx, x, y, w, h, tx * 2 + ty);
    } else if (id === BLOCK.LADDER) {
      const face = getTileTex(id);
      if (isDrawable(face)) tctx.drawImage(face, x, y, w, h);
    }
  }
}

/** Lava and the glow in magma light themselves, so they skip the multiply. */
function drawMolten(ctx, vis, get, now, bx, by) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, bx, by);
  for (const t of vis) {
    const { id, tx, ty, wx, x, y, w, h } = t;
    if (id !== BLOCK.LAVA && id !== BLOCK.MAGMA) continue;
    const cell = patchCell(wx, ty);
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.0016 + wx * 0.7 + ty * 0.45);
    if (id === BLOCK.MAGMA) {
      const glowPatch = getPatch('magmaGlow');
      if (glowPatch) {
        ctx.globalAlpha = 0.25 + 0.55 * pulse;
        ctx.drawImage(glowPatch, cell.u * 128, cell.v * 128, 128, 128, x, y, w, h);
      }
      continue;
    }
    const base = getPatch(BLOCK.LAVA);
    const glowPatch = getPatch('lavaGlow');
    ctx.globalAlpha = 1;
    if (base) ctx.drawImage(base, cell.u * 128, cell.v * 128, 128, 128, x, y, w, h);
    else fillTileColor(ctx, x, y, w, id);
    if (glowPatch) {
      ctx.globalAlpha = 0.3 + 0.6 * pulse;
      ctx.drawImage(glowPatch, cell.u * 128, cell.v * 128, 128, 128, x, y, w, h);
    }
    ctx.globalAlpha = 1;
    const above = get(tx, ty - 1);
    if (above !== BLOCK.LAVA && !isTerrainBlock(above)) {
      // A function of world position, so the crust runs on unbroken.
      const wave = (f) => y + h * 0.07 + Math.sin((tx + f) * 2.3 + now * 0.0017) * h * 0.035;
      ctx.lineCap = 'butt';
      for (const [col, lw] of [['#ffb126', 0.13], ['#ffe98a', 0.05]]) {
        ctx.strokeStyle = col;
        ctx.lineWidth = h * lw;
        ctx.beginPath();
        ctx.moveTo(x, wave(0));
        for (let k = 1; k <= 4; k++) ctx.lineTo(x + (w * k) / 4, wave(k / 4));
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

/**
 * One light value per sample: open cave cells use the cave rule, everything
 * else the terrain rule, and the bilinear upscale blends the two.
 *
 * What depends only on the tiles and the flood fill is worked out when those
 * change; the player's glow, the flames and the time of day are added on top.
 */
let _lit = null;

const AMBIENT_INSIDE = { ambient: 0.06 };
const AMBIENT_OUTSIDE = { ambient: 0.05 };

/** Kinds of light sample. */
const L_SKY = 0;
const L_BEDROCK = 1;
const L_CAVE = 2;
const L_INSIDE = 3;
const L_OUTSIDE = 4;

function lightBase(world, otx, oty, tw, th, sheltered) {
  const bw = Math.max(1, tw * RES);
  const bh = Math.max(1, th * RES);
  // Per-tile light once, then interpolate: far cheaper than sampling per texel.
  const gx0 = otx - GRID_PAD;
  const gy0 = oty - GRID_PAD;
  const gw = tw + GRID_PAD * 2 + 1;
  const gh = th + GRID_PAD * 2 + 1;
  if (!_lit || _lit.bw !== bw || _lit.bh !== bh) {
    if (_tLightField.width !== bw || _tLightField.height !== bh) {
      _tLightField.width = bw;
      _tLightField.height = bh;
    }
    const n = gw * gh;
    _lit = {
      bw, bh, gw, gh,
      flat: new Float32Array(n), spread: new Float32Array(n), prev: new Float32Array(n),
      soft: new Float32Array(n), boost: new Float32Array(n), flick: new Float32Array(n),
      wsum: new Float32Array(n), fsum: new Float32Array(n),
      kind: new Uint8Array(bw * bh), lvl: new Float32Array(bw * bh), sun: new Float32Array(bw * bh),
      img: _tLightFieldCtx.createImageData(bw, bh),
    };
  }
  const L = _lit;
  L.gx0 = gx0;
  L.gy0 = gy0;
  const { flat, spread, prev, soft, kind, lvl, sun } = L;
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) flat[j * gw + i] = getRenderLight(world, gx0 + i, gy0 + j);
  }
  // Spreading only ever brightens: ground fades over a few tiles, not one.
  spread.set(flat);
  for (let pass = 0; pass < SPREAD_PASSES; pass++) {
    prev.set(spread);
    for (let j = 1; j < gh - 1; j++) {
      for (let i = 1; i < gw - 1; i++) {
        const k = j * gw + i;
        const best = Math.max(prev[k - 1], prev[k + 1], prev[k - gw], prev[k + gw]) - SPREAD_STEP;
        if (best > spread[k]) spread[k] = best;
      }
    }
  }
  // Round off the per-column steps so the fade has no blotches (never darker).
  soft.set(spread);
  for (let j = 1; j < gh - 1; j++) {
    for (let i = 1; i < gw - 1; i++) {
      const k = j * gw + i;
      const avg = (spread[k] * 2 + spread[k - 1] + spread[k + 1] + spread[k - gw] + spread[k + gw]) / 6;
      if (avg > soft[k]) soft[k] = avg;
    }
  }

  const surfaceAt = (x) => {
    const s = world.surface && world.surface[wrapX(x)];
    return s != null ? s : SURFACE_Y;
  };
  for (let i = 0; i < bw; i++) {
    const fx = otx + (i + 0.5) / RES;
    const wx = wrapX(Math.floor(fx));
    const sxf = fx - 0.5;
    const sx0 = Math.floor(sxf);
    const surf = surfaceAt(sx0) + (surfaceAt(sx0 + 1) - surfaceAt(sx0)) * (sxf - sx0);
    for (let j = 0; j < bh; j++) {
      const t = j * bw + i;
      const fy = oty + (j + 0.5) / RES;
      const tileY = Math.floor(fy);
      if (tileY < 0) { kind[t] = L_SKY; continue; }
      if (tileY >= WORLD_H) { kind[t] = L_BEDROCK; continue; }
      const inside = sheltered(wx, tileY);
      const cave = inside && !isTerrainBlock(getTile(world, wx, tileY));
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const ax = fx - x0;
      const ay = fy - y0;
      const k = (y0 - gy0) * gw + (x0 - gx0);
      const g = cave ? flat : soft;
      let v = (g[k] * (1 - ax) + g[k + 1] * ax) * (1 - ay)
        + (g[k + gw] * (1 - ax) + g[k + gw + 1] * ax) * ay;
      // Solid ground fades by depth under the surface, not column by column,
      // which left dark blotches. This only ever brightens.
      if (!cave) v = Math.max(v, Math.min(12, 12 - (fy - surf - 2) * 2));
      kind[t] = cave ? L_CAVE : inside ? L_INSIDE : L_OUTSIDE;
      lvl[t] = v;
      // Daylight reaches a few tiles into the ground and then lets go.
      sun[t] = smooth01(1 - (fy - surf - 2) / 7);
    }
  }
}

/** Flame flicker and glow at tile corners, visiting only what each one reaches. */
function lightFlames(L, emitters, now) {
  const { gw, gh, gx0, gy0, boost, flick, wsum, fsum } = L;
  boost.fill(0);
  flick.fill(1);
  if (!emitters.length) return;
  wsum.fill(0);
  fsum.fill(0);
  const t = now * 0.001;
  const mid = gx0 + gw / 2;
  for (const e of emitters) {
    const ex = e.x + Math.round((mid - e.x) / WORLD_W) * WORLD_W;
    const reach = e.reach * 1.35; // longer soft tail
    const ph = e.phase;
    const fl = 0.88 + 0.08 * Math.sin(t * 6.2 + ph) + 0.04 * Math.sin(t * 13.7 + ph * 1.9);
    const pulse = 0.82 + 0.12 * Math.sin(t * 5.5 + ph) + 0.06 * Math.sin(t * 11.0 + ph * 1.6);
    const i0 = Math.max(GRID_PAD - 1, Math.ceil(ex - reach - gx0));
    const i1 = Math.min(gw - GRID_PAD, Math.floor(ex + reach - gx0));
    const j0 = Math.max(GRID_PAD - 1, Math.ceil(e.y - reach - gy0));
    const j1 = Math.min(gh - GRID_PAD, Math.floor(e.y + reach - gy0));
    for (let j = j0; j <= j1; j++) {
      const dy = gy0 + j - e.y;
      for (let i = i0; i <= i1; i++) {
        const dx = gx0 + i - ex;
        const fall = emitterSoftFalloff(Math.sqrt(dx * dx + dy * dy), reach);
        if (fall <= 0) continue;
        const k = j * gw + i;
        wsum[k] += fall * e.power;
        fsum[k] += fl * fall * e.power;
        boost[k] += e.power * fall * pulse * 2.0;
      }
    }
  }
  for (let k = 0; k < boost.length; k++) {
    if (boost[k] > 2.8) boost[k] = 2.8;
    if (wsum[k] >= 0.02) flick[k] = fsum[k] / wsum[k];
  }
}

function drawLight(world, cam, ts, startTX, startTY, tilesX, tilesY, sky, emitters, now, player, cache) {
  const tctx = _terrainCtx;
  const padT = 1;
  const tw = tilesX + 2 + padT * 2;
  const th = tilesY + 2 + padT * 2;
  const otx = startTX - padT;
  const oty = startTY - padT;

  const base = [world, WORLD_W, otx, oty, tw, th, cache.tileRev, cache.lightRev].join();
  const rebuilt = !_lit || _lit.key !== base || _lit.world !== world;
  if (rebuilt) {
    lightBase(world, otx, oty, tw, th, cache.sheltered);
    _lit.key = base;
    _lit.world = world;
  }
  const L = _lit;
  // Steps too small to see, so standing still costs nothing.
  const day = Math.round((sky ? sky.day : 1) * 500) / 500;
  const night = 1 - day;
  const glow = !!player && Number.isFinite(player.x) && Number.isFinite(player.y);
  const moved = [day, glow && Math.round(player.x * 32), glow && Math.round(player.y * 32)].join();
  if (rebuilt || emitters.length || L.lamps || L.moved !== moved) {
    L.moved = moved;
    L.lamps = emitters.length > 0;
    lightFlames(L, emitters, now);
    paintLight(L, otx, oty, day, night, glow ? player : null);
  }

  const sx0 = ((otx - cam.x) * ts + W / 2) * SX;
  const sy0 = ((oty - cam.y) * ts + H / 2) * SY;
  // 'source-atop' only touches pixels the world layer drew, so the sky behind
  // stays clean. One pass: a masked 'multiply' needed three full-screen ones.
  tctx.save();
  tctx.globalCompositeOperation = 'source-atop';
  tctx.drawImage(_tLightField, sx0, sy0, tw * ts * SX, th * ts * SY);
  tctx.restore();
}

function paintLight(L, otx, oty, day, night, player) {
  const { bw, bh, gw, gx0, gy0, boost, flick, kind, lvl: stored, sun: sunDepth, img } = L;
  const data = img.data;
  const chest = player ? player.y - player.h * 0.45 : 0;
  for (let i = 0; i < bw; i++) {
    const fx = otx + (i + 0.5) / RES;
    const x0 = Math.floor(fx);
    const ax = fx - x0;
    const dx = player ? wrapDeltaX(player.x, fx) : 0;
    for (let j = 0; j < bh; j++) {
      const t = j * bw + i;
      const p = t * 4;
      const what = kind[t];
      if (what <= L_BEDROCK) {
        data[p] = 0;
        data[p + 1] = 0;
        data[p + 2] = 0;
        data[p + 3] = what === L_BEDROCK ? 243 : 0; // clear sky: no shade
        continue;
      }
      const fy = oty + (j + 0.5) / RES;
      let lvl = stored[t];
      // Soft handheld glow so deep caves never go pure black around the player.
      if (player) {
        const dy = chest - fy;
        const d2 = dx * dx + dy * dy;
        if (d2 < 56.25) {
          const near = 1 - Math.sqrt(d2) / 7.5;
          lvl = Math.max(lvl, 10 * near * near);
        }
      }
      let fl = 1;
      let dyn = 0;
      if (L.lamps) {
        const y0 = Math.floor(fy);
        const ay = fy - y0;
        const k = (y0 - gy0) * gw + (x0 - gx0);
        fl = (flick[k] * (1 - ax) + flick[k + 1] * ax) * (1 - ay)
          + (flick[k + gw] * (1 - ax) + flick[k + gw + 1] * ax) * ay;
        dyn = (boost[k] * (1 - ax) + boost[k + 1] * ax) * (1 - ay)
          + (boost[k + gw] * (1 - ax) + boost[k + gw + 1] * ax) * ay;
      }
      if (dyn > 0.05) lvl = Math.min(15, lvl + dyn * fl);
      else if (lvl > 1.5) lvl = Math.min(15, lvl * (0.94 + 0.08 * fl));

      let v;
      let r = 1;
      let g = 1;
      let b = 1;
      if (what === L_CAVE) {
        // Never pure-black caves: kids think the game crashed.
        lvl = Math.max(lvl, 1.8);
        const s = smooth01(Math.min(15, lvl) / 15);
        v = (0.27 + 0.36 * Math.pow(s, 1.05)) * (0.95 + 0.05 * fl) / 0.72;
        // Cool in the dim, warm near a flame.
        r = 0.9 + 0.1 * s;
        g = 0.94;
        b = 1.08 - 0.22 * s;
      } else {
        const inside = what === L_INSIDE;
        const bri = lightToBrightness(lvl, inside ? AMBIENT_INSIDE : AMBIENT_OUTSIDE);
        const dark = inside ? 0.24 + bri * 0.7 : 0.14 + bri * 0.8;
        const sun = sunDepth[t] * smooth01((lvl - 3) / 9);
        const out = 0.62 + 0.38 * day;
        v = Math.max(dark, dark + (out - dark) * sun);
        const dim = 1 - smooth01(lvl / 13);
        r = 1 - 0.06 * dim - 0.2 * night * sun;
        g = 0.96 - 0.02 * dim - 0.1 * night * sun;
        b = 0.9 + 0.12 * dim + 0.2 * night * sun + 0.07 * sun * day;
      }
      const k = Math.max(20, Math.min(255, v * 255));
      // Stored as a dark glaze: how much to dim, plus a hint of the light's hue.
      const hi = Math.max(r, g, b);
      const lo = Math.min(r, g, b);
      data[p] = 90 * (r - lo) / hi;
      data[p + 1] = 90 * (g - lo) / hi;
      data[p + 2] = 90 * (b - lo) / hi;
      data[p + 3] = 255 - Math.min(255, k * hi);
    }
  }
  _tLightFieldCtx.putImageData(img, 0, 0);
}

/** Terrain types that should look seamless rather than toy-cubes. */
export function isTerrainBlock(id) {
  return id === BLOCK.GRASS || id === BLOCK.DIRT || id === BLOCK.STONE || id === BLOCK.SAND
    || id === BLOCK.SNOW || id === BLOCK.CLAY || id === BLOCK.COAL || id === BLOCK.IRON
    || id === BLOCK.GOLD || id === BLOCK.COPPER || id === BLOCK.BEDROCK || id === BLOCK.PLANKS
    || id === BLOCK.BRICK || id === BLOCK.WOOD || id === BLOCK.MAGMA;
}

/**
 * Infer torch mount face from neighboring solids (for old saves without meta).
 * Prefers walls so a torch next to a tree/wall angles off it.
 */
export function inferTorchFacing(world, tx, ty) {
  if (!world) return 'floor';
  const left = isSolid(world, tx - 1, ty);
  const right = isSolid(world, tx + 1, ty);
  const floor = isSolid(world, tx, ty + 1) || isPlatform(getTile(world, tx, ty + 1));
  const ceil = isSolid(world, tx, ty - 1);
  // Prefer walls over floor when both exist (the case in the user's screenshot)
  if (left && !right) return 'left';
  if (right && !left) return 'right';
  if (left && right) return 'left';
  if (floor) return 'floor';
  if (ceil) return 'ceil';
  return 'floor';
}

/** Gather torch/lantern/lava emitters in the view for dynamic lighting. */
function collectEmitters(world, startTX, startTY, tilesX, tilesY) {
  const list = [];
  // Pad so off-screen torches still light the edge
  for (let ty = startTY - 2; ty <= startTY + tilesY + 2; ty++) {
    if (ty < 0 || ty >= WORLD_H) continue;
    for (let tx = startTX - 2; tx <= startTX + tilesX + 2; tx++) {
      const wx = wrapX(tx);
      const id = getTile(world, wx, ty);
      let power = 0;
      let reach = 0;
      let kind = 'torch';
      if (id === BLOCK.TORCH) {
        power = 1; reach = 10; kind = 'torch';
      } else if (id === BLOCK.LANTERN) {
        power = 1.15; reach = 12; kind = 'lantern';
      } else if (id === BLOCK.CAMPFIRE) {
        power = 1.05; reach = 9; kind = 'fire';
      } else if (id === BLOCK.LAVA) {
        power = 0.8; reach = 7; kind = 'lava';
      } else if (id === BLOCK.FURNACE) {
        power = 0.4; reach = 5; kind = 'furnace';
      } else {
        continue;
      }
      // Stable per-tile phase so each flame dances independently
      const phase = (wx * 12.9898 + ty * 78.233) * 0.017;
      list.push({
        x: wx + 0.5,
        y: ty + 0.45,
        tx, ty, wx,
        power, reach, kind, phase,
      });
    }
  }
  return list;
}

/**
 * Multi-harmonic flicker weight at a world point (1 = nominal).
 * Stronger near emitters, calm in unlit voids.
 */
function emitterFlickerAt(fx, fy, emitters, now) {
  if (!emitters || !emitters.length) return 1;
  let wSum = 0;
  let fSum = 0;
  const t = now * 0.001;
  for (let i = 0; i < emitters.length; i++) {
    const e = emitters[i];
    let adx = fx - e.x;
    if (adx > WORLD_W * 0.5) adx -= WORLD_W;
    if (adx < -WORLD_W * 0.5) adx += WORLD_W;
    const dy = fy - e.y;
    const d = Math.sqrt(adx * adx + dy * dy);
    const fall = emitterSoftFalloff(d, e.reach * 1.35);
    if (fall <= 0) continue;
    const kk = fall * e.power;
    const ph = e.phase;
    const fl = 0.88
      + 0.08 * Math.sin(t * 6.2 + ph)
      + 0.04 * Math.sin(t * 13.7 + ph * 1.9);
    wSum += kk;
    fSum += fl * kk;
  }
  if (wSum < 0.02) return 1;
  return fSum / wSum;
}

/**
 * Soft distance falloff from emitters (smoothstep-ish, long tail).
 * Returns 0–1 influence — never a hard radius cut.
 */
function emitterSoftFalloff(d, reach) {
  if (d >= reach) return 0;
  const t = 1 - d / reach;
  // smoothstep * soft cubic tail — gentle fade, no hard ring
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Multi-layer additive blooms: bright dancing core, mid halo, soft outer wash.
 * Each emitter has independent phase + slight center drift (flame dance).
 *
 * Each layer is painted once per kind and then stretched and faded: building
 * three gradients per flame per frame was slow beside a lava lake.
 */
const BLOOM_PX = 128;
/** Painted brighter than used, so faint steps survive the 8-bit canvas. */
const BLOOM_GAIN = 5;
const blooms = new Map();

function bloomSprite(key, inner, stops) {
  let c = blooms.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = BLOOM_PX;
  const x = c.getContext('2d');
  const r = BLOOM_PX / 2;
  const g = x.createRadialGradient(r, r, r * inner, r, r, r);
  for (const [at, red, green, blue, alpha] of stops) {
    g.addColorStop(at, `rgba(${red},${green},${blue},${alpha * BLOOM_GAIN})`);
  }
  x.fillStyle = g;
  x.fillRect(0, 0, BLOOM_PX, BLOOM_PX);
  blooms.set(key, c);
  return c;
}

/** Colour and reach (in tiles) of each kind of flame. Amber only, never white-hot. */
const BLOOM = {
  torch: { g: 140, b: 40, core: 0.18, mid: 2.4, out: 4.6 },
  lantern: { g: 155, b: 45, core: 0.2, mid: 2.8, out: 5.2 },
  lava: { g: 90, b: 20, core: 0.16, mid: 2.1, out: 3.8 },
  fire: { g: 90, b: 20, core: 0.16, mid: 2.1, out: 3.8 },
  furnace: { g: 110, b: 28, core: 0.1, mid: 1.5, out: 2.6 },
};

function drawEmitterBlooms(ctx, world, cam, ts, emitters, now) {
  if (!emitters || !emitters.length) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const t = now * 0.001;
  const add = (sprite, cx, cy, radius, strength) => {
    ctx.globalAlpha = Math.min(1, strength / BLOOM_GAIN);
    ctx.drawImage(sprite, cx - radius, cy - radius, radius * 2, radius * 2);
  };

  for (let i = 0; i < emitters.length; i++) {
    const e = emitters[i];
    const ph = e.phase;
    // Independent multi-rate flicker
    const fl = 0.7
      + 0.18 * Math.sin(t * 6.0 + ph)
      + 0.08 * Math.sin(t * 14.5 + ph * 1.8)
      + 0.05 * Math.sin(t * 29.0 + ph * 0.5);
    // Flame center drifts a few pixels
    const jx = Math.sin(t * 7.3 + ph * 2.1) * ts * 0.12
      + Math.sin(t * 18.0 + ph) * ts * 0.05;
    const jy = Math.cos(t * 5.8 + ph * 1.4) * ts * 0.1
      + Math.sin(t * 21.0 + ph * 0.7) * ts * 0.06;

    const cx = (e.tx - cam.x) * ts + W / 2 + ts * 0.5 + jx;
    const cy = (e.ty - cam.y) * ts + H / 2 + ts * 0.38 + jy;

    const k = BLOOM[e.kind] || BLOOM.torch;
    const { g, b, core } = k;
    const breathe = 0.96 + 0.05 * Math.sin(t * 3.4 + ph);
    const midR = ts * k.mid * breathe;
    const outR = ts * k.out * breathe;

    // Soft outer wash (long smooth falloff)
    add(bloomSprite('out' + e.kind, 0.5 / k.out, [
      [0, 255, g, b, 0.08], [0.4, 255, g - 20, b, 0.035], [0.75, 255, g - 40, b, 0.012], [1, 255, 60, 10, 0],
    ]), cx, cy, outR, fl * e.power);
    // Mid halo
    add(bloomSprite('mid' + e.kind, 0.15 / k.mid, [
      [0, 255, g + 20, b, 0.14], [0.5, 255, g, b, 0.06], [1, 255, g - 40, b, 0],
    ]), cx, cy, midR, fl * e.power);
    // Small warm core (not white)
    add(bloomSprite('core' + e.kind, 0, [
      [0, 255, 200, 100, core], [0.45, 255, 150, 50, core * 0.4], [1, 255, 100, 20, 0],
    ]), cx, cy, ts * (0.28 + 0.06 * fl), fl);
  }
  ctx.restore();
}

export function drawBlock(ctx, sx, sy, ts, id, lightMul, wx, ty, ao, world) {
  const m = BLOCK_META[id];
  if (!m || !m.color) return;
  // Terrain is drawn by drawSeamlessTerrain (continuous surface)
  if (isTerrainBlock(id)) return;
  const shade = Math.max(0.06, Math.min(1.05, lightMul * (1 - (ao || 0) * 0.3)));
  ctx.save();

  if (id === BLOCK.TORCH) {
    // Prefer stored mount face; else infer from neighbors (walls → angled)
    let facing = 'floor';
    if (world && world.meta) {
      facing = getTorchFacing(world.meta, wx, ty) || inferTorchFacing(world, wx, ty);
    } else if (world) {
      facing = inferTorchFacing(world, wx, ty);
    }
    drawTorchSprite(ctx, sx, sy, ts, facing, wx * 3 + (ty || 0));
  } else if (id === BLOCK.LANTERN) {
    let mode = 'hang';
    if (world && world.meta) {
      mode = getLanternMode(world.meta, wx, ty)
        || (isSolid(world, wx, ty - 1) || isPlatform(getTile(world, wx, ty - 1)) ? 'hang' : 'floor');
    } else if (world) {
      mode = (isSolid(world, wx, ty - 1) || isPlatform(getTile(world, wx, ty - 1))) ? 'hang' : 'floor';
    }
    drawLanternSprite(ctx, sx, sy, ts, mode, wx * 5 + (ty || 0));
  } else if (id === BLOCK.DOOR || id === BLOCK.DOOR_TOP || id === BLOCK.BED || id === BLOCK.CHEST
      || id === BLOCK.FURNACE || id === BLOCK.PLATFORM || id === BLOCK.CAMPFIRE
      || id === BLOCK.SIGN || id === BLOCK.WORKBENCH) {
    // Open state lives on the bottom half, so the top half asks about the tile
    // beneath it.
    const doorOpen = (id === BLOCK.DOOR || id === BLOCK.DOOR_TOP) && world && world.meta
      && isDoorOpen(world.meta, wx, id === BLOCK.DOOR_TOP ? ty + 1 : ty);
    drawFurniturePiece(ctx, sx, sy, ts, id, {
      light: shade, doorOpen, seed: wx * 3 + (ty || 0), now: performance.now(),
    });
  } else {
    const face = getTileTex(id) || getCubeTex(id);
    if (isDrawable(face)) ctx.drawImage(face, sx, sy, ts, ts);
    else fillTileColor(ctx, sx, sy, ts, id);
  }

  ctx.restore();
}

export function drawCrack(ctx, sx, sy, ts, p) {
  const stage = Math.min(4, Math.floor(p * 5));
  if (textures.crack && textures.crack[stage]) {
    ctx.globalAlpha = 0.55 + p * 0.4;
    ctx.drawImage(textures.crack[stage], sx, sy, ts, ts);
    ctx.globalAlpha = 1;
    return;
  }
  ctx.save();
  ctx.strokeStyle = `rgba(0,0,0,${0.35 + p * 0.5})`;
  ctx.lineWidth = 1.5;
  const cx = sx + ts / 2;
  const cy = sy + ts / 2;
  const arms = 3 + Math.floor(p * 4);
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * Math.PI * 2 + p;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * ts * 0.4 * p, cy + Math.sin(a) * ts * 0.4 * p);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Aim from player chest toward the block being mined.
 * World y increases downward. Returns local aim after facing flip:
 *   ang = 0 forward, negative = up, positive = down.
 */
function getMiningAim(p) {
  if (!p.mining || p.mining.tx == null || p.mining.ty == null) return null;
  const chestY = p.y - p.h * 0.55;
  const dx = wrapDeltaX(p.x, p.mining.tx + 0.5);
  const dy = (p.mining.ty + 0.5) - chestY;
  const face = p.facing >= 0 ? 1 : -1;
  // After scale(-1) for left face, +X is always "forward"
  let lx = dx * face;
  // Straight above/below: keep a tiny forward component so atan2 is stable
  if (lx < 0.08) lx = 0.08;
  const ly = dy;
  const ang = Math.atan2(ly, lx);
  const len = Math.hypot(dx, dy) || 1;
  return { dx, dy, lx, ly, ang, len };
}

/**
 * Draw what each visible sign says, above its board.
 *
 * Zoom-aware and clamped: at a distant zoom the tile is a few pixels across and
 * unscaled text would be a smear, so the label shrinks with the world but never
 * below something a child could read.
 */
export function drawSignText(ctx, world, cam, ts, startTX, startTY, tilesX, tilesY) {
  if (!world || !world.meta || !world.meta.signText) return;
  // A world with no signs need not be searched for them every frame.
  if (!Object.keys(world.meta.signText).length) return;
  const size = Math.max(7, Math.min(13, Math.round(ts * 0.34)));
  ctx.save();
  ctx.font = '700 ' + size + 'px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let ty = startTY; ty < startTY + tilesY; ty++) {
    for (let txi = startTX; txi < startTX + tilesX; txi++) {
      const wx = wrapX(txi);
      if (getTile(world, wx, ty) !== BLOCK.SIGN) continue;
      const text = getSignText(world.meta, wx, ty);
      if (!text) continue;
      const sx = (txi - cam.x) * ts + W / 2 + ts / 2;
      const sy = (ty - cam.y) * ts + H / 2 + ts * 0.37;
      // A dark plate behind the words keeps them legible against any wall.
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = 'rgba(18, 12, 6, 0.82)';
      ctx.fillRect(sx - tw / 2 - 4, sy - size * 0.75, tw + 8, size * 1.5);
      ctx.fillStyle = '#ffe9c2';
      ctx.fillText(text, sx, sy);
    }
  }
  ctx.restore();
}

/** Resting tilt per tool, clockwise from straight up. */
const REST = { pick: 0.55, axe: 0.55, sword: 0.7, shovel: 0.85 };
let _heroAt = 0;

/** What the hero is holding, in the shape drawHero wants. */
function heldItem(inv, h) {
  const slot = inv && inv.hotbar ? inv.hotbar[inv.selected] : null;
  const id = slot && slot.id != null && slot.id !== 'hand' ? slot.id : null;
  if (id == null) return null;
  const kind = isWeapon(id) ? 'weapon' : isTool(id) ? 'tool' : typeof id === 'number' ? 'block' : 'item';
  const type = typeof id === 'string' ? id.split('_').pop() : '';
  const grip = typeof id === 'number' ? { gx: 0.5, gy: 0.6 } : itemGrip(id);
  return {
    draw: (c, size) => drawItemIcon(c, 0, 0, size, id),
    gripX: grip.gx,
    gripY: grip.gy,
    size: h * (kind === 'tool' || kind === 'weapon' ? 0.4 : 0.26),
    restAngle: REST[type] || 0,
    kind,
  };
}

export function drawPlayer(ctx, p, cam, ts, inv, frozen) {
  // The pose runs on its own clock so it stays smooth at any frame rate, and
  // holds still while the game is paused.
  const now = performance.now();
  const dt = frozen ? 0 : Math.min(0.05, Math.max(0, (now - _heroAt) / 1000));
  _heroAt = now;
  const h = p.h * ts * 1.12;
  const aim = getMiningAim(p);
  drawHero(ctx, p, {
    x: (p.x - cam.x) * ts + W / 2,
    y: (p.y - cam.y) * ts + H / 2,
    h,
    dt,
    aim: aim ? aim.ang : null,
    item: p.inBoat ? null : heldItem(inv, h),
  });
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * fillText that never runs past `maxW`: the type shrinks to fit, and only if it
 * would be too small to read is the end trimmed. Returns the width drawn.
 */
export function fitText(ctx, text, x, y, maxW) {
  const font = ctx.font;
  const size = parseFloat(/([\d.]+)px/.exec(font)[1]);
  const least = Math.min(size, 9);
  let px = size;
  let w = ctx.measureText(text).width;
  while (w > maxW && px > least) {
    px = Math.max(least, px - 0.5);
    ctx.font = font.replace(/[\d.]+px/, px + 'px');
    w = ctx.measureText(text).width;
  }
  while (w > maxW && text.length > 2) {
    text = text.replace(/.…?$/u, '…');
    w = ctx.measureText(text).width;
  }
  ctx.fillText(text, x, y);
  ctx.font = font;
  return w;
}

/** Message box centred on `cx` that is always as wide as its words. */
export function drawPill(ctx, text, cx, y, h, maxW, fill) {
  const pad = 14;
  const w = Math.min(maxW, ctx.measureText(text).width + pad * 2);
  ctx.fillStyle = fill;
  roundRect(ctx, cx - w / 2, y, w, h, h * 0.36);
  ctx.fill();
  ctx.fillStyle = '#f2fff7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  fitText(ctx, text, cx, y + h / 2 + 0.5, w - pad * 2);
  ctx.textBaseline = 'alphabetic';
}

export function drawHUD(ctx, player, inv, world, cam, ui, sky) {
  const diff = getDifficulty(ui.difficultyId);
  const isCreative = !!(ui.creative || diff.creative);

  const hud = hudLayout(W, H, HOTBAR_SIZE);

  // Health and hunger ride just above the hotbar rather than top-left, so all
  // the survival state a player reads mid-play sits in one band at the bottom.
  // Creative has no survival bars, and needs no badge saying so: the ✈ Fly
  // button only exists in creative, which already tells you where you are.
  if (!isCreative) {
    const { hp, hunger, energy } = hud.bars;
    drawBar(ctx, hp.x, hp.y, hp.w, hp.h, player.hp / player.maxHp, '#e74c3c', '♥');
    drawBar(ctx, hunger.x, hunger.y, hunger.w, hunger.h,
      player.hunger != null ? player.hunger / player.maxHunger : 1, '#e67e22', '🍖');
    // Only while it is actually limiting them — see hudLayout.
    const efrac = player.energy / player.maxEnergy;
    if (efrac < 0.999) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      roundRect(ctx, energy.x, energy.y, energy.w, energy.h, 1.5);
      ctx.fill();
      ctx.fillStyle = '#f1c40f';
      roundRect(ctx, energy.x, energy.y, Math.max(2, energy.w * Math.max(0, efrac)), energy.h, 1.5);
      ctx.fill();
    }
  }

  // Coordinates, biome, seed, tool, backpack count, difficulty, control mode
  // and the lap-progress panel all used to be drawn here. Together they ate
  // roughly half the canvas height down the left edge and a panel top-right,
  // to say things a kid never acts on. Only the coordinates came back, as
  // plain text in the corner with no card behind them, and only if Options
  // has them on.
  if (ui.showCoords !== false) {
    ctx.fillStyle = 'rgba(232,255,240,0.72)';
    ctx.font = '600 11px system-ui';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('x' + wrapX(Math.floor(player.x)) + ' y' + Math.floor(player.y), 12, 22);
  }

  // Minimap — top right
  if (ui.showMinimap !== false) drawMinimap(ctx, world, player, cam);

  // Interact prompt
  if (ui.prompt) {
    ctx.font = '600 12px system-ui';
    drawPill(ctx, ui.prompt, W / 2, H - 118, 26, W - 16, 'rgba(6,14,10,0.65)');
  }

  // Hotbar with textured icons
  // Geometry from hudLayout so the hit-tester in input.js can read the exact
  // same numbers (bb-37u).
  const { slot, tray } = hud;
  ctx.fillStyle = 'rgba(6,14,10,0.55)';
  roundRect(ctx, tray.x, tray.y, tray.w, tray.h, 14);
  ctx.fill();

  for (const { i, x, y: hy } of hud.slots) {
    const sel = i === inv.selected;
    ctx.fillStyle = sel ? 'rgba(125,255,160,0.18)' : 'rgba(0,0,0,0.4)';
    roundRect(ctx, x, hy, slot, slot, 10);
    ctx.fill();
    ctx.strokeStyle = sel ? '#7dffa0' : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = sel ? 2.2 : 1;
    ctx.stroke();
    const s = inv.hotbar[i];
    if (s) {
      drawItemIcon(ctx, x + 5, hy + 5, slot - 10, s.id);
      if (s.count > 1) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        roundRect(ctx, x + slot - 20, hy + slot - 16, 18, 13, 4);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '700 11px system-ui';
        ctx.textAlign = 'right';
        ctx.fillText(String(s.count), x + slot - 4, hy + slot - 5);
      }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '600 9px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(String(i + 1), x + 5, hy + 12);
  }

  // The Tool / Backpack / difficulty / seed card and the KIDS MODE chip stood
  // here. The selected hotbar slot already shows the equipped tool, and the
  // tap-to-walk rules belong in How to Play, not permanently on screen.

  // craft panel drawn in renderWorld after HUD (isolated try/catch)

  if (ui.showTouch) {
    const kids = ui.controlMode === 'kids';

    drawStick(ctx, ui.stickX || 0, ui.stickY || 0);
    drawAttackPad(ctx, attackPad(player.canFly && player.flying), !!ui.attackHeld);

    // JUMP / UP pad — high contrast so kids can spot it on iPad
    const jx = W - 70;
    const jy = H - 160;
    const jr = kids ? 50 : 46;
    const flying = !!player.flying;
    ctx.fillStyle = flying ? 'rgba(20, 50, 90, 0.78)' : 'rgba(20, 50, 32, 0.72)';
    ctx.beginPath();
    ctx.arc(jx, jy, jr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = flying ? 'rgba(120, 190, 255, 0.95)' : 'rgba(125, 255, 160, 0.95)';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    // Inner fill
    const jg = ctx.createRadialGradient(jx, jy - 6, 4, jx, jy, 40);
    if (flying) {
      jg.addColorStop(0, 'rgba(120, 190, 255, 0.55)');
      jg.addColorStop(1, 'rgba(40, 90, 150, 0.35)');
    } else {
      jg.addColorStop(0, 'rgba(125, 255, 160, 0.55)');
      jg.addColorStop(1, 'rgba(40, 120, 70, 0.35)');
    }
    ctx.fillStyle = jg;
    ctx.beginPath();
    ctx.arc(jx, jy, jr - 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8fff0';
    ctx.font = '800 20px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('▲', jx, jy - 10);
    ctx.font = '800 13px system-ui';
    ctx.fillStyle = flying ? '#9fd4ff' : '#7dffa0';
    ctx.fillText(flying ? 'UP' : 'JUMP', jx, jy + 14);
    ctx.textBaseline = 'alphabetic';

    // Creative fly: DOWN pad left of JUMP (away from hotbar)
    if (flying) {
      const dx = W - 168;
      const dy = H - 160;
      ctx.fillStyle = 'rgba(20, 50, 90, 0.78)';
      ctx.beginPath();
      ctx.arc(dx, dy, 36, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120, 190, 255, 0.9)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#e8f6ff';
      ctx.font = '800 18px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('▼', dx, dy - 6);
      ctx.font = '800 12px system-ui';
      ctx.fillStyle = '#9fd4ff';
      ctx.fillText('DOWN', dx, dy + 12);
      ctx.textBaseline = 'alphabetic';
    }
  }

  if (ui.toast && ui.toastT > 0) {
    ctx.globalAlpha = Math.min(1, ui.toastT * 2);
    ctx.font = '600 13px system-ui';
    // Beside the minimap when there is room, under it on a tall screen.
    const wide = W > H;
    drawPill(ctx, ui.toast, W / 2, wide ? 56 : 104, 34, wide ? W - 232 : W - 16, 'rgba(6,14,10,0.72)');
    ctx.globalAlpha = 1;
  }
}

export function drawBar(ctx, x, y, w, h, pct, color, icon) {
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  const pw = Math.max(0, (w - 2) * Math.max(0, Math.min(1, pct)));
  if (pw > 0) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, color);
    g.addColorStop(1, shadeHex(color, 0.7));
    ctx.fillStyle = g;
    roundRect(ctx, x + 1, y + 1, pw, h - 2, 5);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = '700 10px system-ui';
  ctx.textAlign = 'left';
  ctx.fillText(icon, x + 4, y + h - 2);
}

export function drawItemIcon(ctx, x, y, s, id) {
  if (drawItemCached(ctx, id, x, y, s)) return;
  const icon = typeof getItemIcon === 'function' ? getItemIcon(id) : null;
  if (icon) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(icon, x, y, s, s);
    return;
  }
  if (id === BLOCK.LANTERN || id === BLOCK.TORCH) {
    if (id === BLOCK.LANTERN) drawLanternSprite(ctx, x - 2, y - 2, s + 4, 'hang', 0);
    else drawTorchSprite(ctx, x - 2, y - 2, s + 4, 'floor', 0);
    return;
  }
  if (typeof id === 'number') {
    const cube = getCubeTex(id);
    const face = getTileTex(id);
    ctx.imageSmoothingEnabled = true;
    if (cube) ctx.drawImage(cube, x, y, s, s);
    else if (face) ctx.drawImage(face, x, y, s, s);
    else if (BLOCK_META[id]) drawBlock(ctx, x, y, s, id, 1, 0, 0, 0);
  }
}

/** The thumbstick: a ring with left/right arrows and a thumb that follows the finger. */
function drawStick(ctx, dx, dy) {
  const x = STICK.x;
  const y = H - STICK.up;
  const held = Math.hypot(dx, dy) > 0.05;
  ctx.save();
  ctx.fillStyle = 'rgba(20, 50, 32, 0.45)';
  ctx.strokeStyle = held ? 'rgba(125, 255, 160, 0.95)' : 'rgba(125, 255, 160, 0.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, STICK.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.fillStyle = dx * side > 0.2 ? '#e8fff0' : 'rgba(232, 255, 240, 0.55)';
    ctx.beginPath();
    ctx.moveTo(x + side * 44, y);
    ctx.lineTo(x + side * 34, y - 7);
    ctx.lineTo(x + side * 34, y + 7);
    ctx.fill();
  }
  ctx.fillStyle = held ? 'rgba(160, 255, 190, 0.95)' : 'rgba(125, 255, 160, 0.7)';
  ctx.beginPath();
  ctx.arc(x + dx * 28, y + dy * 28, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAttackPad(ctx, pad, held) {
  const x = W - pad.right;
  const y = H - pad.up;
  ctx.save();
  ctx.fillStyle = held ? 'rgba(170, 50, 40, 0.9)' : 'rgba(70, 22, 20, 0.72)';
  ctx.strokeStyle = 'rgba(255, 140, 120, 0.95)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y, pad.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawItemIcon(ctx, x - 15, y - 26, 30, 'iron_sword');
  ctx.fillStyle = '#ffe3dc';
  ctx.font = '800 13px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('HIT', x, y + 21);
  ctx.restore();
}

/** Tiles the minimap shows across and down. */
const MINI_X = 80;
const MINI_Y = 48;
const MINI_COLORS = (() => {
  const c = {};
  const set = (hex, ...ids) => { for (const id of ids) c[id] = hex; };
  set(0x44aa88, BLOCK.GRASS, BLOCK.LEAVES);
  set(0x886644, BLOCK.DIRT, BLOCK.WOOD, BLOCK.PLANKS);
  set(0x777788, BLOCK.STONE, BLOCK.COAL);
  set(0x4488cc, BLOCK.WATER);
  set(0xff5500, BLOCK.LAVA);
  set(0xaa3333, BLOCK.MAGMA);
  set(0xddbb66, BLOCK.SAND);
  set(0xeeeeff, BLOCK.SNOW);
  set(0xffcc55, BLOCK.IRON, BLOCK.GOLD, BLOCK.COPPER);
  return c;
})();
let _mini = null;
/** Standing still, the map still catches up with digging this often. */
const MINI_REFRESH_MS = 200;

/**
 * Fill `data` (RGBA, one pixel per tile) with the tiles from (x0, y0).
 * Every tile gets its own pixel: sampling every second one made whole floors
 * blink in and out as he moved, because which rows got skipped kept changing.
 */
export function minimapPixels(world, x0, y0, w, h, data) {
  for (let j = 0, o = 0; j < h; j++) {
    const ty = y0 + j;
    for (let i = 0; i < w; i++, o += 4) {
      const id = ty < 0 || ty >= WORLD_H ? BLOCK.AIR : getTile(world, x0 + i, ty);
      if (id === BLOCK.AIR) { data[o + 3] = 0; continue; }
      const hex = MINI_COLORS[id] ?? 0x444455;
      data[o] = hex >> 16;
      data[o + 1] = (hex >> 8) & 255;
      data[o + 2] = hex & 255;
      data[o + 3] = 255;
    }
  }
  return data;
}

export function drawMinimap(ctx, world, player, cam) {
  const mw = 88;
  const mh = 56;
  const mx = W - mw - 12;
  // Was 84, tucked under the lap panel. That panel is gone; the only thing
  // left to clear up here is the DOM version tag.
  const my = 36;
  ctx.fillStyle = 'rgba(6,14,10,0.55)';
  roundRect(ctx, mx - 4, my - 4, mw + 8, mh + 8, 8);
  ctx.fill();

  // One spare tile each way, so the picture can slide by part of a tile.
  const w = MINI_X + 1;
  const h = MINI_Y + 1;
  if (!_mini) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const mctx = canvas.getContext('2d');
    _mini = { canvas, mctx, img: mctx.createImageData(w, h) };
  }
  const originX = player.x - MINI_X / 2;
  const originY = player.y - MINI_Y / 2;
  const x0 = Math.floor(originX);
  const y0 = Math.floor(originY);
  const now = performance.now();
  if (_mini.world !== world || _mini.x0 !== x0 || _mini.y0 !== y0 || now - _mini.at > MINI_REFRESH_MS) {
    Object.assign(_mini, { world, x0, y0, at: now });
    minimapPixels(world, x0, y0, w, h, _mini.img.data);
    _mini.mctx.putImageData(_mini.img, 0, 0);
  }

  const px = mw / MINI_X;
  const py = mh / MINI_Y;
  ctx.save();
  ctx.beginPath();
  ctx.rect(mx, my, mw, mh);
  ctx.clip();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(_mini.canvas, mx - (originX - x0) * px, my - (originY - y0) * py, w * px, h * py);
  ctx.restore();

  // Player blip
  ctx.fillStyle = '#fff';
  ctx.fillRect(mx + mw / 2 - 2, my + mh / 2 - 2, 4, 4);
  ctx.strokeStyle = '#7dffa0';
  ctx.strokeRect(mx - 4.5, my - 4.5, mw + 8, mh + 8);
}

export function drawInvSlot(ctx, x, y, cell, slot, selected) {
  ctx.fillStyle = selected ? 'rgba(125,255,160,0.2)' : 'rgba(255,255,255,0.07)';
  roundRect(ctx, x, y, cell, cell, 8);
  ctx.fill();
  if (selected) {
    ctx.strokeStyle = 'rgba(125,255,160,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (slot) {
    drawItemIcon(ctx, x + 4, y + 4, cell - 8, slot.id);
    if (slot.count > 1) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      roundRect(ctx, x + cell - 20, y + cell - 16, 18, 13, 4);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = '700 11px system-ui';
      ctx.textAlign = 'right';
      ctx.fillText(String(slot.count), x + cell - 4, y + cell - 5);
    }
  }
}

export function drawChestPanel(ctx, inv, ui) {
  const layout = chestPanelLayout(W, H, inv.bag.length, HOTBAR_SIZE);
  const { panel, close, cell, gap, chestSlots, hotbarSlots, bagSlots, labels } = layout;
  const { px, py, pw, ph } = { px: panel.x, py: panel.y, pw: panel.w, ph: panel.h };

  ui.chestHit = [];
  ui.bagHit = [];

  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(12, 24, 20, 0.98)';
  roundRect(ctx, px, py, pw, ph, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(212,160,74,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#d4a04a';
  ctx.font = '700 20px system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('📦 Chest', labels.title.x, labels.title.y);

  // Close button
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  roundRect(ctx, close.x, close.y, close.w, close.h, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '700 16px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('✕', close.x + close.w / 2, close.y + close.h / 2 + 5);
  ui.chestHit.push({ kind: 'close', x: close.x, y: close.y, w: close.w, h: close.h });
  ui.panelRect = { x: px, y: py, w: pw, h: ph };

  // Hint text
  ctx.fillStyle = '#9ec5b0';
  ctx.font = '12px system-ui';
  ctx.textAlign = 'left';
  fitText(ctx, 'Tap an item, then tap where to put it', labels.headerHint.x, labels.headerHint.y, pw - 32);

  const slots = ui.chestOpen.slots;

  // Chest grid 4x4
  ctx.fillStyle = '#d4a04a';
  ctx.font = '700 13px system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('Chest storage', labels.chest.x, labels.chest.y);
  for (const slot of chestSlots) {
    const { i, x, y, w, h } = slot;
    const sel = ui.invPick && ui.invPick.from === 'chest' && ui.invPick.i === i;
    drawInvSlot(ctx, x, y, w, slots[i], sel);
    ui.chestHit.push({ kind: 'slot', from: 'chest', i, x, y, w, h });
  }

  // Hotbar
  ctx.fillStyle = '#7dffa0';
  ctx.font = '700 13px system-ui';
  // drawInvSlot leaves textAlign on the count badge — reset it for every label.
  ctx.textAlign = 'left';
  ctx.fillText('Hotbar (1–8)', labels.hotbar.x, labels.hotbar.y);
  for (const slot of hotbarSlots) {
    const { i, x, y, w, h } = slot;
    const sel = ui.invPick && ui.invPick.from === 'hotbar' && ui.invPick.i === i;
    drawInvSlot(ctx, x, y, w, inv.hotbar[i], sel);
    ui.chestHit.push({ kind: 'slot', from: 'hotbar', i, x, y, w, h });
  }

  // Bag
  const used = bagUsed(inv);
  ctx.fillStyle = '#7dffa0';
  ctx.font = '700 13px system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('Backpack ' + used + '/' + BAG_SIZE, labels.bag.x, labels.bag.y);
  for (const slot of bagSlots) {
    const { i, x, y, w, h } = slot;
    const sel = ui.invPick && ui.invPick.from === 'bag' && ui.invPick.i === i;
    drawInvSlot(ctx, x, y, w, inv.bag[i], sel);
    ui.chestHit.push({ kind: 'slot', from: 'bag', i, x, y, w, h });
  }

  // Footer text
  ctx.fillStyle = '#8899aa';
  ctx.font = '11px system-ui';
  ctx.textAlign = 'center';
  fitText(ctx, ui.invPick ? 'Tap a slot to move there · tap again to cancel' : 'Tap item to pick up · ✕ to close', labels.footer.x, labels.footer.y, pw - 32);
}

/**
 * Creative mode: catalog + full inventory, non-overlapping zones.
 * Landscape: catalog LEFT | inventory RIGHT
 * Portrait:  catalog TOP  | inventory BOTTOM
 */
export function drawCreativePanel(ctx, inv, ui) {
  const landscape = W > H;
  const cell = landscape ? 34 : 36;
  const gap = 5;
  const pad = 12;
  const headerH = 52;
  const footerH = 22;
  const scrollH = 28;

  // Inventory block needs: title + hotbar + bag label + 4 bag rows
  const bagCols = 6;
  const bagRows = Math.ceil(BAG_SIZE / bagCols); // 4
  const invInnerH = 18 + cell + 18 + bagRows * (cell + gap) + 8;

  let pw, ph, px, py;
  if (landscape) {
    pw = Math.min(720, W - 20);
    ph = Math.min(H - 16, Math.max(320, invInnerH + headerH + footerH + 24));
    px = (W - pw) / 2;
    py = Math.max(6, (H - ph) / 2);
  } else {
    pw = Math.min(360, W - 16);
    // Catalog gets at least 3 rows, inv gets full backpack
    const catMinH = scrollH + 3 * (cell + gap) + 16;
    ph = Math.min(H - 16, headerH + catMinH + 12 + invInnerH + footerH + 16);
    px = (W - pw) / 2;
    py = Math.max(4, (H - ph) / 2);
  }

  ui.creativeHit = [];

  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(0, 0, W, H);

  // Panel chrome
  ctx.fillStyle = 'rgba(12, 28, 22, 0.98)';
  roundRect(ctx, px, py, pw, ph, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(125,255,160,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Void target = full panel (hit-tested last / under controls)
  ui.creativeHit.push({ kind: 'void', x: px, y: py, w: pw, h: ph });

  // Header
  ctx.fillStyle = '#7dffa0';
  ctx.font = '700 17px system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('✦ Creative', px + 16, py + 24);

  const closeX = px + pw - 42;
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  roundRect(ctx, closeX, py + 8, 30, 30, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '700 15px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('✕', closeX + 15, py + 28);
  ui.creativeHit.push({ kind: 'close', x: closeX, y: py + 8, w: 30, h: 30 });
  ui.panelRect = { x: px, y: py, w: pw, h: ph };

  ctx.fillStyle = '#9ec5b0';
  ctx.font = '10px system-ui';
  ctx.textAlign = 'left';
  fitText(ctx, 'Hover for names · drag · dbl-click moves · drop here to delete', px + 16, py + 42, closeX - px - 24);

  // ——— Zone rectangles (no overlap) ———
  const bodyTop = py + headerH;
  const bodyBot = py + ph - footerH;
  const bodyH = bodyBot - bodyTop;

  let catX, catY, catW, catH;
  let invX, invY, invW, invH;

  if (landscape) {
    // Split ~55% catalog / 45% inventory
    const split = Math.floor(pw * 0.55);
    catX = px + pad;
    catY = bodyTop;
    catW = split - pad * 1.5;
    catH = bodyH;
    invX = px + split + 4;
    invY = bodyTop;
    invW = pw - split - pad - 4;
    invH = bodyH;

    // Divider
    ctx.strokeStyle = 'rgba(125,255,160,0.3)';
    ctx.beginPath();
    ctx.moveTo(px + split, bodyTop + 4);
    ctx.lineTo(px + split, bodyBot - 4);
    ctx.stroke();
  } else {
    // Stack: catalog top, inventory bottom (inventory height fixed)
    invH = invInnerH;
    invY = bodyBot - invH;
    invX = px + pad;
    invW = pw - pad * 2;
    catX = px + pad;
    catY = bodyTop;
    catW = pw - pad * 2;
    catH = invY - catY - 10;

    // Divider
    ctx.strokeStyle = 'rgba(125,255,160,0.3)';
    ctx.beginPath();
    ctx.moveTo(px + 12, invY - 5);
    ctx.lineTo(px + pw - 12, invY - 5);
    ctx.stroke();
  }

  // ——— CATALOG zone ———
  const catalog = creativeCatalog();
  const catCols = Math.max(4, Math.floor((catW + gap) / (cell + gap)));
  const scrY = catY + 2;

  ctx.fillStyle = 'rgba(125,255,160,0.15)';
  roundRect(ctx, catX, scrY, 56, scrollH - 2, 8);
  ctx.fill();
  roundRect(ctx, catX + 62, scrY, 56, scrollH - 2, 8);
  ctx.fill();
  ctx.fillStyle = '#c8f5d8';
  ctx.font = '600 12px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('▲', catX + 28, scrY + 17);
  ctx.fillText('▼', catX + 90, scrY + 17);
  ui.creativeHit.push({ kind: 'scroll', dir: -1, x: catX, y: scrY, w: 56, h: scrollH - 2 });
  ui.creativeHit.push({ kind: 'scroll', dir: 1, x: catX + 62, y: scrY, w: 56, h: scrollH - 2 });

  const gridTop = scrY + scrollH + 4;
  const gridH = catY + catH - gridTop - 2;
  const rowsVisible = Math.max(1, Math.floor((gridH + gap) / (cell + gap)));
  const maxScroll = Math.max(0, Math.ceil(catalog.length / catCols) - rowsVisible);
  const scroll = Math.max(0, Math.min(maxScroll, ui.creativeScroll | 0));
  ui.creativeScroll = scroll;

  ctx.fillStyle = '#8899aa';
  ctx.font = '10px system-ui';
  ctx.textAlign = 'left';
  // Count items, not grid rows: this said "Blocks 1–5 / 6" with 40 on screen.
  const firstItem = scroll * catCols + 1;
  const lastItem = Math.min(catalog.length, (scroll + rowsVisible) * catCols);
  fitText(
    ctx,
    'Blocks ' + firstItem + '–' + lastItem + ' of ' + catalog.length,
    catX + 128,
    scrY + 17,
    catW - 128
  );

  // Clip catalog so it never paints over inventory
  ctx.save();
  ctx.beginPath();
  ctx.rect(catX - 1, gridTop - 1, catW + 2, gridH + 2);
  ctx.clip();

  const start = scroll * catCols;
  const end = Math.min(catalog.length, start + catCols * rowsVisible);
  for (let i = start; i < end; i++) {
    const local = i - start;
    const col = local % catCols;
    const row = Math.floor(local / catCols);
    const x = catX + col * (cell + gap);
    const y = gridTop + row * (cell + gap);
    if (y + cell > gridTop + gridH) break;
    const id = catalog[i];
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    roundRect(ctx, x, y, cell, cell, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.stroke();
    drawItemIcon(ctx, x + 3, y + 3, cell - 6, id);
    ui.creativeHit.push({ kind: 'give', id, x, y, w: cell, h: cell });
  }
  ctx.restore();

  // ——— INVENTORY zone ———
  ctx.fillStyle = '#7dffa0';
  ctx.font = '700 12px system-ui';
  ctx.textAlign = 'left';
  fitText(ctx, 'Your inventory', invX, invY + 14, invW);

  // Hotbar — center within inv zone if wide enough
  const hotbarW = HOTBAR_SIZE * (cell + 4) - 4;
  let hy = invY + 22;
  let hx = invX + Math.max(0, Math.floor((invW - hotbarW) / 2));
  if (hx + hotbarW > invX + invW) hx = invX;

  for (let i = 0; i < HOTBAR_SIZE; i++) {
    const x = hx + i * (cell + 4);
    if (x + cell > invX + invW + 2) break;
    const sel = ui.invPick && ui.invPick.from === 'hotbar' && ui.invPick.i === i;
    drawInvSlot(ctx, x, hy, cell, inv.hotbar[i], sel);
    ui.creativeHit.push({ kind: 'slot', from: 'hotbar', i, x, y: hy, w: cell, h: cell });
  }

  const used = bagUsed(inv);
  ctx.fillStyle = '#9ec5b0';
  ctx.font = '600 11px system-ui';
  // drawInvSlot leaves textAlign='right' from the stack counts; without this
  // the label right-aligns at invX and bleeds back across the block catalog.
  ctx.textAlign = 'left';
  fitText(ctx, 'Backpack ' + used + '/' + BAG_SIZE, invX, hy + cell + 16, invW);

  const by = hy + cell + 22;
  const bagCell = cell;
  const bagGap = gap;
  // Fit as many bag columns as the inv zone allows (cap 6)
  const fitBagCols = Math.min(bagCols, Math.max(4, Math.floor((invW + bagGap) / (bagCell + bagGap))));
  for (let i = 0; i < inv.bag.length; i++) {
    const col = i % fitBagCols;
    const row = Math.floor(i / fitBagCols);
    const x = invX + col * (bagCell + bagGap);
    const y = by + row * (bagCell + bagGap);
    // Strictly stay inside inventory zone
    if (y + bagCell > invY + invH - 4) break;
    if (x + bagCell > invX + invW + 2) continue;
    const sel = ui.invPick && ui.invPick.from === 'bag' && ui.invPick.i === i;
    drawInvSlot(ctx, x, y, bagCell, inv.bag[i], sel);
    ui.creativeHit.push({ kind: 'slot', from: 'bag', i, x, y, w: bagCell, h: bagCell });
  }

  // Footer tip
  ctx.fillStyle = '#8899aa';
  ctx.font = '10px system-ui';
  ctx.textAlign = 'center';
  const tip = ui.invPick
    ? 'Click a slot to place · click catalog / empty to delete'
    : 'Click catalog to take · drag items · dbl-click hotbar↔bag';
  fitText(ctx, tip, px + pw / 2, py + ph - 8, pw - 32);
}

export function drawHoverTip(ctx, ui) {
  const tip = ui && ui.hoverTip;
  if (!tip || !tip.text) return;
  ctx.font = '700 12px system-ui';
  const padX = 10;
  const padY = 6;
  const tw = ctx.measureText(tip.text).width;
  const bw = tw + padX * 2;
  const bh = 22;
  let bx = tip.x + 14;
  let by = tip.y - bh - 8;
  if (bx + bw > W - 6) bx = W - bw - 6;
  if (bx < 6) bx = 6;
  if (by < 6) by = tip.y + 16;
  ctx.fillStyle = 'rgba(6,14,10,0.92)';
  roundRect(ctx, bx, by, bw, bh, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(125,255,160,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#e8fff0';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(tip.text, bx + padX, by + bh / 2 + 0.5);
  ctx.textBaseline = 'alphabetic';
}

export function drawInvDragGhost(ctx, ui) {
  const d = ui && ui.invDrag;
  if (!d || !d.active || d.id == null) return;
  const size = 36;
  const x = d.x - size / 2;
  const y = d.y - size / 2;
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, x, y, size, size, 8);
  ctx.fill();
  drawItemIcon(ctx, x + 4, y + 4, size - 8, d.id);
  if (d.count > 1) {
    ctx.fillStyle = '#fff';
    ctx.font = '700 11px system-ui';
    ctx.textAlign = 'right';
    ctx.fillText(String(d.count), x + size - 3, y + size - 4);
  }
  ctx.globalAlpha = 1;
}

export function drawBagPanel(ctx, inv, ui) {
  // Wide enough for all eight hotbar slots, and never taller than the screen.
  const pw = Math.min(380, W - 10);
  const ph = Math.min(480, H - 16);
  const px = (W - pw) / 2;
  const py = Math.max(8, (H - ph) / 2 - 8);
  ui.bagHit = [];

  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(12, 28, 22, 0.98)';
  roundRect(ctx, px, py, pw, ph, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(125,255,160,0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const used = bagUsed(inv);
  ctx.fillStyle = '#7dffa0';
  ctx.font = '700 20px system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('🎒 Inventory', px + 16, py + 30);

  const closeX = px + pw - 44;
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  roundRect(ctx, closeX, py + 10, 32, 32, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '700 16px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('✕', closeX + 16, py + 32);
  ui.bagHit.push({ kind: 'close', x: closeX, y: py + 10, w: 32, h: 32 });
  ui.panelRect = { x: px, y: py, w: pw, h: ph };

  ctx.fillStyle = '#9ec5b0';
  ctx.font = '12px system-ui';
  ctx.textAlign = 'left';
  fitText(ctx, 'Backpack ' + used + '/' + BAG_SIZE + ' · tap to move ↔ hotbar', px + 16, py + 52, pw - 32);

  const cell = 40;
  const gap = 6;

  // Hotbar section
  ctx.fillStyle = '#7dffa0';
  ctx.font = '700 13px system-ui';
  ctx.fillText('Hotbar — what you hold', px + 16, py + 76);
  const hy = py + 86;
  for (let i = 0; i < HOTBAR_SIZE; i++) {
    const x = px + 16 + i * (cell + 4);
    const sel = ui.invPick && ui.invPick.from === 'hotbar' && ui.invPick.i === i;
    drawInvSlot(ctx, x, hy, cell, inv.hotbar[i], sel);
    ui.bagHit.push({ kind: 'slot', from: 'hotbar', i, x, y: hy, w: cell, h: cell });
  }

  // Quick stow all extras button
  const stowY = hy + cell + 12;
  ctx.fillStyle = 'rgba(125,255,160,0.15)';
  roundRect(ctx, px + 16, stowY, pw - 32, 32, 10);
  ctx.fill();
  ctx.fillStyle = '#c8f5d8';
  ctx.font = '600 12px system-ui';
  ctx.textAlign = 'center';
  fitText(ctx, '⬇ Stow full stacks into backpack', W / 2, stowY + 21, pw - 48);
  ui.bagHit.push({ kind: 'stow', x: px + 16, y: stowY, w: pw - 32, h: 32 });

  // Bag grid
  ctx.fillStyle = '#7dffa0';
  ctx.font = '700 13px system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('Backpack — extra storage', px + 16, stowY + 54);
  const by = stowY + 64;
  const cols = 6;
  for (let i = 0; i < inv.bag.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = px + 16 + col * (cell + gap);
    const y = by + row * (cell + gap);
    const sel = ui.invPick && ui.invPick.from === 'bag' && ui.invPick.i === i;
    drawInvSlot(ctx, x, y, cell, inv.bag[i], sel);
    ui.bagHit.push({ kind: 'slot', from: 'bag', i, x, y, w: cell, h: cell });
  }

  // A short screen has no room under the grid; the line up top says the same.
  const gridEnd = by + Math.ceil(inv.bag.length / cols) * (cell + gap);
  if (gridEnd + 16 > py + ph) return;
  ctx.fillStyle = '#8899aa';
  ctx.font = '11px system-ui';
  ctx.textAlign = 'center';
  fitText(
    ctx,
    ui.invPick
      ? 'Click a slot to place · same slot cancels · drag also works'
      : 'Click / drag to move · double-click hotbar↔bag · hover for names',
    W / 2,
    py + ph - 14,
    pw - 32
  );
}

export function drawCraftPanel(ctx, inv, world, player, ui) {
  // Fit iPad landscape (H≈400) — old fixed ph=520 put CRAFT off-screen
  const short = H < 520;
  const pw = short ? Math.min(520, W - 20) : 340;
  const ph = Math.min(short ? H - 12 : 520, H - 12);
  const px = (W - pw) / 2;
  const py = Math.max(4, (H - ph) / 2);
  ui.craftHit = [];

  // Dim world behind
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, W, H);

  // Panel
  ctx.fillStyle = 'rgba(12, 28, 22, 0.98)';
  roundRect(ctx, px, py, pw, ph, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(125,255,160,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Title + close
  ctx.fillStyle = '#7dffa0';
  ctx.font = short ? '700 17px system-ui' : '700 20px system-ui';
  ctx.textAlign = 'left';
  ctx.fillText('Craft', px + 18, py + (short ? 26 : 32));
  // Close X
  const cx = px + pw - 44;
  const cy = py + 10;
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  roundRect(ctx, cx, cy, 32, 32, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = '700 18px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('✕', cx + 16, cy + 22);
  ui.craftHit.push({ kind: 'close', x: cx, y: cy, w: 32, h: 32 });
  ui.panelRect = { x: px, y: py, w: pw, h: ph };

  // Station status
  const atBench = stationAvailable(world, player.x, player.y, 'workbench');
  const atFurn = stationAvailable(world, player.x, player.y, 'furnace');
  const stY1 = py + (short ? 44 : 52);
  const stY2 = py + (short ? 58 : 68);
  ctx.font = short ? '10px system-ui' : '11px system-ui';
  ctx.textAlign = 'left';
  ctx.fillStyle = atBench ? '#7dffa0' : '#8899aa';
  fitText(ctx, atBench ? '✓ Workbench nearby' : '○ No workbench (tools locked)', px + 18, stY1, pw - 36);
  ctx.fillStyle = atFurn ? '#7dffa0' : '#8899aa';
  fitText(ctx, atFurn ? '✓ Furnace nearby' : '○ No furnace (smelting locked)', px + 18, stY2, pw - 36);

  // Tabs
  const tabY = py + (short ? 68 : 80);
  const tabH = short ? 30 : 34;
  const tabs = CRAFT_TABS;
  const tabW = (pw - 36) / tabs.length;
  if (!ui.craftTab) ui.craftTab = 'basic';
  for (let i = 0; i < tabs.length; i++) {
    const t = tabs[i];
    const tx = px + 12 + i * tabW;
    const on = ui.craftTab === t.id;
    ctx.fillStyle = on ? 'rgba(125,255,160,0.22)' : 'rgba(255,255,255,0.06)';
    roundRect(ctx, tx, tabY, tabW - 6, tabH, 10);
    ctx.fill();
    if (on) {
      ctx.strokeStyle = 'rgba(125,255,160,0.55)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.fillStyle = on ? '#e8fff0' : '#9ec5b0';
    ctx.font = short ? '700 12px system-ui' : '700 13px system-ui';
    ctx.textAlign = 'center';
    fitText(ctx, t.label, tx + (tabW - 6) / 2, tabY + (short ? 20 : 22), tabW - 14);
    ui.craftHit.push({ kind: 'tab', tab: t.id, x: tx, y: tabY, w: tabW - 6, h: tabH });
  }

  // Recipe list — shrink so detail + CRAFT always stay on screen
  const rows = recipesInTab(ui.craftTab, world, player.x, player.y);
  const listTop = tabY + tabH + 10;
  const footerH = short ? 18 : 22;
  const detailH = short ? 96 : 120;
  const detailY = py + ph - footerH - detailH - 4;
  const listH = Math.max(short ? 72 : 120, detailY - listTop - 10);
  const rowH = short ? 42 : 48;
  const visible = Math.max(1, Math.floor(listH / rowH));
  const maxScroll = Math.max(0, rows.length - visible);
  ui.craftScroll = Math.max(0, Math.min(maxScroll, ui.craftScroll || 0));

  // Scroll buttons
  if (rows.length > visible) {
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    roundRect(ctx, px + pw - 40, listTop, 28, 28, 8);
    ctx.fill();
    roundRect(ctx, px + pw - 40, listTop + listH - 28, 28, 28, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '700 16px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('▲', px + pw - 26, listTop + 20);
    ctx.fillText('▼', px + pw - 26, listTop + listH - 8);
    ui.craftHit.push({ kind: 'scroll', dir: -1, x: px + pw - 40, y: listTop, w: 28, h: 28 });
    ui.craftHit.push({ kind: 'scroll', dir: 1, x: px + pw - 40, y: listTop + listH - 28, w: 28, h: 28 });
  }

  // Clip list area
  ctx.save();
  ctx.beginPath();
  ctx.rect(px + 12, listTop, pw - 56, listH);
  ctx.clip();

  for (let i = 0; i < visible; i++) {
    const idx = i + ui.craftScroll;
    if (idx >= rows.length) break;
    const row = rows[idx];
    const r = row.recipe;
    const y = listTop + i * rowH;
    const can = row.stationOk && canCraft(inv, r);
    const sel = ui.craftSelected === r.id;

    ctx.fillStyle = sel
      ? 'rgba(125,255,160,0.2)'
      : can
        ? 'rgba(125,255,160,0.1)'
        : 'rgba(255,255,255,0.04)';
    roundRect(ctx, px + 12, y + 2, pw - 56, rowH - 4, 10);
    ctx.fill();
    if (sel) {
      ctx.strokeStyle = 'rgba(125,255,160,0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    const outId = r.out[0];
    const iconS = short ? 26 : 30;
    drawItemIcon(ctx, px + 20, y + (rowH - iconS) / 2, iconS, outId);

    // Name (single line, ellipsize if long)
    ctx.fillStyle = can ? '#f0fff6' : '#99aabb';
    ctx.font = short ? '700 12px system-ui' : '700 13px system-ui';
    ctx.textAlign = 'left';
    const nameMaxW = pw - 100;
    let name = r.name;
    if (ctx.measureText(name).width > nameMaxW) {
      while (name.length > 4 && ctx.measureText(name + '…').width > nameMaxW) {
        name = name.slice(0, -1);
      }
      name += '…';
    }
    ctx.fillText(name, px + 58, y + (short ? 15 : 18));

    // Second line: locked station badge OR material chips
    if (!row.stationOk) {
      const hint = stationHint(r.station) || 'Need station';
      ctx.font = '600 10px system-ui';
      const hw = Math.min(pw - 100, ctx.measureText(hint).width + 12);
      ctx.fillStyle = 'rgba(255, 160, 60, 0.22)';
      roundRect(ctx, px + 58, y + (short ? 20 : 24), hw, 16, 5);
      ctx.fill();
      ctx.fillStyle = '#ffc878';
      fitText(ctx, hint, px + 64, y + (short ? 32 : 36), hw - 12);
    } else {
      let mx = px + 58;
      ctx.font = '600 10px system-ui';
      for (const [id, n] of r.in) {
        const have = countItem(inv, id);
        const okM = have >= n;
        ctx.fillStyle = okM ? 'rgba(125,255,160,0.2)' : 'rgba(255,100,100,0.18)';
        // Requirement first, shortfall only when it matters: '1 Wood' reads
        // straight, '64/1 Wood' reads as "need 64, have 1" — backwards.
        const label = okM ? (n + ' ' + itemName(id))
                          : (n + ' ' + itemName(id) + ' (have ' + have + ')');
        const tw = Math.min(130, ctx.measureText(label).width + 10);
        if (mx + tw > px + pw - 60) break;
        roundRect(ctx, mx, y + (short ? 20 : 24), tw, 16, 5);
        ctx.fill();
        ctx.fillStyle = okM ? '#b8f5c8' : '#ffb0b0';
        fitText(ctx, label, mx + 5, y + (short ? 32 : 36), tw - 10);
        mx += tw + 4;
      }
    }

    ui.craftHit.push({
      kind: 'select',
      recipe: r,
      stationOk: row.stationOk,
      x: px + 12,
      y: y + 2,
      w: pw - 56,
      h: rowH - 4,
    });
  }
  ctx.restore();

  // Detail + CRAFT button (always inside panel bounds)
  let selected = rows.find(row => row.recipe.id === ui.craftSelected);
  if (!selected && rows.length) {
    selected = rows[0];
    ui.craftSelected = selected.recipe.id;
  }

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  roundRect(ctx, px + 12, detailY, pw - 24, detailH, 12);
  ctx.fill();

  if (selected) {
    const r = selected.recipe;
    const can = selected.stationOk && canCraft(inv, r);
    const iconSz = short ? 32 : 40;
    drawItemIcon(ctx, px + 24, detailY + (short ? 10 : 16), iconSz, r.out[0]);
    ctx.fillStyle = '#e8fff0';
    ctx.font = short ? '700 14px system-ui' : '700 16px system-ui';
    ctx.textAlign = 'left';
    fitText(ctx, r.name, px + 76, detailY + (short ? 24 : 34), pw - 100);

    ctx.font = short ? '11px system-ui' : '12px system-ui';
    ctx.fillStyle = '#9ec5b0';
    let line = 'Needs: ';
    for (const [id, n] of r.in) {
      const have = countItem(inv, id);
      line += n + ' ' + itemName(id) + (have >= n ? '' : ' (have ' + have + ')') + '   ';
    }
    fitText(ctx, line.trim(), px + 76, detailY + (short ? 40 : 54), pw - 100);

    if (!short) {
      if (!selected.stationOk) {
        ctx.fillStyle = '#ffb347';
        ctx.font = '600 12px system-ui';
        fitText(ctx, stationHint(r.station), px + 76, detailY + 72, pw - 100);
      } else if (!can) {
        const miss = missingMaterials(inv, r);
        ctx.fillStyle = '#ff8a80';
        ctx.font = '600 12px system-ui';
        if (miss.length) {
          fitText(ctx, 'Missing ' + itemName(miss[0].id) + ' (have ' + miss[0].have + ', need ' + miss[0].need + ')', px + 76, detailY + 72, pw - 100);
        }
      } else {
        ctx.fillStyle = '#7dffa0';
        ctx.font = '600 12px system-ui';
        ctx.fillText('Ready to craft!', px + 76, detailY + 72);
      }
    }

    // Big CRAFT button — always on-screen and touch-friendly
    const btnH = short ? 40 : 36;
    const btnY = detailY + detailH - btnH - 8;
    ctx.fillStyle = can ? 'rgba(125,255,160,0.9)' : 'rgba(120,120,120,0.4)';
    roundRect(ctx, px + 20, btnY, pw - 40, btnH, 12);
    ctx.fill();
    if (can) {
      ctx.strokeStyle = 'rgba(230,255,240,0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = can ? '#0a1f12' : '#888';
    ctx.font = short ? '800 17px system-ui' : '700 16px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(can ? '⚒  CRAFT' : (selected.stationOk ? 'Need materials' : 'Need station'), px + pw / 2, btnY + btnH / 2 + 6);
    ui.craftHit.push({
      kind: 'craft',
      recipe: r,
      stationOk: selected.stationOk,
      ok: can,
      x: px + 20,
      y: btnY,
      w: pw - 40,
      h: btnH,
    });
  } else {
    ctx.fillStyle = '#8899aa';
    ctx.font = '14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('No recipes in this tab', W / 2, detailY + detailH / 2);
  }

  ctx.fillStyle = '#7a9a8a';
  ctx.font = short ? '10px system-ui' : '11px system-ui';
  ctx.textAlign = 'center';
  fitText(ctx, 'Tap a recipe, then CRAFT · ✕ to close', W / 2, py + ph - 8, pw - 32);
}
