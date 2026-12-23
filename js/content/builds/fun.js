/** The fountain, pool, campfire and bridge, as they are until they are redrawn. */
import { BLOCK, entry } from './kit.js';

const G = 'Fun';

function fountain(b) {
  b.row(0, 8, 0, BLOCK.BRICK);
  for (const x of [0, 8]) { b.col(x, -2, -1, BLOCK.BRICK); b.set(x, -3, BLOCK.LANTERN); }
  b.row(1, 7, -2, BLOCK.WATER);
  b.row(1, 7, -1, BLOCK.WATER);
}

function pool(b) {
  b.row(1, 11, 0, BLOCK.STONE);
  for (const x of [1, 11]) b.col(x, -3, -1, BLOCK.STONE);
  for (let y = -3; y <= -1; y++) b.row(2, 10, y, BLOCK.WATER);
  // Outside the wall: a ladder in it would let the water out.
  b.ladder(0, -4, -1);
  b.ladder(12, -4, -1);
}

function campfire(b) {
  b.row(0, 8, 0, BLOCK.PLANKS);
  b.set(0, -1, BLOCK.WOOD); b.wall(0, -1, 1);
  b.set(8, -1, BLOCK.WOOD); b.wall(8, -1, 1);
  b.set(4, -1, BLOCK.CAMPFIRE);
}

function bridge(b) {
  b.row(0, 12, 0, BLOCK.PLANKS);
  for (let x = 0; x <= 12; x += 3) { b.set(x, -1, BLOCK.FENCE); b.set(x, -2, BLOCK.TORCH); }
}

export const FUN = [
  entry({ id: 'fountain', name: 'Fountain', group: G, icon: '⛲', line: 'A brick basin with lanterns' }, fountain),
  entry({ id: 'swimming-pool', name: 'Swimming Pool', group: G, icon: '🏊', line: 'Climb the ladder and splash' }, pool),
  entry({ id: 'campfire-circle', name: 'Campfire Circle', group: G, icon: '🔥', line: 'A warm fire between two logs' }, campfire),
  // Meant to span a gap, so it is never settled into one.
  entry({ id: 'bridge', name: 'Bridge', group: G, icon: '🌉', line: 'Thirteen planks across a gap', snapToGround: false }, bridge),
];
