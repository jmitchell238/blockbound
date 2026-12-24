/**
 * What each debug menu option does. Loaded with the menu, never at start up.
 * runDebug() is the only way in: anything that changes the world waits for the
 * safety copy first.
 */
import { BLOCK, BLOCK_META, BIOME_NAMES, isLog, isLeaves } from '../content/blocks.js';
import { TOOLS, isTool, DEBUG_ITEMS } from '../content/tools.js';
import { PIECES, MATERIALS } from '../content/materials.js';
import { MILESTONES } from '../content/milestones.js';
import { PREFABS } from '../content/prefabs.js';
import { CROPS } from '../content/crops.js';
import { SPAWN_EGGS } from '../content/spawneggs.js';
import { getOption, SHOW_LAYERS } from '../content/debug.js';
import { WORLD_H, SKY_LIMIT, SURFACE_Y, MAGMA_Y, GAME_VERSION_LABEL } from '../core/constants.js';
import { WORLD_W } from '../core/worldSize.js';
import { creativeCatalog, applyStarterKit, creativeGiveCount, getDifficulty } from '../core/difficulty.js';
import { getGraphics } from '../save/save.js';
import { getTile, setTile, wrapX, wrapDeltaX, getLight, getWall, biomeNameAt, flushLight, markLightDirty } from '../world/index.js';
import { makeInventory, addItem, syncEquippedTool } from '../inventory/inventory.js';
import { makeAnimal, ANIMALS, PANDA_NAMES } from '../entities/animals.js';
import { makeMob, spawnDrop } from '../entities/state.js';
import { makeFish } from '../entities/fish.js';
import { landSpot, waterSpot, sizeOf } from '../entities/spawn.js';
import { getOff } from '../entities/riding.js';
import { fellTree } from '../world/felling.js';
import { trunkGives, isPlacedLog, forgetPlacedLog } from '../world/trees.js';
import { placePrefab, prefabBounds, liftClear } from '../world/prefab.js';
import { tickLiquids, WATER_STEP } from '../world/liquid.js';
import { checkHouse, firstNeed } from '../world/house.js';
import { tendCrops } from '../interact/farming.js';
import { seedKnown } from '../interact/unlocks.js';
import { newGuide } from '../interact/guide.js';
import { exploredOf } from '../interact/explored.js';
import { moveIn, residents, residentName } from '../interact/villagers.js';
import { VILLAGERS } from '../content/villagers.js';
import { respawn } from '../systems/survival.js';
import { spillDecor } from '../systems/autosave.js';
import { drawOverlay } from '../render/debugOverlay.js';
import { findSpawn } from '../player/index.js';
import { bedSpot } from '../interact/decor.js';
import { setTurned } from '../interact/meta.js';
import { ensureAutoCopy } from './worldCopies.js';
import { enterShrine } from '../shrine/session.js';
import { wakeBramble, dismiss as sendBramble } from '../entities/brambleFight.js';
import { forestHeart, giveForestHeart, takeForestHeart, forgetStone, lockedMilestones } from '../interact/keepsakes.js';
import { stoneSpot } from '../interact/forestStone.js';
import { openShrineDoor } from '../ui/shrineDoor.js';
import { getSession } from './GameController.js';
import { moveTo, standSpot, setTimeOfDay, showAllMap, unlockAllRecipes } from './debugActions.js';

const dbg = (s) => s.dbg || (s.dbg = {});
const show = (s) => dbg(s).show || (s.dbg.show = {});
const creative = (s) => getDifficulty(s.difficultyId).creative;
const alive = (s, msg) => (creative(s) ? msg + '. Creative worlds keep you topped up' : msg);
const draws = (s) => { dbg(s).draw = drawOverlay; };

const RUN = {};
const GET = {};

/* ---------- Info and Show ---------- */

RUN.enterShrine = () => {
  const r = openShrineDoor('forest');
  if (r.asked) return '';
  return r.ok ? 'In the shrine' : r.why;
};
for (let i = 0; i < 8; i++) {
  RUN['shrineRoom' + (i + 1)] = (s) => {
    if (s.shrine) return s.shrine.goto(i) ? 'Room ' + (i + 1) : '';
    const r = enterShrine('forest', i);
    return r.ok ? 'In the shrine' : r.why;
  };
}
RUN.solveRoom = (s) => (s.shrine?.solve() ? 'Solved: go to the door' : 'Only in a shrine');
RUN.helpNow = (s) => (s.shrine?.helpNow() ? 'The help light is on' : 'Only in a shrine');
RUN.overlay = (s, v) => { show(s).info = !!v; draws(s); return v ? 'Info is on the screen' : 'Info is off'; };
GET.overlay = (s) => !!(s.dbg && s.dbg.show && s.dbg.show.info);
for (const [id, name] of SHOW_LAYERS) {
  RUN['show_' + id] = (s, v) => { show(s)[id] = !!v; draws(s); return name + (v ? ' on' : ' off'); };
  GET['show_' + id] = (s) => !!(s.dbg && s.dbg.show && s.dbg.show[id]);
}

