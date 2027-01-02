/**
 * Every button of the debug menu and the shrine is pressed with a finger in a
 * real Chrome, and does what it says. The rest of play is in
 * buttons-play.test.mjs; how the buttons are counted is in lib/buttons.mjs.
 */
import { section, finish } from './lib/gamePage.mjs';
import { start, arena, ok } from './lib/play.mjs';
import { presser, tally, watchButtons } from './lib/buttons.mjs';
import { leaveWorld } from './lib/leave.mjs';
import { openExtras } from './lib/extras.mjs';

const t = await start({ watch: watchButtons });
const count = tally();
const b = presser(t, count);
const { page, step, clean } = t;
const { tap } = b;
const get = (fn, arg) => page.evaluate(fn, arg);
const toast = () => get(() => window.__s().ui.toast);
const has = (id) => get((id) => window.__m.inv.countItem(window.__s().inv, id), id);
const give = (id, n) => get(([id, n]) => window.__m.inv.addItem(window.__s().inv, id, n), [id, n]);
/** Wait for `fn` to be true in the page, and say whether it came to be. */
const comes = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 15000, polling: 30 }).then(() => true, () => false);
const fresh = async () => { await arena(page); await step(5); };
const panelShut = (id) => get((id) => document.getElementById(id).classList.contains('hidden'), id);
const pause = async () => { await page.keyboard.press('Escape'); await step(3); };

await get(async () => {
  const load = (p) => import('/js/' + p);
  Object.assign(window.__m, {
    save: await load('save/save.js'), ex: await load('interact/explored.js'),
  });
  window.__m.save.setDebugEnabled(true);
});
// Out and in again, so the Debug button is there.
await leaveWorld(tap);
await tap('#btnPlayWorld');
await page.waitForFunction(() => !!window.__s(), null, { polling: 30 });
await step(10);

// ------------------------------------------------------------------ the debug menu and the shrine

const openDebug = async (tab) => {
  await step(3);
  if (await panelShut('debugPanel')) {
    await openExtras(page, tap, step);
    await tap('#btnDebugMenu');
  }
  await page.waitForSelector('#debugTabs button');
  if (tab) await tap(`#debugTabs [data-tab="${tab}"]`, 1);
};
const opt = (id) => `#debugBody [data-opt="${id}"]`;
const shutDebug = async () => { while (!(await panelShut('debugPanel'))) await tap('#btnDebugClose'); };

await section('the debug menu', async () => {
  await fresh();
  await openDebug();
  ok(!(await panelShut('debugPanel')), 'Debug opens');
  const tabs = await page.$$eval('#debugTabs button', all => all.map(e => e.dataset.tab));
  for (const tab of tabs) {
    await openDebug(tab);
    ok(await page.getAttribute(`#debugTabs [data-tab="${tab}"]`, 'aria-selected') === 'true', `the ${tab} tab shows`);
  }
  await tap('#btnDebugClose');
  ok(await panelShut('debugPanel'), 'Close shuts it');
});

