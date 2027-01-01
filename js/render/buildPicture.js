/**
 * The pictures on the build menu's cards: each build is really placed on a
 * scratch world with flat grass and drawn by the game's painters, so a picture
 * can never be out of date. Made once each and kept.
 */
import { BLOCK } from '../content/blocks.js';
import { makeWorld, recomputeSkyLight } from '../world/index.js';
import { WORLD_H } from '../core/constants.js';
import { WORLD_W } from '../core/worldSize.js';
import { placePrefab, undoPrefab } from '../world/prefab.js';
import { paintStill } from './index.js';

const GROUND = 60;
export const PICTURE_W = 240;
export const PICTURE_H = 150;
const cache = new Map();
let scratch = null;

function flatWorld() {
  if (scratch && scratch.w === WORLD_W && scratch.h === WORLD_H) return scratch;
  const world = makeWorld(1);
  world.surface.fill(GROUND - 1);
  world.tiles.fill(BLOCK.GRASS, GROUND * world.w, (GROUND + 1) * world.w);
  world.tiles.fill(BLOCK.DIRT, (GROUND + 1) * world.w, (GROUND + 8) * world.w);
  recomputeSkyLight(world);
  scratch = world;
  return world;
}

/** Let the big scratch world go when the menu shuts. */
export function releaseBuildPictures() { scratch = null; }

export const cachedPicture = (id) => cache.get(id) || null;

export function buildPicture(prefab) {
  if (cache.has(prefab.id)) return cache.get(prefab.id);
  const canvas = document.createElement('canvas');
  canvas.width = PICTURE_W;
  canvas.height = PICTURE_H;
  const ctx = canvas.getContext('2d');
  const world = flatWorld();
  const res = placePrefab(world, prefab, 100, GROUND, { growDir: 1 });
  if (res.ok) {
    const b = res.bounds;
    // A tile of air round it, and a little of the ground it stands on.
    const top = b.y0 - 1;
    const bottom = Math.max(GROUND + 2, b.y0 + b.h + 1);
    const box = { x0: b.x0 - 1, y0: top, w: b.w + 2, h: bottom - top };
    // Small builds are not blown up into blurry giants.
    const tile = Math.min(PICTURE_W / box.w, PICTURE_H / box.h, 18);
    const wide = Math.ceil(PICTURE_W / tile);
    box.x0 -= Math.floor((wide - box.w) / 2);
    box.w = wide;
    const tall = Math.ceil(PICTURE_H / tile);
    box.y0 -= tall - box.h;
    box.h = tall;
    const sky = ctx.createLinearGradient(0, 0, 0, PICTURE_H);
    sky.addColorStop(0, '#4f93d0');
    sky.addColorStop(1, '#bfe4f6');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, PICTURE_W, PICTURE_H);
    ctx.save();
    ctx.translate(Math.round((PICTURE_W - box.w * tile) / 2), Math.round(PICTURE_H - box.h * tile));
    ctx.imageSmoothingEnabled = true;
    paintStill(ctx, world, box, tile);
    ctx.restore();
    undoPrefab(world, res.undo);
  }
  cache.set(prefab.id, canvas);
  return canvas;
}
