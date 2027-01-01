/**
 * Every button on the title, world, options and character screens is pressed
 * with a finger in a real Chrome, and does what it says. The buttons in play
 * are in buttons-play.test.mjs; how they are counted is in lib/buttons.mjs.
 */
import { section, finish, hook } from './lib/gamePage.mjs';
import { start, setup, ok } from './lib/play.mjs';
import { presser, tally, watchButtons } from './lib/buttons.mjs';
import { leaveWorld } from './lib/leave.mjs';

const t = await start({ watch: watchButtons });
const { page, context, step } = t;
const count = tally();
const b = presser(t, count);
const { tap } = b;
const get = (fn, arg) => page.evaluate(fn, arg);
const text = (sel) => page.textContent(sel);
const shown = (sel) => page.isVisible(sel);

await context.grantPermissions(['clipboard-read', 'clipboard-write']);
await get(async () => {
  window.__save = await import('/js/save/save.js');
  window.__chars = await import('/js/save/characters.js');
});
const save = (name, ...args) => get(([name, args]) => window.__save[name](...args), [name, args]);
const worlds = () => get(() => window.__save.listWorlds().map(w => w.name).sort());
const again = async () => {
  await page.reload();
  await hook(page);
  await setup(page);
  await get(async () => {
    window.__save = await import('/js/save/save.js');
    window.__chars = await import('/js/save/characters.js');
  });
  await step(5);
};

// ------------------------------------------------------------------ title and options

await section('the title and How to Play', async () => {
  await leaveWorld(tap);
  await tap('#btnWorldsBack');
  ok(await shown('#screenTitle'), 'Back from the world list is the title');
  await tap('#btnHow');
  ok(await shown('#howPanel') && /Close/.test(await text('#btnHow')), 'How to Play opens, and its button closes it');
  await tap('#btnHow');
  ok(!(await shown('#howPanel')) && await text('#btnHow') === 'How to Play', 'and it is shut again');
});

const TOGGLES = [
  ['#muteBtn', () => window.__save.save.muted],
  ['#btnControlMode', () => window.__save.getControlMode()],
  ['#btnCoords', () => window.__save.getPlayToggle('showCoords')],
  ['#btnMinimap', () => window.__save.getPlayToggle('showMinimap')],
  ['#btnAutoJump', () => window.__save.getPlayToggle('autoJump')],
  ['#btnAutoTool', () => window.__save.getAutoTool()],
  ['#btnGraphics', () => window.__save.getGraphics()],
];

await section('every setting changes what it says, and is kept', async () => {
  await tap('#btnOptions');
  const said = {};
  const kept = {};
  for (const [sel, value] of TOGGLES) {
    const before = [await text(sel), await get(value)];
    await tap(sel);
    said[sel] = await text(sel);
    kept[sel] = await get(value);
    ok(said[sel] !== before[0] && kept[sel] !== before[1], `${sel}: ${before[0]} became ${said[sel]}`);
  }
  await tap('#btnOptionsBack');
  await again();
  await tap('#btnOptions');
  for (const [sel, value] of TOGGLES) {
    ok(await text(sel) === said[sel] && await get(value) === kept[sel], `${sel} is still ${said[sel]} after closing the game`);
  }
  // Back as they were: there are two of each, and three of Graphics.
  for (const [sel] of TOGGLES) await tap(sel);
  await tap('#btnGraphics');
});

await section('keyboard controls', async () => {
  await tap('#btnKeys');
  const first = '#keyList .key-btn';
  const was = await text(first);
  await tap(first);
  ok(await text(first) === 'Press a key', 'tapping a key waits for a new one');
  await tap(first);
  ok(await text(first) === was, 'tapping it again changes nothing');
  await tap(first);
  await page.keyboard.press('p');
  await step(2);
  ok(await text(first) === 'P', `the next key pressed is taken (${await text(first)})`);
  await tap('#btnKeysReset');
  ok(await text(first) === was, 'Reset puts it back');
  await tap('#btnKeysBack');
  ok(await shown('#screenOptions'), 'Back is Options');
});

