import {
  W, H, TILE, WORLD_H, SURFACE_Y,
} from '../core/constants.js';
import { WORLD_W } from '../core/worldSize.js';
import { getDifficulty } from '../core/difficulty.js';
import { decorVariant } from './decorArt.js';
import { drawRoundPad, padArtReady } from './pads.js';
import {
  LAMPS, LAMP_REACH, HELMET, HERO, falloff, nightShade, makeLampField, fillLampField,
} from './lampLight.js';
import { drawShape } from './shapeArt.js';
import { getTurned } from '../interact/meta.js';
import { isSlopeKind, slopeFacing } from '../interact/turn.js';
import { isShaped, fenceMask, backFenceMask, footDrop } from '../world/shapes.js';
import { isBed, isBedFoot, isDecor, isCube, BLOCK, BLOCK_META, isPlatform, isPortal, PORTAL_CELLS, isCrop, isBench, isGlass, isLeaves, isLog, isSapling, isFence, isGate, isTrapDoor, oakOf, footOf, WOODS, TIMBER, LOG_OF, SAPLING_OF, isForestStone, STONE_CELLS } from '../content/blocks.js';
import { barkOf } from '../world/trees.js';
import { ART } from './woodTones.js';
import { findTrees, drawTreeWood, hangingLeaves, treeHash, REACH_X } from './treeLimbs.js';
import { recipeKind } from '../content/recipes.js';
import { cropStage } from '../interact/farming.js';
import { drawRipeTwinkle, drawTufts } from './crops.js';
import { isTool, isWeapon, isArmour } from '../content/tools.js';
import { tileKey } from '../content/items.js';
import {
  hudLayout, hudTextSpots, padObstacles, chromeObstacles, chromeLayout, STICK, attackPad, JUMP, DOWN_PAD, NAME_H, PROMPT_H, hotbarNameSpot,
  CHROME, bossBarRect, toastTop,
} from './hudLayout.js';
import { guideLayout } from './guideLayout.js';
import { rarityOf } from '../content/rarity.js';
import { ORES } from '../content/materials.js';
import { hudEffects, drawRarity, drawTray, drawHotbarSlot, drawShields, drawPips, drawCached, pipUnits } from './hudDraw.js';
import {
  wrapX, wrapDeltaX, getTile, getWall, getRenderLight, sampleLight, lightToBrightness, isSolid, bedPair, waterTop,
} from '../world/index.js';
import {
  isCaveOpenTile, isShelteredAir,
  inferCaveWallId, caveWallColor, wallNoise2D,
} from '../world/shelter.js';
// re-export for tests / tooling
export {
  isRoofSolidId, isCaveOpenTile, isShelteredAir, caveAirColor,
  inferCaveWallId, caveWallColor, wallNoise2D, normalizeWallId,
} from '../world/shelter.js';
import { textures, getCubeTex, getTileTex, getItemIcon } from '../textures/textures.js';
import { drawEntities, drawCreature } from '../entities/draw.js';
import { drawFish, drawFishingLine } from '../entities/fishDraw.js';
import { drawParticles } from '../particles/particles.js';
import { drawFireworks } from './fireworks.js';
import { HOTBAR_SIZE } from '../inventory/inventory.js';
import { drawBigMap, releaseBigMap } from './bigMap.js';
import { minimapRect } from './mapView.js';
import { getTorchFacing, getLanternMode, isDoorOpen, getSignText } from '../interact/index.js';
import { chestPanelLayout } from './chestLayout.js';
import {
  drawBagPanel, drawChestPanel, drawCraftPanel, drawCreativePanel,
  drawHoverTip, drawInvDragGhost, drawMenuToast,
} from './menus.js';
export {
  drawBagPanel, drawChestPanel, drawCraftPanel, drawCreativePanel,
  drawHoverTip, drawInvDragGhost, drawInvSlot,
} from './menus.js';
import { drawFurniturePiece, drawTorchSprite, drawLanternSprite } from './furniture.js';
import { itemGrip } from './items.js';
import { drawItemCached } from './iconCache.js';
import { drawHero } from './hero/draw.js';
import { heroGear } from './hero/gear.js';
import { shieldCount } from '../interact/wear.js';
import { SX, SY } from './scale.js';
import { WINDOWS, windowFailed, openWindow, safely } from '../core/safety.js';
import { cropFor, makeRegionWatch, scrollRegions, warmCells } from './perf.js';
import { waterCells, inSeaWater, SEA_SHADE } from './waterCells.js';
import { drawPortalIcon, drawPortalSwirl, drawPortalGlow, drawTravelSwirl } from './portalArt.js';
import { drawPortalPanel } from './portalMenu.js';
import { drawForestStone, drawStoneBeam } from './stoneArt.js';
import { stoneSpot } from '../interact/forestStone.js';
import { forestHeart } from '../interact/keepsakes.js';
import { drawFolkPanel } from './folkMenu.js';
import { drawFolk } from './folkDraw.js';
import { drawGuideCard, drawArrow, drawBanner, drawAwardsPanel } from './guideDraw.js';
import { drawPlayQueue, drawWorkRing } from './queueDraw.js';
import { isWholePortal } from '../interact/portals.js';
import { MINI_KINDS, minimapPlaces, minimapMarks, ARROW, TAG_R } from './minimapMarks.js';
import {
  getPatch, getWallPatch, patchCell, neighbourMask, mipFor, mod, blendRank, getEdgeTile, edgeTilesMade,
  getFringe, FRINGE_PAD, FRINGE_H, getLeafPiece, getLeafKnot, LEAF_PAD, getWaterStrip, WATER_DEPTHS, DEEP_WATER,
  getShadowPiece, getFeatherPiece, getGlassPiece, drawGlint, getBuiltWall, releaseIdlePatches,
  N, E, S, WEST,
} from './tiles.js';
import { HIGHEST } from '../core/worldSize.js';
import { WALL, WALL_TYPES, isFenceWall, roomWall } from '../content/walls.js';
import { drawCelestial, drawClouds, drawParallax, scenerySink, drawRain, drawVignette } from './sky.js';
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
    cam.y = (player && Number.isFinite(player.y)) ? player.y - 1 : SURFACE_Y + 4;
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
      const col = wrapX(Math.floor(cam.x));
      let surf = (world.surface && world.surface[col]) || SURFACE_Y;
      // Over water the horizon stays with the water, not with a bed far below.
      const sea = waterTop(world, col, surf);
      if (sea != null) surf = sea - 1;
      // Ground only a mountain reaches does not carry the scenery up with it.
      if (world.h > 128) surf = Math.max(surf, HIGHEST);
      const lift = Math.max(-26, Math.min(40, (surf - cam.y) * ts * 0.12));
      drawParallax(ctx, cam.x, sky.day, { world, sky: dome, lift, sink: scenerySink(cam.y) });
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
  _kids = !!ui && ui.controlMode === 'kids';
  try {
    emitters = collectEmitters(world, startTX, startTY, tilesX, tilesY);
  } catch (_) {
    emitters = [];
  }

  // Fancy world draw — fully isolated. On any failure, fall back to flat colors
  // so iPad never sits on a blank sky with a "dead" game.
  let worldOk = false;
  try {
    // The bedrock goes on below the world; this dark backs it, so that the sky
    // never shows there even if the ground cannot be painted.
    const end = (WORLD_H - cam.y) * ts + H / 2;
    if (end < H) {
      ctx.fillStyle = '#120f16';
      ctx.fillRect(0, end - 1, W, H - end + 1);
    }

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
        // The Forest Stone is one picture, drawn after.
        if (id === BLOCK.AIR || isTerrainBlock(id) || isLayerBlock(id) || isForestStone(id)) continue;
        const meta = BLOCK_META[id];
        const sx = (tx - cam.x) * ts + W / 2;
        const sy = (ty - cam.y) * ts + H / 2;
        // Both halves of a wide bed are lit as its head is, or a seam shows.
        const lx = isBedFoot(id) ? bedPair(world, wx, ty)?.x ?? wx : wx;
        let lvl = 8;
        try {
          lvl = (
            sampleLight(world, lx + 0.2, ty + 0.2)
            + sampleLight(world, lx + 0.8, ty + 0.2)
            + sampleLight(world, lx + 0.2, ty + 0.8)
            + sampleLight(world, lx + 0.8, ty + 0.8)
          ) * 0.25;
        } catch (_) {}
        if (lvl < SEA_SHADE && inSeaWater(world, (x, y) => getTile(world, wrapX(x), y), lx, ty)) lvl = SEA_SHADE;
        const fl = emitterFlickerAt(lx + 0.5, ty + 0.5, emitters, now);
        if (lvl > 2) lvl = Math.min(15, lvl * (0.92 + 0.1 * fl));
        let dayMul = lightToBrightness(lvl, { ambient: 0.08 });
        try {
          const sheltered = shelteredNow(world, lx, ty);
          const nearSurface = !sheltered && ty <= (world.surface[lx] || SURFACE_Y) + 1;
          if (nearSurface && lvl >= 8) {
            const skyMul = 0.2 + 0.8 * sky.day;
            dayMul = Math.max(dayMul, skyMul * lightToBrightness(lvl, { ambient: 0.15 }));
          }
        } catch (_) {}
        dayMul = roomShade(lx, ty, dayMul);
        const ao = 0;
        if (meta && !meta.solid && !isBench(id)) {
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

  // Hover outline, but not round the chair he is sitting on.
  try {
    const seat = player && player.sit;
    if (ui && ui.hoverTx != null && ui.hoverTy != null && !(seat && ui.hoverTx === seat.x && ui.hoverTy === seat.y)) {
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

  try { if (ui && ui.turnGhosts && ui.turnGhosts.length) drawTurnGhosts(ctx, ui.turnGhosts, cam, ts); } catch (_) {}

  try { if (ui && ui.turnMark) drawTurnMark(ctx, ui.turnMark, cam, ts); } catch (_) {}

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
  try { drawPortalLights(ctx, world, cam, ts, sky, now, !!(ui && ui.reducedMotion)); } catch (_) {}
  safely('forest stone', () => drawStone(ctx, world, cam, ts, sky, now, !!(ui && ui.reducedMotion)));

  try { if (ents) { drawFish(ctx, ents, cam, ts); drawEntities(ctx, ents, cam, ts); } } catch (_) {}
  safely('the guardian', () => ui && ui.boss && ui.boss.draw(ctx, cam, ts));
  try { if (particles) drawParticles(ctx, particles, cam, ts); } catch (_) {}
  safely('fireworks', () => drawFireworks(ctx, cam, ts, ui && ui.fireworks));

  try {
    // Digging with Auto tool, he is seen holding the tool that is doing the work.
    const hand = ui && ui.autoHeld ? { hotbar: [ui.autoHeld], selected: 0 } : inv;
    drawFolk(ctx, ui && ui.folk, cam, ts, !!(ui && ui.frozen));
    drawPlayer(ctx, player, cam, ts, hand, !!(ui && ui.frozen));
    drawRope(ctx, player, cam, ts);
    const job = ui && ui.work;
    if (job) {
      // Over the bench, or over his head for things made by hand.
      const bench = job.x != null;
      const x = nearestViewX(cam.x, bench ? job.x : job.px - 0.5);
      const y = bench ? job.y - 0.35 : job.py - 2.3;
      drawWorkRing(ctx, (x + 0.5 - cam.x) * ts + W / 2, (y - cam.y) * ts + H / 2, job.frac);
    }
    drawFishingLine(ctx, ui && ui.fishing, player, cam, ts, performance.now());
  } catch (err) {
    // Absolute last-resort player so the world never looks empty
    try {
      const sx = (player.x - cam.x) * ts + W / 2;
      const sy = (player.y + (player.lift || 0) - cam.y) * ts + H / 2;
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

  // It stops at roofs and at the ground, so rooms and caves stay dry.
  if (ui && ui.weather > 0.05) {
    safely('rain', () => drawRain(ctx, ui.weather, cam, timeOfDay, { precip: ui.precip, world, ts }));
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
    if (!ui.hideHud) drawHUD(ctx, player, inv, world, cam, ui, sky);
  } catch (err) {
    console.warn('[blockbound] HUD', err);
  }
  safely('the health bar', () => { if (ui.boss && !ui.hideHud) ui.boss.bar(ctx, CHROME.row); });
  drawWindows(ctx, world, player, inv, ui);
}

/** Each window on its own: one that throws is closed, and the rest are drawn. */
function drawWindows(ctx, world, player, inv, ui) {
  const win = (flag, draw) => {
    let m = null;
    try {
      if (flag && !ui[flag]) return;
      m = ctx.getTransform && ctx.getTransform();
      ctx.save();
      draw();
      ctx.restore();
      const w = WINDOWS.find(w => w.flag === flag);
      if (w && ui[w.hits] && ui[w.hits].some(h => h.kind === 'close')) (ui.drawn ||= {})[flag] = true;
    } catch (err) {
      // It may have stopped with saves and clips of its own still on.
      for (let i = 0; i < 20; i++) ctx.restore();
      if (m) ctx.setTransform(m);
      windowFailed(ui, flag || openWindow(ui), err);
    }
  };
  win('chestOpen', () => drawChestPanel(ctx, inv, ui));
  win('portalOpen', () => drawPortalPanel(ctx, world, ui));
  win('folkOpen', () => drawFolkPanel(ctx, world, ui, inv));
  win('bagOpen', () => drawBagPanel(ctx, inv, ui));
  win('creativeOpen', () => drawCreativePanel(ctx, inv, ui));
  win('craftOpen', () => drawCraftPanel(ctx, inv, world, player, ui));
  win('awardsOpen', () => drawAwardsPanel(ctx, world.meta, ui, drawItemIcon));
  win('mapOpen', () => drawBigMap(ctx, world, ui, player, ui.folk));
  safely('map picture', () => { if (!ui.mapOpen) releaseBigMap(); });
  // The guardian's health takes the top of the screen while the fight lasts.
  safely('tour card', () => { if (!ui.hideHud && !ui.boss?.fighting) drawGuide(ctx, ui); });
  if (ui.bagOpen || ui.creativeOpen || ui.chestOpen || ui.craftOpen || ui.portalOpen || ui.folkOpen) {
    win(null, () => {
      drawInvDragGhost(ctx, ui);
      drawHoverTip(ctx, ui);
      drawMenuToast(ctx, ui);
    });
  }
  safely('travel swirl', () => { if (ui.travel) drawTravelSwirl(ctx, W, H, ui.travel.t / ui.travel.dur); });
}

/** The stone, and at night the light that stands over it. */
function drawStone(ctx, world, cam, ts, sky, now, still) {
  const spot = stoneSpot(world);
  if (!spot) return;
  const x = (nearestViewX(cam.x, spot.x) - cam.x) * ts + W / 2;
  const y = (spot.y - cam.y) * ts + H / 2;
  if (x > W + ts || x < -ts * 4) return;
  const meta = world.meta;
  // Fades in through dusk and out through dawn.
  drawStoneBeam(ctx, x + ts * 1.5, Math.min(H, y + ts * 0.2), ts, Math.min(1, (0.5 - sky.day) / 0.35));
  if (y > H || y < -ts * 4) return;
  const look = !forestHeart(meta) ? 'asleep' : meta.shrines?.forest?.done ? 'done' : 'portal';
  const lvl = sampleLight(world, spot.x + 1.5, spot.y + 1.5);
  const light = world.bright ? 1 : lightToBrightness(lvl, { ambient: 0.15 }) * (0.45 + 0.55 * sky.day);
  drawForestStone(ctx, x, y, ts, look, light, still ? 0 : now * 0.001);
}

/** The moving part of each portal in view. There are at most a dozen. */
function drawPortalLights(ctx, world, cam, ts, sky, now, still) {
  const all = world.meta && world.meta.portals;
  if (!all) return;
  for (const key in all) {
    const [bx, by] = key.split(',').map(Number);
    const x = (nearestViewX(cam.x, bx) - cam.x) * ts + W / 2;
    const y = (by - 2 - cam.y) * ts + H / 2;
    if (x > W + ts * 2 || x < -ts * 4 || y > H + ts || y < -ts * 4 || !isWholePortal(world, bx, by)) continue;
    const t = still ? 0 : now * 0.001;
    drawPortalSwirl(ctx, x, y, ts, t * 1.1 + bx);
    drawPortalGlow(ctx, x, y, ts, (0.16 + 0.5 * (1 - sky.day)) * (0.9 + 0.1 * Math.sin(t * 2.2 + bx)));
  }
}

/** Drawn into the lit world layer, so the per-tile block pass skips them. */
function isLayerBlock(id) {
  return isDecor(id) || !!(BLOCK_META[id] && BLOCK_META[id].shape) || id === BLOCK.WATER || isLeaves(id) || isGlass(id) || oakOf(id) === BLOCK.LADDER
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
  // A half block or slope is flush with its neighbours except across its open top.
  if (isShaped(id)) return side !== 4;
  if (isLog(id)) return side !== 1;
  return isTerrainBlock(id) || isCube(id) || id === BLOCK.WATER || id === BLOCK.LAVA || isGlass(id);
}

function hasFringe(id, above) {
  if (id !== BLOCK.GRASS && id !== BLOCK.SNOW && id !== BLOCK.MOSS) return false;
  if (isLog(above) || isLeaves(above)) return true;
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
  releaseIdlePatches(now);
  const c = staticLayer(world, cam, ts, DW, DH, get);
  // Everything in the world layer is placed from the cache origin, so what is
  // painted live lines up with what was painted earlier, to the device pixel.
  const bx = Math.round(((c.ox - cam.x) * ts + W / 2) * SX);
  const by = Math.round(((c.oy - cam.y) * ts + H / 2) * SY);
  // Half a tile of slack covers hanging grass, leaf clumps and their sway.
  const onScreen = (t) => t.x + bx < DW + t.w / 2 && t.x + bx + 1.5 * t.w > 0
    && t.y + by < DH + t.h / 2 && t.y + by + 1.5 * t.h > 0;
  const water = c.water.filter(onScreen);
  const leaves = c.leaves.filter(onScreen);

  if (water.length) {
    tctx.clearRect(0, 0, DW, DH);
    tctx.setTransform(1, 0, 0, 1, bx, by);
    // Water and the rock behind it lie under the ground and its grass.
    drawCaveWalls(tctx, world, water, c.sheltered, get, c.tilePx);
    drawWaterTiles(tctx, water, get, now);
    tctx.drawImage(c.cvs, 0, c.cropY);
  } else {
    tctx.globalCompositeOperation = 'copy';
    tctx.drawImage(c.cvs, bx, by + c.cropY);
    tctx.globalCompositeOperation = 'source-over';
    tctx.setTransform(1, 0, 0, 1, bx, by);
  }
  if (leaves.length) drawLeaves(tctx, leaves, get, now, 1, c);
  drawDecor(tctx, world, c.decor.filter(onScreen), get);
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

/** Water coming and going changes nothing but the cells beside it. */
const isFlow = (was, is) => (was === BLOCK.AIR || was === BLOCK.WATER) && (is === BLOCK.AIR || is === BLOCK.WATER);

/**
 * The still part of the world layer, repainted only when it has to be, and
 * then only where it has to be: flowing water and walking move a few tiles.
 */
function staticLayer(world, cam, ts, DW, DH, get) {
  if (!_static) {
    const cvs = document.createElement('canvas');
    _static = {
      cvs, cctx: cvs.getContext('2d'), world: null, shelter: new Map(),
      tiles: makeRegionWatch(isFlow), walls: makeRegionWatch(), lit: makeRegionWatch(),
      tileRev: 0, lightRev: 0, cropY: 0,
    };
    _static.get = (x, y) => getTile(_static.world, wrapX(x), y);
    _static.sheltered = (wx, ty) => {
      const key = ty * 65536 + wx;
      let v = _static.shelter.get(key);
      if (v === undefined) {
        v = isShelteredAir(_static.world, wx, ty) && !inSeaWater(_static.world, _static.get, wx, ty);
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
  // The widest the view can span: a cache that changed size would be repainted whole.
  const spanX = Math.floor(W / ts) + 5;
  const spanY = Math.floor(H / ts) + 5;
  let margin = zooming ? 0 : CACHE_MARGIN;
  while (margin > 1 && (spanX + 2 * margin) * ts * SX * (spanY + 2 * margin) * ts * SY > CACHE_BUDGET) margin--;
  const cols = spanX + 2 * margin;
  const rows = spanY + 2 * margin;

  let full = zooming || c.world !== world || c.sx !== SX || c.sy !== SY || c.dw !== DW || c.dh !== DH
    || c.worldW !== WORLD_W;
  const moved = !full && (firstX < c.ox || lastX >= c.ox + c.cols || firstY < c.oy || lastY >= c.oy + c.rows);

  // Shelter looks up to the sky and 12 tiles sideways, light a little further.
  // Only tiles matter from far above (a roof up there still shelters): walls and
  // light count near the cache alone, which saves much of the look in a tall world.
  const watch = () => {
    const x0 = c.ox - 16;
    const w = c.cols + 32;
    const end = c.oy + c.rows + 12;
    const near = Math.max(0, c.oy - 16);
    return {
      x0,
      tiles: c.tiles(world.tiles, WORLD_W, x0, 0, w, end),
      walls: !!world.walls && c.walls(world.walls, WORLD_W, x0, near, w, end - near),
      lit: c.lit(world.light, WORLD_W, x0, near, w, end - near),
    };
  };
  const place = () => {
    c.ox = firstX - margin;
    c.oy = firstY - margin;
    c.cols = cols;
    c.rows = rows;
  };
  // A plant put in a pot changes the picture without changing a tile.
  full = full || c.decorRev !== world.decorRev;
  if (full) {
    c.decorRev = world.decorRev;
    if (c.world !== world) c.shelter.clear();
    c.world = world;
    c.worldW = WORLD_W;
    c.ts = ts;
    c.sx = SX;
    c.sy = SY;
    c.dw = DW;
    c.dh = DH;
    place();
  }

  // Looked at where the cache still is, so a move cannot hide an edit.
  const seen = watch();
  let flow = null;
  if (seen.tiles && c.tiles.soft && !seen.walls) {
    const [i0, j0, i1, j1] = c.tiles.box;
    flow = [seen.x0 + i0 - 2, j0 - 2, seen.x0 + i1 + 3, j1 + 3];
    // Water that comes or goes under a deck changes what counts as shelter.
    for (const key of c.shelter.keys()) if (Math.floor(key / 65536) >= flow[1] && Math.floor(key / 65536) < flow[3]) c.shelter.delete(key);
  } else if (seen.tiles || seen.walls) {
    c.tileRev++;
    c.shelter.clear();
    full = true;
  }
  if (seen.lit) c.lightRev++;

  let shift = null;
  if (moved) {
    const from = { ox: c.ox, oy: c.oy };
    full = full || c.cols !== cols || c.rows !== rows
      || Math.abs(firstX - margin - c.ox) >= cols / 2 || Math.abs(firstY - margin - c.oy) >= rows / 2;
    place();
    watch(); // remember the new place
    c.shelter.clear();
    if (!full) shift = from;
  }

  if (full) paintStaticLayer(c, world, get, null, null);
  else if (shift || flow) paintStaticLayer(c, world, get, shift, flow);
  else warmPieces(c, get);
  return c;
}

/** Spare rings of tiles round the cache whose edge pictures are made early. */
const WARM = 4;

/**
 * Make the ground pictures he is walking toward, one in a quiet frame, so a
 * newly uncovered strip does not make them all at once and stutter.
 */
function warmPieces(c, get) {
  if (c.warmX !== c.ox || c.warmY !== c.oy) {
    c.warm = warmCells(c.ox, c.oy, c.cols, c.rows, WARM, c.ox - (c.warmX ?? c.ox), c.oy - (c.warmY ?? c.oy));
    c.warmX = c.ox;
    c.warmY = c.oy;
  }
  const made = edgeTilesMade();
  for (let n = 0; n < 48 && c.warm.length && made === edgeTilesMade(); n++) {
    const [tx, ty] = c.warm.pop();
    const id = get(tx, ty);
    if (isTerrainBlock(id) && !isLog(id) && getPatch(id)) edgePiece(get, id, tx, ty, patchCell(wrapX(tx), ty));
  }
}

/** The rounded or blended picture of this ground tile, or null for a plain one. */
function edgePiece(get, id, tx, ty, cell) {
  const mask = neighbourMask(get, tx, ty, coversTerrain);
  const rank = blendRank(id);
  let blends = NONE;
  if (rank) {
    for (let s = 0; s < 4; s++) {
      const other = get(tx + SIDE_STEPS[s][0], ty + SIDE_STEPS[s][1]);
      if (other === id || !isTerrainBlock(other) || blendRank(other) <= rank) continue;
      if (blends === NONE) blends = [0, 0, 0, 0];
      blends[s] = other === BLOCK.GRASS || other === BLOCK.MOSS ? BLOCK.DIRT : other;
    }
  }
  return mask || blends !== NONE ? getEdgeTile(id, cell.u, cell.v, mask, blends) : null;
}

/**
 * Paint the whole cache, or, given where it was before (`from`) or a tile
 * rectangle of water (`flow`), only what those uncover.
 */
export function paintStaticLayer(c, world, get, from, flow) {
  const { ox, oy, cols, rows, sheltered } = c;
  const tilePx = c.ts * SX;
  // Tile edges are snapped to whole device pixels: no seams, no shimmer. They
  // count from where the cache was last painted whole, so what a move keeps and
  // what it paints afresh round alike.
  if (!from && !flow) {
    c.anchorX = ox;
    c.anchorY = oy;
  }
  const gx = (tx) => Math.round((tx - c.anchorX) * tilePx);
  const gy = (ty) => Math.round((ty - c.anchorY) * c.ts * SY);
  const x00 = gx(ox);
  const y00 = gy(oy);
  const X = (tx) => gx(tx) - x00;
  const Y = (ty) => gy(ty) - y00;
  const tctx = c.cctx;

  const vis = [];
  let top = oy + rows;
  // Below the world getTile answers bedrock, so the floor runs on out of sight.
  for (let ty = oy; ty < oy + rows; ty++) {
    if (ty < 0) continue;
    const y = Y(ty);
    const h = Y(ty + 1) - y;
    for (let tx = ox; tx < ox + cols; tx++) {
      const x = X(tx);
      const wx = wrapX(tx);
      const id = getTile(world, wx, ty);
      vis.push({ tx, ty, wx, id, x, y, w: X(tx + 1) - x, h });
      if (ty < top && (id !== BLOCK.AIR || getWall(world, wx, ty) || sheltered(wx, ty))) top = ty;
    }
  }

  // Rows of bare sky at the top take no canvas: memory is short on an iPad.
  const cropY = cropFor(Math.max(0, Y(Math.floor((top - 1) / 4) * 4)), c.cvs.width ? c.cropY : null,
    Math.round(c.ts * SY));
  const cw = Math.ceil(cols * tilePx) + 1;
  const ch = Math.max(1, Math.ceil(rows * c.ts * SY) + 1 - cropY);
  let regions = null;
  if ((from || flow) && c.cvs.width === cw && c.cvs.height === ch) {
    regions = from ? scrollRegions(from, c, cols, rows) : [];
    if (flow) regions.push(flow);
    if (from) {
      tctx.setTransform(1, 0, 0, 1, 0, 0);
      tctx.globalCompositeOperation = 'copy';
      tctx.drawImage(c.cvs, gx(from.ox) - x00, gy(from.oy) - y00 + c.cropY - cropY);
      tctx.globalCompositeOperation = 'source-over';
    }
  } else if (c.cvs.width !== cw || c.cvs.height !== ch) {
    c.cvs.width = cw;
    c.cvs.height = ch;
  } else {
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.clearRect(0, 0, cw, ch);
  }
  c.cropY = cropY;
  tctx.setTransform(1, 0, 0, 1, 0, -cropY);
  tctx.imageSmoothingEnabled = true;
  tctx.imageSmoothingQuality = 'low';
  c.tilePx = tilePx;

  const changed = markWater(vis, get, ox, oy, cols, rows, c.flooded);
  c.flooded = changed.flooded;
  // A block the water has reached, or left, has its still picture painted again.
  if (regions) regions.push(...changed.cells);
  c.water = vis.filter(t => t.water);
  c.leaves = vis.filter(t => isLeaves(t.id));
  // What the swaying leaves can reach is drawn live, over them; the rest is baked in.
  c.decor = vis.filter(t => isGlass(t.id) || oakOf(t.id) === BLOCK.LADDER || isDecor(t.id) || !!(BLOCK_META[t.id] && BLOCK_META[t.id].shape));
  for (const t of c.decor) t.baked = !leavesNear(get, t.tx, t.ty);
  c.decor = c.decor.filter(t => !t.baked);
  c.molten = vis.filter(t => t.id === BLOCK.LAVA || t.id === BLOCK.MAGMA);
  c.steps = leafSteps(c.leaves, get);
  c.seams = leafSeams(c.leaves, get);
  plantTreeArt(c, world, get, (tx) => X(tx), (ty) => Y(ty), ox, oy, cols, rows);

  if (!regions) {
    paintCells(c, world, get, vis, c.leaves);
    return;
  }
  for (const [x0, y0, x1, y1] of regions) {
    const ax = Math.max(x0, ox);
    const ay = Math.max(y0, oy);
    const bx = Math.min(x1, ox + cols);
    const by = Math.min(y1, oy + rows);
    if (ax >= bx || ay >= by) continue;
    // Neighbours are drawn too, for what hangs over the edge of the hole.
    const near = (t) => t.tx >= ax - 1 && t.tx <= bx && t.ty >= ay - 1 && t.ty <= by;
    tctx.save();
    tctx.beginPath();
    tctx.rect(X(ax), Y(ay), X(bx) - X(ax), Y(by) - Y(ay));
    tctx.clip();
    tctx.clearRect(X(ax), Y(ay), X(bx) - X(ax), Y(by) - Y(ay));
    paintCells(c, world, get, vis.filter(near), c.leaves.filter(near));
    tctx.restore();
  }
}

/**
 * Find the trees in view, their wood and the leaves that hang before it. `X`
 * and `Y` give the pixel edge of a whole tile.
 */
function plantTreeArt(c, world, get, X, Y, x0, y0, cols, rows) {
  c.wood = findTrees(world, get, x0, y0, cols, rows);
  c.px = (x) => { const tx = Math.floor(x); return X(tx) + (x - tx) * (X(tx + 1) - X(tx)); };
  c.py = (y) => { const ty = Math.floor(y); return Y(ty) + (y - ty) * (Y(ty + 1) - Y(ty)); };
  c.puffs = hangingLeaves(get, c.wood.trees);
}

/** The still picture of these cells: rock behind, ground, grass, far leaves. */
function paintCells(c, world, get, vis, leaves) {
  const { sheltered, tilePx } = c;
  const tctx = c.cctx;
  // Rock behind water, and behind what stands in it, is painted under the water.
  drawCaveWalls(tctx, world, vis.filter(t => !isWetId(t.id) && !(t.water && t.water.flooded)), sheltered, get, tilePx);

  // —— Terrain ——
  for (const t of vis) {
    const { id, tx, ty, wx, x, y, w, h } = t;
    if (!isTerrainBlock(id)) continue;
    const cell = patchCell(wx, ty);
    if (isLog(id)) {
      drawTrunk(tctx, t, cell, get, barkOf(world, wx, ty), c.wood.broken.has(ty * 65536 + wx));
      continue;
    }
    const patch = getPatch(id);
    if (!patch) {
      fillTileColor(tctx, x, y, w, id);
      continue;
    }
    const piece = edgePiece(get, id, tx, ty, cell);
    if (piece) {
      tctx.drawImage(piece, x, y, w, h);
      continue;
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

  drawTufts(tctx, world, vis);

  // The leaves at the back never move; the clumps in front are drawn live.
  // Trunk cells inside a crown get leaves behind them, so no sky shows round it.
  const inside = vis.filter(t => c.wood.crown.has(t.ty * 65536 + t.wx))
    .map(t => ({ ...t, id: c.wood.crown.get(t.ty * 65536 + t.wx), sides: undefined }));
  drawLeaves(tctx, inside.concat(leaves), get, 0, 0, c);
  drawKnots(tctx, c.seams, 0);
  // Every tree that could reach these cells, clipped by the caller to them.
  let lo = Infinity;
  let hi = -Infinity;
  for (const t of vis) { lo = Math.min(lo, t.tx); hi = Math.max(hi, t.tx); }
  drawTreeWood(tctx, get, c.wood.trees.filter(t => t.tx >= lo - REACH_X && t.tx <= hi + REACH_X), c.px, c.py,
    (tree, ty) => {
      const x = c.px(tree.tx);
      const y = c.py(ty);
      const cell = { tx: tree.tx, ty, x, y, w: c.px(tree.tx + 1) - x, h: c.py(ty + 1) - y };
      drawTrunk(tctx, cell, patchCell(tree.wx, ty), get, tree.bark, c.wood.broken.has(ty * 65536 + tree.wx));
    });
  // Shapes stroke with whatever line ends the live layer has, so these match.
  if (_terrainCtx) tctx.lineCap = _terrainCtx.lineCap;
  drawDecor(tctx, world, vis.filter(t => t.baked), get);
}

/**
 * A still picture of a box of tiles, drawn by the game's own painters in full
 * daylight onto a canvas of box.w by box.h tiles (the build menu's cards).
 */
export function paintStill(ctx, world, box, tilePx) {
  const get = (x, y) => getTile(world, wrapX(x), y);
  const at = (n) => Math.round(n * tilePx);
  const vis = [];
  for (let j = 0; j < box.h; j++) {
    for (let i = 0; i < box.w; i++) {
      const tx = box.x0 + i;
      const ty = box.y0 + j;
      vis.push({ tx, ty, wx: wrapX(tx), id: get(tx, ty), x: at(i), y: at(j), w: at(i + 1) - at(i), h: at(j + 1) - at(j) });
    }
  }
  const sheltered = (wx, ty) => isShelteredAir(world, wx, ty) && !inSeaWater(world, get, wx, ty);
  const leaves = vis.filter(t => isLeaves(t.id));
  const c = { cctx: ctx, sheltered, tilePx, steps: leafSteps(leaves, get), seams: leafSeams(leaves, get) };
  plantTreeArt(c, world, get, (tx) => at(tx - box.x0), (ty) => at(ty - box.y0), box.x0, box.y0, box.w, box.h);
  markWater(vis, get, box.x0, box.y0, box.w, box.h);
  const water = vis.filter(t => t.water);
  if (water.length) {
    drawCaveWalls(ctx, world, water, sheltered, get, tilePx);
    drawWaterTiles(ctx, water, get, 0);
  }
  paintCells(c, world, get, vis, leaves);
  drawLeaves(ctx, leaves, get, 0, 1, c);
  drawDecor(ctx, world, vis.filter(t => isGlass(t.id) || oakOf(t.id) === BLOCK.LADDER || isDecor(t.id)
    || !!(BLOCK_META[t.id] && BLOCK_META[t.id].shape)), get);
  for (const t of vis) {
    if (t.id === BLOCK.AIR || isTerrainBlock(t.id) || isLayerBlock(t.id)) continue;
    drawBlock(ctx, t.x, t.y, t.w, t.id, 1, t.wx, t.ty, 0, world);
  }
}

/** Might a clump of leaves hang over this cell's picture? */
function leavesNear(get, tx, ty) {
  for (let y = ty - 2; y <= ty + 2; y++) {
    for (let x = tx - 1; x <= tx + 1; x++) if (isLeaves(get(x, y))) return true;
  }
  return false;
}

/**
 * Painted rock behind dug-out cells. Shelter rules decide where; the light
 * field decides how bright. A wall the player built wins over the guess and
 * shows out of doors too.
 */
function drawCaveWalls(tctx, world, vis, sheltered, get, tilePx) {
  const open = (tx, ty) => isCaveOpenTile(get(tx, ty)) && sheltered(wrapX(tx), ty);
  const walled = [];
  const fences = [];
  for (const t of vis) {
    const { id, tx, ty, wx } = t;
    let need;
    t.wall = getWall(world, wx, ty);
    // A background fence is drawn last, over whatever is there without it.
    if (isFenceWall(t.wall)) {
      if (!isTerrainBlock(id) || isLog(id) || neighbourMask(get, tx, ty, coversTerrain) !== 0) fences.push(t);
      t.fence = t.wall;
      t.wall = 0;
    }
    if (t.wall) {
      // A full block hides its wall; rounded corners and trunks let it through.
      need = !isTerrainBlock(id) || isLog(id) || neighbourMask(get, tx, ty, coversTerrain) !== 0;
    } else if (isTerrainBlock(id)) {
      // Rounded corners and narrow trunks show what is behind them.
      need = (isLog(id) && sheltered(wx, ty))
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
    // Under ground there is rock, not sky, on the far side of a glass wall.
    const glass = t.wall === WALL.GLASS;
    if (t.wall && !(glass && ty > world.surface[wx])) {
      tctx.drawImage(getBuiltWall(t.wall), x, y, w, h);
      continue;
    }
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
    if (glass) tctx.drawImage(getBuiltWall(WALL.GLASS), x, y, w, h);
  }

  const line = Math.max(1, Math.round(tilePx * 0.07));
  for (const t of walled) {
    const { id, tx, ty, x, y, w, h } = t;
    if (isTerrainBlock(id)) continue;
    let shade = 0;
    let fade = 0;
    for (let s = 0; s < 4; s++) {
      const nx = tx + SIDE_STEPS[s][0];
      const ny = ty + SIDE_STEPS[s][1];
      const other = get(nx, ny);
      if (isCube(id)) continue;
      if (isTerrainBlock(other) || isCube(other) || (t.wall && isGlass(other))) shade |= 1 << s;
      // Where the wall gives way to daylight, soften the cut. A built wall
      // ends in a clean outline instead.
      else if (t.wall) {
        if (!roomWall(getWall(world, nx, ny))) {
          tctx.fillStyle = 'rgba(16,10,8,0.8)';
          tctx.fillRect(s === 1 ? x + w - line : x, s === 2 ? y + h - line : y,
            s % 2 ? line : w, s % 2 ? h : line);
        }
      } else if (isCaveOpenTile(other) && !sheltered(wrapX(nx), ny) && !roomWall(getWall(world, nx, ny))) fade |= 1 << s;
    }
    if (shade) tctx.drawImage(getShadowPiece(shade), x, y, w, h);
    if (fade) {
      tctx.globalCompositeOperation = 'destination-out';
      tctx.drawImage(getFeatherPiece(fade), x, y, w, h);
      tctx.globalCompositeOperation = 'source-over';
    }
  }

  for (const t of fences) drawBackFence(tctx, world, t, get);
}

const BACK_FENCE_LIGHT = 0.8;

/** The normal fence's picture, a shade dimmer so it reads as standing behind. */
function drawBackFence(ctx, world, { tx, ty, wx, x, y, w, fence }, get) {
  const id = WALL_TYPES[fence].from;
  const piece = (px, py, joins) => drawFurniturePiece(ctx, px, py, w, id, { light: BACK_FENCE_LIGHT, joins });
  piece(x, y, backFenceMask(world, wx, ty));
  drawFenceFoot(ctx, x, y, w, id, footDrop(world, wx, ty), BACK_FENCE_LIGHT);
  // A front fence's post stands in the middle of its tile, so the rails reach on to it.
  for (const side of [-1, 1]) {
    if (!isFence(get(tx + side, ty)) || isFenceWall(getWall(world, wrapX(tx + side), ty))) continue;
    ctx.save();
    ctx.beginPath();
    ctx.rect(side < 0 ? x - w / 2 : x + w, y, w / 2, w);
    ctx.clip();
    piece(x + side * w, y, side < 0 ? 2 : 1);
    ctx.restore();
  }
}

/** A fence's post carried down to the half block or slope below, and never over it. */
function drawFenceFoot(ctx, sx, sy, ts, id, drop, light) {
  if (!drop) return;
  const under = sy + ts;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(sx, under);
  ctx.lineTo(sx + ts, under);
  ctx.lineTo(sx + ts, under + drop[1] * ts);
  ctx.lineTo(sx, under + drop[0] * ts);
  ctx.closePath();
  ctx.clip();
  drawFurniturePiece(ctx, sx, under, ts, id, { light, joins: 12 });
  ctx.restore();
}

/** A block that fills its cell, so no water is ever seen behind it. */
const fillsCell = (id) => isTerrainBlock(id) && !isLog(id) && !isShaped(id);

/**
 * Give each cell of a box its water (`t.water`). Returns the blocks standing in
 * water, and the cells that have joined or left them since `had`.
 */
function markWater(vis, get, x0, y0, cols, rows, had) {
  const wet = vis.some(t => isWetId(t.id)) ? waterCells(get, x0, y0, x0 + cols, y0 + rows, fillsCell, WATER_DEPTHS) : null;
  const flooded = new Set();
  const cells = [];
  for (const t of vis) {
    const key = t.tx + ',' + t.ty;
    t.water = (wet && wet.get(key)) || null;
    const now = !!t.water && t.water.flooded;
    if (now) flooded.add(key);
    if (had && now !== had.has(key)) cells.push([t.tx, t.ty, t.tx + 1, t.ty + 1]);
  }
  return { flooded, cells };
}

function drawWaterTiles(tctx, vis, get, now) {
  let strip = null;
  for (const t of vis) {
    if (!t.water) continue;
    const { tx, ty, x, y, w, h } = t;
    const { depth, surface } = t.water;
    strip = strip || getWaterStrip();
    if (!surface) {
      // Past the strip the water is one even blue: its last slice over again
      // would draw a stripe on every row.
      if (depth < WATER_DEPTHS) tctx.drawImage(strip, 0, depth * 32 + 0.5, 4, 31, x, y, w, h);
      else {
        tctx.fillStyle = DEEP_WATER;
        tctx.fillRect(x, y, w, h);
      }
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
function drawTrunk(tctx, t, cell, get, bark, broken) {
  const { tx, ty, x, y, w, h } = t;
  const patch = getPatch(bark);
  if (!patch) {
    fillTileColor(tctx, x, y, w, bark);
    return;
  }
  const left = isLog(get(tx - 1, ty));
  const right = isLog(get(tx + 1, ty));
  const u0 = cell.u * 128;
  const v0 = cell.v * 128;
  if (left || right) {
    // Stacked logs side by side fill the whole tile, or a wall would have gaps.
    tctx.drawImage(patch, u0 + 9, v0, 110, 128, x, y, w, h);
    return;
  }
  const below = get(tx, ty + 1);
  if (!isLog(below) && isTerrainBlock(below)) {
    tctx.fillStyle = bark === BLOCK.WOOD ? '#653d22' : BLOCK_META[bark].color;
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
  if (!broken) {
    tctx.drawImage(patch, u0, v0, 128, 128, x, y, w, h);
    return;
  }
  // Snapped off: a ragged end with pale splintered wood showing.
  const wood = ART[woodUnder(bark)].tones;
  const seed = treeHash(t.tx, ty);
  // Long splinters one side, a torn step the other; which side goes by the place.
  const turn = seed & 1;
  const jag = [[0.07, 0.3], [0.17, 0.04], [0.25, 0.22], [0.33, 0.14], [0.47, 0.36], [0.6, 0.31], [0.68, 0.46], [0.8, 0.4], [0.93, 0.52]]
    .map(([fx, fy], i) => [turn ? 1 - fx : fx, fy + ((seed >>> (i + 1)) & 3) * 0.025]);
  if (turn) jag.reverse();
  const edge = (drop) => { for (const [fx, fy] of jag) tctx.lineTo(x + fx * w, y + (fy + drop) * h); };
  tctx.save();
  tctx.beginPath();
  tctx.moveTo(x, y + h);
  tctx.lineTo(x, y + jag[0][1] * h);
  edge(0);
  tctx.lineTo(x + w, y + jag[jag.length - 1][1] * h);
  tctx.lineTo(x + w, y + h);
  tctx.closePath();
  tctx.clip();
  tctx.drawImage(patch, u0, v0, 128, 128, x, y, w, h);
  // The torn face: pale wood, darker down in the break.
  tctx.beginPath();
  tctx.moveTo(x + jag[0][0] * w, y + jag[0][1] * h);
  edge(0);
  for (const [fx, fy] of jag.slice().reverse()) tctx.lineTo(x + fx * w, y + (fy + 0.09 + (fx > 0.3 && fx < 0.7 ? 0.05 : 0)) * h);
  tctx.closePath();
  tctx.fillStyle = wood.light;
  tctx.fill();
  tctx.strokeStyle = wood.deep;
  tctx.lineWidth = Math.max(1, h * 0.03);
  tctx.stroke();
  tctx.restore();
}

const woodUnder = (log) => Object.keys(LOG_OF).find(wood => LOG_OF[wood] === log) || 'oak';

/** Where two clumps of leaves meet at a corner, a knot hides the notch. */
function leafSteps(leaves, get) {
  const leaf = (tx, ty) => isLeaves(get(tx, ty));
  const steps = [];
  for (const { tx, ty, x, y, w, h } of leaves) {
    for (const d of [-1, 1]) {
      for (const e of [-1, 1]) {
        if (leaf(tx + d, ty + e) && leaf(tx + d, ty) && get(tx, ty + e) === BLOCK.AIR) {
          steps.push([x + (d > 0 ? w : 0) - d * w * 0.1, y + (e > 0 ? h : 0) + e * h * 0.1, w, get(tx, ty)]);
        }
      }
    }
  }
  return steps;
}

/** Where two kinds of leaves meet, knots of each reach into the other, so the line between is not straight. */
function leafSeams(leaves, get) {
  const seams = [];
  for (const { tx, ty, wx, x, y, w, h, id } of leaves) {
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const other = get(tx + dx, ty + dy);
      if (other === id || !isLeaves(other)) continue;
      const roll = treeHash(wx, ty, dx);
      for (let i = 0; i < 3; i++) {
        const mine = ((roll >>> i) & 1) === 1;
        const along = (i + 0.5) / 3 + (((roll >>> (4 + i * 2)) & 3) - 1.5) * 0.05;
        const into = 1 + (mine ? 0.04 : -0.04);
        const size = w * (0.72 + ((roll >>> (12 + i * 2)) & 3) * 0.1);
        seams.push([x + (dx ? into : along) * w, y + (dx ? along : into) * h, size, mine ? id : other]);
      }
    }
  }
  return seams;
}

function drawKnots(tctx, knots, layer) {
  for (const [x, y, w, id] of knots) tctx.drawImage(mipFor(getLeafKnot(layer, id), w).img, x - w / 2, y - w / 2, w, w);
}

/** Which sides a clump has to show once it is turned left for right. */
const mirrored = (mask) => (mask & (N | S)) | (mask & E ? WEST : 0) | (mask & WEST ? E : 0);

/**
 * One layer of leaves. Only the lit clumps sway; the silhouette behind stays
 * put. Each is picked, shifted and sized by its place, so no stamp repeats.
 * Only the still layer is mirrored: flipping live pictures cost every frame.
 */
function drawLeaves(tctx, leaves, get, now, layer, c) {
  drawKnots(tctx, c.steps, layer);
  // A trunk inside the crown counts as leaves, so the clumps beside it close on it.
  const leaf = (tx, ty) => (c.wood.crown.has(ty * 65536 + wrapX(tx)) ? BLOCK.LEAVES : get(tx, ty));
  for (const t of leaves) {
    const { tx, ty, wx, x, y, w, h } = t;
    if (t.sides === undefined) t.sides = neighbourMask(leaf, tx, ty, isLeaves);
    const roll = treeHash(wx, ty);
    const flip = layer ? 0 : roll & 1;
    const sides = flip ? mirrored(t.sides) : t.sides;
    const piece = getLeafPiece(layer, sides, (roll >>> 1) % (sides ? 4 : 6), t.id);
    const m = mipFor(piece, w);
    let cx = x + w / 2;
    let cy = y + h / 2;
    let size = 1 + LEAF_PAD * 2;
    if (layer) {
      cx += Math.sin(now * 0.0013 + wx * 0.55 + ty * 0.35) * w * 0.028 + (((roll >>> 4) & 7) / 7 - 0.5) * w * 0.19;
      cy += (((roll >>> 7) & 7) / 7 - 0.5) * h * 0.17;
      size *= 0.95 + ((roll >>> 10) & 7) * 0.014;
      const part = c.wood.open.get(ty * 65536 + wx);
      if (part) {
        size *= part;
        cy -= h * (1 - part) * 0.45;
      }
    }
    if (flip) drawMirrored(tctx, m.img, cx, cy, w * size, h * size);
    else tctx.drawImage(m.img, cx - (w * size) / 2, cy - (h * size) / 2, w * size, h * size);
  }
  if (!layer) return;
  for (const [fx, fy, big, id, roll] of c.puffs) {
    const px = c.px(fx);
    const py = c.py(fy);
    const w = c.px(Math.floor(fx) + 1) - c.px(Math.floor(fx));
    const sway = Math.sin(now * 0.0013 + (fx - Math.floor(fx) + wrapX(Math.floor(fx))) * 0.55 + fy * 0.35) * w * 0.028;
    const size = w * big * (1 + LEAF_PAD * 2);
    tctx.drawImage(mipFor(getLeafPiece(1, 0, roll % 6, id), w).img, px + sway - size / 2, py - size / 2, size, size);
  }
}

function drawMirrored(tctx, img, cx, cy, w, h) {
  tctx.scale(-1, 1);
  tctx.drawImage(img, -cx - w / 2, cy - h / 2, w, h);
  tctx.scale(-1, 1);
}

/** Glass, ladders and decorations: lit with the ground they stand on. */
function drawDecor(tctx, world, decor, get) {
  for (const t of decor) {
    const { id, tx, ty, x, y, w, h } = t;
    if (id === BLOCK.GLASS) {
      tctx.drawImage(getGlassPiece(neighbourMask(get, tx, ty, (n) => n === BLOCK.GLASS)), x, y, w, h);
      drawGlint(tctx, x, y, w, h, tx * 2 + ty);
    } else if (isGlass(id)) {
      drawFurniturePiece(tctx, x, y, Math.max(w, h), id, {});
    } else if (BLOCK_META[id].shape) {
      const held = (dx) => { const m = BLOCK_META[get(tx + dx, ty)]; return !!(m && m.solid); };
      drawShape(tctx, id, x, y, w, h, t.wx, ty, held);
    } else if (oakOf(id) === BLOCK.LADDER) {
      const face = getTileTex(id);
      if (isDrawable(face)) tctx.drawImage(face, x, y, w, h);
    } else {
      // A candle on a shelf stands down on the plank, in the cell below's picture.
      const drop = id === BLOCK.CANDLE && oakOf(get(tx, ty + 1)) === BLOCK.SHELF ? h * 0.62 : 0;
      drawFurniturePiece(tctx, x, y + drop, Math.max(w, h), id,
        { variant: decorVariant(world, id, t.wx, ty), flip: flipped(world, t.wx, ty) });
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
let _kids = false;

const AMBIENT_INSIDE = { ambient: 0.06 };
const AMBIENT_OUTSIDE = { ambient: 0.05 };

/** Kinds of light sample. */
const L_SKY = 0;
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
      room: new Uint8Array(bw * bh), field: makeLampField(bw, bh),
      img: _tLightFieldCtx.createImageData(bw, bh),
    };
  }
  const L = _lit;
  L.gx0 = gx0;
  L.gy0 = gy0;
  const { flat, spread, prev, soft, kind, lvl, sun, room } = L;
  room.fill(0);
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
    // Each tile holds several samples, so ask about it once.
    let asked = -1;
    let inside = false;
    let cave = false;
    let roomHere = 0;
    let sea = false;
    for (let j = 0; j < bh; j++) {
      const t = j * bw + i;
      const fy = oty + (j + 0.5) / RES;
      const tileY = Math.floor(fy);
      if (tileY < 0) { kind[t] = L_SKY; continue; }
      if (tileY !== asked) {
        asked = tileY;
        // The rock below the world is solid ground: light dies away into it.
        inside = tileY < WORLD_H && sheltered(wx, tileY);
        sea = !inside && tileY < WORLD_H && inSeaWater(world, (x, y) => getTile(world, wrapX(x), y), wx, tileY);
        const at = getTile(world, wx, tileY);
        cave = inside && !isTerrainBlock(at) && !isCube(at);
        // A house, not a cave: at night only its own lamps light it.
        roomHere = inside && (tileY < world.surface[wx] || roomWall(getWall(world, wx, tileY))) ? 1 : 0;
      }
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
      // In the sunken ship it is dim, never black.
      if (sea && v < SEA_SHADE) v = SEA_SHADE;
      kind[t] = cave ? L_CAVE : inside ? L_INSIDE : L_OUTSIDE;
      lvl[t] = v;
      // Daylight reaches a few tiles into the ground and then lets go.
      sun[t] = smooth01(1 - (fy - surf - 2) / 7);
      room[t] = roomHere;
    }
  }

  const lamps = [];
  for (let y = Math.max(0, oty - LAMP_REACH); y < Math.min(WORLD_H, oty + th + LAMP_REACH); y++) {
    for (let x = otx - LAMP_REACH; x < otx + tw + LAMP_REACH; x++) {
      const id = getTile(world, wrapX(x), y);
      if (LAMPS[id]) lamps.push({ x: x + 0.5, y: y + 0.45, id });
    }
  }
  fillLampField(L.field, lamps, otx, oty, RES, (tx, ty) => {
    const i = Math.max(0, Math.min(gw - 1, tx - gx0));
    const j = Math.max(0, Math.min(gh - 1, ty - gy0));
    return Math.min(1, Math.max(0, flat[j * gw + i] - 1) / 4);
  });
  L.otx = otx;
  L.oty = oty;
}

/** A block drawn on its own takes the same night dimming as the room round it. */
function roomShade(wx, ty, mul) {
  const L = _lit;
  if (!L || !L.night || mul >= 1) return mul;
  const i = Math.floor((wrapDeltaX(L.otx, wx + 0.5)) * RES);
  const j = Math.floor((ty + 0.5 - L.oty) * RES);
  if (i < 0 || j < 0 || i >= L.bw || j >= L.bh) return mul;
  const t = j * L.bw + i;
  if (!L.room[t]) return mul;
  return mul + (nightShade(L.field.strength[t], _kids) - mul) * L.night;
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
  if (world.bright) return;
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
  const moved = [day, glow && Math.round(player.x * 32), glow && Math.round(player.y * 32), glow && hasLamp(player), _kids].join();
  // Flames and his own glow need no more than thirty repaints a second.
  if (rebuilt || ((emitters.length || L.lamps || L.moved !== moved) && !(now - L.at < 30))) {
    L.at = now;
    L.moved = moved;
    L.lamps = emitters.length > 0;
    L.night = night;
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

const hasLamp = (p) => !!(p.worn && p.worn[0] && p.worn[0].id === 'glow_helmet');

function paintLight(L, otx, oty, day, night, player) {
  const { bw, bh, gw, gx0, gy0, boost, flick, kind, lvl: stored, sun: sunDepth, room, field, img } = L;
  const data = img.data;
  const chest = player ? player.y - player.h * 0.45 : 0;
  // The Glow Helmet: the same soft glow, wider and brighter, like a carried torch.
  const lamp = !!player && hasLamp(player);
  const reach = lamp ? 11 : 7.5;
  const peak = lamp ? 14 : 10;
  const own = lamp ? HELMET : HERO;
  for (let i = 0; i < bw; i++) {
    const fx = otx + (i + 0.5) / RES;
    const x0 = Math.floor(fx);
    const ax = fx - x0;
    const dx = player ? wrapDeltaX(player.x, fx) : 0;
    for (let j = 0; j < bh; j++) {
      const t = j * bw + i;
      const p = t * 4;
      const what = kind[t];
      if (what === L_SKY) {
        data[p] = 0;
        data[p + 1] = 0;
        data[p + 2] = 0;
        data[p + 3] = 0; // clear sky: no shade
        continue;
      }
      const fy = oty + (j + 0.5) / RES;
      let lvl = stored[t];
      // Soft handheld glow so deep caves never go pure black around the player.
      if (player) {
        const dy = chest - fy;
        const d2 = dx * dx + dy * dy;
        if (d2 < reach * reach) {
          const near = 1 - Math.sqrt(d2) / reach;
          // The lamp falls off more gently, so the cave round him is easy to see.
          lvl = Math.max(lvl, lamp ? peak * Math.min(1, near * 1.6) : peak * near * near);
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
        v = (0.27 + 0.36 * s * (0.95 + 0.05 * s)) * (0.95 + 0.05 * fl) / 0.72;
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
      // Colored lamps, and at night indoors or with the helmet, his own light.
      let glow = field.strength[t];
      const home = night > 0 && room[t] ? night : 0;
      let mine = 0;
      if (player && (lamp || home)) {
        const dy = chest - fy;
        mine = own.power * falloff(dx * dx + dy * dy, own.reach);
      }
      if (home) {
        const all = 1 - (1 - glow) * (1 - mine);
        v += (nightShade(all, _kids) * (0.96 + 0.04 * fl) - v) * home;
        const lit = smooth01(all * 1.5);
        r += (0.82 + 0.18 * lit - r) * home;
        g += (0.88 + 0.08 * lit - g) * home;
        b += (1.12 - 0.22 * lit - b) * home;
      }
      const k = Math.max(20, Math.min(255, v * 255));
      // Stored as a dark glaze: how much to dim, plus a hint of the light's hue.
      const hi = Math.max(r, g, b);
      const lo = Math.min(r, g, b);
      const shade = 255 - Math.min(255, k * hi);
      const hint = 90 / hi;
      if (glow <= 0 && mine <= 0) {
        data[p] = (r - lo) * hint;
        data[p + 1] = (g - lo) * hint;
        data[p + 2] = (b - lo) * hint;
        data[p + 3] = shade;
        continue;
      }
      let cr = field.r[t];
      let cg = field.g[t];
      let cb = field.b[t];
      // The helmet tints cool wherever it is the brighter light.
      if (mine > 0) {
        const m = mine / (glow + mine);
        cr += (own.rgb[0] - cr) * m;
        cg += (own.rgb[1] - cg) * m;
        cb += (own.rgb[2] - cb) * m;
        glow = Math.max(glow, mine * (lamp ? 0.8 : 0.5));
      }
      const tint = glow * (room[t] ? 0.05 + 0.15 * night
        : what === L_CAVE ? 0.11
          : what === L_INSIDE ? 0.04 + 0.05 * night : 0.11 * night);
      // The lamp's color goes over the glaze, both kept in one pixel.
      const alpha = shade + (255 - shade) * tint;
      const inv = alpha > 0 ? 1 / alpha : 0;
      const under = shade * (1 - tint) * hint * inv;
      const over = 255 * tint * inv;
      data[p] = (r - lo) * under + cr * over;
      data[p + 1] = (g - lo) * under + cg * over;
      data[p + 2] = (b - lo) * under + cb * over;
      data[p + 3] = alpha;
    }
  }
  _tLightFieldCtx.putImageData(img, 0, 0);
}

/** Terrain types that should look seamless rather than toy-cubes. */
export function isTerrainBlock(id) {
  return id === BLOCK.GRASS || id === BLOCK.MOSS || id === BLOCK.DIRT || id === BLOCK.STONE || id === BLOCK.SAND
    || id === BLOCK.SNOW || id === BLOCK.CLAY || id === BLOCK.COAL || ORES.some(m => m.ore.block === id)
    || id === BLOCK.BEDROCK || oakOf(id) === BLOCK.PLANKS
    || id === BLOCK.BRICK || isLog(id) || id === BLOCK.MAGMA || id === BLOCK.SANDSTONE
    || (id >= BLOCK.POLISHED_STONE && id <= BLOCK.POLISHED_SANDSTONE);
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
      } else if (id === BLOCK.LAMP_TOP) {
        power = 1.1; reach = 11; kind = 'lantern';
      } else if (id === BLOCK.WALL_LAMP) {
        power = 1.05; reach = 11; kind = 'lantern';
      } else if (id === BLOCK.CANDLE) {
        power = 0.6; reach = 7; kind = 'torch';
      } else if (id === BLOCK.PAPER_LANTERN) {
        power = 0.9; reach = 9; kind = 'paper';
      } else if (id === BLOCK.STONE_LANTERN) {
        power = 0.6; reach = 7; kind = 'lantern';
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
  paper: { g: 95, b: 45, core: 0.16, mid: 2, out: 3.6 },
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

const flipped = (world, x, y) => !!(world && world.meta && getTurned(world.meta, x, y));

/** A held item's picture, mirrored when it will go down facing left. */
export function drawTurnedIcon(ctx, x, y, s, id) {
  ctx.save();
  ctx.translate(x * 2 + s, 0);
  ctx.scale(-1, 1);
  drawItemIcon(ctx, x, y, s, id);
  ctx.restore();
}

/** A soft frame round the placed thing Turn will work on. */
function drawTurnMark(ctx, at, cam, ts) {
  const sx = (nearestViewX(cam.x, at.x) - cam.x) * ts + W / 2;
  const sy = (at.y - cam.y) * ts + H / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(sx - 2, sy - 2, ts * (at.w || 1) + 4, ts + 4, 6);
  ctx.strokeStyle = 'rgba(40, 24, 70, 0.75)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = '#d9c2ff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

/** Faint pictures of turnable things not placed yet, facing as they will. */
function drawTurnGhosts(ctx, ghosts, cam, ts) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  for (const g of ghosts) {
    const sx = (nearestViewX(cam.x, g.x) - cam.x) * ts + W / 2;
    const sy = (g.y - cam.y) * ts + H / 2;
    if (isSlopeKind(g.id)) drawShape(ctx, slopeFacing(g.id, g.left), sx, sy, ts, ts);
    else {
      drawFurniturePiece(ctx, sx, sy, ts, g.id, { flip: g.left, variant: 0, bed: g.fx != null ? 'wide' : null });
      if (g.fx != null) drawFurniturePiece(ctx, sx + (g.left ? -ts : ts), sy, ts, footOf(g.id), { flip: g.left });
    }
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

  if (m.decor) {
    drawFurniturePiece(ctx, sx, sy, ts, id,
      { light: shade, variant: decorVariant(world, id, wx, ty), flip: flipped(world, wx, ty) });
  } else if (id === BLOCK.TORCH) {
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
  } else if (oakOf(id) === BLOCK.FENCE) {
    const joins = world ? fenceMask(world, wx, ty) : 3;
    drawFurniturePiece(ctx, sx, sy, ts, id, { light: shade, joins });
    if (world) {
      drawFenceFoot(ctx, sx, sy, ts, id, footDrop(world, wx, ty), shade);
      // A door's frame stands a little inside its tile, so the rails reach in to it.
      for (const side of [-1, 1]) {
        const next = oakOf(getTile(world, wx + side, ty));
        if (next !== BLOCK.DOOR && next !== BLOCK.DOOR_TOP) continue;
        const reach = side * ts * 0.1;
        ctx.save();
        ctx.beginPath();
        // Lapped by a pixel, or a hair of sky shows where the two meet.
        ctx.rect(side < 0 ? sx + reach : sx + ts - 1, sy, ts * 0.1 + 1, ts);
        ctx.clip();
        drawFurniturePiece(ctx, sx + reach, sy, ts, id, { light: shade, joins: joins & 3 });
        ctx.restore();
      }
    }
  } else if (oakOf(id) === BLOCK.DOOR || oakOf(id) === BLOCK.DOOR_TOP || isGate(id) || isTrapDoor(id) || isBed(id) || isBedFoot(id) || oakOf(id) === BLOCK.CHEST
      || id === BLOCK.FURNACE || oakOf(id) === BLOCK.PLATFORM || id === BLOCK.CAMPFIRE
      || oakOf(id) === BLOCK.SIGN || isBench(id) || (isGlass(id) && id !== BLOCK.GLASS) || id === BLOCK.HEART_CRYSTAL || isPortal(id)) {
    // Open state lives on the bottom half, so the top half asks about the tile
    // beneath it.
    const doorOpen = (oakOf(id) === BLOCK.DOOR || oakOf(id) === BLOCK.DOOR_TOP || isGate(id) || isTrapDoor(id)) && world && world.meta
      && isDoorOpen(world.meta, wx, oakOf(id) === BLOCK.DOOR_TOP ? ty + 1 : ty);
    // Hung on a back wall there is nothing for a sign's post to stand on.
    if (oakOf(id) === BLOCK.SIGN && world && getWall(world, wx, ty) && !isSolid(world, wx, ty + 1)) {
      ctx.beginPath();
      ctx.rect(sx, sy, ts, ts * 0.64);
      ctx.clip();
    }
    const treasure = oakOf(id) === BLOCK.CHEST && !!(world && world.meta && world.meta.treasure
      && world.meta.treasure[tileKey(wx, ty)]);
    drawFurniturePiece(ctx, sx, sy, ts, id, {
      // A crystal gives its own light, so it never fades into the dark.
      light: id === BLOCK.HEART_CRYSTAL ? Math.max(0.9, shade) : shade, doorOpen, treasure,
      doorShape: oakOf(id) === BLOCK.DOOR && world && oakOf(getTile(world, wx, ty - 1)) !== BLOCK.DOOR_TOP ? 'short' : null,
      seed: wx * 3 + (ty || 0), now: performance.now(), flip: (isBed(id) || isBedFoot(id) || isTrapDoor(id)) && flipped(world, wx, ty),
      // Without its foot beside it, a bed is a small one.
      bed: isBed(id) && world && bedPair(world, wx, ty) ? 'wide' : null,
    });
  } else if (isCrop(id)) {
    const stage = world ? cropStage(world, wx, ty) : 3;
    drawFurniturePiece(ctx, sx, sy, ts, id, { light: shade, stage });
    if (stage === 3 && !isSapling(id)) drawRipeTwinkle(ctx, sx, sy, ts, wx * 3 + ty, performance.now(), shade);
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
      if (oakOf(getTile(world, wx, ty)) !== BLOCK.SIGN) continue;
      const text = getSignText(world.meta, wx, ty);
      if (!text) continue;
      const sx = (txi - cam.x) * ts + W / 2 + ts / 2;
      const sy = (ty - cam.y) * ts + H / 2 + ts * 0.37;
      // A dark plate behind the words keeps them legible against any wall.
      const tw = textWidth(ctx, text);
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

/** The Grappling Hook's rope, from his hand to the block. */
function drawRope(ctx, p, cam, ts) {
  const g = p.grapple;
  if (!g) return;
  const x0 = (p.x + p.facing * 0.18 - cam.x) * ts + W / 2;
  const y0 = (p.y - p.h * 0.55 - cam.y) * ts + H / 2;
  const x1 = (p.x + wrapDeltaX(p.x, g.hx) - cam.x) * ts + W / 2;
  const y1 = (g.hy - cam.y) * ts + H / 2;
  const a = Math.atan2(y1 - y0, x1 - x0);
  ctx.save();
  ctx.lineCap = 'round';
  for (const [color, wide] of [['#3a2418', ts * 0.13], ['#d8b074', ts * 0.06]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = wide;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  // Two curled claws where it bites.
  ctx.translate(x1, y1);
  ctx.rotate(a);
  for (const [color, wide] of [['#2b3240', ts * 0.17], ['#cfdae6', ts * 0.08]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = wide;
    ctx.beginPath();
    for (const s of [-1, 1]) {
      ctx.moveTo(-ts * 0.14, 0);
      ctx.quadraticCurveTo(ts * 0.14, s * ts * 0.05, -ts * 0.04, s * ts * 0.24);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** What the hero is holding, in the shape drawHero wants. */
export function heldItem(inv, h) {
  const slot = inv && inv.hotbar ? inv.hotbar[inv.selected] : null;
  const id = slot && slot.id != null && slot.id !== 'hand' ? slot.id : null;
  if (id == null) return null;
  const kind = isWeapon(id) ? 'weapon' : isTool(id) && !isArmour(id) ? 'tool' : typeof id === 'number' ? 'block' : 'item';
  const type = typeof id === 'string' ? id.split('_').pop() : '';
  const grip = typeof id === 'number' ? { gx: 0.5, gy: BLOCK_META[id]?.solid ? 0.68 : 0.86 } : itemGrip(id);
  return {
    draw: (c, size) => {
      // Turned over along its handle, so the edge faces down and leads the chop.
      if (type === 'axe') c.transform(0, -1, -1, 0, size, size);
      drawItemIcon(c, 0, 0, size, id);
    },
    gripX: grip.gx,
    gripY: grip.gy,
    size: h * (kind === 'tool' || kind === 'weapon' ? 0.46 : 0.26),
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
  // Just sat down, he is drawn sliding across from where he stood.
  const settle = p.sit ? Math.max(0, 1 - p.sit.t / 0.25) : 0;
  // Into the boat he hops across from the bank, up and over.
  const hop = p.boatHop;
  const back = hop ? Math.max(0, 1 - hop.t / 0.3) : 0;
  const hopX = hop ? hop.dx * back : 0;
  const hopY = hop ? hop.dy * back - Math.sin(Math.PI * back) * 0.4 : 0;
  drawHero(ctx, p, {
    x: (p.x + (p.sit ? p.sit.dx * settle * settle : 0) + hopX - cam.x) * ts + W / 2,
    y: (p.y + (p.lift || 0) + hopY - cam.y) * ts + H / 2,
    h,
    dt,
    // Hammering at a job borrows the digging swing.
    aim: aim ? aim.ang : p.working != null ? p.working : null,
    item: p.inBoat || p.grapple ? null : heldItem(inv, h),
    gear: heroGear(p.look, inv && inv.worn),
    // Drawn between his two legs, in the same spot as a loose one.
    mount: p.ride ? () => drawCreature(ctx, p.ride, (p.x - cam.x) * ts + W / 2, (p.y + (p.lift || 0) - cam.y) * ts + H / 2, ts) : null,
  });
}

const _widths = new Map();

/** Width of `text` in the current font. The same words are measured every frame. */
function textWidth(ctx, text) {
  const key = ctx.font + '\n' + text;
  let w = _widths.get(key);
  if (w === undefined) {
    if (_widths.size >= 200) _widths.clear();
    w = ctx.measureText(text).width;
    _widths.set(key, w);
  }
  return w;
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
  let w = textWidth(ctx, text);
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
export function drawPill(ctx, text, cx, y, h, maxW, fill, ink = '#f2fff7') {
  const pad = 14;
  const w = Math.min(maxW, textWidth(ctx, text) + pad * 2);
  ctx.fillStyle = fill;
  roundRect(ctx, cx - w / 2, y, w, h, h * 0.36);
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  fitText(ctx, text, cx, y + h / 2 + 0.5, w - pad * 2);
  ctx.textBaseline = 'alphabetic';
}

export function drawHUD(ctx, player, inv, world, cam, ui, sky) {
  const diff = getDifficulty(ui.difficultyId);
  const isCreative = !!(ui.creative || diff.creative);

  const hud = hudLayout(W, H, HOTBAR_SIZE);

  const now = performance.now();
  const fx = hudEffects(inv, player, now);
  // In a shrine nothing is carried and nothing drains: only the pads and words.
  const bare = !!ui.shrine;

  // Health and hunger ride just above the hotbar rather than top-left, so all
  // the survival state a player reads mid-play sits in one band at the bottom.
  // Creative has no survival bars, and needs no badge saying so: the ✈ Fly
  // button only exists in creative, which already tells you where you are.
  if (!isCreative && !bare) {
    const { hp, hp2, hunger, energy } = hud.bars;
    const total = Math.round(player.maxHp / 10);
    const top = total > 10 ? hp2 : hp;
    const health = player.hp / player.maxHp;
    const food = player.hunger != null ? player.hunger / player.maxHunger : 1;
    const pips = (g) => {
      const opts = { flash: fx.flash, shake: health <= 0.3, now, total };
      drawPips(g, hp, health, 'heart', opts);
      if (total > 10) drawPips(g, hp2, health, 'heart', { ...opts, row: 1 });
      drawPips(g, hunger, food, 'food');
    };
    // Shaking hearts move every frame; still ones are one picture.
    if (health <= 0.3) pips(ctx);
    else {
      drawCached(ctx, 'pips', hp.x - 2, top.y - 2, hunger.x + hunger.w - hp.x + 4, hp.y + hp.h - top.y + 4,
        total + ',' + pipUnits(health, total) + ',' + pipUnits(food) + ',' + fx.flash, pips);
    }
    // Only with armour on, in the gap between the hearts and the drumsticks.
    const shields = shieldCount(inv.worn);
    if (shields) drawShields(ctx, hud.bars.shields, shields);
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
    // Under the Menu button.
    const m = chromeLayout(W, H).menu;
    const where = 'x' + wrapX(Math.floor(player.x)) + ' y' + Math.floor(player.y);
    drawCached(ctx, 'where', m.x, m.y + m.h + 2, 130, 20, where, (g) => {
      g.fillStyle = 'rgba(232,255,240,0.72)';
      g.font = '600 11px system-ui';
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      g.fillText(where, m.x + 2, m.y + m.h + 16);
    });
  }

  // Minimap — top right
  if (ui.showMinimap !== false) drawMinimap(ctx, world, player, cam, ui.folk);

  // Interact prompt, above the hearts and clear of the touch pads.
  const flyShown = isCreative || !!ui.flyButton;
  const obstacles = ui.showTouch ? padObstacles(W, H, {
    kids: ui.controlMode === 'kids', flying: !!player.flying, creative: flyShown,
  }) : chromeObstacles(W, H, { creative: flyShown });
  const widthOf = (text) => Math.min(W - 16, textWidth(ctx, text) + 28);
  ctx.font = '600 12px system-ui';
  const promptW = ui.prompt ? widthOf(ui.prompt) : 200;
  const spots = hudTextSpots(W, H, HOTBAR_SIZE, {
    creative: isCreative, obstacles, promptW, hearts: Math.round(player.maxHp / 10),
  });
  if (ui.prompt) {
    const { promptY, promptW: most } = spots;
    drawCached(ctx, 'prompt', W / 2 - most / 2 - 2, promptY - 2, most + 4, PROMPT_H + 4, ui.prompt, (g) => {
      g.font = '600 12px system-ui';
      drawPill(g, ui.prompt, W / 2, promptY, PROMPT_H, most, 'rgba(6,14,10,0.65)');
    });
  }

  // Hotbar with textured icons
  // Geometry from hudLayout so the hit-tester in input.js can read the exact
  // same numbers (bb-37u).
  const { tray } = hud;
  const numbers = hud.slots.map(r => (ui.keyHints ? (ui.slotKeys ? ui.slotKeys[r.i] : r.i + 1) : null));
  if (!bare) drawCached(ctx, 'hotbar', tray.x - 6, tray.y - 6, tray.w + 12, tray.h + 12,
    JSON.stringify([inv.hotbar, inv.selected, fx.pop, numbers, ui.turnHeld]), (g) => {
      drawTray(g, tray);
      // The selected slot is drawn last: it is larger and overlaps its neighbours.
      const order = hud.slots.filter(r => r.i !== inv.selected).concat(hud.slots[inv.selected] || []);
      for (const r of order) {
        const i = r.i;
        drawHotbarSlot(g, r, inv.hotbar[i], {
          selected: i === inv.selected, pop: fx.pop, number: numbers[i],
        }, i === inv.selected && ui.turnHeld && ui.turnHeld.left ? drawTurnedIcon : drawItemIcon);
      }
    });
  if (fx.name && !bare) {
    ctx.globalAlpha = fx.nameAlpha;
    ctx.font = '700 11.5px system-ui';
    const spot = hotbarNameSpot(W, H, HOTBAR_SIZE, inv.selected, widthOf(fx.name));
    const { color, mark } = rarityOf(fx.id);
    drawPill(ctx, fx.name, spot.cx, spot.y, NAME_H, W - 16, '#060e0a', color);
    if (mark) drawRarity(ctx, fx.id, spot.cx - Math.min(W - 16, widthOf(fx.name)) / 2 + 8, spot.y + NAME_H / 2);
    ctx.globalAlpha = 1;
  }

  // The Tool / Backpack / difficulty / seed card and the KIDS MODE chip stood
  // here. The selected hotbar slot already shows the equipped tool, and the
  // tap-to-walk rules belong in How to Play, not permanently on screen.

  const open = ui.bagOpen || ui.creativeOpen || ui.chestOpen || ui.craftOpen || ui.portalOpen || ui.folkOpen || ui.awardsOpen || ui.mapOpen;
  drawPlayQueue(ctx, ui, W, H, !open, drawItemIcon);

  // craft panel drawn in renderWorld after HUD (isolated try/catch)

  if (ui.showTouch) {
    const kids = ui.controlMode === 'kids';

    const sx = ui.stickX || 0;
    const sy = ui.stickY || 0;
    const reach = STICK.r + 4;
    drawCached(ctx, 'stick', STICK.x - reach, H - STICK.up - reach, reach * 2, reach * 2,
      sx + ',' + sy, (g) => drawStick(g, sx, sy));
    const pad = attackPad(player.canFly && player.flying);
    const held = !!ui.attackHeld;
    if (!bare) drawCached(ctx, 'hit', W - pad.right - pad.r - 4, H - pad.up - pad.r - 4, pad.r * 2 + 8, pad.r * 2 + 8,
      held + ',' + padArtReady(), (g) => drawRoundPad(g, W - pad.right, H - pad.up, pad.r, 'hit', 'HIT', held));

    // JUMP / UP pad — high contrast so kids can spot it on iPad
    const jx = W - JUMP.right;
    const jy = H - JUMP.up;
    const jr = kids ? 50 : 46;
    const flying = !!player.flying;
    drawCached(ctx, 'jump', jx - jr - 4, jy - jr - 4, jr * 2 + 8, jr * 2 + 8, flying + ',' + padArtReady(),
      (g) => drawRoundPad(g, jx, jy, jr, flying ? 'up' : 'jump', flying ? 'UP' : 'JUMP'));
    // Next frame's minimap frame is stroked with whatever width is left here.
    ctx.lineWidth = 3.5;

    // Creative fly: DOWN pad left of JUMP (away from hotbar)
    if (flying) {
      const dx = W - DOWN_PAD.right;
      const dy = H - DOWN_PAD.up;
      drawCached(ctx, 'down', dx - DOWN_PAD.r - 4, dy - DOWN_PAD.r - 4, DOWN_PAD.r * 2 + 8, DOWN_PAD.r * 2 + 8, 0,
        (g) => drawRoundPad(g, dx, dy, DOWN_PAD.r, 'down', 'DOWN'));
    }
  }

  if (ui.awardShown && !ui.bannerOff && !ui.frozen) drawBanner(ctx, ui.awardShown.id, Math.min(1, ui.awardShown.t * 2), drawItemIcon);

  if (ui.toast && ui.toastT > 0) {
    ctx.globalAlpha = Math.min(1, ui.toastT * 2);
    ctx.font = '600 13px system-ui';
    // Beside the minimap when there is room, under it on a tall screen.
    const wide = W > H;
    // A notch can push the guide card down to where the toast goes.
    const boss = ui.boss?.fighting ? bossBarRect(W, H, { cheats: CHROME.row }) : null;
    const under = boss || (wide && ui.guideCard ? guideLayout(W, H).card : null);
    const most = (wide ? W - 232 : W - 16) - CHROME.left - CHROME.right;
    drawPill(ctx, ui.toast, W / 2, Math.max(toastTop(W, H), under ? under.y + under.h + 2 : 0), 34, most, 'rgba(6,14,10,0.72)');
    ctx.globalAlpha = 1;
  }
}

/** The card when nothing is open; in the Craft window only the arrow. */
function drawGuide(ctx, ui) {
  const card = ui.guideCard;
  if (!card || ui.frozen) return;
  const panel = ui.bagOpen || ui.creativeOpen || ui.chestOpen || ui.craftOpen || ui.portalOpen || ui.folkOpen || ui.awardsOpen || ui.mapOpen;
  if (!panel) drawGuideCard(ctx, card);
  const to = card.arrow;
  if (!to) return;
  let at = null;
  if (ui.craftOpen) {
    if (to.recipe) {
      const hits = ui.craftHit || [];
      // Any wood of the thing will do.
      const kind = recipeKind;
      const chosen = kind(ui.craftSelected) === to.recipe;
      at = (chosen && hits.find(h => h.kind === 'craft' && kind(h.recipe.id) === to.recipe && h.stationOk))
        || (!chosen && hits.find(h => h.kind === 'select' && kind(h.id) === to.recipe))
        // Folded away: point at the slot it is in.
        || (!chosen && hits.find(h => h.kind === 'family' && h.ids.some(id => kind(id) === to.recipe)));
    }
  } else if (!panel) {
    if (to.slot != null) at = hudLayout(W, H, HOTBAR_SIZE).slots[to.slot];
    else if (to.recipe) at = chromeLayout(W, H).craft;
  }
  // Above CRAFT sit the count buttons, so there it points from inside the button's bare end.
  if (at) drawArrow(ctx, at, ui.reducedMotion, at.kind === 'craft');
}

export function drawItemIcon(ctx, x, y, s, id) {
  if (drawItemCached(ctx, id, x, y, s)) return;
  if (oakOf(id) === BLOCK.DOOR && drawFurniturePiece(ctx, x, y, s, id, { doorShape: 'icon' })) return;
  if (isBed(id) && drawFurniturePiece(ctx, x, y, s, id, { bed: 'icon' })) return;
  if ((oakOf(id) === BLOCK.FENCE || isGate(id) || isTrapDoor(id)) && drawFurniturePiece(ctx, x, y, s, id, {})) return;
  if (id === BLOCK.PORTAL) return drawPortalIcon(ctx, x, y, s);
  if ((id === BLOCK.BENCH2 || id === BLOCK.BENCH3 || (isGlass(id) && id !== BLOCK.GLASS))
      && drawFurniturePiece(ctx, x, y, s, id, {})) return;
  if (BLOCK_META[id] && BLOCK_META[id].shape) return drawShape(ctx, id, x, y, s, s);
  if (isDecor(id) && drawFurniturePiece(ctx, x, y, s, id, {})) return;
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
  // The same dark line and lit rim as the round pads, over a see-through dish.
  const ring = (r, width, color) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  ctx.fillStyle = 'rgba(16, 36, 24, 0.45)';
  ctx.beginPath();
  ctx.arc(x, y, STICK.r, 0, Math.PI * 2);
  ctx.fill();
  ring(STICK.r, 6, 'rgba(23, 18, 14, 0.8)');
  ring(STICK.r, 3, held ? '#d8ffb8' : 'rgba(196, 245, 154, 0.8)');
  for (const side of [-1, 1]) {
    ctx.fillStyle = dx * side > 0.2 ? '#e8fff0' : 'rgba(232, 255, 240, 0.55)';
    ctx.beginPath();
    ctx.moveTo(x + side * 44, y);
    ctx.lineTo(x + side * 34, y - 7);
    ctx.lineTo(x + side * 34, y + 7);
    ctx.fill();
  }
  const kx = x + dx * 28;
  const ky = y + dy * 28;
  const knob = (r, fill) => {
    ctx.beginPath();
    ctx.arc(kx, ky, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  ctx.globalAlpha = held ? 1 : 0.88;
  knob(23.5, '#17120e');
  knob(21.5, '#c4f59a');
  const face = ctx.createLinearGradient(0, ky - 19, 0, ky + 19);
  face.addColorStop(0, '#8ad860');
  face.addColorStop(1, '#2f7a2c');
  knob(18.5, face);
  ctx.restore();
}

/** Tiles the minimap shows across and down. */
const MINI_X = 80;
const MINI_Y = 48;
const MINI_COLORS = (() => {
  const c = {};
  const set = (hex, ...ids) => { for (const id of ids) c[id] = hex; };
  set(0x44aa88, BLOCK.GRASS, BLOCK.MOSS, BLOCK.BAMBOO, BLOCK.BLOSSOM_LEAVES, BLOCK.MAPLE_LEAVES, BLOCK.LEAVES, BLOCK.PINE_LEAVES, BLOCK.PALM_LEAVES, BLOCK.BIRCH_LEAVES, BLOCK.AUTUMN_LEAVES);
  set(0x886644, BLOCK.DIRT, BLOCK.WOOD, BLOCK.PLANKS);
  set(0xccaa66, BLOCK.SANDSTONE);
  for (const id in BLOCK_META) if (BLOCK_META[id].shape) set(parseInt(BLOCK_META[id].color.slice(1), 16), id);
  set(0x777788, BLOCK.STONE, BLOCK.COAL);
  // Ids 303 to 348: polished stones, steps and trap doors, in their own colors.
  for (let id = BLOCK.POLISHED_STONE; id <= BLOCK.IRON_TRAPDOOR; id++) {
    if (BLOCK_META[id]) set(parseInt(BLOCK_META[id].color.slice(1), 16), id);
  }
  set(0x4488cc, BLOCK.WATER);
  set(0xff5500, BLOCK.LAVA);
  set(0xaa3333, BLOCK.MAGMA);
  set(0xddbb66, BLOCK.SAND);
  set(0xeeeeff, BLOCK.SNOW);
  set(0xffcc55, ...ORES.map(m => m.ore.block));
  set(0xff5c9a, BLOCK.HEART_CRYSTAL);
  for (let i = 0; i < PORTAL_CELLS; i++) set(0xcc66ff, BLOCK.PORTAL + i);
  for (let i = 0; i < STONE_CELLS; i++) set(0x9ad07a, BLOCK.FOREST_STONE + i);
  set(0x99dd33, BLOCK.CARROT_CROP, BLOCK.WHEAT_CROP, BLOCK.BERRY_CROP, BLOCK.PUMPKIN_CROP, ...Object.values(SAPLING_OF));
  for (const w of WOODS.slice(1)) set(TIMBER[w].map, LOG_OF[w]);
  set(0x8aa832, BLOCK.PINE_LEAVES);
  set(0x2a7872, BLOCK.SPRUCE_LEAVES);
  set(0xbfe0e4, BLOCK.SNOWY_SPRUCE_LEAVES);
  set(0x2eb060, BLOCK.CACTUS);
  for (const id in BLOCK_META) if (BLOCK_META[id].decor) set(parseInt(BLOCK_META[id].color.slice(1), 16), id);
  for (const id in BLOCK_META) if (BLOCK_META[id].wood) set(parseInt(BLOCK_META[id].color.slice(1), 16), id);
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
  const treasure = world.meta && world.meta.treasure;
  for (let j = 0, o = 0; j < h; j++) {
    const ty = y0 + j;
    for (let i = 0; i < w; i++, o += 4) {
      const id = ty < 0 || ty >= WORLD_H ? BLOCK.AIR : getTile(world, x0 + i, ty);
      // Unopened treasure is left off, so the map does not give it away.
      if (id === BLOCK.AIR || (id === BLOCK.CHEST && treasure && treasure[tileKey(x0 + i, ty)])) {
        data[o + 3] = 0;
        continue;
      }
      const hex = MINI_COLORS[id] ?? 0x444455;
      data[o] = hex >> 16;
      data[o + 1] = (hex >> 8) & 255;
      data[o + 2] = hex & 255;
      data[o + 3] = 255;
    }
  }
  return data;
}

/** A kind's picture from MINI_KINDS, `k` times its full size. */
function drawPlaceIcon(ctx, kind, x, y, k = 1) {
  const look = MINI_KINDS.find(q => q.kind === kind);
  ctx.beginPath();
  look.shape.forEach(([a, b], i) => (i ? ctx.lineTo(x + a * k, y + b * k) : ctx.moveTo(x + a * k, y + b * k)));
  ctx.closePath();
  ctx.fillStyle = look.fill;
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.2 * k;
  ctx.stroke();
}

/** One mark from minimapMarks: a bare icon, or a round badge with its count and arrow. */
function drawPlaceMark(ctx, m, x, y) {
  if (m.type === 'icon') return drawPlaceIcon(ctx, m.kind, x, y);
  ctx.beginPath();
  ctx.arc(x, y, m.r, 0, Math.PI * 2);
  ctx.fillStyle = '#12261c';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  drawPlaceIcon(ctx, m.kind, x, y, m.far ? 0.7 : 0.95);
  if (m.arrow) {
    const [ax, ay] = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[m.arrow];
    const tip = m.r + ARROW;
    const base = m.r - 0.5;
    ctx.beginPath();
    ctx.moveTo(x + ax * tip, y + ay * tip);
    ctx.lineTo(x + ax * base - ay * 5, y + ay * base + ax * 5);
    ctx.lineTo(x + ax * base + ay * 5, y + ay * base - ax * 5);
    ctx.closePath();
    ctx.fillStyle = '#ffd83a';
    ctx.fill();
    ctx.strokeStyle = '#08170f';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  if (!m.tag) return;
  const tx = x + m.tag.x;
  const ty = y + m.tag.y;
  ctx.beginPath();
  ctx.arc(tx, ty, TAG_R, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.fillStyle = '#12261c';
  ctx.font = '800 8px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(m.count), tx, ty + 0.5, TAG_R * 2);
}

export function drawMinimap(ctx, world, player, cam, folk) {
  // Under the DOM version tag; a tap on it opens the big map (mapView.js).
  const r = minimapRect(W);
  const mw = r.w - 8;
  const mh = r.h - 8;
  const mx = r.x + 4;
  const my = r.y + 4;
  ctx.fillStyle = 'rgba(6,14,10,0.55)';
  roundRect(ctx, r.x, r.y, r.w, r.h, 8);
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

  // Villagers, only those the map covers.
  for (const v of folk || []) {
    const dx = wrapDeltaX(player.x, v.x) * px;
    const dy = (v.y - 1 - player.y) * py;
    if (Math.abs(dx) > mw / 2 - 2 || Math.abs(dy) > mh / 2 - 2) continue;
    ctx.fillStyle = '#ffe27a';
    ctx.fillRect(mx + mw / 2 + dx - 2, my + mh / 2 + dy - 2, 4, 4);
  }

  // Portals and villages, over the villagers.
  ctx.save();
  const size = { w: mw, h: mh, tilesX: MINI_X, tilesY: MINI_Y };
  for (const m of minimapMarks(minimapPlaces(world), player, size)) drawPlaceMark(ctx, m, mx + m.x, my + m.y);
  ctx.restore();

  // Two corners: this map opens up.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const right = r.x + r.w - 5;
  const low = r.y + r.h - 5;
  ctx.moveTo(right - 7, low); ctx.lineTo(right, low); ctx.lineTo(right, low - 7);
  ctx.moveTo(r.x + 5, r.y + 12); ctx.lineTo(r.x + 5, r.y + 5); ctx.lineTo(r.x + 12, r.y + 5);
  ctx.stroke();
  ctx.restore();
  // Him, last so he is on top, dark edged to show over snow and badges.
  ctx.fillStyle = '#08170f';
  ctx.fillRect(mx + mw / 2 - 4, my + mh / 2 - 4, 8, 8);
  ctx.fillStyle = '#fff';
  ctx.fillRect(mx + mw / 2 - 2.5, my + mh / 2 - 2.5, 5, 5);
  ctx.strokeStyle = '#7dffa0';
  ctx.strokeRect(mx - 4.5, my - 4.5, mw + 8, mh + 8);
}
