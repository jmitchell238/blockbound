/** Every cheat does what its words say, and stops when switched off. */
import { load, ok, section, finish, disk, BLOCK, W, Save, GC, Inv, input, world, run, arena, release } from './lib/arena.mjs';

const { CHEATS, SWITCH_IDS, DEFAULT_PINS } = await load('js/content/cheats.js');
const A = await load('js/session/debugActions.js');
const Craft = await load('js/interact/crafting.js');
const { RECIPES } = await load('js/content/recipes.js');
const { unlockedRecipes } = await load('js/interact/unlocks.js');
const { makeAnimal, useAnimal } = await load('js/entities/animals.js');
const { makeMob } = await load('js/entities/mobs.js');
const { isExplored, exploredOf } = await load('js/interact/explored.js');
const { getRenderLight, getLight } = W;
const { plant, cropStage } = await load('js/interact/farming.js');
const { cropFor } = await load('js/content/crops.js').then(m => ({ cropFor: m.cropFor }));

const s = await world('normal');
const on = (...ids) => { Save.setCheatsEnabled(true); for (const id of ids) Save.setCheat(id, true); run(s, 0.05); };
const off = (...ids) => { for (const id of ids) Save.setCheat(id, false); run(s, 0.05); };
const P = () => s.player;

/** Drop him from `high` tiles up and return the hearts it cost. */
function drop(high) {
  const { floor } = arena(s);
  P().y = floor - high;
  P().onGround = false;
  const was = P().hp;
  run(s, 3);
  return was - P().hp;
}
/** How far he walks right in half a second. */
function walk() {
  arena(s);
  run(s, 0.1);
  input.keys = { d: true };
  const from = P().x;
  run(s, 0.5);
  release();
  return P().x - from;
}
/** How high one press of jump takes him. */
function jump() {
  const { floor } = arena(s);
  run(s, 0.3);
  input.keys = { ' ': true };
  run(s, 0.1);
  release();
  let top = P().y;
  for (let i = 0; i < 40; i++) { run(s, 0.05); top = Math.min(top, P().y); }
  run(s, 1);
  return floor - top;
}
/** Seconds of holding on stone `dx` tiles away before it breaks, or null. */
function dig(dx = 2) {
  const { floor, x } = arena(s);
  s.inv.hotbar.fill(null);
  s.inv.selected = 0;
  s.inv.tool = 'hand';
  W.setTile(s.world, x + dx, floor - 1, BLOCK.STONE);
  run(s, 0.1);
  Object.assign(input, { mineTx: x + dx, mineTy: floor - 1, placeTx: x + dx, placeTy: floor - 1, holdMining: true, pointerDown: true });
  for (let t = 0; t < 8; t += 0.05) {
    run(s, 0.05);
    if (W.getTile(s.world, x + dx, floor - 1) === BLOCK.AIR) { release(); return t; }
  }
  release();
  return null;
}

await section('All off: nothing changes', () => {
  ok(!Save.getCheatsEnabled() && SWITCH_IDS.every(id => !Save.getCheat(id)), 'cheats and every switch start off');
  ok(['daytime', 'heal', 'build'].every(id => Save.getCheat(id)) && Save.getPins().join() === DEFAULT_PINS.join(),
    'the three old buttons start on and pinned');
  const none = A.activeSwitches();
  ok(none === A.activeSwitches() && Object.keys(none).length === 0, 'with cheats off nothing is even gathered');
  run(s, 0.1);
  ok(!P().safe && !P().fastDig && P().runBoost === 1 && P().reach === 4.2 && !s.world.bright && !Craft.craftRules.free, 'the player is as ever');
});

await section('Old settings load', () => {
  const lib = JSON.parse(disk['blockbound-library-v1']);
  lib.cheatsEnabled = true;
  lib.cheats = { build: false };
  delete lib.cheatPins;
  delete lib.debugEnabled;
  disk['blockbound-library-v1'] = JSON.stringify(lib);
  Save.loadSave();
  ok(Save.getCheatsEnabled() && !Save.getCheat('build') && Save.getCheat('heal') && Save.getCheat('daytime'), 'old choices are kept');
  ok(SWITCH_IDS.every(id => !Save.isCheatActive(id)), 'no new switch turns on by itself');
  ok(!Save.getDebugEnabled() && Save.getPins().join() === 'daytime,heal,build', 'debug off, usual pins');
  ok(Save.togglePin('gohome') === false && Save.togglePin('heal') && Save.togglePin('gohome') && Save.getPins().join() === 'daytime,build,gohome',
    'three buttons at most can be pinned');
  Save.setCheatsEnabled(false);
});

