/** The people of the Bamboo Forest villages: names, clothes, words and trades. Pure data. */
import { BLOCK } from './blocks.js';

const FIRST = ['Jade', 'Plum', 'Lotus', 'Cloud', 'Crane', 'Willow', 'Moon', 'Peach', 'Bamboo', 'Orchid'];
const LAST = ['Village', 'Spring', 'Garden', 'Hill', 'Pond', 'Bridge'];
export const eastVillageNames = () => FIRST.flatMap(a => LAST.map(b => a + ' ' + b));

/** Everyday given names from China, Japan, Korea and Vietnam. */
export const EAST_NAMES = ['Mei', 'Jun', 'Hana', 'Min', 'Linh', 'Wei', 'Yuki', 'Ji-ho', 'Lan', 'Haruto',
  'Xiu', 'Minh', 'Sora', 'Seo-yeon', 'Bao', 'Ren', 'Lin', 'An', 'Aiko', 'Joon', 'Yan', 'Kenji', 'Hui', 'Thu',
  'Nari', 'Tao', 'Rin', 'Duc', 'Yun', 'Sakura'];

/**
 * Clothes and faces. skin, hair and style are choices from interact/look.js;
 * robe and trim are the cross-collared robe; hat is the wide straw one.
 */
export const EAST_LOOKS = [
  { skin: 0, hair: 1, style: 7, robe: '#3f6f9e', trim: '#f4ead2', face: 1 },
  { skin: 2, hair: 1, style: 1, robe: '#4f8a62', trim: '#e8c46a', hat: true },
  { skin: 1, hair: 4, style: 5, robe: '#b4544c', trim: '#f4ead2', face: 1, extra: 3 },
  { skin: 3, hair: 1, style: 0, robe: '#6a5a8c', trim: '#d9e4ea' },
  { skin: 2, hair: 5, style: 7, robe: '#7a6248', trim: '#e9dfc6', extra: 2 },
  { skin: 0, hair: 1, style: 6, robe: '#d08a3c', trim: '#5a3426', face: 1 },
  { skin: 1, hair: 1, style: 1, robe: '#46606c', trim: '#c9584a' },
  { skin: 3, hair: 4, style: 4, robe: '#3f8a86', trim: '#f4ead2', face: 1, hat: true },
  { skin: 2, hair: 5, style: 1, robe: '#8c4a5c', trim: '#e8c46a', hat: true },
  { skin: 0, hair: 4, style: 8, robe: '#5c7a3c', trim: '#f4ead2', extra: 2 },
];

export const EAST_LINES = [
  'The bamboo sings when the wind comes.',
  'Sit by the pond with me a while.',
  'Red pandas love fresh bamboo.',
  'We light the lanterns at dusk.',
  'Welcome! You are our guest.',
];

export const EAST_TRADES = {
  farmer: [
    { give: ['wheat', 3], get: [BLOCK.BAMBOO, 6] },
    { give: ['apple', 2], get: ['seed_wheat', 3] },
    { give: [BLOCK.BAMBOO, 4], get: ['carrot', 2] },
    { give: ['apple', 3], turns: ['sapling_pine', 'sapling_birch', 'sapling_maple'] },
  ],
  miner: [
    { give: [BLOCK.STONE, 8], get: [BLOCK.STONE_LANTERN, 1] },
    { give: [BLOCK.COAL, 6], get: [BLOCK.IRON, 2] },
    { give: [BLOCK.BAMBOO, 8], get: [BLOCK.TORCH, 6] },
  ],
  baker: [
    { give: ['apple', 3], get: ['bread', 1] },
    { give: ['carrot', 4], get: ['soup', 1] },
    { give: [BLOCK.BAMBOO, 8], get: ['pie', 1] },
  ],
  builder: [
    { give: [BLOCK.BAMBOO, 6], get: [BLOCK.PAPER_LANTERN, 2] },
    { give: [BLOCK.CLAY, 4], get: [BLOCK.JADE_ROOF, 6] },
    { give: [BLOCK.CLAY, 4], get: [BLOCK.SLATE_ROOF, 6] },
    { give: [BLOCK.BAMBOO, 8], turns: ['sapling_spruce', 'sapling_palm', 'sapling_cherry'] },
  ],
};