await section('the cheats list in Options', async () => {
  await tap('#btnCheats');
  if (await text('#btnCheatsMaster') === 'Cheats: On') await tap('#btnCheatsMaster');
  ok(await get(() => [...document.querySelectorAll('#cheatsContainer .cheat-item')].every(c => c.disabled)),
    'with cheats off no card can be pressed');
  await tap('#btnCheatsMaster');
  ok(await text('#btnCheatsMaster') === 'Cheats: On', 'the master switch turns them on');
  const ids = await page.$$eval('#cheatsContainer .cheat-item', all => all.map(e => e.dataset.cheat));
  const bad = [];
  for (const id of ids) {
    const sel = `#cheatsContainer [data-cheat="${id}"]`;
    const before = await save('getCheat', id);
    await tap(sel, 1);
    const flipped = await save('getCheat', id) !== before && await text(sel + ' .cheat-state') === (before ? 'Off' : 'On');
    await tap(sel, 1);
    if (!flipped || await save('getCheat', id) !== before) bad.push(id);
  }
  ok(ids.length > 20 && !bad.length, `each of ${ids.length} cheats turns over and back ${bad.join()}`);
  await tap('#btnCheatsBack');
});

await section('the debug switch', async () => {
  await tap('#btnDebug');
  const before = await save('getDebugEnabled');
  await tap('#btnDebugSwitch');
  ok(await save('getDebugEnabled') !== before && (await text('#btnDebugSwitch')).endsWith(before ? 'Off' : 'On'), 'it flips and says so');
  await tap('#btnDebugSwitch');
  await tap('#btnDebugBack');
  await tap('#btnOptionsBack');
  ok(await shown('#screenTitle'), 'and the way back ends at the title');
});

await section('play offline', async () => {
  await tap('#btnOffline');
  ok(await shown('#screenOffline'), 'the title opens it');
  await tap('#btnOfflineBack');
  ok(await shown('#screenTitle'), 'and Back is the title');
  await tap('#btnOptions');
  await tap('#btnOfflineOptions');
  await page.waitForSelector('#btnOfflineGet >> visible=true');
  const before = await worlds();
  await tap('#btnOfflineGet');
  ok((await worlds()).join() === before.join() && await shown('#screenOffline'), 'Download stays on the screen and touches no world');
  await get(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = () => { window.__prompted = true; return Promise.resolve(); };
    window.dispatchEvent(e);
  });
  await tap('#btnInstall');
  ok(await get(() => window.__prompted) && !(await shown('#btnInstall')), 'Install asks the browser');
  await tap('#btnOfflineBack');
  ok(await shown('#screenOptions'), 'Back is Options');
  await tap('#btnOptionsBack');
});

// ------------------------------------------------------------------ characters

const look = () => get(() => JSON.stringify(window.__chars.chosenLook(window.__save.library)));
const me = () => get(() => {
  const p = window.__chars.currentPlayer(window.__save.library);
  return { name: p.name, chosen: p.chosen, names: p.chars.map(c => c && c.name) };
});
const players = () => get(() => window.__chars.activePlayers(window.__save.library).map(p => p.name));
const ask = (name) => page.fill('.ward-dialog input', name);
const yes = '.ward-dialog .menu-foot button';

await section('characters: the looks', async () => {
  await tap('#btnWho');
  ok(await shown('.ward-slots'), 'the looks open');
  await tap('.ward-slot.empty');
  ok(await shown('.ward-tabs') && /new look/.test(await text('#screenChars .menu-title')), 'an empty one starts a new look');
  await tap('.ward-cancel');
  ok((await me()).names.filter(Boolean).length === 1, 'Cancel makes none');
  await tap('.ward-slot.empty');
  await tap('.ward-tab[data-tab="skin"]');
  await tap('.ward-done');
  ok((await me()).names.filter(Boolean).length === 2 && (await me()).chosen === 1, 'Done keeps it, and it is worn');
  await tap('.ward-slot[data-slot="0"]');
  ok((await me()).chosen === 0, 'tapping a look wears it');

  await tap('.ward-rename');
  await ask('Sunny');
  await tap('.ward-no');
  ok((await me()).names[0] !== 'Sunny', 'Cancel keeps the old name');
  await tap('.ward-rename');
  await ask('Sunny');
  await tap(yes);
  ok((await me()).names[0] === 'Sunny', 'Save renames the look');

  await tap('.ward-clear');
  await tap('.ward-no');
  ok((await me()).names[0] === 'Sunny', 'Clear asks first, and Cancel keeps it');
  await tap('.ward-clear');
  await tap(yes);
  ok((await me()).names[0] === null, 'Clear then removes the look');
});