/** tab, option, what to set up first, what must be true after. A string picks a choice by its value. */
const OPTIONS = [
  ['info', 'overlay', null, () => window.__s().dbg.show.info === true],
  ['info', 'copyInfo', null, () => /Copied|Select/.test(document.getElementById('debugSay').textContent)],
  ...['hitboxes', 'light', 'grid', 'states', 'rooms', 'camera'].map(k => ['show', 'show_' + k, null, `() => window.__s().dbg.show.${k} === true`]),
  ['time', 'day', () => { window.__s().timeOfDay = 0; }, () => Math.abs(window.__s().timeOfDay - 0.5) < 0.01],
  ['time', 'night', null, () => window.__s().timeOfDay < 0.01 || window.__s().timeOfDay > 0.99],
  ['time', 'speed', null, () => window.__s().dbg.speed === 10, '10'],
  ['time', 'weather', null, () => window.__s().dbg.weather?.kind === 'rain', 'rain'],
  ['time', 'pause', null, () => window.__s().dbg.hold === true],
  ['time', 'step', null, () => window.__s().dbg.hold === true && window.__s().dbg.step >= 0],
  ['time', 'slow', null, () => window.__s().dbg.slow === true],
  ['player', 'fire', null, () => window.__s().dbg.fire > 0],
  ['player', 'hurt', () => { window.__s().player.hp = window.__s().player.maxHp; }, () => window.__s().player.hp < window.__s().player.maxHp],
  ['player', 'die', null, () => window.__s().player.hp < 0 || /[Rr]espawned|Died/.test(window.__s().ui.toast)],
  ['player', 'respawn', null, () => document.getElementById('debugSay').textContent === 'Respawned'],
  ['player', 'clearEffects', () => { window.__s().player.burning = 5; }, () => !window.__s().player.burning],
  ['player', 'armor', null, () => window.__s().inv.worn[0]?.id === 'iron_helmet', 'iron'],
  ['player', 'fillBag', () => { window.__s().inv.bag.fill(null); }, () => window.__s().inv.bag.every(Boolean)],
  ['player', 'wornTools', () => { window.__m.inv.addItem(window.__s().inv, 'stone_pick', 1); window.__s().inv.hotbar[0] = { id: 'stone_pick', count: 1, durability: 90 }; }, () => window.__s().inv.hotbar[0].durability === 2],
  ['player', 'emptyBag', null, () => window.__s().inv.bag.every(x => !x) && window.__s().inv.hotbar.every(x => !x)],
  ['player', 'gotoXY', null, () => /Now at/.test(window.__s().ui.toast)],
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => ['player', 'biome' + i, null, null]),
  ['player', 'gotoVillage', null, () => /village/i.test(window.__s().ui.toast)],
  ['player', 'gotoDungeon', null, () => /treasure/i.test(window.__s().ui.toast)],
  ['player', 'gotoLava', null, () => /lava|safe place/i.test(window.__s().ui.toast)],
  ['player', 'gotoSky', null, () => /High up/.test(window.__s().ui.toast)],
  ['player', 'gotoSeam', null, () => /seam/.test(window.__s().ui.toast)],
  ['player', 'setHome', null, () => /Home is here|No room for a bed/.test(window.__s().ui.toast)],
  ['creatures', 'count', null, () => window.__s().dbg.count === 5, '5'],
  ...['sheep', 'chicken', 'cow', 'donkey', 'redpanda', 'rabbit', 'fish_silver', 'fish_orange', 'fish_blue', 'wolf', 'zombie', 'skeleton']
    .map(k => ['creatures', 'spawn_' + k, null, () => / x |No room for/.test(document.getElementById('debugSay').textContent)]),
  ['creatures', 'tame', null, () => /friend|No wild/.test(window.__s().ui.toast)],
  ...['sit', 'munch', 'nap', 'rear', 'walk'].map(p => ['creatures', 'panda_' + p, null, () => /does it|No red panda/.test(window.__s().ui.toast)]),
  // The monster itself: armour breaking at the same moment takes the toast.
  ['creatures', 'hostile', () => { window.__s().ents.hostiles.length = 0; }, () => window.__s().ents.hostiles.length > 0 || /No room/.test(window.__s().ui.toast)],
  ['creatures', 'removeAll', null, () => !window.__s().ents.animals.length && !window.__s().ents.hostiles.length],
  ['creatures', 'freeze', null, () => window.__s().dbg.freeze === true],
  ['build', 'grow', null, () => /grown|Nothing is planted/.test(window.__s().ui.toast)],
  ['build', 'dry', null, () => window.__s().dbg.dry === true],
  ['build', 'fell', null, () => /Timber|No tree/.test(window.__s().ui.toast)],
  ['build', 'water', null, () => /moved on/.test(window.__s().ui.toast)],
  ['build', 'room', null, () => /room/i.test(window.__s().ui.toast)],
  ['progress', 'awardsAll', null, () => window.__s().stats.milestones > 10],
  ['progress', 'awardsNone', null, () => window.__s().stats.milestones === 0],
  ['progress', 'recipesAll', () => { window.__s().world.meta.known = {}; }, () => Object.keys(window.__s().world.meta.known).length > 20],
  ['progress', 'recipesNone', null, () => Object.keys(window.__s().world.meta.known).length < 20],
  ['progress', 'mapAll', null, () => window.__m.ex.exploredOf(window.__s().world, window.__s().player).cols.every(Boolean)],
  ['progress', 'mapNone', null, () => window.__m.ex.exploredOf(window.__s().world, window.__s().player).cols.filter(Boolean).length < 20],
  ['progress', 'moveIn', null, () => /moved in|House Sign/.test(window.__s().ui.toast)],
  ['progress', 'tour', null, () => !!window.__s().world.meta.guide],
  ['states', 'st_dying', null, () => window.__s().timeOfDay < 0.02 || window.__s().timeOfDay > 0.98],
  ['states', 'st_boss', null, () => window.__s().inv.worn[0]?.id === 'diamond_helmet' && window.__s().player.maxHp === 150],
  ['states', 'st_starving', null, () => window.__s().player.hunger < 1],
  ['states', 'st_water', null, () => window.__s().player.energy < 20],
  ['states', 'st_cave', null, () => window.__s().player.y > window.__at.floor + 5],
  ['states', 'st_lava', null, () => /lava|safe place/i.test(window.__s().ui.toast)],
  ['states', 'st_village', null, () => /noon/.test(window.__s().ui.toast)],
  ['states', 'st_new', null, () => !window.__s().inv.worn.some(Boolean) && window.__s().player.maxHp === 100 && window.__s().stats.milestones === 0],
  ['states', 'st_late', null, () => window.__s().inv.hotbar.some(x => x && x.id === 'diamond_pick')],
  // Last: it moves every block about.
  ['build', 'allBuilds', null, () => /Built \d+ of/.test(window.__s().ui.toast)],
];
/** A biome says its own name, so it need only say something. */
const said = () => !!window.__s().ui.toast && window.__s().ui.toastT > 0;

