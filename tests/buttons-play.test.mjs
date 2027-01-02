/**
 * Every button in play is pressed with a finger in a real Chrome, the drawn ones
 * too, and does what it says. The menus are in buttons-menus.test.mjs, the debug
 * menu and the shrine in buttons-tools.test.mjs; how the buttons are counted is in
 * lib/buttons.mjs.
 */
import { section, finish } from './lib/gamePage.mjs';
import { start, arena, ok } from './lib/play.mjs';
import { presser, tally, watchButtons } from './lib/buttons.mjs';
import { leaveWorld } from './lib/leave.mjs';
import { openExtras } from './lib/extras.mjs';

const count = tally();

async function game(options) {
  const t = await start({ watch: watchButtons, ...options });
  const b = presser(t, count);
  const { page } = t;
  await page.evaluate(async () => {
    const load = (p) => import('/js/' + p);
    Object.assign(window.__m, {
      save: await load('save/save.js'), lay: await load('render/guideLayout.js'), mapView: await load('render/mapView.js'),
      guide: await load('interact/guide.js'), V: await load('interact/villagers.js'), portals: await load('interact/portals.js'),
      meta: await load('interact/meta.js'), ex: await load('interact/explored.js'), debug: await load('session/debugActions.js'),
    });
  });
  return { t, b, page };
}

const { t, b, page } = await game();
const { step, tapTile, clean } = t;
const { tap, draw, stage } = b;
const get = (fn, arg) => page.evaluate(fn, arg);
const ui = (key) => get((key) => window.__s().ui[key], key);
const toast = () => ui('toast');
const has = (id) => get((id) => window.__m.inv.countItem(window.__s().inv, id), id);
const B = await get(() => ({ ...window.__m.B }));
const give = (id, n) => get(([id, n]) => window.__m.inv.addItem(window.__s().inv, id, n), [id, n]);
const inHand = (slot, id, n = 1) => get(([slot, id, n]) => window.__give(slot, id, n), [slot, id, n]);
const set = (dx, up, id) => get(([dx, up, id]) => window.__set(dx, up, id), [dx, up, id]);
const tile = (dx, up) => get(([dx, up]) => window.__tile(dx, up), [dx, up]);
/** The drawn buttons of a kind that there are now. */
const drawn = (list, kind, key) => get(([list, kind, key]) =>
  [...new Set(window.__s().ui[list].filter(h => h.kind === kind).map(h => (key ? h[key] : true)))], [list, kind, key]);
/** Wait for `fn` to be true in the page, and say whether it came to be. */
const comes = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 15000, polling: 30 }).then(() => true, () => false);
const fresh = async () => { await arena(page); await step(5); };

// ------------------------------------------------------------------ the tour card and leaving

await section('the tour card', async () => {
  const card = (part) => `() => { const s = window.__s(); const m = window.__m; return m.lay.guideLayout(m.C.W, m.C.H, s.ui.guideCard.ask).${part}; }`;
  const offer = async () => {
    await get(() => { window.__s().world.meta.guide = window.__m.guide.newGuide(); });
    await step(5);
    ok(await get(() => !!window.__s().ui.guideCard?.ask), 'a new player is asked about the tour');
  };
  await offer();
  await stage('canvas:guide:no', card('no'));
  ok(await get(() => !window.__s().world.meta.guide), 'Skip puts it away for good');
  await offer();
  await stage('canvas:guide:yes', card('yes'));
  ok(await get(() => window.__s().world.meta.guide && !window.__s().world.meta.guide.ask), 'Show me starts it');
  await step(5);
  await stage('canvas:guide:close', card('close'));
  ok(await get(() => !window.__s().world.meta.guide), 'the close mark ends it');
});

await section('save and leave, and cheats and debug switched on', async () => {
  await fresh();
  await give('wool', 4);
  await get(() => { window.__m.save.setCheatsEnabled(true); window.__m.save.setDebugEnabled(true); });
  await leaveWorld(tap);
  ok(await page.isVisible('#screenWorlds') && await get(() => !window.__s()), 'Menu saves and leaves');
  await tap('#btnPlayWorld');
  await page.waitForFunction(() => !!window.__s(), null, { polling: 30 });
  await step(10);
  ok(await has('wool') === 4, 'what he carried came back');
});

// ------------------------------------------------------------------ backpack, chest, craft