const hourOf = (t) => Math.floor(t * 24 + 1e-6) % 24;

/** Plain facts for the overlay and for copying. Nothing that names anyone. */
export function infoLines(s, frame) {
  const { world, player, ents } = s;
  const x = Math.floor(player.x);
  const y = Math.floor(player.y);
  const tx = s.dbg && s.dbg.point ? s.dbg.point.tx : s.ui.hoverTx;
  const ty = s.dbg && s.dbg.point ? s.dbg.point.ty : s.ui.hoverTy;
  const lines = [];
  if (frame) lines.push(`fps ${frame.fps.toFixed(0)}  frame ${frame.ms.toFixed(1)} ms  worst ${frame.worst.toFixed(0)} ms`);
  lines.push(`at x${wrapX(x)} y${y}  biome ${biomeNameAt(world, player.x)}`);
  if (tx != null && ty != null) {
    const id = getTile(world, tx, ty);
    const name = (BLOCK_META[id] && BLOCK_META[id].name) || 'Air';
    lines.push(`pointer x${wrapX(Math.floor(tx))} y${Math.floor(ty)}: ${name} (id ${id}) wall ${getWall(world, tx, ty)} light ${getLight(world, tx, ty)}`);
  } else lines.push('pointer: touch or move over a tile');
  lines.push(`seed ${world.seed >>> 0}  world ${WORLD_W} x ${WORLD_H}`);
  lines.push(`animals ${ents.animals.length}  rabbits ${ents.critters.length}  monsters ${ents.hostiles.length}  fish ${(ents.fish || []).length}  drops ${ents.drops.length}  villagers ${(s.folk || []).length}`);
  const h = s.timeOfDay * 24;
  lines.push(`time ${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}  weather ${s.ui.weather > 0.05 ? s.ui.precip + ' ' + Math.round(s.ui.weather * 100) + '%' : 'clear'}`);
  const doing = ['flying', 'swimming', 'climbing', 'crouching', 'sprinting', 'inBoat', 'onGround'].filter(k => player[k]);
  if (player.ride) doing.push('riding');
  lines.push(`hp ${Math.round(player.hp)}/${player.maxHp}  food ${Math.round(player.hunger)}  energy ${Math.round(player.energy)}  ${doing.join(' ')}`);
  lines.push(`${GAME_VERSION_LABEL}  ${s.difficultyId}  graphics ${getGraphics()}`);
  return lines;
}

RUN.copyInfo = (s) => infoLines(s, s.dbg && s.dbg.frame).join('\n');

/* ---------- Old Bramble ---------- */

RUN.brambleWake = (s) => {
  const r = wakeBramble(s);
  return r.ok ? 'Old Bramble is awake' : r.why;
};
RUN.brambleAway = (s) => {
  if (!s.bramble) return 'It is not here';
  sendBramble(s);
  return 'Old Bramble is gone';
};
RUN.forestHeart = (s) => {
  if (forestHeart(s.world.meta)) {
    takeForestHeart(s.world.meta);
    return 'The Forest Heart is taken back';
  }
  giveForestHeart(s.world.meta);
  return 'You have the Forest Heart';
};

/* ---------- Time and weather ---------- */

RUN.hour = (s, v) => { setTimeOfDay(s, v / 24); return 'Hour ' + v; };
GET.hour = (s) => hourOf(s.timeOfDay);
RUN.day = (s) => { setTimeOfDay(s, 0.5); return 'Day'; };
RUN.night = (s) => { setTimeOfDay(s, 0); return 'Night'; };
RUN.speed = (s, v) => { dbg(s).speed = Number(v); return Number(v) ? 'Time x' + v : 'Time is frozen'; };
GET.speed = (s) => (s.dbg && s.dbg.speed != null ? s.dbg.speed : 1);
RUN.weather = (s, v) => {
  const d = dbg(s);
  d.weather = v ? { kind: v, strength: v === 'clear' ? 0 : GET.weatherStrength(s) / 100 } : null;
  return 'Weather: ' + (v || 'usual');
};
GET.weather = (s) => (s.dbg && s.dbg.weather ? s.dbg.weather.kind : '');
RUN.weatherStrength = (s, v) => {
  const d = dbg(s);
  d.strength = v;
  if (d.weather && d.weather.kind !== 'clear') d.weather.strength = v / 100;
  else if (!d.weather) d.weather = { kind: 'rain', strength: v / 100 };
  return 'Strength ' + v + '%';
};
GET.weatherStrength = (s) => (s.dbg && s.dbg.strength) || 100;
RUN.pause = (s, v) => { dbg(s).hold = !!v; return v ? 'Paused. Close this to look' : 'Going again'; };
GET.pause = (s) => !!(s.dbg && s.dbg.hold);
RUN.step = (s) => { const d = dbg(s); d.hold = true; d.step = (d.step || 0) + 1; return 'One frame'; };
RUN.slow = (s, v) => { dbg(s).slow = !!v; return v ? 'Slow motion' : 'Normal speed'; };
GET.slow = (s) => !!(s.dbg && s.dbg.slow);