await section('the debug menu: every option', async () => {
  const listed = await get(async () => (await import('/js/content/debug.js')).DEBUG_OPTIONS.filter(o => o.tab !== 'shrines' && !['slider', 'saves'].includes(o.type) && o.id !== 'items').map(o => o.id));
  const have = new Set(OPTIONS.map(o => o[1]));
  ok(listed.every(id => have.has(id)), 'every option has its effect written here: ' + listed.filter(id => !have.has(id)).join());
  const bad = [];
  let tab = null;
  for (const [where, id, before, done, value] of OPTIONS) {
    if (!listed.includes(id)) continue;
    if (tab !== where || await panelShut('debugPanel')) { await openDebug(where); tab = where; }
    await get(() => { window.__s().ui.toast = ''; });
    if (before) await get(before);
    await tap(value === undefined ? (await page.$(`${opt(id)}[data-value]`) ? `${opt(id)} [data-value]` : `#debugBody button[data-opt="${id}"], ${opt(id)} button`) : `${opt(id)} [data-value="${value}"]`, 1);
    const fine = await comes(typeof done === 'string' ? done : done || said);
    if (!fine) bad.push(id + ' (' + await toast() + ')');
    // Switches go back, or the rest of the run is held or slowed.
    if (['pause', 'slow', 'freeze', 'dry', 'speed'].includes(id) || id.startsWith('show_') || id === 'overlay') {
      await get(() => { const d = window.__s().dbg; if (d) Object.assign(d, { hold: false, slow: false, freeze: false, dry: false, speed: 1, show: {} }); });
    }
    if (where === 'states' || id === 'allBuilds') { await shutDebug(); await fresh(); tab = null; }
  }
  ok(!bad.length, `each of ${listed.length} options did its thing ${bad.join()}`);
  await shutDebug();
  await clean('debug options');
});