await section('the backpack', async () => {
  await fresh();
  await set(3, 1, B.CHEST);
  await give(B.STONE, 8);
  await give('apple', 5);
  await inHand(2, B.DIRT, 6);
  await tap('#btnBag');
  ok(await ui('bagOpen'), 'Bag opens the backpack');
  await draw({ kind: 'slot', from: 'hotbar', i: 2 });
  ok(await get(() => window.__s().ui.invPick?.i === 2), 'a tap picks a thing up');
  await draw({ kind: 'half' });
  ok(await get(() => window.__s().ui.invPick?.n === 3), 'Half takes half');
  await draw({ kind: 'slot', from: 'bag', i: 8 });
  ok(await get(() => window.__s().inv.bag[8]?.count === 3 && window.__s().inv.hotbar[2]?.count === 3), 'and a tap puts it down');
  const hot = () => get(() => window.__s().inv.hotbar.filter(Boolean).length);
  const before = await hot();
  await draw({ kind: 'stow' });
  ok(await hot() < before, 'Stow moves the hotbar into the bag');
  await get(() => window.__s().inv.bag.reverse());
  await draw({ kind: 'sort' });
  ok(await get(() => !!window.__s().inv.bag[0]) && /sorted/.test(await toast()), 'Sort packs the bag to the front');
  await get(() => {
    const s = window.__s();
    window.__m.meta.getChest(s.world.meta, window.__at.x + 3, window.__at.floor - 1)[0] = { id: window.__m.B.STONE, count: 1 };
    s.inv.bag[0] = { id: window.__m.B.STONE, count: 7 };
  });
  await draw({ kind: 'put' });
  ok(await get(() => window.__m.meta.getChest(window.__s().world.meta, window.__at.x + 3, window.__at.floor - 1)[0].count > 1
    && !window.__s().inv.bag.some(x => x && x.id === window.__m.B.STONE)), 'Put away sends the stone to the chest that holds some');
  await give('iron_helmet', 1);
  await get(() => { const s = window.__s(); s.inv.worn[0] = { id: 'iron_helmet', count: 1, durability: 50 }; });
  await step(3);
  await draw({ kind: 'slot', from: 'worn', i: 0 });
  ok(await get(() => window.__s().ui.invPick?.from === 'worn'), 'armor being worn can be picked up');
  await draw({ kind: 'wtab', tab: 'bag' });
  ok(await ui('bagOpen'), 'the tab it is on stays');
  await draw({ kind: 'wtab', tab: 'craft' });
  await draw({ kind: 'wtab', tab: 'craft' });
  ok(await ui('craftOpen') && !(await ui('bagOpen')), 'the Craft tab goes over to craft');
  await draw({ kind: 'wtab', tab: 'bag' });
  ok(await ui('bagOpen'), 'and the Bag tab comes back');
  await get(() => { window.__s().world.meta.milestones.keep_forest_heart = 'dim'; });
  await step(3);
  await draw({ kind: 'keepsake' });
  ok(await get(() => window.__s().ui.keepLook === true), 'a tap on the Forest Heart looks at it');
  await get(() => { delete window.__s().world.meta.milestones.keep_forest_heart; });
  await step(3);
  await draw({ kind: 'close' });
  ok(!(await ui('bagOpen')), 'Close shuts it');
  await clean('backpack');
});

await section('the dressing room over the game', async () => {
  await tap('#btnBag');
  await draw({ kind: 'look' });
  ok(await comes(() => !document.getElementById('screenChars').classList.contains('hidden')), 'Look opens it over the game');
  const look = () => get(() => JSON.stringify(window.__s().player.look));
  const first = await look();
  await tap('.ward-surprise');
  ok(await look() !== first, 'a change shows on him at once');
  await tap('.ward-undo');
  await tap('.ward-girl');
  await tap('.ward-boy');
  const armour = await page.textContent('.ward-armour');
  await tap('.ward-armour');
  ok(await page.textContent('.ward-armour') !== armour, 'armor can be shown or not');
  await tap('.ward-armour');
  await tap('.ward-chip:not(.chosen)');
  await step(5);
  await tap('#screenChars .ward-done');
  ok(await get(() => document.getElementById('screenChars').classList.contains('hidden') && !window.__s().ui.lookOpen), 'Done goes back to the game');
  await draw({ kind: 'close' });
});

await section('a chest', async () => {
  await fresh();
  await inHand(0, B.DIRT, 5);
  await give(B.STONE, 4);
  await set(1, 1, B.CHEST);
  await get(() => { window.__s().player.facing = 1; });
  await tapTile(1, 1, 5);
  ok(await comes(() => !!window.__s().ui.chestOpen), 'a tap opens the chest');
  const chest = () => get(() => window.__s().ui.chestOpen.slots.filter(Boolean).reduce((n, x) => n + x.count, 0));
  await draw({ kind: 'slot', from: 'hotbar', i: 0 });
  await draw({ kind: 'half' });
  await draw({ kind: 'slot', from: 'chest', i: 0 });
  ok(await chest() === 3, 'half of a stack goes in');
  await draw({ kind: 'match' });
  ok(await chest() === 5, 'Put matching adds the rest');
  await draw({ kind: 'takeall' });
  ok(await chest() === 0 && await has(B.DIRT) === 5, 'Take all empties it');
  await draw({ kind: 'slot', from: 'bag' });
  await draw({ kind: 'close' });
  ok(!(await ui('chestOpen')), 'Close shuts it');
  await clean('chest');
});