/* ---------- Player ---------- */

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

RUN.hearts = (s, v) => { s.player.hp = v > 0 ? Math.min(v * 10, s.player.maxHp) : -1; return alive(s, 'Hearts ' + v); };
GET.hearts = (s) => Math.max(0, Math.ceil(s.player.hp / 10));
RUN.maxHearts = (s, v) => {
  s.player.maxHp = v * 10;
  s.player.hp = Math.min(s.player.hp, s.player.maxHp);
  return 'Most hearts ' + v;
};
GET.maxHearts = (s) => Math.round(s.player.maxHp / 10);
RUN.hunger = (s, v) => { s.player.hunger = clamp(v, 0, s.player.maxHunger); return alive(s, 'Food ' + v); };
GET.hunger = (s) => Math.round(s.player.hunger);
RUN.energy = (s, v) => { s.player.energy = clamp(v, 0, s.player.maxEnergy); return alive(s, 'Energy ' + v); };
GET.energy = (s) => Math.round(s.player.energy);
RUN.fire = (s) => { dbg(s).fire = 6; draws(s); return alive(s, 'On fire'); };
RUN.hurt = (s) => { s.player.hp = Math.max(0, s.player.hp - 10); return alive(s, 'Ouch'); };
// Below zero, so a fed body does not heal back before he falls.
RUN.die = (s) => { s.player.hp = -1; return alive(s, 'Died'); };
RUN.respawn = (s) => { respawn(s); moveTo(s, s.player.x, s.player.y); return 'Respawned'; };
RUN.clearEffects = (s) => {
  Object.assign(s.player, { burning: 0, invuln: 0, softLand: false, grapple: null, working: null });
  if (s.dbg) s.dbg.fire = 0;
  s.fishing = s.ui.fishing = null;
  return 'Effects cleared';
};

const stack = (id, count) => ({ id, count, ...(isTool(id) && Number.isFinite(TOOLS[id].durability) ? { durability: TOOLS[id].durability } : {}) });

export function setArmor(s, material) {
  s.inv.worn.splice(0, 4, ...PIECES.map(p => (material ? stack(material + '_' + p, 1) : null)));
}
RUN.armor = (s, v) => {
  setArmor(s, v);
  return v ? MATERIALS.find(m => m.id === v).name + ' armor on' : 'Armor off';
};
GET.armor = (s) => (s.inv.worn[0] && TOOLS[s.inv.worn[0].id].armour.metal) || '';

/** Every item there is, debug gear included. */
export const allItems = () => [...DEBUG_ITEMS, 'diamond', ...creativeCatalog()].filter((id, i, a) => a.indexOf(id) === i);

/** Put `n` of an item in the bag. Returns how many went in. */
export function giveItem(inv, id, n) {
  let got = 0;
  if (isTool(id)) {
    for (let i = 0; i < n; i++) {
      if (addItem(inv, id, 1) > 0) break;
      got++;
    }
    for (const arr of [inv.hotbar, inv.bag]) for (const it of arr) if (it && it.id === id && it.durability == null) Object.assign(it, stack(id, 1));
  } else got = n - addItem(inv, id, n);
  syncEquippedTool(inv);
  return got;
}
RUN.give = (s, v) => {
  const got = giveItem(s.inv, v.id, v.n);
  return got ? 'Got ' + got : 'The bag is full';
};

