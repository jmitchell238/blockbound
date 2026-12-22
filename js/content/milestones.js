/** One-time achievements: the banner's name, a plain line, and a picture from the game's own icons. */
import { BLOCK } from './blocks.js';

export const ACHIEVEMENTS = [
  ['first_mine', 'First block mined!', 'You dug your first block.', BLOCK.DIRT],
  ['first_craft', 'First craft!', 'You made something new.', BLOCK.PLANKS],
  ['first_tool', 'Tool time!', 'You made a tool.', 'wood_pick'],
  ['first_torch', 'Let there be light!', 'You put up a torch.', BLOCK.TORCH],
  ['first_lantern', 'Hanging lantern!', 'You hung up a lantern.', BLOCK.LANTERN],
  ['first_bed', 'Home sweet bed!', 'You set up a bed.', BLOCK.BED],
  ['first_furnace', 'Fired up the furnace!', 'You put down a furnace.', BLOCK.FURNACE],
  ['first_campfire', 'Warmth!', 'You warmed up by a campfire.', BLOCK.CAMPFIRE],
  ['first_platform', 'Skywalk ready!', 'You built a platform.', BLOCK.PLATFORM],
  ['first_boat', 'Set sail!', 'You went out in a boat.', 'boat'],
  ['fed', 'A proper meal!', 'You ate some good food.', 'bread'],
  ['survived_night', 'Survived the night!', 'You made it to morning.', BLOCK.LEAVES],
  ['deep_dig', 'Deep underground', 'You dug far down.', BLOCK.STONE],
  ['loop', 'All the way round!', 'You walked around the whole world.', BLOCK.GRASS],
  ['first_sword', 'Armed and ready!', 'You got a sword.', 'wood_sword'],
  ['first_kill', 'Monster down!', 'You beat a monster.', 'iron_sword'],
  ['first_crop', 'First harvest!', 'You picked a crop you grew.', 'wheat'],
  ['first_tame', 'A new friend!', 'You tamed an animal.', 'egg'],
  ['donkey_ride', 'Giddy up!', 'You rode a donkey.', 'carrot'],
  ['full_armor', 'Knight in armor!', 'You wore a full set of armor.', 'iron_chestplate'],
  ['heart_crystal', 'Big heart!', 'You got one more heart.', 'heart_crystal'],
  ['first_hook', 'Up you go!', 'You swung up on a Grappling Hook.', 'grapple_hook'],
  ['double_jump', 'Jumping on clouds!', 'You jumped again in the air.', 'cloud_boots'],
  ['treasure', 'Treasure hunter!', 'You opened a treasure chest.', BLOCK.CHEST],
  ['first_portal', 'Portal maker!', 'You made a portal of your own.', BLOCK.PORTAL],
  ['portal_travel', 'Whoosh!', 'You traveled by portal.', BLOCK.PORTAL],
  ['back_wall', 'Four walls!', 'You built with back walls.', 'wall_wood'],
  ['gold_bed', 'Sleeping like a king!', 'You slept in a Gold Bed.', BLOCK.GOLD_BED],
  ['magma_return', 'There and back!', 'You saw the magma and came home.', BLOCK.MAGMA],
  ['first_villager', 'A new neighbor!', 'A villager moved into your house.', BLOCK.HOUSE_SIGN],
  ['all_villagers', 'A whole village!', 'All four villagers have moved in.', BLOCK.HOUSE_SIGN],
].map(([id, name, line, icon]) => ({ id, name, line, icon }));

export const MILESTONES = Object.fromEntries(ACHIEVEMENTS.map(a => [a.id, a.name]));