await section('craft', async () => {
  await fresh();
  await get(() => { window.__s().world.meta.known = { [window.__m.B.WOOD]: 1 }; });
  await set(2, 1, B.WORKBENCH);
  await tap('#btnCraft');
  ok(await ui('craftOpen'), 'Craft opens');
  if ((await drawn('craftHit', 'next')).length) {
    await draw({ kind: 'next' });
    ok(await ui('craftSelected'), 'the next-thing hint picks its recipe');
  } else ok(false, 'a new player has a hint to tap');
  await give(B.WOOD, 30);
  await give(B.BIRCH_WOOD, 30);
  await give(B.STONE, 40);
  await give('copper_ingot', 6);
  await get(() => window.__m.debug.unlockAllRecipes(window.__s()));
  await step(3);
  for (const tab of await drawn('craftHit', 'tab', 'tab')) {
    await draw({ kind: 'tab', tab });
    ok(await ui('craftTab') === tab, `the ${tab} tab shows`);
  }
  await draw({ kind: 'tab', tab: 'all' });
  const scroll = () => ui('craftScroll');
  await draw({ kind: 'scroll', dir: 1 });
  const down = await scroll();
  await draw({ kind: 'scroll', dir: -1 });
  ok(down > 0 && await scroll() < down, 'the arrows scroll down and up');
  await draw({ kind: 'canOnly' });
  ok(await ui('craftCanOnly'), 'Can make now is on');
  await draw({ kind: 'canOnly' });
  ok(!(await ui('craftCanOnly')), 'and off');
  const [fam] = await drawn('craftHit', 'family', 'fam');
  await draw({ kind: 'family', fam });
  ok(await ui('craftFamily') === fam, 'a family slot opens');
  await draw({ kind: 'family', fam });
  await draw({ kind: 'tab', tab: 'tools' });
  const picks = await drawn('craftHit', 'select', 'id');
  const want = picks.find(id => /pick/.test(id)) || picks[0];
  await draw({ kind: 'select', id: want });
  ok(await ui('craftSelected') === want, 'a picture picks its recipe');
  await draw({ kind: 'tab', tab: 'blocks' });
  for (const id of await drawn('craftHit', 'select', 'id')) {
    await draw({ kind: 'select', id });
    if ((await drawn('craftHit', 'wood')).length) break;
  }
  if ((await drawn('craftHit', 'wood')).length) {
    const [wood] = (await drawn('craftHit', 'wood', 'wood')).slice(-1);
    await draw({ kind: 'wood', wood });
    ok(await ui('craftWood') === wood, 'a kind of wood can be chosen');
  } else ok(false, 'a wooden thing offers a choice of woods');
  for (const id of await drawn('craftHit', 'select', 'id')) {
    if ((await drawn('craftHit', 'ingredient')).length) break;
    await draw({ kind: 'select', id });
  }
  await draw({ kind: 'ingredient' });
  const from = await get(() => window.__s().ui.craftBack?.length);
  ok(from === 1, 'tapping an ingredient goes to how it is made');
  await draw({ kind: 'back' });
  ok(await get(() => window.__s().ui.craftBack.length === 0), 'Back returns');
  await draw({ kind: 'tab', tab: 'blocks' });
  await step(3);
  const planks = (await drawn('craftHit', 'select', 'id')).find(id => /plank/.test(id));
  if (planks) await draw({ kind: 'select', id: planks });
  await step(3);
  const n = () => get(() => window.__s().ui.craftCount || 1);
  await draw({ kind: 'plus' });
  ok(await n() === 2, 'plus makes it two');
  await draw({ kind: 'minus' });
  ok(await n() === 1, 'minus makes it one');
  await draw({ kind: 'max' });
  ok(await n() > 2, 'Max takes as many as there is room and stuff for');
  await draw({ kind: 'minus' });
  await draw({ kind: 'craft' });
  const jobs = () => get(() => window.__s().ui.craftQueue?.jobs.length || 0);
  ok(await jobs() === 1, 'CRAFT puts it in the list');
  await step(2);
  await draw({ kind: 'queued' });
  ok(await jobs() === 0 && /Stopped making/.test(await toast()), 'tapping it in the window stops it');
  await draw({ kind: 'craft' });
  await draw({ kind: 'close' });
  ok(!(await ui('craftOpen')), 'Close shuts it');
  const held = await has(B.WOOD) + await has(B.BIRCH_WOOD);
  await step(3);
  await draw({ kind: 'queued' }, 5);
  ok(await jobs() === 0 && /Stopped making/.test(await toast()), 'tapping it beside the hotbar stops it');
  ok(await has(B.WOOD) + await has(B.BIRCH_WOOD) >= held, 'and nothing is lost');
  await tap('#btnCraft');
  await draw({ kind: 'tab', tab: 'all' });
  await draw({ kind: 'upgrade' });
  await draw({ kind: 'doUpgrade' });
  ok(await tile(2, 1) === B.BENCH2, 'Upgrade makes the bench better');
  await draw({ kind: 'close' });
  await clean('craft');
});

// ------------------------------------------------------------------ people, portals, signs, beds

await section('talking to a villager, and a house sign', async () => {
  await fresh();
  await get(() => {
    const s = window.__s();
    const { W, B, V } = window.__m;
    const { x, floor } = window.__at;
    for (let dx = -13; dx <= -4; dx++) {
      for (let up = 0; up <= 5; up++) {
        const edge = dx === -13 || dx === -4 || up === 0 || up === 5;
        window.__set(dx, up, edge ? B.PLANKS : B.AIR);
        if (!edge) W.setWall(s.world, x + dx, floor - up, 1);
      }
    }
    window.__set(-6, 3, B.HOUSE_SIGN);
    window.__set(-11, 1, B.TABLE);
    window.__set(-10, 1, B.CHAIR);
    window.__set(-9, 2, B.TORCH);
    V.noteSign(s.world.meta, x - 6, floor - 3);
    const resident = { kind: 'farmer', sx: x - 6, sy: floor - 3 };
    s.world.meta.villagers = { list: [resident] };
    s.folk.push(V.makeWalker(resident, [x + 1, floor]));
    s.player.facing = 1;
  });
  await give('wheat', 40);
  await give('carrot', 40);
  await give('apple', 40);
  await step(3);
  await tapTile(1, 1, 5);
  ok(await comes(() => window.__s().ui.folkOpen?.type === 'talk'), 'a tap on a villager talks');
  const bag = () => get(() => JSON.stringify([window.__s().inv.hotbar, window.__s().inv.bag]));
  const before = await bag();
  await draw({ kind: 'trade', i: 0 });
  ok(await bag() !== before, 'a trade changes what he carries');
  await draw({ kind: 'close' });
  ok(!(await ui('folkOpen')), 'Close ends the chat');
  await get(() => { window.__s().folk.length = 0; });
  await get(() => { Object.assign(window.__s().player, { x: window.__at.x - 3.5 }); });
  await step(20);
  await tapTile(-6, 3, 5);
  ok(await comes(() => window.__s().ui.folkOpen?.type === 'house'), 'a tap on a House Sign opens it');
  await draw({ kind: 'close' });
  ok(!(await ui('folkOpen')), 'and it closes');
  await clean('villagers');
});