RUN.fillBag = (s) => {
  const list = creativeCatalog();
  let at = 0;
  for (const arr of [s.inv.hotbar, s.inv.bag]) {
    for (let i = 0; i < arr.length; i++) {
      if (arr[i]) continue;
      const id = list[at++ % list.length];
      arr[i] = stack(id, creativeGiveCount(id));
    }
  }
  syncEquippedTool(s.inv);
  return 'The bag is full';
};
function empty(inv) {
  inv.hotbar.fill(null);
  inv.bag.fill(null);
  inv.tool = 'hand';
}
RUN.emptyBag = (s) => { empty(s.inv); return 'The bag and hotbar are empty'; };
RUN.wornTools = (s) => {
  let n = 0;
  for (const arr of [s.inv.hotbar, s.inv.bag, s.inv.worn]) {
    for (const it of arr) {
      if (!it || !isTool(it.id) || TOOLS[it.id].noWear || !Number.isFinite(TOOLS[it.id].durability)) continue;
      it.durability = 2;
      n++;
    }
  }
  return n ? n + ' things are nearly broken' : 'No tools to wear out';
};

/* ---------- Go to ---------- */

function arrive(s, at, words) {
  if (!at) return 'No safe place there';
  moveTo(s, at.x, at.y);
  return words;
}

RUN.gotoXY = (s, v) => {
  const x = wrapX(Math.floor(Number(v.x)) || 0);
  const y = clamp(Math.floor(Number(v.y)) || 0, SKY_LIMIT + 2, WORLD_H - 3);
  // Exactly there if he fits, else the nearest dry floor.
  const at = standSpot(s.world, x, y - 1) || { x: x + 0.5, y };
  return arrive(s, at, 'Now at x' + Math.floor(at.x) + ' y' + Math.floor(at.y));
};

/** The first column from him, either way round, that passes the test. */
function nearColumn(s, test) {
  const px = Math.floor(s.player.x);
  for (let d = 0; d <= WORLD_W / 2; d++) {
    for (const x of d ? [wrapX(px + d), wrapX(px - d)] : [wrapX(px)]) if (test(x)) return x;
  }
  return null;
}

const onTheGround = (s, x) => standSpot(s.world, x, s.world.surface[wrapX(x)], 6, 40);

BIOME_NAMES.forEach((name, i) => {
  RUN['biome' + i] = (s) => {
    const x = nearColumn(s, c => s.world.biome[c] === i && s.world.biome[wrapX(c + 8)] === i && s.world.biome[wrapX(c - 8)] === i);
    return x == null ? 'This world has no ' + name : arrive(s, onTheGround(s, x), name);
  };
});

const nearest = (s, list, xOf) => list.slice().sort((a, b) => Math.abs(wrapDeltaX(s.player.x, xOf(a))) - Math.abs(wrapDeltaX(s.player.x, xOf(b))))[0];

function goVillage(s) {
  const v = nearest(s, s.world.meta.villages || [], q => q.cx);
  return v ? arrive(s, standSpot(s.world, v.cx, v.g), 'At a village') : 'This world has no village';
}
RUN.gotoVillage = goVillage;
RUN.gotoStone = (s) => {
  const at = stoneSpot(s.world);
  return at ? arrive(s, standSpot(s.world, at.x - 2, at.y + 2), 'By the Forest Stone') : 'This world has no Forest Stone';
};
RUN.forgetStone = (s) => {
  forgetStone(s.world.meta);
  return 'The Forest Stone is not found';
};
RUN.gotoDungeon = (s) => {
  const spots = Object.keys(s.world.meta.treasure || {}).map(k => k.split(',').map(Number));
  const at = nearest(s, spots, p => p[0]);
  return at ? arrive(s, standSpot(s.world, at[0], at[1], 6, 6), 'By a treasure chest') : 'No treasure chest is left';
};
function goLava(s) {
  let found = null;
  nearColumn(s, (x) => {
    for (let y = SURFACE_Y; y < WORLD_H - 1; y++) {
      if (getTile(s.world, x, y) !== BLOCK.LAVA) continue;
      const at = standSpot(s.world, x, y - 1, 6, 6);
      if (at) { found = at; return true; }
    }
    return false;
  });
  return arrive(s, found, 'Beside lava');
}
RUN.gotoLava = goLava;
RUN.gotoSky = (s) => arrive(s, { x: s.player.x, y: SKY_LIMIT + 6 }, 'High up. This fall will not hurt');
RUN.gotoSeam = (s) => arrive(s, onTheGround(s, 0), 'At the world seam');
RUN.setHome = (s) => {
  const { world, player } = s;
  const x = wrapX(Math.floor(player.x));
  const y = Math.floor(player.y) - 1;
  // A home is a bed: put one here if there is none close by.
  const near = findSpawn(world, { ...player, spawnX: x, spawnY: y });
  const spot = !near.atBed && bedSpot(world, x, y, undefined, player.facing);
  if (spot) {
    setTile(world, spot.x, y, BLOCK.BED);
    setTile(world, spot.fx, y, BLOCK.BED_FOOT);
    for (const at of [spot.x, spot.fx]) setTurned(world.meta, at, y, spot.left);
  }
  player.spawnX = x;
  player.spawnY = y;
  return findSpawn(world, player).atBed ? 'Home is here now' : 'No room for a bed here';
};

