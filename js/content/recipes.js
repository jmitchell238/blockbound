import { BLOCK, COLORS, STAINED, SHAPE_MATS, WOODS, inWood, woodOf } from './blocks.js';
import { WALL_TYPES } from './walls.js';

/** Furnace smelts (ore → ingot). Needs coal fuel in inventory when crafting at furnace. */
export const SMELTS = [
  { in: BLOCK.IRON, out: 'iron_ingot', fuel: BLOCK.COAL },
  { in: BLOCK.GOLD, out: 'gold_ingot', fuel: BLOCK.COAL },
  { in: BLOCK.COPPER, out: 'copper_ingot', fuel: BLOCK.COAL },
  { in: BLOCK.SAND, out: BLOCK.GLASS, fuel: BLOCK.COAL, outCount: 1 },
  { in: BLOCK.CLAY, out: BLOCK.BRICK, fuel: BLOCK.COAL, outCount: 1 },
];

/** An ingredient that must be just that wood, not any. */
const OWN = true;

/** Crafting recipes. station: 'hand' | 'workbench' | 'bench2' | 'bench3' | 'furnace' | 'cook' (campfire or furnace).
 * bench2 and bench3 need a Workbench of that level or higher. */
export const RECIPES = [
  { id: 'planks', name: 'Planks ×4', station: 'hand', in: [[BLOCK.WOOD, 1, OWN]], out: [BLOCK.PLANKS, 4] },
  { id: 'stick', name: 'Sticks ×4', station: 'hand', in: [[BLOCK.PLANKS, 1]], out: ['stick', 4] },
  { id: 'torch', name: 'Torch ×4', station: 'hand', in: [['stick', 1], [BLOCK.COAL, 1]], out: [BLOCK.TORCH, 4] },
  { id: 'lantern', name: 'Lantern', station: 'workbench', in: [['iron_ingot', 1], [BLOCK.TORCH, 1], [BLOCK.GLASS, 1]], out: [BLOCK.LANTERN, 1] },
  { id: 'ladder', name: 'Ladder ×4', station: 'hand', in: [['stick', 3]], out: [BLOCK.LADDER, 4] },
  { id: 'platform', name: 'Platform ×4', station: 'hand', in: [[BLOCK.PLANKS, 1, OWN]], out: [BLOCK.PLATFORM, 4] },
  { id: 'workbench', name: 'Workbench', station: 'hand', in: [[BLOCK.PLANKS, 4]], out: [BLOCK.WORKBENCH, 1] },
  { id: 'chest', name: 'Chest', station: 'hand', in: [[BLOCK.PLANKS, 6, OWN]], out: [BLOCK.CHEST, 1] },
  { id: 'door', name: 'Door', station: 'hand', in: [[BLOCK.PLANKS, 6, OWN]], out: [BLOCK.DOOR, 1] },
  { id: 'sign', name: 'Sign ×2', station: 'hand', in: [[BLOCK.PLANKS, 4, OWN], ['stick', 1]], out: [BLOCK.SIGN, 2] },
  { id: 'house_sign', name: 'House Sign', station: 'hand', in: [[BLOCK.PLANKS, 2, OWN], ['stick', 1]], out: [BLOCK.HOUSE_SIGN, 1] },
  { id: 'fence', name: 'Fence ×4', station: 'hand', in: [[BLOCK.PLANKS, 2, OWN], ['stick', 2]], out: [BLOCK.FENCE, 4] },
  { id: 'table', name: 'Table', station: 'hand', in: [[BLOCK.PLANKS, 3, OWN], ['stick', 2]], out: [BLOCK.TABLE, 1] },
  { id: 'chair', name: 'Chair', station: 'hand', in: [[BLOCK.PLANKS, 2, OWN], ['stick', 2]], out: [BLOCK.CHAIR, 1] },
  { id: 'shelf', name: 'Shelf ×2', station: 'hand', in: [[BLOCK.PLANKS, 2, OWN], ['stick', 1]], out: [BLOCK.SHELF, 2] },
  { id: 'plant_pot', name: 'Plant Pot', station: 'hand', in: [[BLOCK.CLAY, 2]], out: [BLOCK.PLANT_POT, 1] },
  { id: 'banner', name: 'Banner', station: 'hand', in: [['wool', 1], ['stick', 1]], out: [BLOCK.BANNER, 1] },
  { id: 'picture', name: 'Picture Frame', station: 'hand', in: [['stick', 4], [BLOCK.LEAVES, 1]], out: [BLOCK.PICTURE, 1] },
  { id: 'rug', name: 'Rug ×2', station: 'hand', in: [['wool', 1]], out: [BLOCK.RUG, 2] },
  { id: 'pillar', name: 'Pillar ×2', station: 'workbench', in: [[BLOCK.STONE, 2]], out: [BLOCK.PILLAR, 2] },
  { id: 'vine', name: 'Vine ×3', station: 'hand', in: [[BLOCK.LEAVES, 3]], out: [BLOCK.VINE, 3] },
  { id: 'wall_lamp', name: 'Wall Lamp', station: 'hand', in: [[BLOCK.TORCH, 1], [BLOCK.PLANKS, 1]], out: [BLOCK.WALL_LAMP, 1] },
  { id: 'candle', name: 'Candle ×2', station: 'hand', in: [[BLOCK.TORCH, 1], [BLOCK.CLAY, 1]], out: [BLOCK.CANDLE, 2] },
  ...COLORS.map((c, i) => ({ id: c.key.toLowerCase() + '_wool', name: c.name + ' Wool ×2', station: 'hand',
    in: [['wool', 1], [c.from, 1]], out: [BLOCK.RED_WOOL + i, 2] })),
  ...COLORS.map((c, i) => ({ id: c.key.toLowerCase() + '_tile', name: c.name + ' Tile ×4', station: 'hand',
    in: [[BLOCK.CLAY, 2], [c.from, 1]], out: [BLOCK.RED_TILE + i, 4] })),
  { id: 'campfire', name: 'Campfire', station: 'hand', in: [['stick', 4], [BLOCK.COAL, 1]], out: [BLOCK.CAMPFIRE, 1] },
  { id: 'bed', name: 'Bed', station: 'workbench', in: [[BLOCK.PLANKS, 3, OWN], [BLOCK.LEAVES, 3]], out: [BLOCK.BED, 1] },
  { id: 'soft_bed', name: 'Soft Bed', station: 'workbench', in: [['wool', 3], [BLOCK.PLANKS, 3]], out: [BLOCK.SOFT_BED, 1] },
  { id: 'gold_bed', name: 'Gold Bed', station: 'workbench', in: [['gold_ingot', 2], ['wool', 3], [BLOCK.PLANKS, 3]], out: [BLOCK.GOLD_BED, 1] },
  { id: 'furnace', name: 'Furnace', station: 'workbench', in: [[BLOCK.STONE, 8]], out: [BLOCK.FURNACE, 1] },
  // Gold first: finding the first ingot is what reveals it.
  { id: 'portal', name: 'Portal', station: 'workbench', in: [['gold_ingot', 2], [BLOCK.STONE, 8], [BLOCK.GLASS, 2]], out: [BLOCK.PORTAL, 1] },
  { id: 'boat', name: 'Boat', station: 'workbench', in: [[BLOCK.PLANKS, 5]], out: ['boat', 1] },
  { id: 'fishing_rod', name: 'Fishing Rod', station: 'workbench', in: [['wool', 2], ['stick', 3]], out: ['fishing_rod', 1] },
  { id: 'bucket', name: 'Bucket', station: 'workbench', in: [['iron_ingot', 3]], out: ['bucket', 1] },
  { id: 'bucket_water', name: 'Water Bucket', station: 'hand', in: [], out: ['bucket_water', 1], hidden: true },
  { id: 'wood_pick', name: 'Wood Pickaxe', station: 'workbench', in: [[BLOCK.PLANKS, 3], ['stick', 2]], out: ['wood_pick', 1] },
  { id: 'wood_axe', name: 'Wood Axe', station: 'workbench', in: [[BLOCK.PLANKS, 3], ['stick', 2]], out: ['wood_axe', 1] },
  { id: 'wood_shovel', name: 'Wood Shovel', station: 'workbench', in: [[BLOCK.PLANKS, 1], ['stick', 2]], out: ['wood_shovel', 1] },
  { id: 'wood_sword', name: 'Wood Sword', station: 'workbench', in: [[BLOCK.PLANKS, 2], ['stick', 1]], out: ['wood_sword', 1] },
  { id: 'stone_pick', name: 'Stone Pickaxe', station: 'workbench', in: [[BLOCK.STONE, 3], ['stick', 2]], out: ['stone_pick', 1] },
  { id: 'stone_axe', name: 'Stone Axe', station: 'workbench', in: [[BLOCK.STONE, 3], ['stick', 2]], out: ['stone_axe', 1] },
  { id: 'stone_shovel', name: 'Stone Shovel', station: 'workbench', in: [[BLOCK.STONE, 1], ['stick', 2]], out: ['stone_shovel', 1] },
  { id: 'stone_sword', name: 'Stone Sword', station: 'workbench', in: [[BLOCK.STONE, 2], ['stick', 1]], out: ['stone_sword', 1] },
  { id: 'iron_pick', name: 'Iron Pickaxe', station: 'workbench', in: [['iron_ingot', 3], ['stick', 2]], out: ['iron_pick', 1] },
  { id: 'iron_axe', name: 'Iron Axe', station: 'workbench', in: [['iron_ingot', 3], ['stick', 2]], out: ['iron_axe', 1] },
  { id: 'iron_shovel', name: 'Iron Shovel', station: 'workbench', in: [['iron_ingot', 1], ['stick', 2]], out: ['iron_shovel', 1] },
  { id: 'iron_sword', name: 'Iron Sword', station: 'workbench', in: [['iron_ingot', 2], ['stick', 1]], out: ['iron_sword', 1] },
  { id: 'gold_pick', name: 'Gold Pickaxe', station: 'workbench', in: [['gold_ingot', 3], ['stick', 2]], out: ['gold_pick', 1] },
  ...['copper', 'iron', 'gold'].flatMap(m => [['helmet', 4], ['chestplate', 6], ['leggings', 5], ['boots', 3]].map(([p, n]) => ({
    id: m + '_' + p, name: m[0].toUpperCase() + m.slice(1) + ' ' + p[0].toUpperCase() + p.slice(1),
    station: 'workbench', in: [[m + '_ingot', n]], out: [m + '_' + p, 1],
  }))),
  { id: 'grapple_hook', name: 'Grappling Hook', station: 'workbench', in: [['iron_ingot', 4], ['wool', 3]], out: ['grapple_hook', 1] },
  { id: 'glow_helmet', name: 'Glow Helmet', station: 'workbench', in: [['gold_ingot', 1], [BLOCK.LANTERN, 1], ['copper_ingot', 4]], out: ['glow_helmet', 1] },
  { id: 'cloud_boots', name: 'Cloud Boots', station: 'workbench', in: [['gold_ingot', 2], ['wool', 6]], out: ['cloud_boots', 1] },
  { id: 'bread', name: 'Bread', station: 'hand', in: [['apple', 2], [BLOCK.LEAVES, 1]], out: ['bread', 1] },
  { id: 'stew', name: 'Hearty Stew', station: 'furnace', in: [['apple', 2], [BLOCK.CLAY, 1], [BLOCK.COAL, 1]], out: ['stew', 1] },
  { id: 'bread_wheat', name: 'Wheat Bread', station: 'cook', in: [['wheat', 3]], out: ['bread', 1] },
  { id: 'soup', name: 'Carrot Soup', station: 'cook', in: [['carrot', 3]], out: ['soup', 1] },
  { id: 'pie', name: 'Pumpkin Pie', station: 'cook', in: [['pumpkin', 1], ['wheat', 2]], out: ['pie', 1] },
  { id: 'cooked_egg', name: 'Cooked Egg', station: 'cook', in: [['egg', 1]], out: ['cooked_egg', 1] },
  { id: 'cooked_fish', name: 'Cooked Fish', station: 'cook', in: [['fish', 1]], out: ['cooked_fish', 1] },
  { id: 'smelt_iron', name: 'Iron Ingot', station: 'furnace', in: [[BLOCK.IRON, 1], [BLOCK.COAL, 1]], out: ['iron_ingot', 1] },
  { id: 'smelt_gold', name: 'Gold Ingot', station: 'furnace', in: [[BLOCK.GOLD, 1], [BLOCK.COAL, 1]], out: ['gold_ingot', 1] },
  { id: 'smelt_copper', name: 'Copper Ingot', station: 'furnace', in: [[BLOCK.COPPER, 1], [BLOCK.COAL, 1]], out: ['copper_ingot', 1] },
  { id: 'glass', name: 'Glass', station: 'furnace', in: [[BLOCK.SAND, 1], [BLOCK.COAL, 1]], out: [BLOCK.GLASS, 1] },
  { id: 'brick', name: 'Brick', station: 'furnace', in: [[BLOCK.CLAY, 1], [BLOCK.COAL, 1]], out: [BLOCK.BRICK, 1] },
  { id: 'sandstone', name: 'Sandstone', station: 'hand', in: [[BLOCK.SAND, 1]], out: [BLOCK.SANDSTONE, 1] },
  // Two shapes from one block: nothing gained, nothing lost.
  ...SHAPE_MATS.map((m, i) => ({ id: m.name.toLowerCase() + '_half', name: m.name + ' Half Block ×2', station: 'hand',
    in: [[m.from, 1, m.from === BLOCK.PLANKS]], out: [BLOCK.HALF_WOOD + i, 2] })),
  ...SHAPE_MATS.map((m, i) => ({ id: m.name.toLowerCase() + '_slope', name: m.name + ' Slope ×2', station: 'hand',
    in: [[m.from, 1, m.from === BLOCK.PLANKS]], out: [BLOCK.SLOPE_WOOD + i, 2] })),
  { id: 'stone_arch', name: 'Stone Arch ×2', station: 'hand', in: [[BLOCK.STONE, 1]], out: [BLOCK.ARCH_STONE, 2] },
  { id: 'brick_arch', name: 'Brick Arch ×2', station: 'hand', in: [[BLOCK.BRICK, 1]], out: [BLOCK.ARCH_BRICK, 2] },
  { id: 'jade_roof', name: 'Jade Roof ×4', station: 'hand', in: [[BLOCK.CLAY, 2], [BLOCK.LEAVES, 2]], out: [BLOCK.JADE_ROOF, 4] },
  { id: 'jade_eave', name: 'Jade Eave ×2', station: 'hand', in: [[BLOCK.JADE_ROOF, 2]], out: [BLOCK.JADE_EAVE, 2] },
  { id: 'jade_tiles', name: 'Jade Roof Tiles', station: 'hand', in: [[BLOCK.JADE_ROOF, 1]], out: [BLOCK.JADE_TILES, 1] },
  { id: 'slate_roof', name: 'Slate Roof ×4', station: 'hand', in: [[BLOCK.CLAY, 2], [BLOCK.STONE, 1]], out: [BLOCK.SLATE_ROOF, 4] },
  { id: 'slate_eave', name: 'Slate Eave ×2', station: 'hand', in: [[BLOCK.SLATE_ROOF, 2]], out: [BLOCK.SLATE_EAVE, 2] },
  { id: 'slate_tiles', name: 'Slate Roof Tiles', station: 'hand', in: [[BLOCK.SLATE_ROOF, 1]], out: [BLOCK.SLATE_TILES, 1] },
  { id: 'roof_ridge', name: 'Roof Ridge ×2', station: 'hand', in: [[BLOCK.CLAY, 1], [BLOCK.STONE, 1]], out: [BLOCK.ROOF_RIDGE, 2] },
  { id: 'plaster', name: 'Plaster ×4', station: 'hand', in: [[BLOCK.CLAY, 1], [BLOCK.SAND, 1]], out: [BLOCK.PLASTER, 4] },
  { id: 'paper_screen', name: 'Paper Screen ×2', station: 'hand', in: [['stick', 2], [BLOCK.LEAVES, 2]], out: [BLOCK.PAPER_SCREEN, 2] },
  { id: 'paper_lantern', name: 'Paper Lantern ×2', station: 'hand', in: [[BLOCK.TORCH, 1], ['stick', 2], ['apple', 1]], out: [BLOCK.PAPER_LANTERN, 2] },
  { id: 'stone_lantern', name: 'Stone Lantern', station: 'workbench', in: [[BLOCK.STONE, 3], [BLOCK.TORCH, 1]], out: [BLOCK.STONE_LANTERN, 1] },
  { id: 'red_post', name: 'Red Post ×4', station: 'hand', in: [[BLOCK.PLANKS, 2], ['apple', 1]], out: [BLOCK.RED_POST, 4] },
  { id: 'red_bridge', name: 'Garden Bridge ×3', station: 'hand', in: [[BLOCK.PLANKS, 3], ['apple', 1]], out: [BLOCK.RED_BRIDGE, 3] },
  { id: 'garden_tree', name: 'Garden Tree Trunk ×2', station: 'hand', in: [['stick', 3], [BLOCK.LEAVES, 1]], out: [BLOCK.GARDEN_TREE, 2] },
  // One front block makes four back walls, so they unlock with the block.
  // The pine and spruce walls are added with the other woods, below.
  ...Object.values(WALL_TYPES).filter(w => woodOf(w.from) === null || woodOf(w.from) === 'oak').map(w => (
    { id: w.item, name: w.name + ' ×4', station: 'hand', in: [[w.from, 1, w.from === BLOCK.PLANKS]], out: [w.item, 4] }
  )),
  ...STAINED.map((c, i) => ({ id: c.key.toLowerCase() + '_glass', name: c.name + ' Glass ×2', station: 'bench2',
    in: [[BLOCK.GLASS, 2], [c.from, 1]], out: [BLOCK.RED_GLASS + i, 2] })),
  { id: 'lamp_post', name: 'Lamp Post', station: 'bench2', in: [['iron_ingot', 1], [BLOCK.TORCH, 1], [BLOCK.STONE, 2]], out: [BLOCK.LAMP_POST, 1] },
  { id: 'trampoline', name: 'Trampoline', station: 'bench2', in: [['copper_ingot', 2], ['wool', 3], [BLOCK.PLANKS, 2]], out: [BLOCK.TRAMPOLINE, 1] },
  { id: 'gold_axe', name: 'Gold Axe', station: 'bench3', in: [['gold_ingot', 3], ['stick', 2]], out: ['gold_axe', 1] },
  { id: 'gold_shovel', name: 'Gold Shovel', station: 'bench3', in: [['gold_ingot', 1], ['stick', 2]], out: ['gold_shovel', 1] },
  { id: 'gold_sword', name: 'Gold Sword', station: 'bench3', in: [['gold_ingot', 2], ['stick', 1]], out: ['gold_sword', 1] },
  { id: 'firework', name: 'Firework ×4', station: 'bench3', in: [['copper_ingot', 1], [BLOCK.COAL, 1], ['stick', 1]], out: ['firework', 4] },
];