await section('portals', async () => {
  await fresh();
  await get(() => {
    const s = window.__s();
    const { B, portals } = window.__m;
    const { x, floor } = window.__at;
    s.world.meta.portals = {};
    const build = (dx, up) => {
      for (let i = 0; i < 6; i++) window.__set(dx + i % 2, up + Math.floor(i / 2), B.PORTAL + i);
      portals.registerPortal(s.world, x + dx, floor - up);
    };
    build(2, 1);
    for (let i = 0; i < 11; i++) {
      const dx = -12 + i * 2 + (i > 6 ? 4 : 0);
      window.__set(dx, 6, B.STONE);
      window.__set(dx + 1, 6, B.STONE);
      build(dx, 7);
    }
    s.player.facing = 1;
  });
  await step(10);
  await tapTile(2, 1, 5);
  ok(await comes(() => !!window.__s().ui.portalOpen), 'a tap on a portal opens it');
  const scroll = () => get(() => window.__s().ui.portalOpen.scroll || 0);
  await draw({ kind: 'scroll', dir: 1 });
  const down = await scroll();
  await draw({ kind: 'scroll', dir: -1 });
  ok(down > 0 && await scroll() < down, 'the arrows scroll the places');
  await draw({ kind: 'rename' });
  ok(await comes(() => !document.getElementById('signPanel').classList.contains('hidden')), 'Rename asks for a name');
  ok(!(await page.isVisible('#btnSignClear')), 'and offers no rubbing out');
  await page.fill('#signInput', 'Home Gate');
  await tap('#btnSignSave');
  ok(await get(() => Object.values(window.__s().world.meta.portals).some(p => p.name === 'Home Gate')), 'Save name names it');
  const at = await get(() => ({ x: window.__s().player.x, y: window.__s().player.y }));
  await draw({ kind: 'go' }, 5);
  await step(200);
  const to = await get(() => ({ x: window.__s().player.x, y: window.__s().player.y, open: !!window.__s().ui.portalOpen }));
  ok(!to.open && Math.hypot(to.x - at.x, to.y - at.y) > 2, 'Go takes him there');
  ok(!(await ui('travel')) && await page.isVisible('#btnMenu'), 'and the swirl is over, with the buttons back');
  await get(() => Object.assign(window.__s().player, { x: window.__at.x + 0.5, y: window.__at.floor, vx: 0, vy: 0 }));
  await step(90);
  await tapTile(2, 1, 5);
  await comes(() => !!window.__s().ui.portalOpen);
  await draw({ kind: 'close' });
  ok(!(await ui('portalOpen')), 'Close shuts it');
  await clean('portals');
});

await section('writing a sign, and digging up a written one', async () => {
  await fresh();
  await inHand(0, B.SIGN, 2);
  await tapTile(2, 1, 5);
  ok(await tile(2, 1) === B.SIGN, 'a sign is put down');
  const words = () => get(() => window.__m.meta.getSignText(window.__s().world.meta, window.__at.x + 2, window.__at.floor - 1) || '');
  const open = async () => {
    if (!(await page.isVisible('#signPanel'))) {
      await step(30);
      await tapTile(2, 1, 5);
    }
    return comes(() => !document.getElementById('signPanel').classList.contains('hidden'));
  };
  await inHand(1, 'apple', 1);
  await get(() => { window.__s().inv.selected = 1; });
  ok(await open(), 'it asks for words');
  await page.fill('#signInput', 'My house');
  await tap('#btnSignSave');
  ok(await words() === 'My house' && !(await page.isVisible('#signPanel')), 'Write it writes them');
  await open();
  await page.fill('#signInput', 'No');
  await tap('#btnSignCancel');
  ok(await words() === 'My house', 'Cancel keeps the old words');
  await open();
  await tap('#btnSignClear');
  ok(await words() === '', 'Rub it out rubs them out');
  await open();
  await page.fill('#signInput', 'Gone soon');
  await tap('#btnSignSave');
  // A finger held on it digs it up.
  await get(() => window.__m.inv.addItem(window.__s().inv, window.__m.B.STONE, 1));
  const signs = await has(B.SIGN);
  await get(() => { window.__s().inv.selected = 3; });
  await step(40);
  const at = await get(() => window.__client(window.__at.x + 2.5, window.__at.floor - 0.5, true));
  const cdp = await t.context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] });
  const gone = await t.run(() => window.__tile(2, 1) !== window.__m.B.SIGN, 900);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await t.run(() => !window.__s().ents.drops.length, 400);
  ok(gone && await words() === '', 'held, the written sign is dug up and its words go with it');
  await get(() => { window.__s().player.x = window.__at.x + 2.5; });
  ok(await comes(() => !window.__s().ents.drops.length) || await t.run(() => !window.__s().ents.drops.length, 300), 'he walks over what fell');
  ok(await has(B.SIGN) === signs + 1, 'and the sign is back in his bag');
  await b.check('digging up a sign');
  await clean('signs');
});