// Loading the library again left the session's world selected.
await section('Never Get Hurt', () => {
  on('nohurt');
  ok(drop(12) === 0, 'a long fall costs nothing');
  arena(s);
  const z = makeMob('zombie', Math.floor(P().x), P().y);
  z.egg = true;
  z.x = P().x + 0.6;
  s.ents.hostiles.push(z);
  P().invuln = 0;
  run(s, 2);
  ok(P().hp === P().maxHp, 'a zombie cannot hurt him');
  const { x, floor } = arena(s);
  W.setTile(s.world, x, floor - 1, BLOCK.LAVA);
  run(s, 1);
  ok(P().hp === P().maxHp, 'nor can lava');
  W.setTile(s.world, x, floor - 1, BLOCK.AIR);
  off('nohurt');
  ok(drop(12) > 0, 'switched off, a fall hurts again');
});

await section('Never Hungry', () => {
  arena(s);
  on('nohunger');
  P().hunger = 10;
  run(s, 2);
  ok(P().hunger === 100, 'food stays full');
  off('nohunger');
  run(s, 5);
  ok(P().hunger < 100, 'switched off, he gets hungry');
});

await section('Run Fast and High Jump', () => {
  const slow = walk();
  on('runfast');
  const fast = walk();
  off('runfast');
  ok(fast > slow * 1.3, `runs farther (${slow.toFixed(2)} -> ${fast.toFixed(2)})`);
  ok(Math.abs(walk() - slow) < 0.3, 'and walks again when off');
  const low = jump();
  on('highjump');
  const hp = P().maxHp;
  const high = jump();
  ok(high > low * 1.6, `jumps higher (${low.toFixed(2)} -> ${high.toFixed(2)})`);
  ok(P().hp === hp, 'coming down from it does not hurt');
  off('highjump');
  ok(Math.abs(jump() - low) < 0.4, 'and normal when off');
});

await section('Fly', () => {
  const { floor } = arena(s);
  on('fly');
  ok(P().canFly && s.ui.flyButton, 'he may fly and the Fly button is wanted');
  input.flyToggle = true;
  run(s, 0.05);
  input.keys = { w: true };
  run(s, 1);
  release();
  ok(P().flying && P().y < floor - 4, 'he flies up');
  P().y = floor - 14;
  const hp = P().hp;
  off('fly');
  run(s, 3);
  ok(!P().canFly && !P().flying && P().onGround, 'switched off in the air he comes down');
  ok(P().hp === hp, 'without getting hurt');
  input.flyToggle = true;
  run(s, 0.2);
  ok(!P().flying, 'and cannot fly again');
});

await section('No Fall Damage', () => {
  on('nofall');
  ok(drop(14) === 0, 'no damage');
  off('nofall');
  ok(drop(14) > 0, 'damage again when off');
});

await section('Fast Digging and Long Reach', () => {
  const slow = dig();
  on('fastdig');
  const fast = dig();
  off('fastdig');
  ok(slow > 0.6 && fast < 0.3, `stone in ${fast && fast.toFixed(2)}s, not ${slow.toFixed(2)}s`);
  ok(dig() > 0.6, 'slow again when off');
  ok(dig(7) === null, 'seven tiles is out of reach');
  on('longreach');
  ok(dig(7) !== null, 'with Long Reach it can be dug');
  off('longreach');
  ok(dig(7) === null, 'and not when off');
});

/** Put the held block down by tapping; returns how many are left. */
function place() {
  const { floor, x } = arena(s);
  s.inv.hotbar.fill(null);
  s.inv.hotbar[0] = { id: BLOCK.PLANKS, count: 5 };
  s.inv.selected = 0;
  P().placeCooldown = 0;
  input.tapPlace = { tx: x + 2, ty: floor - 1 };
  run(s, 0.05);
  ok(W.getTile(s.world, x + 2, floor - 1) === BLOCK.PLANKS, 'the block is built');
  return s.inv.hotbar[0].count;
}
await section('Endless Blocks', () => {
  on('endless');
  ok(place() === 5, 'nothing is used up');
  off('endless');
  ok(place() === 4, 'used up when off');
});