await section('characters: players', async () => {
  const first = (await players())[0];
  await tap('.ward-switch');
  await tap('.ward-add');
  await ask('Robin');
  await tap('.ward-no');
  ok((await players()).length === 1, 'Cancel adds nobody');
  await tap('.ward-add');
  await ask('Robin');
  await tap(yes);
  ok(/Robin: new look/.test(await text('#screenChars .menu-title')), 'Next goes to their first look');
  await tap('.ward-done');
  ok((await players()).includes('Robin'), 'and Done adds them');
  await tap('.ward-switch');
  await tap('.ward-player:not(.chosen) .ward-pick');
  ok((await me()).name === first, 'tapping a player picks them');
  await tap('.ward-switch');
  await tap('.ward-player:not(.chosen) .ward-rename');
  await ask('Wren');
  await tap(yes);
  ok((await players()).includes('Wren'), 'Rename renames the player');
  await tap('.ward-player:not(.chosen) .ward-remove');
  await tap('.ward-no');
  ok((await players()).length === 2, 'Remove asks first');
  await tap('.ward-player:not(.chosen) .ward-remove');
  await tap(yes);
  ok((await players()).length === 1, 'and then removes');
  await tap('.ward-removed');
  await tap('.ward-done');
  ok(await shown('.ward-players'), 'Back from the removed is the players');
  await tap('.ward-removed');
  await tap('.ward-restore');
  ok((await players()).includes('Wren'), 'Bring back brings them back');
  await tap('.ward-done');
  ok(await shown('.ward-slots'), 'Back is their looks');
});

await section('characters: the dressing room', async () => {
  await tap('.ward-change');
  const tabs = await page.$$eval('.ward-tab', all => all.map(e => e.dataset.tab));
  const tried = [];
  const bad = [];
  for (const tab of tabs) {
    await tap(`.ward-tab[data-tab="${tab}"]`);
    ok(await shown(`.ward-tab[data-tab="${tab}"].chosen`), `the ${tab} tab opens`);
    // Choosing can bring new rows, so look again until none is left.
    for (;;) {
      const key = await get((done) => {
        for (const e of document.querySelectorAll('.ward-options [data-key]:not(.chosen):not(.ward-any)')) {
          const kind = e.classList.contains('ward-colour') ? 'ward-colour' : 'ward-option';
          if (!done.includes(kind + e.dataset.key)) return { key: e.dataset.key, kind };
        }
        return null;
      }, tried);
      if (!key) break;
      tried.push(key.kind + key.key);
      const before = await look();
      await tap(`.ward-options .${key.kind}[data-key="${key.key}"]:not(.chosen)`, 2);
      if (await look() === before) bad.push(tab + ' ' + key.key);
    }
    for (const key of await page.$$eval('.ward-any', all => all.map(e => e.dataset.key))) {
      await tap(`.ward-any[data-key="${key}"]`);
      ok(await shown('.ward-picker'), `${tab}: any color opens for ${key}`);
      await tap('.ward-picker .ward-sv');
      await tap('.ward-picker .ward-hue');
      const before = await look();
      await tap('.ward-pickback');
      if (await look() !== before) bad.push('back kept a color: ' + key);
      await tap(`.ward-any[data-key="${key}"]`);
      await page.keyboard.press('ArrowLeft');
      await page.keyboard.press('ArrowDown');
      await tap('.ward-pickdone');
      if (await look() === before) bad.push('any color ' + key);
    }
  }
  ok(!bad.length, 'every choice changed the look ' + bad.join(', '));

  const before = await look();
  await tap('.ward-surprise');
  ok(await look() !== before, 'Surprise me changes the look');
  await tap('.ward-undo');
  ok(await look() === before, 'Undo takes it back');
  await tap('.ward-girl');
  ok((JSON.parse(await look()).face | 0) === 1, 'Girl');
  await tap('.ward-boy');
  ok((JSON.parse(await look()).face | 0) === 0, 'Boy');
  await tap('.ward-chip:not(.chosen)');
  ok(await shown('.ward-tabs'), 'another look can be edited from the chips');
  await tap('.ward-done');
  await tap('.ward-done');
  ok(await shown('#screenTitle'), 'Done, then Done, is the title');
});