await section('a bed, and the Turn button', async () => {
  await fresh();
  await set(1, 1, B.BED);
  await set(2, 1, B.BED_FOOT);
  await get(() => { window.__s().timeOfDay = 0; window.__s().player.hp = 40; window.__s().player.facing = 1; });
  await step(10);
  ok(await page.textContent('#btnTouchAct .lbl') === 'Sleep', 'by a bed at night the button says Sleep');
  await tap('#btnTouchAct');
  ok(await get(() => window.__s().timeOfDay < 0.4 && window.__s().player.hp === window.__s().player.maxHp) && /Slept well/.test(await toast()), 'and he sleeps till morning');

  await fresh();
  const slope = await get(() => Object.values(window.__m.B).find(id => window.__m.blocks.BLOCK_META[id]?.shape === 'up'));
  await inHand(0, slope, 3);
  await step(10);
  const shown = await page.isVisible('#btnTurn');
  ok(shown, 'with a thing that turns in his hand there is Turn');
  if (shown) {
    const way = () => get(() => JSON.stringify(window.__s().ui.turnChoice || null));
    const before = await way();
    await tap('#btnTurn');
    ok(await way() !== before && /face/.test(await toast()), 'and it turns it the other way');
  }
  await clean('bed and turn');
});

await section('dying and coming back', async () => {
  await fresh();
  // Below nothing, as the debug menu's Die does: a fed body heals a little first.
  await get(() => { window.__s().player.hp = -1; });
  await step(10);
  ok(await get(() => window.__s().player.hp === window.__s().player.maxHp) && /[Rr]espawned/.test(await toast()), 'with no hearts left he is put back, well');
  await b.check('respawn');
});

// ------------------------------------------------------------------ pause, achievements, map

const paused = () => get(() => !!window.__s().paused);
const pause = async () => { await page.keyboard.press('Escape'); await step(3); };

await section('the pause window and Achievements', async () => {
  await fresh();
  await pause();
  ok(await paused(), 'Esc pauses');
  await tap('#btnPauseKeep');
  ok(!(await paused()), 'Keep playing plays on');
  await pause();
  await tap('#btnPauseAwards');
  ok(await ui('awardsOpen') && !(await paused()), 'Achievements opens');
  await step(3);
  if ((await drawn('awardsHit', 'scroll')).length) {
    await draw({ kind: 'scroll', dir: 1 });
    const down = await get(() => window.__s().ui.awardsScroll);
    await draw({ kind: 'scroll', dir: -1 });
    ok(down > 0 && await get(() => window.__s().ui.awardsScroll) < down, 'the arrows scroll them');
  }
  await draw({ kind: 'close' });
  ok(!(await ui('awardsOpen')), 'Close goes back to playing');
  await pause();
  await tap('#btnPauseBackup');
  ok(await page.isVisible('#backupPanel'), 'Back up this world opens from pause');
  await page.waitForSelector('#backupPanel .backup-big');
  const [file] = await Promise.all([page.waitForEvent('download'), tap('#backupPanel .backup-big')]);
  ok(!(await file.failure()), 'and saves a file: ' + file.suggestedFilename().replace(/\d+/g, 'N'));
  await Promise.all([page.waitForEvent('download'), tap('#backupPanel .backup-again')]);
  await tap('#backupPanel button:text-is("OK")');
  ok(!(await page.isVisible('#backupPanel')) && await paused(), 'and OK returns to the pause');
  await tap('#btnPauseBackup');
  await page.waitForSelector('#backupPanel .backup-big');
  await tap('#btnBackupClose');
  ok(!(await page.isVisible('#backupPanel')) && await paused(), 'and so does Back');
  await tap('#btnPauseKeep');
  await clean('pause');
});

await section('the big map', async () => {
  await stage('canvas:play:minimap', '() => window.__m.mapView.minimapTapRect(window.__m.C.W)', 5);
  ok(await ui('mapOpen'), 'a tap on the small map opens the big one');
  const view = () => get(() => JSON.stringify(window.__s().ui.mapOpen.view));
  const first = await view();
  await draw({ kind: 'in' });
  const closer = await view();
  await draw({ kind: 'out' });
  ok(closer !== first && await view() !== closer, '+ and - zoom');
  await get(() => { window.__s().ui.mapOpen.view.cx += 30; });
  const away = await view();
  await draw({ kind: 'me' });
  ok(await view() !== away, 'Me finds him again');
  await draw({ kind: 'close' });
  ok(!(await ui('mapOpen')), 'Close shuts it');
  await clean('map');
});

// ------------------------------------------------------------------ cheats and builds

