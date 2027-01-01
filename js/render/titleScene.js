/**
 * The picture behind the menus: a small hand-made place drawn by the game's own
 * renderer, so it always looks like the game does.
 *
 * Built at whatever size the world in force is and rebuilt if that changes. It never
 * calls applyWorldSize, which would pull the rug from under a real world.
 */
import { W, H, TILE, ORIENTATION, WORLD_H } from '../core/constants.js';
import { WORLD_W } from '../core/worldSize.js';
import { BLOCK } from '../content/blocks.js';
import { makeWorld, setTile, fillSkyColumn, floodLightColumns, wrapX } from '../world/index.js';
import { makePlayer } from '../player/index.js';
import { makeInventory } from '../inventory/inventory.js';
import { makeEntityState, makeMob } from '../entities/mobs.js';
import { renderWorld } from './index.js';

const GROUND = 40;
/** Half the columns that get built; the widest screen shows about 20 each side. */
const REACH = 34;
/** Late afternoon: warm sky, lanterns already glowing, ground still bright. */
const TIME = 0.705;

const COTTAGE = [
  '  BBB  ',
  ' BBBBB ',
  'BBBBBBB',
  'PG.L.GP',
  '......P',
  'D....CP',
];
const LEGEND = {
  B: BLOCK.BRICK, P: BLOCK.PLANKS, G: BLOCK.GLASS, L: BLOCK.LANTERN, D: BLOCK.DOOR, C: BLOCK.CHEST,
};

let scene = null;

/** Rows the ground sits above (+) or below (-) GROUND at column `dx`. */
function rise(dx) {
  if (dx < -12) return 2;
  if (dx < -7) return 1;
  if (dx < 17) return 0;
  return dx < 21 ? 1 : 2;
}

function build() {
  const world = makeWorld(7);
  const cx = Math.floor(WORLD_W / 2);
  world.surface.fill(GROUND);
  const put = (dx, y, id) => setTile(world, wrapX(cx + dx), y, id, { silent: true });

  for (let dx = -REACH; dx <= REACH; dx++) {
    const top = GROUND - rise(dx);
    world.surface[wrapX(cx + dx)] = top;
    for (let y = top; y < top + 46; y++) {
      const d = y - top;
      put(dx, y, d === 0 ? BLOCK.GRASS : d < 4 + (Math.sin(dx * 0.55) > 0.2 ? 1 : 0) ? BLOCK.DIRT : BLOCK.STONE);
    }
  }

  const tree = (dx, h) => {
    const top = GROUND - rise(dx);
    for (let i = 1; i <= h; i++) put(dx, top - i, BLOCK.WOOD);
    for (let ly = -2; ly <= 1; ly++) {
      const half = ly === -2 ? 1 : 2;
      for (let lx = -half; lx <= half; lx++) {
        if (lx || ly < 0) put(dx + lx, top - h + ly, BLOCK.LEAVES);
      }
    }
  };
  tree(-15, 6);
  tree(-10, 5);
  tree(-5, 6);
  tree(18, 5);
  tree(23, 6);

  // Cottage, its floor level with the grass so he can walk in.
  COTTAGE.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch !== ' ') put(3 + c, GROUND - COTTAGE.length + r, LEGEND[ch] || BLOCK.AIR);
  }));
  put(3, GROUND - 2, BLOCK.DOOR_TOP);
  for (let c = 0; c < 7; c++) put(3 + c, GROUND, BLOCK.PLANKS);

  // Lake.
  for (let dx = 11; dx <= 15; dx++) {
    const deep = dx === 11 || dx === 15 ? 1 : 3;
    for (let y = GROUND; y < GROUND + deep; y++) put(dx, y, BLOCK.WATER);
    put(dx, GROUND + deep, BLOCK.SAND);
  }
  put(10, GROUND, BLOCK.SAND);
  put(16, GROUND, BLOCK.SAND);

  put(1, GROUND - 1, BLOCK.CAMPFIRE);

  // The mine: a ladder down to two lit rooms with something worth digging for.
  const room = (x0, x1, y0, y1) => {
    for (let dx = x0; dx <= x1; dx++) for (let y = y0; y <= y1; y++) put(dx, GROUND + y, BLOCK.AIR);
  };
  room(-1, 7, 4, 5);
  room(-4, 4, 9, 11);
  for (let y = 0; y <= 5; y++) put(-2, GROUND + y, BLOCK.LADDER);
  for (let y = 6; y <= 11; y++) put(2, GROUND + y, BLOCK.LADDER);
  for (const [dx, y] of [[0, 4], [6, 4], [-3, 9], [4, 9]]) put(dx, GROUND + y, BLOCK.TORCH);
  put(7, GROUND + 5, BLOCK.CHEST);
  for (const [dx, y, id] of [
    [8, 4, BLOCK.GOLD], [8, 5, BLOCK.GOLD], [9, 5, BLOCK.GOLD], [4, 6, BLOCK.IRON], [5, 6, BLOCK.IRON],
    [-1, 6, BLOCK.COAL], [0, 6, BLOCK.COAL], [-5, 5, BLOCK.COPPER], [-6, 5, BLOCK.COPPER], [-6, 6, BLOCK.COPPER],
    [-5, 10, BLOCK.GOLD], [-5, 11, BLOCK.GOLD], [5, 10, BLOCK.IRON], [6, 10, BLOCK.IRON], [5, 11, BLOCK.IRON],
    [-1, 12, BLOCK.COAL], [0, 12, BLOCK.COAL], [12, 6, BLOCK.COAL], [13, 6, BLOCK.COAL], [13, 7, BLOCK.COAL],
    [-10, 6, BLOCK.IRON], [-11, 6, BLOCK.IRON], [3, 15, BLOCK.GOLD], [4, 15, BLOCK.GOLD], [-3, 16, BLOCK.COPPER],
  ]) put(dx, GROUND + y, id);

  const cols = [];
  for (let dx = -REACH; dx <= REACH; dx++) cols.push(wrapX(cx + dx));
  for (const x of cols) fillSkyColumn(world, x);
  floodLightColumns(world, cols, 14);
  world.dirtyLight = false;
  world.lightDirtyCols = null;

  const player = makePlayer(cx, GROUND);
  player.y = GROUND;
  player.onGround = true;
  const inv = makeInventory();
  inv.hotbar[0] = { id: 'iron_pick', count: 1 };
  const ents = makeEntityState();
  const rabbit = makeMob('rabbit', cx - 7.5, GROUND);
  rabbit.x = cx - 7.5;
  rabbit.y = GROUND;
  ents.critters.push(rabbit);
  return { w: WORLD_W, world, cx, player, inv, ents, last: 0 };
}

