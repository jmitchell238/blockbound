/** Who can move in, what brings them, what they say and what they trade. Pure data. */
import { BLOCK } from './blocks.js';

/** Blocks put down before the Builder comes. */
export const BUILDER_BLOCKS = 100;

const has = (meta, ...ids) => ids.some(id => !!(meta.known && meta.known[id]));

export const VILLAGERS = [
  {
    kind: 'farmer', name: 'Sam', job: 'Farmer', wants: 'pick a crop',
    ready: (meta) => !!(meta.milestones && meta.milestones.first_crop),
    lines: ['The soil feels good today.', 'I love watching things grow.', 'Water helps your crops grow faster.', 'It is nice to see you!'],
    trades: [
      { give: ['apple', 2], get: ['seed_wheat', 3] },
      { give: ['wheat', 3], get: ['seed_carrot', 2] },
      { give: ['carrot', 4], get: ['wheat', 3] },
      // Worlds made before there were pines have none to start from.
      { give: ['apple', 3], turns: ['sapling_pine', 'sapling_birch', 'sapling_maple'] },
    ],
    look: { hair: 2, shirt: 2, trousers: 2, boots: 1, hat: 2, hatColour: 2 },
    skin: 1, bib: '#4373b8',
  },
  {
    kind: 'miner', name: 'Robin', job: 'Miner', wants: 'dig some iron',
    ready: (meta) => has(meta, BLOCK.IRON, 'iron_ingot'),
    lines: ['Always carry a torch.', 'I found a shiny rock today!', 'Dig carefully down there.', 'Iron hides deep in the stone.'],
    trades: [
      { give: [BLOCK.STONE, 12], get: [BLOCK.COAL, 3] },
      { give: [BLOCK.COAL, 6], get: [BLOCK.IRON, 2] },
      { give: [BLOCK.PLANKS, 8], get: [BLOCK.TORCH, 6] },
    ],
    look: { hair: 1, shirt: 7, trousers: 1, boots: 1 },
    skin: 2, helmet: true,
  },
  {
    kind: 'baker', name: 'Max', job: 'Baker', wants: 'cook some food',
    ready: (meta) => !!(meta.villagers && meta.villagers.cooked) || has(meta, 'soup', 'pie', 'cooked_egg', 'stew'),
    lines: ['Fresh food makes a good day.', 'Something smells tasty!', 'Would you like a snack?', 'Sharing food is kind.'],
    trades: [
      { give: ['apple', 3], get: ['bread', 1] },
      { give: ['carrot', 4], get: ['soup', 1] },
      { give: ['egg', 4], get: ['pie', 1] },
    ],
    look: { hair: 3, shirt: 6, trousers: 7, boots: 1 },
    skin: 0, chef: true, bib: '#f6f3ea',
  },
  {
    kind: 'builder', name: 'Jo', job: 'Builder', wants: 'place 100 blocks',
    ready: (meta) => !!(meta.villagers && meta.villagers.placed >= BUILDER_BLOCKS),
    lines: ['A good house starts with a strong floor.', 'What will you build next?', 'I like your work!', 'Lamps make a room cozy.'],
    trades: [
      { give: [BLOCK.CLAY, 4], get: [BLOCK.RED_TILE, 6] },
      { give: [BLOCK.WOOD, 6], get: ['wool', 2] },
      { give: [BLOCK.PLANKS, 6], get: [BLOCK.WALL_LAMP, 1] },
      { give: [BLOCK.LEAVES, 6], turns: ['sapling_spruce', 'sapling_palm', 'sapling_cherry'] },
    ],
    look: { hair: 4, shirt: 3, trousers: 3, boots: 5, hat: 1, hatColour: 3 },
    skin: 3, bib: '#8a5a2e',
  },
];

export const villagerOf = (kind) => VILLAGERS.find(v => v.kind === kind) || null;

/*
 * A trade with `turns` gives one of the next thing in its list each day. It goes
 * by the world's day number alone, so it is the same for everybody and after loading.
 */
export function tradeOn(t, day) {
  if (!t.turns) return t;
  const on = (d) => [t.turns[d % t.turns.length], 1];
  return { give: t.give, get: on(day), next: on(day + 1) };
}

/** Every plain trade a list can ever offer. */
export const everyTrade = (trades) => trades.flatMap(t => (t.turns ? t.turns.map((_, day) => tradeOn(t, day)) : [t]));