const panelShut = (id) => get((id) => document.getElementById(id).classList.contains('hidden'), id);
const cheat = (id) => `#cheatList [data-cheat="${id}"]`;
const extras = () => openExtras(page, tap, step);
const openCheats = async () => { if (await panelShut('cheatPanel')) { await extras(); await tap('#cheatBtnmenu'); } };
const say = () => page.textContent('#cheatSay');
const animals = () => get(() => window.__s().ents.animals.length);

await section('the cheats window: the switches', async () => {
  await fresh();
  await openCheats();
  ok(!(await panelShut('cheatPanel')), 'Cheats opens');
  const ids = await get(async () => (await import('/js/content/cheats.js')).SWITCH_IDS);
  const bad = [];
  for (const id of ids) {
    const before = await get((id) => window.__m.save.getCheat(id), id);
    await tap(cheat(id), 1);
    const on = await get((id) => window.__m.save.getCheat(id), id);
    if (on === before || await page.getAttribute(cheat(id), 'aria-pressed') !== String(on) || !(await say()).includes(on ? 'is on' : 'is off')) bad.push(id);
    await tap(cheat(id), 1);
  }
  ok(!bad.length, `${ids.length} switches turn on and off ${bad.join()}`);
  await tap(cheat('fly'), 1);
  await tap('#btnCheatPanelBack');
  ok(await panelShut('cheatPanel'), 'Close shuts it');
  await step(5);
  ok(await page.isVisible('#btnFly'), 'with the Fly cheat on there is a Fly button');
  await tap('#btnFly');
  ok(await t.run(() => window.__s().player.flying, 60), 'and it flies him');
  await tap('#btnFly');
  ok(await t.run(() => !window.__s().player.flying, 60), 'and lands him');
  await openCheats();
  await tap(cheat('fly'), 1);
  await tap('#btnCheatPanelBack');
});

/** What each cheat button is to have done. */
const CHEATS = {
  heal: { before: () => { window.__s().player.hp = 20; }, done: () => window.__s().player.hp === window.__s().player.maxHp },
  daytime: { before: () => { window.__s().timeOfDay = 0.5; }, done: () => window.__s().timeOfDay !== 0.5 },
  weather: { before: () => {}, done: () => !!window.__s().weatherSet },
  recipes: { before: () => { window.__s().world.meta.known = {}; }, done: () => Object.keys(window.__s().world.meta.known).length > 20 },
  clearbad: {
    before: () => { window.__s().ents.hostiles.push({ kind: 'zombie', x: window.__at.x + 6, y: window.__at.floor, vx: 0, vy: 0, w: 0.6, h: 1.6, hp: 10 }); },
    done: () => !window.__s().ents.hostiles.length,
  },
  showmap: {
    before: () => { const s = window.__s(); window.__m.ex.exploredOf(s.world, s.player).cols.fill(0); },
    done: () => { const s = window.__s(); return window.__m.ex.exploredOf(s.world, s.player).cols.every(Boolean); },
  },
  gohome: { before: () => { window.__s().player.x += 7; window.__was = window.__s().player.x; }, done: () => Math.abs(window.__s().player.x - window.__was) > 1 },
};

await section('the cheats window: the buttons, and keeping them out', async () => {
  for (const [id, { before, done }] of Object.entries(CHEATS)) {
    await openCheats();
    await get(before);
    await tap(cheat(id));
    ok(await comes(done), `${id} did its thing`);
    if (!(await panelShut('cheatPanel'))) await tap('#btnCheatPanelBack');
  }
  await fresh();
  await openCheats();
  await tap(cheat('hatch'));
  ok(await page.textContent('#cheatTitle') === 'Hatch', 'Hatch lists the creatures');
  const had = await animals();
  await tap(cheat('spawn_sheep'));
  ok(await animals() === had + 1, 'and one hatches');
  await tap('#btnCheatPanelBack');
  ok(await page.textContent('#cheatTitle') === 'Cheats', 'Back is the list');
  await tap(cheat('goplace'));
  await get(() => { window.__s().player.x = window.__at.x + 9; });
  await tap(cheat('start'));
  ok(await panelShut('cheatPanel') && /Now at|blocked/.test(await toast()), 'a place takes him there');

  // Pins: three may stay out.
  await openCheats();
  const out = () => get(() => window.__m.save.getPins().slice().sort().join());
  for (const id of (await out()).split(',')) await tap(`.cheat-pin[data-pin="${id}"]`);
  ok(await out() === '', 'the pins come off');
  const tapCheats = await get(async () => (await import('/js/content/cheats.js')).CHEATS.filter(c => c.kind === 'tap').map(c => c.id));
  for (const id of tapCheats) {
    await openCheats();
    await tap(`.cheat-pin[data-pin="${id}"]`);
    ok(await out() === id, `${id} is pinned`);
    await tap('#btnCheatPanelBack');
    await fresh();
    if (CHEATS[id]) await get(CHEATS[id].before);
    await extras();
    await tap('#cheatBtn' + id);
    if (CHEATS[id]) ok(await comes(CHEATS[id].done), `its own button does ${id}`);
    else if (id === 'give') ok(await comes(() => window.__s().ui.creativeOpen), 'its button opens every item');
    else if (id === 'build') ok(await comes(() => !document.getElementById('prefabsPanel').classList.contains('hidden')), 'its button opens the builds');
    else ok(!(await panelShut('cheatPanel')), `its button opens the ${id} list`);
    if (await ui('creativeOpen')) await draw({ kind: 'close' });
    if (!(await panelShut('prefabsPanel'))) await tap('#btnClosePrefabs');
    if (!(await panelShut('cheatPanel'))) { await tap('#btnCheatPanelBack'); if (!(await panelShut('cheatPanel'))) await tap('#btnCheatPanelBack'); }
    await openCheats();
    await tap(`.cheat-pin[data-pin="${id}"]`);
  }
  await openCheats();
  for (const id of ['daytime', 'heal', 'build']) await tap(`.cheat-pin[data-pin="${id}"]`);
  await tap(`.cheat-pin[data-pin="weather"]`);
  ok((await out()).split(',').length === 3 && /Three buttons/.test(await say()), 'a fourth is refused, with the reason');
  await tap('#btnCheatPanelBack');
  await clean('cheats');
});