/* ---------- Creatures ---------- */

RUN.count = (s, v) => { dbg(s).count = Number(v); return 'Spawn ' + v + ' at a time'; };
GET.count = (s) => (s.dbg && s.dbg.count) || 1;

/** Creatures of one egg's kind beside him, past the everyday limits. Returns how many came. */
export function spawnKind(s, eggId, n) {
  const { world, player, ents } = s;
  const egg = SPAWN_EGGS[eggId];
  const face = player.facing < 0 ? -1 : 1;
  let made = 0;
  for (let i = 0; i < n; i++) {
    const tx = Math.floor(player.x) + face * (2 + (i % 7));
    const ty = Math.floor(player.y) - 1;
    if (egg.family === 'fish') {
      const at = waterSpot(world, egg.kind, tx, ty, 8);
      if (at.why) continue;
      const f = makeFish(egg.kind, at.x, at.y);
      f.egg = true;
      (ents.fish || (ents.fish = [])).push(f);
    } else {
      const { w, h } = sizeOf(egg);
      const at = landSpot(ents, world, tx, ty, w, h) || landSpot(ents, world, Math.floor(player.x), ty, w, h);
      if (!at) continue;
      let m;
      if (egg.family === 'animal') {
        m = makeAnimal(egg.kind, at.x, at.y);
        ents.animals.push(m);
      } else {
        m = makeMob(egg.kind, at.x - 0.5, at.y);
        m.x = at.x;
        m.homeX = at.x;
        (egg.family === 'mob' ? ents.hostiles : ents.critters).push(m);
      }
      m.egg = true;
    }
    made++;
  }
  return made;
}
for (const id of Object.keys(SPAWN_EGGS)) {
  RUN[id] = (s) => {
    const n = spawnKind(s, id, GET.count(s));
    const name = SPAWN_EGGS[id].called;
    return n ? n + ' x ' + name : 'No room for a ' + name.toLowerCase() + ' here' + (SPAWN_EGGS[id].family === 'fish' ? '. Fish need water' : '');
  };
}

const distance = (s, a) => Math.hypot(wrapDeltaX(s.player.x, a.x), s.player.y - a.y);
const closest = (s, list) => list.slice().sort((a, b) => distance(s, a) - distance(s, b))[0];

RUN.tame = (s) => {
  const a = closest(s, s.ents.animals.filter(q => !q.tame));
  if (!a) return 'No wild animal is about';
  a.tame = true;
  delete a.egg;
  a.homeX = a.x;
  a.ready = 0;
  a.loveT = 1.4;
  if (a.kind === 'redpanda') a.name = PANDA_NAMES.find(n => !s.ents.animals.some(q => q.name === n)) || PANDA_NAMES[0];
  return ANIMALS[a.kind].name + ' is your friend';
};
for (const pose of ['sit', 'munch', 'nap', 'rear', 'walk']) {
  RUN['panda_' + pose] = (s) => {
    const a = closest(s, s.ents.animals.filter(q => q.kind === 'redpanda' && !q.ridden));
    if (!a) return 'No red panda is near. Spawn one first';
    a.state = pose;
    a.timer = 8;
    a.eatT = a.loveT = 0;
    a.cheer = false;
    a.startled = 30;
    return (a.name || 'The red panda') + ' does it';
  };
}
RUN.hostile = (s) => {
  const id = ['spawn_zombie', 'spawn_skeleton', 'spawn_wolf'][Math.floor(Math.random() * 3)];
  return spawnKind(s, id, 1) ? SPAWN_EGGS[id].called + ' is here' : 'No room for a monster here';
};
RUN.removeAll = (s) => {
  const { ents } = s;
  if (s.player.ride) getOff(s.world, s.player);
  const n = ents.animals.length + ents.critters.length + ents.hostiles.length + (ents.fish || []).length;
  ents.animals.length = ents.critters.length = ents.hostiles.length = 0;
  if (ents.fish) ents.fish.length = 0;
  if (s.bramble) sendBramble(s);
  return 'Removed ' + n + ' creatures';
};
RUN.freeze = (s, v) => { dbg(s).freeze = !!v; return v ? 'Creatures hold still' : 'Creatures move again'; };
GET.freeze = (s) => !!(s.dbg && s.dbg.freeze);