await section('the debug menu: items and saved states', async () => {
  await fresh();
  await openDebug('player');
  await tap(opt('items'));
  await page.waitForSelector('.debug-grid button');
  for (const n of [16, 64, 99, 1]) {
    await tap(`#debugBody .debug-choices button:text-is("x${n}")`, 1);
    ok(await get((n) => document.querySelector('#debugBody .debug-choices .on').textContent === 'x' + n, n), `x${n} is chosen`);
  }
  await page.fill('#debugBody .debug-search', 'apple');
  await tap('#debugBody .debug-grid button', 1);
  ok(await comes(() => window.__m.inv.countItem(window.__s().inv, 'apple') === 1), 'a tap on an item gives it');
  await tap('#btnDebugClose');
  ok(!(await panelShut('debugPanel')) && !(await page.$('.debug-search')), 'the button goes back to the menu first');
  await openDebug('saves');
  const row = (slot) => `#debugBody [data-slot="${slot}"]`;
  const button = (slot, words) => `${row(slot)} button:text-is("${words}")`;
  const answer = (yes) => page.once('dialog', d => (yes ? d.accept() : d.dismiss()));
  const saidNow = (re) => comes((re) => new RegExp(re).test(document.getElementById('debugSay').textContent), re);
  await page.waitForSelector(row('1'));
  await tap(button('1', 'Save state'), 1);
  ok(await saidNow('Saved in slot 1'), 'Save state saves');
  await page.waitForSelector(button('1', 'Go back') + ':enabled');
  const wool = () => has('wool');
  await give('wool', 5);
  answer(false);
  await tap(button('1', 'Go back'), 1);
  ok(await wool() === 5, 'Go back asks first, and Cancel changes nothing');
  answer(true);
  await tap(button('1', 'Go back'), 1);
  ok(await comes(() => window.__m.inv.countItem(window.__s().inv, 'wool') === 0), 'and Yes puts the world back');
  await openDebug('saves');
  // A change by the menu makes the copy from before.
  await openDebug('player');
  await tap(opt('fillBag'), 1);
  await openDebug('saves');
  await page.waitForSelector(button('auto', 'Keep these changes'));
  answer(true);
  await tap(button('auto', 'Keep these changes'), 1);
  ok(await saidNow('Kept'), 'Keep these changes keeps them');
  await openDebug('player');
  await tap(opt('emptyBag'), 1);
  await openDebug('saves');
  await page.waitForSelector(button('auto', 'Put it back how it was'));
  answer(true);
  await tap(button('auto', 'Put it back how it was'), 1);
  ok(await saidNow('back how it was'), 'Put it back how it was does');
  await shutDebug();
  await clean('items and saves');
});

await section('Old Bramble, from the debug menu', async () => {
  await fresh();
  await openDebug('shrines');
  await tap(opt('brambleWake'));
  ok(await comes(() => !!window.__s().bramble), 'Wake Old Bramble here wakes it');
  await openDebug('shrines');
  await tap(opt('brambleAway'));
  ok(await comes(() => !window.__s().bramble), 'Send Old Bramble away sends it');
  await openDebug('shrines');
  await tap(opt('forestHeart'));
  ok(await comes(() => !!window.__s().world.meta.milestones.keep_forest_heart), 'Give the Forest Heart gives it');
  await tap(opt('forestHeart'));
  ok(await comes(() => !window.__s().world.meta.milestones.keep_forest_heart), 'and takes it back');
  await shutDebug();
  const was = await get(() => ({ x: window.__s().player.x, y: window.__s().player.y }));
  await openDebug('shrines');
  await tap(opt('gotoStone'));
  ok(await comes(() => /Forest Stone/.test(window.__s().ui.toast)), 'Go to the Forest Stone goes there');
  await get(() => { window.__s().world.meta.milestones.keep_forest_stone_found = 1; window.__s().player.x += 200; });
  await openDebug('shrines');
  await tap(opt('forgetStone'));
  ok(await comes(() => !window.__s().world.meta.milestones.keep_forest_stone_found), 'Forget it was found forgets');
  await shutDebug();
  // Its window, with the Creative button.
  await get(async (was) => {
    const s = window.__s();
    Object.assign(s.player, was);
    s.ui.creative = true;
    (await import('/js/ui/stoneDoor.js')).openStone(s);
  }, was);
  await tap('#btnShrineSkip');
  ok(await comes(() => window.__s().world.meta.milestones.keep_forest_heart === 'dim'), 'Skip the fight gives the Forest Heart');
  await get(() => { window.__s().ui.creative = false; delete window.__s().world.meta.milestones.keep_forest_heart; });
  await clean('Old Bramble');
});