await section('Tools Never Break', () => {
  const useUp = () => {
    const { floor, x } = arena(s);
    s.inv.hotbar.fill(null);
    s.inv.hotbar[0] = { id: 'wood_pick', count: 1, durability: 1 };
    s.inv.selected = 0;
    Inv.syncEquippedTool(s.inv);
    W.setTile(s.world, x + 2, floor - 1, BLOCK.STONE);
    Object.assign(input, { mineTx: x + 2, mineTy: floor - 1, placeTx: x + 2, placeTy: floor - 1, holdMining: true, pointerDown: true });
    run(s, 3);
    release();
    return s.inv.hotbar[0];
  };
  on('nobreak');
  const kept = useUp();
  ok(kept && kept.durability === 1, 'the pickaxe does not wear');
  off('nobreak');
  const gone = useUp();
  ok(!gone || gone.id !== 'wood_pick', 'it breaks when off');
});

await section('Craft for Free', () => {
  const recipe = RECIPES.find(r => r.id === 'planks');
  s.inv.hotbar.fill(null);
  s.inv.bag.fill(null);
  on('freecraft');
  ok(Craft.craftBatches(s.inv, [], recipe) && Inv.countItem(s.inv, BLOCK.PLANKS) > 0, 'made with empty pockets');
  off('freecraft');
  ok(!Craft.craftBatches(s.inv, [], recipe), 'materials needed again');
});

await section('No Bad Guys', () => {
  arena(s);
  s.timeOfDay = 0;
  const wild = () => s.ents.hostiles.push(makeMob('zombie', Math.floor(P().x) + 8, P().y));
  wild();
  on('nobad');
  ok(s.ents.hostiles.length === 0, 'monsters about are gone');
  for (let i = 0; i < 600; i++) { GC.gameUpdate(0.05); s.timeOfDay = 0; }
  ok(s.ents.hostiles.length === 0, 'and no more come in a night');
  off('nobad');
  wild();
  GC.gameUpdate(0.05);
  ok(s.ents.hostiles.length >= 1, 'they stay when off');
  s.timeOfDay = 0.5;
});

await section('Animals Are Friendly', () => {
  const meet = () => {
    arena(s);
    const wolf = makeMob('wolf', Math.floor(P().x), P().y);
    wolf.egg = true;
    wolf.x = P().x + 0.6;
    s.ents.hostiles.push(wolf);
    run(s, 2);
    return P().maxHp - P().hp;
  };
  on('friendly');
  ok(meet() === 0, 'a wolf does not bite');
  const sheep = makeAnimal('sheep', P().x + 1, P().y);
  s.ents.animals.push(sheep);
  s.inv.hotbar[0] = { id: 'wheat', count: 5 };
  s.inv.selected = 0;
  useAnimal(s.ents, s.world, sheep, s.inv, P());
  ok(sheep.tame, 'one treat makes a friend');
  off('friendly');
  ok(meet() > 0, 'the wolf bites when off');
});

await section('Fast Crops', () => {
  const grow = () => {
    const { floor, x } = arena(s);
    W.setTile(s.world, x + 3, floor, BLOCK.DIRT);
    s.world.meta.crops = Object.create(null);
    plant(s.world, x + 3, floor - 1, 'seed_wheat');
    s.tendT = 0;
    run(s, 8);
    return cropStage(s.world, x + 3, floor - 1);
  };
  const slow = grow();
  on('fastcrops');
  const fast = grow();
  off('fastcrops');
  ok(fast > slow && fast >= 2, `wheat at stage ${fast} instead of ${slow}`);
  ok(grow() === slow, 'ordinary growth when off');
});

await section('Light Up Caves', () => {
  const { floor, x } = arena(s);
  const dark = () => getRenderLight(s.world, x, floor + 2);
  run(s, 0.3);
  const was = dark();
  on('lightcaves');
  ok(was < 15 && dark() === 15, 'deep rock is drawn lit');
  ok(getLight(s.world, x, floor + 2) < 15, 'the rules still see the dark');
  off('lightcaves');
  ok(dark() === was, 'dark again when off');
});

