/** Spawn eggs: one for every creature. Creative only; not the food `egg`. Pure. */
const make = (kind, family, name, info, hatched) => ({
  kind, family, name: name + ' Spawn Egg', info, said: hatched, called: name,
});

/** Animals first, then mobs: this is the order in the Creative window. */
export const SPAWN_EGGS = {
  spawn_sheep: make('sheep', 'animal', 'Sheep', 'Hatches a sheep', 'A sheep hatched!'),
  spawn_chicken: make('chicken', 'animal', 'Chicken', 'Hatches a chicken', 'A chicken hatched!'),
  spawn_cow: make('cow', 'animal', 'Cow', 'Hatches a cow', 'A cow hatched!'),
  spawn_donkey: make('donkey', 'animal', 'Donkey', 'Hatches a donkey', 'A donkey hatched!'),
  spawn_redpanda: make('redpanda', 'animal', 'Red Panda', 'Hatches a red panda', 'A red panda hatched!'),
  spawn_rabbit: make('rabbit', 'rabbit', 'Rabbit', 'Hatches a rabbit', 'A rabbit hatched!'),
  spawn_fish_silver: make('silver', 'fish', 'Silver Fish', 'Tap water to hatch it', 'A silver fish splashed in!'),
  spawn_fish_orange: make('orange', 'fish', 'Orange Fish', 'Tap water to hatch it', 'An orange fish splashed in!'),
  spawn_fish_blue: make('blue', 'fish', 'Big Blue Fish', 'Tap water to hatch it', 'A big blue fish splashed in!'),
  spawn_wolf: make('wolf', 'mob', 'Wolf', 'Wolves bite!', 'A wolf hatched. Wolves bite!'),
  spawn_zombie: make('zombie', 'mob', 'Zombie', 'Zombies grab!', 'A zombie hatched. Watch out!'),
  spawn_skeleton: make('skeleton', 'mob', 'Skeleton', 'Skeletons fight!', 'A skeleton hatched. Watch out!'),
};
export const SPAWN_EGG_IDS = Object.keys(SPAWN_EGGS);
export const isSpawnEgg = (id) => typeof id === 'string' && Object.hasOwn(SPAWN_EGGS, id);
