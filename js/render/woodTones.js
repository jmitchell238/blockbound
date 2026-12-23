/**
 * The colors each kind of wood is painted in, one row each. `tones` paint the
 * furniture (the painters read WOOD), `planks` and `bark` the blocks, `edge` the
 * rounded rim of the planks, `wall` the back wall (dark, lit, seam), `leaf` the
 * sapling.
 */
export const ART = {
  oak: {
    tones: { hi: '#efcc92', light: '#d9a865', base: '#bd8748', shade: '#96652f', deep: '#653d22', board: '#e0b878', boardHi: '#f2d29a', boardLine: '#c99c5c' },
    planks: { gap: '#96652f', boards: ['#bd8748', '#c49050', '#b57f42'], lit: '#d9a865', grain: 'rgba(122,78,34,0.55)', nail: '#6d4520' },
    bark: { colors: ['#875530', 'rgba(75,44,20,0.62)', 'rgba(178,120,70,0.6)', '#a9713f', '#4b2c14'] },
    edge: { line: '#5e3d18', rim: 'rgba(240,200,130,0.8)' },
    wall: ['#66482a', '#72522f', '#3d2915'],
    piece: { post: '#8a5c30', rail: '#a8763f', skirt: '#d9a865', face: '#9a7446', seam: '#5a3d20' },
  },
  birch: {
    tones: { hi: '#fffae4', light: '#f4e8c2', base: '#ddc995', shade: '#b5a06a', deep: '#776340', board: '#eedfb0', boardHi: '#fbf0ca', boardLine: '#cbb47c' },
    planks: { gap: '#a8925e', boards: ['#e4d3a4', '#ebdcb0', '#dbc894'], lit: '#f8edc8', grain: 'rgba(150,128,82,0.45)', nail: '#8a744a', fleck: 'rgba(96,78,48,0.55)' },
    bark: { style: 'birch', colors: ['#e4e0d2', 'rgba(150,146,134,0.45)', 'rgba(255,255,250,0.7)', '#3a342c', '#1e1a16'] },
    edge: { line: '#6e5c34', rim: 'rgba(255,250,220,0.9)' },
    wall: ['#a28c62', '#b09a6e', '#6a5838'],
    leaf: { leaf: '#86b23a', lit: '#c4de62', bark: '#e8e4d6' },
  },
  pine: {
    tones: { hi: '#f7b078', light: '#e8894a', base: '#c96430', shade: '#9c4722', deep: '#6a2c15', board: '#ee9c5c', boardHi: '#f9ba80', boardLine: '#c4682e' },
    planks: { gap: '#8a3c1c', boards: ['#c96430', '#d16c34', '#bc5a2a'], lit: '#e8894a', grain: 'rgba(112,46,18,0.55)', nail: '#6a2c15' },
    bark: { colors: ['#b85c2c', 'rgba(110,44,16,0.68)', 'rgba(238,150,84,0.7)', '#d87c42', '#6e2e12'] },
    edge: { line: '#571f0c', rim: 'rgba(250,170,115,0.8)' },
    wall: ['#7e3c1c', '#8c4522', '#4a1f0c'],
    piece: { face: '#b05a2c', seam: '#63280f' },
    leaf: { conifer: true, leaf: '#6a9030', lit: '#96bc48', bark: '#b4582a' },
  },
  spruce: {
    tones: { hi: '#a88c7c', light: '#866858', base: '#66493d', shade: '#4a332c', deep: '#2e1e1a', board: '#8c6e5e', boardHi: '#a68878', boardLine: '#63483c' },
    planks: { gap: '#3a2822', boards: ['#66493d', '#6e5042', '#5d4238'], lit: '#83655a', grain: 'rgba(36,24,20,0.6)', nail: '#2e1e1a' },
    bark: { colors: ['#48301f', 'rgba(24,14,8,0.7)', 'rgba(120,88,64,0.55)', '#6a4a32', '#22140a'] },
    edge: { line: '#22140f', rim: 'rgba(176,146,130,0.75)' },
    wall: ['#40302a', '#4a3831', '#22160f'],
    piece: { face: '#584036', seam: '#2a1b16' },
    leaf: { conifer: true, leaf: '#1f5652', lit: '#33786e', bark: '#48301f' },
  },
  palm: {
    tones: { hi: '#f4e29c', light: '#dcc470', base: '#bda04e', shade: '#917834', deep: '#5c4a1e', board: '#d2b964', boardHi: '#e8d488', boardLine: '#a88c3e' },
    planks: { gap: '#7e6628', boards: ['#bda04e', '#c6a956', '#b29546'], lit: '#dcc470', grain: 'rgba(108,84,26,0.5)', nail: '#5c4a1e', fiber: 'rgba(92,70,20,0.6)' },
    bark: { style: 'ring', colors: ['#a5895a', 'rgba(84,62,32,0.75)', 'rgba(222,196,140,0.75)', '#8a6e42', '#4e3a1c'] },
    edge: { line: '#564414', rim: 'rgba(250,232,160,0.8)' },
    wall: ['#766230', '#846e38', '#46381a'],
    leaf: { frond: true, leaf: '#3f8a30', lit: '#7cc44e', bark: '#a5895a' },
  },
  maple: {
    tones: { hi: '#ee9a5e', light: '#c85c32', base: '#a23c22', shade: '#7a2818', deep: '#4a140c', board: '#b85030', boardHi: '#d67044', boardLine: '#8c321e' },
    planks: { gap: '#5e1a10', boards: ['#a23c22', '#aa4426', '#963420'], lit: '#cc6034', grain: 'rgba(255,170,80,0.38)', nail: '#4a140c' },
    bark: { style: 'ridge', colors: ['#80776c', 'rgba(52,44,38,0.8)', 'rgba(188,180,166,0.75)', '#5e554c', '#332c26'] },
    edge: { line: '#40100a', rim: 'rgba(244,150,96,0.8)' },
    wall: ['#62241a', '#6e2a1e', '#36100a'],
    leaf: { leaf: '#ac302a', lit: '#ee7450', bark: '#80776c' },
  },
  cherry: {
    tones: { hi: '#f4cac4', light: '#da9a94', base: '#bc7474', shade: '#935254', deep: '#5e3034', board: '#cc8886', boardHi: '#e2a6a2', boardLine: '#a66264' },
    planks: { gap: '#84484c', boards: ['#bc7474', '#c47e7c', '#b26a6c'], lit: '#da9a94', grain: 'rgba(120,56,64,0.45)', nail: '#5e3034' },
    bark: { style: 'smooth', colors: ['#4e3034', 'rgba(30,14,18,0.5)', 'rgba(150,100,104,0.45)', '#b08086', '#24100e'] },
    edge: { line: '#4e2428', rim: 'rgba(250,200,196,0.85)' },
    wall: ['#74444a', '#804c52', '#44262a'],
    leaf: { leaf: '#e890b0', lit: '#ffd4e4', bark: '#4e3034' },
  },
};
export const TONES = Object.fromEntries(Object.entries(ART).map(([wood, art]) => [wood, art.tones]));

export let WOOD = TONES.oak;

/** Run a painter with another wood's colors. */
export function inTone(wood, paint) {
  const before = WOOD;
  WOOD = TONES[wood] || TONES.oak;
  try {
    return paint();
  } finally {
    WOOD = before;
  }
}