// The same things in pine and spruce, each made of its own wood.
const LOGS = { pine: BLOCK.PINE_WOOD, spruce: BLOCK.SPRUCE_WOOD };
const IN_EACH_WOOD = ['planks', 'ladder', 'platform', 'chest', 'door', 'sign', 'house_sign', 'fence', 'table',
  'chair', 'shelf', 'bed', 'wood_half', 'wood_slope', 'wall_wood'];
for (const wood of WOODS.slice(1)) {
  const Wood = wood[0].toUpperCase() + wood.slice(1);
  const planks = inWood(BLOCK.PLANKS, wood);
  for (const of of IN_EACH_WOOD) {
    const r = RECIPES.find(q => q.id === of);
    const name = r.name.startsWith('Wood ') ? Wood + r.name.slice(4) : Wood + ' ' + r.name;
    RECIPES.push({
      id: of + '_' + wood, of, wood, name, station: r.station,
      // A ladder is all sticks in oak, which would not be made of this wood.
      in: of === 'planks' ? [[LOGS[wood], 1, OWN]]
        : of === 'ladder' ? [[planks, 1, OWN], ['stick', 2]]
          : r.in.map(([id, n, own]) => (id === BLOCK.PLANKS ? [planks, n, OWN] : [id, n, own])),
      out: [of === 'wall_wood' ? 'wall_' + wood : inWood(r.out[0], wood), r.out[1]],
    });
  }
}

/** Making a bench better. Not in RECIPES: the bench changes where it stands. */
export const BENCH_UPGRADES = [
  { id: 'bench_up2', name: 'Level 2 Workbench', station: 'workbench', in: [[BLOCK.STONE, 12], ['copper_ingot', 4]], out: [BLOCK.BENCH2, 1], from: BLOCK.WORKBENCH },
  { id: 'bench_up3', name: 'Level 3 Workbench', station: 'bench2', in: [['iron_ingot', 6], ['gold_ingot', 4]], out: [BLOCK.BENCH3, 1], from: BLOCK.BENCH2 },
];