// ------------------------------------------------------------------ worlds

const made = () => page.waitForFunction(() => window.__s() && document.body.classList.contains('is-playing'), null, { polling: 30 });
const leave = async () => { await step(5); await leaveWorld(tap); };

await section('making a world', async () => {
  await tap('#btnSingleplayer');
  await tap('#btnWhoWorlds');
  await tap('.ward-done');
  ok(await shown('#screenWorlds'), 'characters from the world list comes back to it');
  await tap('.create-card-tile');
  ok(await shown('#screenCreate'), 'Create New World opens');
  await tap('#btnCreateCancel');
  ok(await shown('#screenWorlds') && (await worlds()).length === 1, 'Cancel makes none');
  // The tall-world test switch shows only with the debug menu on.
  await get(() => window.__save.setDebugEnabled(true));
  await tap('.create-card-tile');
  await tap('#btnTallWorld');
  ok((await text('#btnTallWorld')).endsWith('On'), 'the tall world switch turns on');
  await tap('#btnTallWorld');
  ok((await text('#btnTallWorld')).endsWith('Off'), 'and off');
  await get(() => window.__save.setDebugEnabled(false));
  const seed = await page.inputValue('#inputSeed');
  await tap('#btnRandomSeed');
  ok(await page.inputValue('#inputSeed') !== seed && /Seed/.test(await text('#seedHint')), 'the die picks a seed');
  for (const [row, key, hint, stored] of [['#diffRow', 'diff', '#diffHint', 'difficultyId'], ['#sizeRow', 'size', '#sizeHint', 'worldSizeId']]) {
    for (const id of await page.$$eval(row + ' button', (all, key) => all.map(e => e.dataset[key]), key)) {
      await tap(`${row} [data-${key}="${id}"]`);
      const got = await get(([row, key]) => ({
        on: [...document.querySelectorAll(row + ' .active')].map(e => e.dataset[key]),
      }), [row, key]);
      const name = await get((sel) => document.querySelector(sel).firstChild.textContent, `${row} [data-${key}="${id}"]`);
      ok(got.on.join() === id && (await text(hint)).startsWith(name)
        && await get((k) => window.__save.save[k], stored) === id, `${key} ${id} is chosen and said`);
    }
  }
  await tap('#diffRow [data-diff="hard"]');
  await tap('#sizeRow [data-size="tour"]');
  await page.fill('#inputWorldName', 'Second');
  await page.fill('#inputSeed', 'daisy');
  await tap('#btnCreatePlay');
  await made();
  ok(await get(() => window.__s().difficultyId === 'hard') && (await worlds()).includes('Second'), 'the world is made as chosen, and played');
  await leave();
});

const card = (name) => `.world-card:has(.world-card-name:text-is("${name}"))`;
const selected = () => text('.world-card.selected .world-card-name');

await section('choosing and playing a world', async () => {
  const [a] = (await worlds()).filter(n => n !== 'Second');
  await tap(card(a));
  ok(await selected() === a, 'a tap picks a world');
  await tap(card('Second'));
  ok(await selected() === 'Second', 'and the other');
  await tap('#btnPlayWorld');
  await made();
  ok(await get(() => window.__s().difficultyId === 'hard'), 'Play opens the chosen one');
  await leave();
  await tap(card('Second'));
  await tap('#btnWorldAwards');
  await made();
  await step(5);
  ok(await get(() => window.__s().ui.awardsOpen), 'Achievements opens the world at its achievements');
  await b.draw({ kind: 'close' });
  ok(await get(() => !window.__s().ui.awardsOpen), 'and closes to play');
  await leave();
});