/* ---------- Farming and building ---------- */

RUN.grow = (s) => {
  const { world } = s;
  const crops = world.meta.crops || {};
  let n = 0;
  const columns = new Set();
  for (const key in crops) {
    const [x, y] = key.split(',').map(Number);
    const crop = CROPS[getTile(world, x, y)];
    if (!crop) continue;
    crops[key] = [crop.secs, world.meta.clock || 0, crops[key][2]];
    columns.add(x);
    n++;
  }
  // Saplings turn into trees as the crops are looked over.
  for (const x of columns) {
    for (const p of tendCrops(world, x)) for (const [id, c] of p.drops) spawnDrop(s.ents, p.x + 0.5, p.y + 0.5, id, c);
  }
  return n ? n + ' plants are grown' : 'Nothing is planted';
};
RUN.dry = (s, v) => { dbg(s).dry = !!v; return v ? 'Crops stay dry' : 'Water counts again'; };
GET.dry = (s) => !!(s.dbg && s.dbg.dry);

RUN.fell = (s) => {
  const { world, player } = s;
  const px = Math.floor(player.x);
  const py = Math.floor(player.y);
  const tried = [];
  for (let dx = -40; dx <= 40; dx++) {
    for (let y = Math.max(SKY_LIMIT, py - 30); y < Math.min(WORLD_H - 2, py + 15); y++) {
      // The foot of a trunk: wood with something else under it.
      if (isLog(getTile(world, px + dx, y)) && !isLog(getTile(world, px + dx, y + 1))) tried.push([wrapX(px + dx), y, Math.hypot(dx, y - py)]);
    }
  }
  tried.sort((a, b) => a[2] - b[2]);
  for (const [x, y] of tried) {
    const id = getTile(world, x, y);
    const tree = trunkGives(world, x, y);
    setTile(world, x, y, BLOCK.AIR);
    const felled = fellTree(world, x, y);
    if (!felled.length) { setTile(world, x, y, id); continue; }
    for (const t of [{ tx: x, ty: y, id }, ...felled]) {
      const m = BLOCK_META[t.id];
      const gives = t.id === BLOCK.WOOD && !isPlacedLog(world, t.tx, t.ty) ? tree : m?.drops;
      forgetPlacedLog(world, t.tx, t.ty);
      if (gives != null && !isLeaves(t.id)) spawnDrop(s.ents, t.tx + 0.5, t.ty + 0.5, gives, 1);
    }
    spillDecor(s, felled.map(t => ({ x: t.tx, y: t.ty })));
    return 'Timber!';
  }
  return 'No tree is near';
};
RUN.water = (s) => {
  for (let i = 0; i < 200; i++) tickLiquids(s.world, WATER_STEP, { getTile, setTile });
  flushLight(s.world);
  return 'Water and lava moved on';
};

/** Every build side by side, to the right of him. */
export function buildRow(s) {
  const { world, player } = s;
  let x = Math.floor(player.x) + 6;
  const start = x;
  let built = 0;
  let noRoom = 0;
  const failed = [];
  // None goes where the Forest Stone stands: the row steps past it.
  const stone = stoneSpot(world);
  for (const prefab of PREFABS) {
    const w = prefabBounds(prefab, x, 0, 1).w;
    const past = stone ? wrapDeltaX(x, stone.x) : null;
    if (past != null && past < w + 4 && past > -7) x += past + 7;
    // A small world is not round enough for them all.
    if (x + w - start >= WORLD_W - 8) { noRoom++; continue; }
    const r = placePrefab(world, prefab, wrapX(x), world.surface[wrapX(x)] + 1, { growDir: 1 });
    if (r.ok) built++;
    else failed.push(prefab.name);
    x += w + 4;
  }
  liftClear(world, player);
  return { built, failed, noRoom, from: start, to: x };
}
RUN.allBuilds = (s) => {
  const r = buildRow(s);
  return `Built ${r.built} of ${PREFABS.length}. Walk right to see them`
    + (r.noRoom ? `. ${r.noRoom} did not fit round a world this small` : '')
    + (r.failed.length ? '. Could not build: ' + r.failed.join(', ') : '');
};
RUN.room = (s) => {
  const { world, player } = s;
  const report = checkHouse(world, Math.floor(player.x), Math.floor(player.y - 1));
  dbg(s).room = report;
  return report.ok ? `A good room, ${report.size} blocks` : 'The room needs ' + firstNeed(report);
};

/* ---------- Progress ---------- */