await section('Stop Time', () => {
  arena(s);
  on('stoptime');
  const t = s.timeOfDay;
  const clock = s.world.meta.clock;
  run(s, 3);
  ok(s.timeOfDay === t, 'the sun does not move');
  ok(s.world.meta.clock > clock + 2, 'things still grow');
  off('stoptime');
  run(s, 1);
  ok(s.timeOfDay > t, 'and moves again');
});

await section('Weather', () => {
  arena(s);
  on();
  ok(A.nextWeather(s) === 'rain', 'first tap is rain');
  run(s, 0.1);
  ok(s.ui.precip === 'rain' && s.ui.weather === 1, 'it rains');
  A.nextWeather(s);
  run(s, 0.1);
  ok(s.ui.precip === 'snow' && s.ui.weather === 1, 'then snows');
  A.nextWeather(s);
  run(s, 0.1);
  ok(s.ui.weather === 0, 'then clears');
  A.setWeather(s, 'rain');
  Save.setCheatsEnabled(false);
  run(s, 0.1);
  ok(!s.weatherSet, 'master off gives the sky back');
  Save.setCheatsEnabled(true);
});

await section('Buttons: time, heal, items, hatch, places, map, recipes, monsters', () => {
  arena(s);
  on();
  s.timeOfDay = 0.5;
  GC.cheatSetDaytime();
  ok(s.timeOfDay === 0.75, 'Time of Day steps to evening');
  P().hp = 5;
  P().hunger = 5;
  GC.cheatHealFeed();
  ok(P().hp === P().maxHp && P().hunger === 100, 'Heal & Feed fills both');

  A.openItems(s);
  run(s, 0.1);
  ok(s.ui.creativeOpen, 'Give Items opens the item window in a normal world');
  Save.setCheat('give', false);
  run(s, 0.1);
  ok(!s.ui.creativeOpen, 'turning it off shuts the window');
  Save.setCheat('give', true);

  arena(s);
  const r = A.hatchNear(s, 'spawn_sheep');
  ok(r.ok && s.ents.animals.length === 1, 'Hatch puts a sheep beside him');

  const at = P().x;
  P().x = W.wrapX(at + 500);
  P().y = 40;
  A.goHome(s);
  ok(Math.abs(W.wrapDeltaX(P().x, A.places(s)[0].x + 0.5)) < 1, 'Go Home takes him to the start');
  const list = A.places(s);
  ok(list[0].id === 'start', 'places begin with the start');
  const village = list.find(p => p.id.startsWith('village'));
  const target = village || list[0];
  ok(/Now at/.test(A.goPlace(s, target)) && Math.abs(W.wrapDeltaX(P().x, target.x + 0.5)) <= 10, 'Go to a Place arrives there');
  const hp = P().hp;
  run(s, 2);
  ok(P().hp >= hp, 'and arriving does not hurt');

  const exp = exploredOf(s.world, P());
  const far = W.wrapX(Math.floor(P().x) + 400);
  const before = isExplored(exp, far, 100);
  A.showAllMap(s);
  ok(!before && isExplored(exploredOf(s.world, P()), far, 100), 'Show All the Map fills it in');

  s.world.meta.known = Object.create(null);
  ok(unlockedRecipes(s.world.meta.known).length === 0, 'no recipes known');
  A.unlockAllRecipes(s);
  ok(unlockedRecipes(s.world.meta.known).length === unlockedRecipes(null, true).length, 'Unlock All Recipes shows them all');

  s.ents.hostiles.push(makeMob('zombie', 10, 30), makeMob('wolf', 12, 30));
  A.clearBadGuys(s);
  ok(s.ents.hostiles.length === 0, 'Clear Bad Guys');
});

await section('The master switch turns everything off at once', () => {
  on(...SWITCH_IDS);
  ok(P().safe && P().reach === 9 && s.world.bright && P().canFly && Craft.craftRules.free, 'all on');
  Save.setCheatsEnabled(false);
  run(s, 0.05);
  ok(!P().safe && !P().fastDig && P().runBoost === 1 && !P().highJump && !P().noFall && !P().endless && !P().noWear
    && !P().friendly && P().reach === 4.2 && !s.world.bright && !P().canFly && !Craft.craftRules.free && s.timeRate === 1, 'all off');
  ok(SWITCH_IDS.every(id => Save.getCheat(id)), 'and each choice is remembered');
});

ok(CHEATS.every(c => c.name && c.blurb && c.group && c.icon), 'every cheat has a name, a line and a group');
finish('cheats');
