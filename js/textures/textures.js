import { BLOCK, BLOCK_META, LOG_IDS, isLeaves, oakOf, variantsOf } from '../content/blocks.js';
import { TILE_PX, paintFace, makeCanvas } from '../render/tiles.js';
import { ORES } from '../content/materials.js';

/**
 * Texture atlas loader + softer cube bake (less harsh outlines/seams).
 */

const TEX_SIZE = TILE_PX;
/** Blocks that get a painted face. Furniture ids are drawn by the renderer. */
const PAINTED_IDS = [
  BLOCK.GRASS, BLOCK.DIRT, BLOCK.STONE, BLOCK.SAND, BLOCK.WOOD, BLOCK.LEAVES, BLOCK.COAL,
  ...ORES.map(m => m.ore.block), BLOCK.LAVA, BLOCK.BEDROCK, BLOCK.WATER, BLOCK.SNOW,
  BLOCK.CLAY, BLOCK.LADDER, BLOCK.TORCH, BLOCK.WORKBENCH, BLOCK.PLANKS, BLOCK.GLASS,
  BLOCK.BRICK, BLOCK.MAGMA, BLOCK.SANDSTONE,
  BLOCK.POLISHED_STONE, BLOCK.POLISHED_BRICK, BLOCK.POLISHED_SANDSTONE,
  BLOCK.PINE_LEAVES, BLOCK.PALM_LEAVES, BLOCK.BIRCH_LEAVES, BLOCK.AUTUMN_LEAVES,
  BLOCK.BLOSSOM_LEAVES, BLOCK.MAPLE_LEAVES, BLOCK.MOSS,
  BLOCK.SPRUCE_LEAVES, BLOCK.SNOWY_SPRUCE_LEAVES,
];
/** Painted the first time one is looked for: the other woods' blocks. */
const LATER = new Set([...LOG_IDS.filter(id => id !== BLOCK.WOOD), ...variantsOf(BLOCK.PLANKS), ...variantsOf(BLOCK.LADDER)]);

export const textures = {
  ready: false,
  tiles: Object.create(null),
  cube: Object.create(null),
  /** Soft seamless face (no cube outline) for terrain blending */
  soft: Object.create(null),
  /** Item/tool icons by id string or block number */
  items: Object.create(null),
  crack: [],
};

/** Neat little rounded cube for icons. */
export function bakeCube(faceImg, transparent) {
  const S = 144;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (transparent) {
    // Ladders, leaves and the like are not solid boxes: show the art itself.
    ctx.drawImage(faceImg, 6, 6, S - 12, S - 12);
    return c;
  }
  const d = 20;
  const f = S - d - 12;
  const x = 6;
  const y = 6 + d;
  const r = 16;
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(x, y + r);
    ctx.quadraticCurveTo(x, y + 3, x + r * 0.5, y - r * 0.2);
    ctx.lineTo(x + d - 4, y - d + 4);
    ctx.quadraticCurveTo(x + d, y - d, x + d + 8, y - d);
    ctx.lineTo(x + f + d - r, y - d);
    ctx.quadraticCurveTo(x + f + d, y - d, x + f + d, y - d + r);
    ctx.lineTo(x + f + d, y + f - d - 6);
    ctx.quadraticCurveTo(x + f + d, y + f - d, x + f + d - 4, y + f - d + 4);
    ctx.lineTo(x + f + 2, y + f - 2);
    ctx.quadraticCurveTo(x + f - 2, y + f, x + f - r, y + f);
    ctx.lineTo(x + r, y + f);
    ctx.quadraticCurveTo(x, y + f, x, y + f - r);
    ctx.closePath();
  };
  ctx.save();
  outline();
  ctx.clip();
  ctx.drawImage(faceImg, x, y - d, f + d, f + d);
  ctx.fillStyle = 'rgba(255,250,225,0.3)';
  ctx.fillRect(x, y - d, f + d, d);
  ctx.fillStyle = 'rgba(30,16,46,0.34)';
  ctx.beginPath();
  ctx.moveTo(x + f, y);
  ctx.lineTo(x + f + d, y - d);
  ctx.lineTo(x + f + d, y + f - d);
  ctx.lineTo(x + f, y + f);
  ctx.closePath();
  ctx.fill();
  ctx.drawImage(faceImg, x, y, f, f);
  ctx.strokeStyle = 'rgba(255,248,220,0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x + 3, y + f - r);
  ctx.lineTo(x + 3, y + 2);
  ctx.lineTo(x + f - 3, y + 2);
  ctx.stroke();
  ctx.restore();
  outline();
  ctx.strokeStyle = '#3a2418';
  ctx.lineWidth = 6;
  ctx.lineJoin = 'round';
  ctx.stroke();
  return c;
}