/** He strolls between the tree and the fire, stopping at each end. */
const WALK = { from: -3.6, to: 0.1, speed: 2.1, rest: 4.5 };

function stroll(s, t) {
  const p = s.player;
  const go = (WALK.to - WALK.from) / WALK.speed;
  const u = t % (2 * (go + WALK.rest));
  const back = u >= go + WALK.rest;
  const k = back ? u - go - WALK.rest : u;
  const walking = k < go;
  const along = Math.min(1, k / go) * (WALK.to - WALK.from);
  p.x = s.cx + (back ? WALK.to - along : WALK.from + along);
  p.vx = walking ? (back ? -WALK.speed : WALK.speed) : 0;
  p.facing = back ? -1 : 1;
}

/** Draw the scene. `now` is in milliseconds. */
export function drawTitleScene(ctx, now, look = null) {
  if (!scene || scene.w !== WORLD_W || scene.world.h !== WORLD_H) scene = build();
  scene.player.look = look;
  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Start him resting by the fire rather than mid-stride.
  stroll(scene, still ? 3 : now / 1000 + 2);
  const wide = ORIENTATION === 'landscape';
  // A portrait iPad is squarer than a phone: step back so the logo clears the roof.
  const zoom = wide ? 0.95 : H < 700 ? 0.86 : 1;
  const ts = TILE * zoom;
  const cam = {
    // Landscape hangs off the left edge, so he always walks clear of the menu.
    x: scene.cx + (wide ? W / 2 / ts - 14.6 : 2.6) + (still ? 0 : Math.sin(now / 9000) * 0.5),
    // The grass line, as a share of the screen height.
    y: GROUND + (0.5 - (wide ? 0.72 : H < 700 ? 0.6 : 0.56)) * H / ts,
    zoom,
  };
  renderWorld(ctx, scene.world, scene.player, scene.inv, cam, TIME, { bare: true }, null, scene.ents);
}
