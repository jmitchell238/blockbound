/** Fences: rails only where they meet something, one post when stacked, never dark in the open. */
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
const load = (rel) => import(pathToFileURL(path.join(root, rel)).href);

const W = await load('js/world/index.js');
const S = await load('js/core/worldSize.js');
const { BLOCK, inWood } = await load('js/content/blocks.js');
const SH = await load('js/world/shapes.js');
S.applyWorldSize(1024);

const Y = 40;
const FENCE = BLOCK.FENCE;
function open() {
  const world = W.makeWorld(1);
  world.surface.fill(Y);
  for (let x = 0; x < 64; x++) W.setTile(world, x, Y + 1, BLOCK.STONE);
  return world;
}
/** The mask of a fence at x = 10 with these neighbors. */
function mask(around) {
  const world = open();
  W.setTile(world, 10, Y + 1, BLOCK.AIR);
  W.setTile(world, 10, Y, FENCE);
  for (const [dx, dy, id] of around) W.setTile(world, 10 + dx, Y + dy, id);
  return SH.fenceMask(world, 10, Y);
}
const sides = (dx, id) => mask([[dx, 0, id]]) & 3;

console.log('Rails');
ok(mask([]) === 0, 'a lone post is just a post');
for (const [dx, bit, side] of [[-1, 1, 'left'], [1, 2, 'right']]) {
  const meets = [BLOCK.FENCE, BLOCK.PINE_FENCE, BLOCK.SPRUCE_FENCE, BLOCK.DOOR, BLOCK.DOOR_TOP,
    BLOCK.PINE_DOOR, BLOCK.STONE, BLOCK.PLANKS, BLOCK.DIRT, BLOCK.GLASS, BLOCK.RED_WOOL, BLOCK.BRICK];
  ok(meets.every((id) => sides(dx, id) === bit), `${side}: any fence, a door or a whole block gets rails`);
  const not = [BLOCK.AIR, BLOCK.LEAVES, BLOCK.DAISY, BLOCK.CHAIR, BLOCK.TABLE, BLOCK.BED, BLOCK.CHEST,
    BLOCK.PLATFORM, BLOCK.HALF_WOOD, BLOCK.HALF_STONE, BLOCK.TORCH, BLOCK.PILLAR, BLOCK.WORKBENCH];
  const bad = not.filter((id) => sides(dx, id) !== 0);
  ok(!bad.length, `${side}: air, plants, furniture, platforms and half blocks get none (${bad.join(', ') || 'none'})`);
  // The slope's high side is its right for a rising one, its left for a falling one.
  const [full, low] = dx < 0 ? [BLOCK.SLOPE_WOOD, BLOCK.SLOPE_WOOD_L] : [BLOCK.SLOPE_WOOD_L, BLOCK.SLOPE_WOOD];
  ok(sides(dx, full) === bit && sides(dx, low) === 0, `${side}: a slope gets rails on its full side only`);
}

console.log('Posts');
ok((mask([[0, -1, FENCE]]) & 12) === 4 && (mask([[0, 1, inWood(FENCE, 'pine')]]) & 12) === 8,
  'stacked posts join, so only the top is capped and the bottom has the foot');
ok((mask([[0, -1, BLOCK.STONE]]) & 4) && (mask([[0, -1, BLOCK.SLOPE_STONE]]) & 4), 'a post reaches up to the block it holds');
ok(!(mask([[0, -1, BLOCK.PLATFORM]]) & 4) && !(mask([[0, -1, BLOCK.CHAIR]]) & 4), 'but not to a platform or furniture');
const halves = [BLOCK.HALF_WOOD, BLOCK.HALF_STONE, BLOCK.HALF_BRICK, BLOCK.HALF_SANDSTONE, BLOCK.PINE_HALF, BLOCK.SPRUCE_HALF];
{
  let good = true;
  for (const fence of [FENCE, BLOCK.PINE_FENCE, BLOCK.SPRUCE_FENCE]) {
    for (const half of halves) {
      const world = open();
      W.setTile(world, 10, Y, fence);
      W.setTile(world, 10, Y + 1, half);
      const drop = SH.footDrop(world, 10, Y);
      good &&= !!drop && drop[0] === 0.5 && drop[1] === 0.5 && !!(SH.fenceMask(world, 10, Y) & 8);
    }
  }
  ok(good, 'over any half block the foot reaches half a tile down to it');
  const world = open();
  W.setTile(world, 10, Y, FENCE);
  ok(SH.footDrop(world, 10, Y) === null, 'on a whole block it stays in its tile');
  W.setTile(world, 10, Y + 1, BLOCK.SLOPE_WOOD);
  ok(String(SH.footDrop(world, 10, Y)) === '1,0', 'over a slope it follows the slope');
}

console.log('Neighbors change');
{
  const world = open();
  W.setTile(world, 10, Y, FENCE);
  const seen = [SH.fenceMask(world, 10, Y)];
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    W.setTile(world, 10 + dx, Y + dy, dy > 0 ? BLOCK.HALF_STONE : FENCE);
    seen.push(SH.fenceMask(world, 10, Y));
  }
  ok(new Set(seen).size === 5, 'every neighbor, above and below too, changes what is drawn at once');
}

console.log('Light');
{
  const light = (build) => {
    const world = open();
    build(world);
    W.recomputeLight(world);
    return W.sampleLight(world, 10.5, Y + 0.5);
  };
  const alone = light((w) => W.setTile(w, 10, Y, FENCE));
  const boxed = light((w) => {
    W.setTile(w, 9, Y, BLOCK.SLOPE_WOOD);
    W.setTile(w, 11, Y, BLOCK.STONE);
    W.setTile(w, 10, Y - 1, FENCE);
    W.setTile(w, 10, Y, FENCE);
  });
  ok(boxed >= alone - 0.5, `outdoors a post beside a slope and under a rail is as bright as one in the open (${boxed.toFixed(1)} and ${alone.toFixed(1)})`);
  const buried = light((w) => {
    for (let x = 6; x < 15; x++) for (let y = Y - 4; y <= Y + 4; y++) W.setTile(w, x, y, BLOCK.STONE);
    W.setTile(w, 10, Y, FENCE);
  });
  ok(buried < 4, `a buried one is still dark (${buried.toFixed(1)})`);
}

if (failed) { console.error(failed + ' failed'); process.exit(1); }
console.log('All fence tests passed');