/** Rounded flat tile: what a dropped block looks like on the ground. */
export function bakeSoftFace(faceImg) {
  const S = TILE_PX;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  ctx.beginPath();
  const r = S * 0.2;
  ctx.moveTo(r, 0);
  ctx.arcTo(S, 0, S, S, r);
  ctx.arcTo(S, S, 0, S, r);
  ctx.arcTo(0, S, 0, 0, r);
  ctx.arcTo(0, 0, S, 0, r);
  ctx.closePath();
  ctx.save();
  ctx.clip();
  ctx.drawImage(faceImg, 0, 0, S, S);
  ctx.restore();
  return c;
}

export function bakeCracks() {
  textures.crack = [];
  for (let stage = 1; stage <= 5; stage++) {
    const c = makeCanvas(TEX_SIZE, TEX_SIZE);
    const ctx = c.getContext('2d');
    ctx.scale(TEX_SIZE / 64, TEX_SIZE / 64);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = `rgba(20,15,10,${0.2 + stage * 0.1})`;
    ctx.lineWidth = 1.2 + stage * 0.15;
    ctx.lineCap = 'round';
    const arms = 2 + stage;
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * Math.PI * 2 + stage * 0.2;
      ctx.beginPath();
      ctx.moveTo(32, 32);
      const len = 10 + stage * 5;
      ctx.lineTo(32 + Math.cos(a) * len, 32 + Math.sin(a) * len);
      if (stage > 2) {
        ctx.lineTo(32 + Math.cos(a + 0.4) * len * 0.7, 32 + Math.sin(a + 0.5) * len * 0.65);
      }
      ctx.stroke();
    }
    textures.crack.push(c);
  }
}

export function makeFallbackFace(id) {
  const c = document.createElement('canvas');
  c.width = TEX_SIZE;
  c.height = TEX_SIZE;
  const ctx = c.getContext('2d');
  const m = BLOCK_META[id];
  const col = (m && m.color) || '#888';
  ctx.fillStyle = col;
  ctx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
  if (m && m.top) {
    ctx.fillStyle = m.top;
    ctx.fillRect(0, 0, TEX_SIZE, 10);
  }
  return c;
}

export async function loadTextures() {
  bakeCracks();
  PAINTED_IDS.forEach(bake);
  textures.ready = true;
  return textures;
}

function bake(id) {
  let face;
  try {
    face = paintFace(id);
  } catch (err) {
    console.warn('[blockbound] paint face', id, err);
    face = makeFallbackFace(id);
  }
  const seeThrough = oakOf(id) === BLOCK.LADDER || id === BLOCK.TORCH || isLeaves(id);
  textures.tiles[id] = face;
  textures.cube[id] = bakeCube(face, seeThrough);
  textures.soft[id] = seeThrough ? face : bakeSoftFace(face);
}

function seen(id) {
  if (textures.ready && LATER.has(id) && !textures.tiles[id]) bake(id);
}

export function getItemIcon(id) {
  if (id == null) return null;
  if (textures.items[id]) return textures.items[id];
  seen(id);
  if (typeof id === 'number' && textures.cube[id]) return textures.cube[id];
  return null;
}

export function getTileTex(id) {
  seen(id);
  return textures.tiles[id] || null;
}

export function getCubeTex(id) {
  seen(id);
  return textures.cube[id] || null;
}

export function getSoftTex(id) {
  seen(id);
  return textures.soft[id] || textures.tiles[id] || null;
}