await section('every item, from the cheats', async () => {
  await fresh();
  await openCheats();
  await tap(cheat('give'));
  ok(await comes(() => window.__s().ui.creativeOpen), 'Give Items opens them all');
  await step(5);
  for (const tab of await drawn('creativeHit', 'ctab', 'tab')) {
    await draw({ kind: 'ctab', tab });
    ok(await ui('creativeTab') === tab, `the ${tab} items show`);
  }
  // A tab with more rows than fit.
  for (const tab of await drawn('creativeHit', 'ctab', 'tab')) {
    await draw({ kind: 'ctab', tab });
    if (await get(() => window.__s().ui.swipe?.list?.max > 0)) break;
  }
  const scroll = () => get(() => window.__s().ui.creativeScroll);
  {
    await draw({ kind: 'scroll', dir: 1 });
    await step(30);
    const down = await scroll();
    await draw({ kind: 'scroll', dir: -1 });
    await step(30);
    ok(down > 0 && await scroll() < down, `the arrows scroll (${down})`);
  }
  await draw({ kind: 'ctab', tab: 'blocks' });
  const [fam] = await drawn('creativeHit', 'family', 'fam');
  await draw({ kind: 'family', fam });
  ok(await ui('familyOpen') === fam, 'a family opens');
  await draw({ kind: 'family', fam });
  const total = () => get(() => [...window.__s().inv.hotbar, ...window.__s().inv.bag].reduce((n, x) => n + (x ? x.count : 0), 0));
  await get(() => { window.__s().inv.hotbar.fill(null); window.__s().inv.bag.fill(null); });
  await draw({ kind: 'give' });
  ok(await total() > 0, 'a tap on an item gets it');
  await draw({ kind: 'slot', from: 'hotbar', i: 0 });
  // A part of the window with nothing on it.
  const bare = await get(() => {
    const hits = window.__s().ui.creativeHit;
    const win = hits.find(h => h.kind === 'void');
    const inside = (h, x, y) => x >= h.x - 4 && x <= h.x + h.w + 4 && y >= h.y - 4 && y <= h.y + h.h + 4;
    for (let y = win.y + 6; y < win.y + win.h - 6; y += 6) {
      for (let x = win.x + 6; x < win.x + win.w - 6; x += 6) if (!hits.some(h => h !== win && inside(h, x, y))) return { x, y };
    }
    return null;
  });
  await stage('canvas:creative:void', `() => ({ x: ${bare.x}, y: ${bare.y}, w: 0, h: 0 })`);
  ok(await total() === 0, 'a tap on the bare window throws the held thing away');
  if ((await drawn('creativeHit', 'slot', 'from')).includes('bag')) await draw({ kind: 'slot', from: 'bag' });
  await draw({ kind: 'close' });
  ok(!(await ui('creativeOpen')), 'Close shuts it');
  await clean('every item');
});

await section('building, turning round, and undoing', async () => {
  await fresh();
  const builds = async () => {
    await openCheats();
    await tap(cheat('build'));
    return comes(() => !document.getElementById('prefabsPanel').classList.contains('hidden'));
  };
  ok(await builds(), 'Instant Builds opens the list');
  for (const group of await page.$$eval('#buildTabs button', all => all.map(e => e.dataset.group))) {
    await tap(`#buildTabs [data-group="${group}"]`, 1);
    ok(await page.getAttribute(`#buildTabs [data-group="${group}"]`, 'aria-selected') === 'true', `the ${group} builds show`);
  }
  await tap('#btnClosePrefabs');
  ok(await panelShut('prefabsPanel') && !(await ui('pendingPrefab')), 'Close leaves nothing waiting');
  const solid = () => get(() => {
    let n = 0;
    for (let dx = -16; dx <= 16; dx++) for (let up = 1; up <= 12; up++) if (window.__tile(dx, up)) n++;
    return n;
  });
  const place = async () => {
    await builds();
    await tap('#buildTabs [data-group]');
    await tap('#prefabsContent .build-card');
    ok(!!(await ui('pendingPrefab')) && await panelShut('prefabsPanel'), 'a picture waits for a place');
    await tapTile(4, 1, 5);
    return solid();
  };
  ok(await place() > 0, 'a tap builds it');
  ok(await page.isVisible('#btnUndoLastBuild'), 'and there is Undo');
  await tap('#btnUndoLastBuild');
  ok(await solid() === 0 && !(await page.isVisible('#btnUndoLastBuild')), 'Undo takes it all back');
  await fresh();
  await place();
  await builds();
  await tap('#btnUndoBuild');
  ok(await solid() === 0 && await panelShut('prefabsPanel'), 'and so does Undo Last Build in the list');
  await clean('builds');
});