RUN.awardsAll = (s) => {
  const got = s.world.meta.milestones || (s.world.meta.milestones = Object.create(null));
  for (const id of Object.keys(MILESTONES)) got[id] = true;
  s.stats.milestones = Object.keys(MILESTONES).length;
  return 'Every milestone is unlocked';
};
RUN.awardsNone = (s) => {
  s.world.meta.milestones = lockedMilestones(s.world.meta);
  s.stats.milestones = 0;
  return 'Milestones locked. Ones he plainly has come back';
};
RUN.recipesAll = unlockAllRecipes;
RUN.recipesNone = (s) => {
  seedKnown(s.world.meta, s.inv, false);
  return 'Only recipes from what you carry';
};
RUN.mapAll = showAllMap;
RUN.mapNone = (s) => {
  exploredOf(s.world, s.player).cols.fill(0);
  // The record of where he has been is no longer whole (world/additions.js).
  delete s.world.meta.tracked;
  if (s.exploreState) s.exploreState.key = null;
  return 'The map is blank again';
};
RUN.moveIn = (s) => {
  const { world } = s;
  let who = moveIn(world);
  if (!who) {
    // Skip what the villager waits for: any sign in a good room will do.
    const data = world.meta.villagers;
    const next = VILLAGERS.find(v => !residents(world.meta).some(q => q.kind === v.kind));
    for (const key of Object.keys((data && data.signs) || {})) {
      const [sx, sy] = key.split(',').map(Number);
      if (!next || residents(world.meta).some(q => q.sx === sx && q.sy === sy)) continue;
      if (!checkHouse(world, sx, sy).ok) continue;
      who = { kind: next.kind, sx, sy };
      (data.list || (data.list = [])).push(who);
      break;
    }
  }
  return who ? residentName(who.kind) + ' moved in' : 'Put a House Sign in a good empty room first';
};
RUN.tour = (s) => {
  s.world.meta.guide = newGuide();
  s.ui.guideCard = null;
  return creative(s) ? 'The tour does not show in Creative' : 'The quick tour starts again';
};

/* ---------- Ready-made situations ---------- */

function gear(s, hot) {
  empty(s.inv);
  for (const id of hot) giveItem(s.inv, id, isTool(id) ? 1 : 64);
  s.inv.selected = 0;
  syncEquippedTool(s.inv);
}
function vitals(s, hp, hunger, energy = 100) {
  Object.assign(s.player, { hp, hunger, energy, burning: 0 });
  if (s.dbg) s.dbg.fire = 0;
}

RUN.st_dying = (s) => {
  setTimeOfDay(s, 0);
  vitals(s, 6, 12, 20);
  spawnKind(s, 'spawn_zombie', 2);
  return alive(s, 'One heart left, at night');
};
RUN.st_boss = (s) => {
  setArmor(s, 'diamond');
  gear(s, ['diamond_sword', 'diamond_pick', 'diamond_axe', 'diamond_shovel', 'stew', BLOCK.TORCH, BLOCK.STONE, BLOCK.LADDER]);
  s.player.maxHp = 150;
  vitals(s, 150, 100);
  spawnKind(s, 'spawn_skeleton', 1);
  spawnKind(s, 'spawn_zombie', 1);
  return 'Full armor and monsters to meet';
};
RUN.st_starving = (s) => {
  vitals(s, 40, 0, 30);
  return alive(s, 'Starving');
};

/** A 6 by 5 hollow with a stone floor, lined with `side`, under the given row. */
function hollow(world, x, top, fill, side) {
  for (let dx = -4; dx <= 4; dx++) {
    for (let dy = -1; dy <= 5; dy++) {
      const edge = Math.abs(dx) === 4 || dy === 5;
      setTile(world, x + dx, top + dy, edge ? side : dy < 0 ? BLOCK.AIR : fill);
    }
  }
}

RUN.st_water = (s) => {
  const { world } = s;
  const deep = (x) => {
    for (let y = 8; y < WORLD_H - 12; y++) {
      if (getTile(world, x, y) === BLOCK.WATER && getTile(world, x, y + 1) === BLOCK.WATER && getTile(world, x, y + 2) === BLOCK.WATER) return y;
    }
    return 0;
  };
  let x = nearColumn(s, deep);
  let y;
  if (x == null) {
    x = wrapX(Math.floor(s.player.x) + 8);
    y = world.surface[x] + 1;
    hollow(world, x, y, BLOCK.WATER, BLOCK.STONE);
    flushLight(world);
  } else y = deep(x);
  moveTo(s, x + 0.5, y + 3);
  vitals(s, 30, 40, 3);
  return alive(s, 'Under water and worn out');
};