await section('editing a world', async () => {
  await tap(`${card('Second')} .world-card-edit`);
  ok(await shown('#screenEdit') && await page.inputValue('#inputEditName') === 'Second', 'Edit opens that world');
  // As Chrome sends it when a tap just before landed in the same place.
  await page.dispatchEvent(`${card('Second')} .world-card-edit`, 'dblclick');
  await step(10);
  ok(await shown('#screenEdit') && await get(() => !window.__s()), 'a tap on Edit that counts as a second tap does not start the game');
  await tap('#btnEditBack');
  ok(await shown('#screenWorlds'), 'Back is the list');
  await tap(`${card('Second')} .world-card-edit`);
  await page.fill('#inputEditName', 'Meadow');
  await tap('#btnEditSave');
  ok((await worlds()).includes('Meadow') && /saved/.test(await text('#copySeedHint')), 'Save Name renames it');
  await tap('#btnCopySeed');
  ok(await get(() => navigator.clipboard.readText()) === await page.inputValue('#inputEditSeed')
    && /copied/.test(await text('#copySeedHint')), 'Copy puts the seed on the clipboard');
  await tap('#btnCloneSeed');
  ok(await shown('#screenCreate') && await page.inputValue('#inputSeed') === 'daisy'
    && await page.inputValue('#inputWorldName') === 'World Copy' && await shown('#diffRow [data-diff="hard"].active'),
  'New World From This Seed starts one with the same seed and choices');
  await tap('#btnCreateCancel');
  await tap('#btnWorldsBack');
  await tap('#btnSingleplayer');
});

const download = async (sel) => {
  const [file] = await Promise.all([page.waitForEvent('download'), tap(sel)]);
  return file.path();
};
const chooseFile = async (files) => {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), tap('#btnBringIn')]);
  await chooser.setFiles(files);
};
const titled = (words) => page.waitForFunction((words) => document.getElementById('backupTitle').textContent === words, words, { polling: 30 });
const ready = () => page.waitForSelector('#backupPanel .backup-big');
const panelButton = (words) => `#backupPanel button:text-is("${words}")`;

await section('backing up and bringing in', async () => {
  await tap(`${card('Meadow')} .world-card-edit`);
  await tap('#btnEditBackup');
  await ready();
  await tap('#btnBackupClose');
  ok(!(await shown('#backupPanel')) && /never/.test(await text('#editBackupLine')), 'closing before saving backs nothing up');
  await tap('#btnEditBackup');
  await ready();
  const one = await download('#backupPanel .backup-big');
  ok(!!one && /Saved!/.test(await text('#backupPanel .menu-body')) && !/never/.test(await text('#editBackupLine')), 'Save the file downloads it, and the world says so');
  await download('#backupPanel .backup-again');
  await tap(panelButton('OK'));
  ok(!(await shown('#backupPanel')), 'OK closes');
  await tap('#btnEditBack');

  await tap('#btnBackupAll');
  await ready();
  const all = await download('#backupPanel .backup-big');
  await tap(panelButton('OK'));

  const before = (await worlds()).length;
  await chooseFile(all);
  await titled('Bring In');
  await page.waitForSelector('.backup-world');
  const boxes = await page.$$('.backup-world input');
  ok(boxes.length === 2, 'the file lists both worlds');
  await tap('.backup-world input');
  ok(!(await page.isChecked('.backup-world input')), 'a world can be unticked');
  await tap('label.backup-world');
  ok(await page.isChecked('.backup-world input'), 'and ticked again');
  await tap('#btnBackupClose');
  ok((await worlds()).length === before, 'Cancel brings nothing in');

  await chooseFile(one);
  await page.waitForSelector(panelButton('Bring in'));
  await tap(panelButton('Bring in'));
  await titled('Done');
  ok((await worlds()).length === before + 1, 'Bring in adds the world');
  await tap(panelButton('OK'));
  await chooseFile({ name: 'no.txt', mimeType: 'text/plain', buffer: Buffer.from('not a world') });
  await titled('Could Not Bring It In');
  await tap(panelButton('OK'));
  ok(!(await shown('#backupPanel')) && (await worlds()).length === before + 1, 'a bad file changes nothing');
});