// ------------------------------------------------------------------ Creative, and a phone

await section('Creative: Blocks and Fly', async () => {
  const c = await game({ creative: true });
  const cget = (fn) => c.page.evaluate(fn);
  await arena(c.page);
  await c.b.tap('#btnCreative');
  ok(await cget(() => window.__s().ui.creativeOpen), 'Blocks opens every item');
  await c.page.fill('#blockSearch', 'torch');
  await c.t.step(5);
  ok(await cget(() => window.__s().ui.creativeQuery === 'torch' && window.__s().ui.creativeHit.some(h => h.kind === 'give' || h.kind === 'family')), 'the search finds them');
  // The three tabs along the top, from each of the three windows.
  for (const tab of ['creative', 'bag', 'bag', 'creative', 'craft', 'craft', 'creative']) {
    await c.b.draw({ kind: 'wtab', tab });
    ok(await cget(() => window.__s().ui.creativeOpen || window.__s().ui.bagOpen || window.__s().ui.craftOpen), `the ${tab} tab`);
  }
  await c.b.draw({ kind: 'close' });
  await c.b.tap('#btnFly');
  await c.t.step(20);
  ok(await cget(() => window.__s().player.flying), 'Fly flies');
  await c.b.tap('#btnFly');
  await c.t.step(20);
  ok(await cget(() => !window.__s().player.flying), 'and stops');
  await c.t.clean('creative');
});

await section('the main windows on a phone', async () => {
  const p = await game({ width: 390, height: 844 });
  await arena(p.page);
  const pget = (fn, arg) => p.page.evaluate(fn, arg);
  const open = (key) => pget((key) => !!window.__s().ui[key], key);
  for (const [sel, flag] of [['#btnBag', 'bagOpen'], ['#btnCraft', 'craftOpen']]) {
    await p.b.tap(sel);
    ok(await open(flag), `phone: ${flag}`);
    await p.b.draw({ kind: 'close' });
  }
  await pget(() => { window.__set(1, 1, window.__m.B.CHEST); window.__s().player.facing = 1; window.__run(5); });
  await p.t.tapTile(1, 1, 5);
  await p.b.check('phone chest');
  ok(await open('chestOpen'), 'phone: chest');
  await p.b.draw({ kind: 'close' });
  await p.page.keyboard.press('Escape');
  await p.t.step(3);
  await p.b.check('phone pause');
  await p.b.tap('#btnPauseAwards');
  await p.b.draw({ kind: 'close' });
  await p.b.stage('canvas:play:minimap', '() => window.__m.mapView.minimapTapRect(window.__m.C.W)', 5);
  await p.b.draw({ kind: 'close' });
  await pget(() => { window.__m.save.setCheatsEnabled(true); window.__m.save.setDebugEnabled(true); });
  await leaveWorld(p.b.tap);
  await p.b.tap('#btnPlayWorld');
  await p.page.waitForFunction(() => !!window.__s(), null, { polling: 30 });
  await p.t.step(10);
  await openExtras(p.page, p.b.tap, p.t.step);
  await p.b.tap('#cheatBtnmenu');
  await p.b.tap('#cheatList [data-cheat="build"]');
  await p.page.waitForSelector('#prefabsPanel .build-card');
  await p.b.check('phone builds');
  await p.b.tap('#btnClosePrefabs');
  await openExtras(p.page, p.b.tap, p.t.step);
  await p.b.tap('#btnDebugMenu');
  await p.page.waitForSelector('#debugTabs button');
  await p.b.check('phone debug');
  await p.b.tap('#btnDebugClose');
  await p.t.clean('phone');
});

await section('(those rules can fail)', async () => {
  const c = await game();
  await arena(c.page);
  await c.b.tap('#btnBag');
  await c.page.evaluate(() => { window.__s().ui.bagHit.push({ kind: 'frob', x: 10, y: 10, w: 40, h: 40 }); });
  // Not stepped since, so the made-up one is still in the drawn list.
  await c.b.look();
  ok(c.b.missing('play').includes('canvas:bag:frob'), 'a new drawn button nobody presses is named');
  count.seen.delete('canvas:bag:frob');
  await c.page.evaluate(() => { window.__s().ui.bagHit = window.__s().ui.bagHit.filter(h => h.kind !== 'close'); });
  ok(/bagOpen: no close button/.test(await c.b.wrong()), 'a window with no close button is caught');
  await c.t.step(2);
  await c.b.draw({ kind: 'close' });
  await c.page.evaluate(() => { document.getElementById('btnMenu').style.display = 'none'; });
  ok(/no #btnMenu/.test(await c.b.wrong()), 'and play with the Menu button gone');
  await c.page.evaluate(() => { document.getElementById('btnMenu').style.display = ''; window.__s().ui.toast = 'That window had a problem, so we closed it'; window.__s().ui.toastT = 4; });
  ok(/had a problem/.test(await c.b.wrong()), 'and the safety net having stepped in');
});

// The dressing room's choices are the same in play as in the menus.
b.report('play', (k) => /^#screenChars \.ward-(option|colour|any|tab)/.test(k));
await clean('at the end');
finish('play button');