await section('the shrine: in, reset, leave', async () => {
  await fresh();
  const room = () => get(() => !!window.__s().shrine);
  await openDebug('shrines');
  await tap(opt('enterShrine'));
  ok(await comes(() => !!window.__s().shrine), 'Enter the shrine goes in');
  await step(30);
  ok(await page.isVisible('#btnLeaveShrine') && await page.isVisible('#btnResetRoom'), 'there is Reset and Leave');
  const at = () => get(() => ({ x: window.__s().player.x, y: window.__s().player.y }));
  const start0 = await at();
  await get(() => { window.__s().player.x += 3; });
  await tap('#btnResetRoom');
  ok(Math.abs((await at()).x - start0.x) < 1.5, 'Reset starts the room again');
  await tap('#btnLeaveShrine');
  ok(await comes(() => !window.__s().shrine) && !(await room()), 'Leave comes out');
  for (const i of [1, 2, 3, 4, 5, 6, 7, 8]) {
    await openDebug('shrines');
    await tap(opt('shrineRoom' + i));
    ok(await comes(() => !!window.__s().shrine), `Room ${i} can be gone to`);
    await step(10);
  }
  await openDebug('shrines');
  await tap(opt('solveRoom'));
  ok(await comes(() => /Solved/.test(window.__s().ui.toast)), 'Solve this room solves it');
  await openDebug('shrines');
  await tap(opt('helpNow'));
  await shutDebug();
  await step(10);
  await tap('#btnShrineHelp');
  ok(await comes(() => window.__s().shrine.help.step === 1), 'the help light speaks');
  await tap('#btnLeaveShrine');
  // A finished shrine left part way through: the door asks.
  for (const [id, room] of [['btnShrineNotNow', null], ['btnShrineGoOn', 3], ['btnShrineAgain', 0]]) {
    await get(() => { window.__s().world.meta.shrines = { forest: { room: 3, done: 1 } }; });
    await openDebug('shrines');
    await tap(opt('enterShrine'));
    await tap('#' + id);
    await step(10);
    ok(await get(() => window.__s().shrine?.room ?? null) === room, `the door's ${id}`);
    if (room != null) await tap('#btnLeaveShrine');
  }
  await openDebug('shrines');
  await tap(opt('enterShrine'));
  await comes(() => !!window.__s().shrine);
  await step(10);
  await shutDebug();
  await pause();
  await tap('#btnPauseKeep');
  await pause();
  await tap('#btnPauseShrine');
  ok(await get(() => !window.__s().shrine && !window.__s().paused), 'Leave the shrine, from the pause window');
  await openDebug('shrines');
  await tap(opt('enterShrine'));
  await comes(() => !!window.__s().shrine);
  await step(10);
  await shutDebug();
  await leaveWorld(tap);
  ok(await page.isVisible('#screenWorlds') && await get(() => !window.__s()), 'Menu out of a shrine saves and leaves');
  await clean('shrine');
});

b.report('tools');
await clean('at the end');
finish('tool button');