RUN.st_cave = (s) => {
  const { world } = s;
  const floor = (x) => {
    for (let y = world.surface[x] + 16; y < MAGMA_Y - 6; y++) {
      if (getTile(world, x, y) === BLOCK.AIR && getTile(world, x, y - 1) === BLOCK.AIR
        && getTile(world, x, y + 1) === BLOCK.STONE && !getTile(world, x, y - 2)) return y;
    }
    return 0;
  };
  let x = nearColumn(s, floor);
  let y;
  if (x == null) {
    x = wrapX(Math.floor(s.player.x));
    y = world.surface[x] + 30;
    for (let dx = -5; dx <= 5; dx++) for (let dy = -3; dy <= 0; dy++) setTile(world, x + dx, y + dy, BLOCK.AIR);
    for (let dx = -5; dx <= 5; dx++) setTile(world, x + dx, y + 1, BLOCK.STONE);
  } else y = floor(x);
  moveTo(s, x + 0.5, y + 1);
  // On whatever ledges there are either side, so the cave can be seen.
  let lit = 0;
  for (const d of [1, -2, 4, -5, 7, -8, 2, -3, 5, -6, 3, -1]) {
    if (lit >= 4) break;
    const tx = wrapX(x + d);
    for (const row of [y, y - 1, y + 1, y - 2, y + 2, y - 3, y + 3]) {
      const under = BLOCK_META[getTile(world, tx, row + 1)];
      if (getTile(world, tx, row) !== BLOCK.AIR || !under || !under.solid) continue;
      setTile(world, tx, row, BLOCK.TORCH);
      markLightDirty(world, tx, row);
      lit++;
      break;
    }
  }
  flushLight(world);
  giveItem(s.inv, BLOCK.TORCH, 32);
  return 'Deep in a cave';
};
RUN.st_lava = (s) => goLava(s);
RUN.st_village = (s) => {
  setTimeOfDay(s, 0.5);
  return goVillage(s) + ', noon';
};
RUN.st_new = (s) => {
  const { world, player, inv, ui } = s;
  const fresh = makeInventory();
  applyStarterKit(fresh, s.difficultyId);
  inv.hotbar.splice(0, inv.hotbar.length, ...fresh.hotbar);
  inv.bag.splice(0, inv.bag.length, ...fresh.bag);
  inv.worn.fill(null);
  inv.selected = 0;
  inv.tool = 'hand';
  syncEquippedTool(inv);
  player.maxHp = 100;
  vitals(s, 100, 100);
  player.spawnX = player.spawnY = null;
  world.meta.milestones = lockedMilestones(world.meta);
  s.stats.milestones = 0;
  seedKnown(world.meta, inv, false);
  if (!creative(s)) world.meta.guide = newGuide();
  ui.guideCard = null;
  setTimeOfDay(s, 0.3);
  const at = findSpawn(world);
  moveTo(s, at.x + 0.5, at.y);
  return 'A new player at the start';
};
RUN.st_late = (s) => {
  setArmor(s, 'diamond');
  gear(s, ['diamond_pick', 'diamond_axe', 'diamond_shovel', 'diamond_sword', 'pie', BLOCK.TORCH, BLOCK.LANTERN, BLOCK.PLANKS]);
  for (const id of [BLOCK.STONE, BLOCK.DIRT, BLOCK.BRICK, BLOCK.LADDER, BLOCK.WORKBENCH, BLOCK.FURNACE, BLOCK.CHEST,
    'iron_ingot', 'gold_ingot', 'diamond', 'stew']) giveItem(s.inv, id, 64);
  s.player.maxHp = 150;
  vitals(s, 150, 100);
  unlockAllRecipes(s);
  return 'Late game kit';
};

/* ---------- The way in ---------- */

/** The value an option shows now, or undefined. */
export const debugValue = (s, id) => (GET[id] ? GET[id](s) : undefined);
export const canRun = (id) => !!RUN[id];

/**
 * Do option `id`. Anything that is not just looking waits for the safety copy,
 * and does nothing if one cannot be made.
 * @returns {Promise<{ok:boolean, msg:string}>}
 */
export async function runDebug(s, id, value) {
  const run = RUN[id];
  if (!run || !s || s !== getSession()) return { ok: false, msg: 'Nothing to do' };
  const opt = getOption(id);
  if (s.shrine && !(opt && opt.look)) return { ok: false, msg: 'Not while in a shrine' };
  if (!(opt && opt.look)) {
    const kept = await ensureAutoCopy(s);
    if (!kept.ok) return { ok: false, msg: kept.why + '. Nothing was changed' };
    if (s !== getSession()) return { ok: false, msg: 'That world is not open any more' };
  }
  return { ok: true, msg: run(s, value) || '' };
}