await section('deleting a world', async () => {
  const before = await worlds();
  await tap(`${card('Meadow')} .world-card-edit`);
  let asked = '';
  page.once('dialog', (d) => { asked = d.message(); d.dismiss(); });
  await tap('#btnEditDelete');
  ok(/Meadow/.test(asked) && (await worlds()).join() === before.join() && await shown('#screenEdit'), 'Delete asks first; Cancel keeps the world');
  page.once('dialog', d => d.accept());
  await tap('#btnEditDelete');
  const after = await worlds();
  ok(await shown('#screenWorlds') && after.length === before.length - 1
    && after.join() === before.filter((n, i) => i !== before.indexOf('Meadow')).join(), 'Yes removes that world and no other');
  await tap('#btnWorldsBack');
});

// ------------------------------------------------------------------ leaving the page

await section('Fix / update, and the Arcade Hub', async () => {
  const away = async (pattern, sel) => {
    await page.route(pattern, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><p>elsewhere</p>' }));
    await b.look();
    const home = page.url();
    b.seen.add(sel);
    await Promise.all([page.waitForURL(pattern), page.tap(sel)]);
    b.pressed.add(sel);
    ok(true, `${sel} goes to ${new URL(page.url()).host}${new URL(page.url()).pathname}`);
    await page.goto(home);
    await hook(page);
    await setup(page);
    await step(5);
    t.errors.length = 0;
  };
  await tap('#btnOptions');
  await away('**/update.html*', '#btnForceUpdate');
  await away('https://jmitchell238.github.io/**', '#btnHub');
});

await section('the menus on a phone', async () => {
  const p = await start({ watch: watchButtons, width: 390, height: 844 });
  const c = presser(p, count);
  const up = (sel) => p.page.isVisible(sel);
  await leaveWorld(c.tap);
  await c.tap('.world-card-edit');
  ok(await up('#screenEdit'), 'phone: edit');
  await c.tap('#btnEditBack');
  await c.tap('.create-card-tile');
  await c.tap('#btnCreateCancel');
  await c.tap('#btnBackupAll');
  await p.page.waitForSelector('#backupPanel .backup-big');
  await c.tap('#btnBackupClose');
  await c.tap('#btnWorldsBack');
  await c.tap('#btnHow');
  await c.tap('#btnHow');
  await c.tap('#btnOffline');
  await c.tap('#btnOfflineBack');
  await c.tap('#btnOptions');
  for (const [open, back] of [['#btnKeys', '#btnKeysBack'], ['#btnCheats', '#btnCheatsBack'], ['#btnDebug', '#btnDebugBack']]) {
    await c.tap(open);
    await c.tap(back);
  }
  await c.tap('#btnOptionsBack');
  await c.tap('#btnWho');
  await c.tap('.ward-change');
  await c.tap('.ward-done');
  await c.tap('.ward-switch');
  await c.tap('.ward-done');
  await c.tap('.ward-done');
  ok(await up('#screenTitle'), 'phone: every screen opens and gives the way back');
  await p.clean('phone menus');
});

await section('(those rules can fail)', async () => {
  await get(() => {
    const extra = document.createElement('button');
    extra.id = 'btnMadeUp';
    extra.textContent = 'Made up';
    document.querySelector('#screenTitle nav').append(extra);
  });
  await b.look();
  ok(b.missing('menus').includes('#btnMadeUp'), 'a new button nobody presses is named');
  await get(() => document.getElementById('btnMadeUp').remove());
  b.seen.delete('#btnMadeUp');

  await tap('#btnOptions');
  await get(() => { document.getElementById('btnOptionsBack').style.visibility = 'hidden'; });
  ok(/no .*menu-exit to tap/.test(await b.wrong()), 'a screen with its way back hidden is caught');
  await get(() => {
    document.getElementById('btnOptionsBack').style.visibility = '';
    const lid = document.createElement('div');
    lid.id = 'lid';
    lid.style.cssText = 'position:fixed;inset:0;z-index:999';
    document.body.append(lid);
  });
  ok(/no .*menu-exit to tap/.test(await b.wrong()), 'and one with something lying over it');
  await get(() => { document.getElementById('lid').remove(); console.error('[blockbound] made up'); });
  ok(/made up/.test(await b.wrong()), 'and a complaint from the safety net');
  await tap('#btnOptionsBack');
});

b.report('menus');
await t.clean('at the end');
finish('menu buttons');
