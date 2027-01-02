/**
 * Every window and in-game screen is opened, in a real Chrome, and nothing may
 * complain: the game catches its own drawing errors, so a broken window only
 * shows a notice that no other test sees. A window added to the source and not
 * opened here fails the last check by name.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { open, touchDevice, handFrames, ok, section, finish } from './lib/gamePage.mjs';
import { leaveWorld } from './lib/leave.mjs';
import { openExtras } from './lib/extras.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (rel) => import(new URL('../' + rel, import.meta.url));
const { VILLAGERS } = await load('js/content/villagers.js');

/** Collects complaints. */
function probe() {
  window.__bad = [];
  for (const kind of ['error', 'warn']) {
    const real = console[kind];
    console[kind] = (...a) => {
      if (kind === 'error' || String(a[0]).startsWith('[blockbound]')) {
        window.__bad.push(`console.${kind}: ${a.map(x => (x && (x.stack || x.message)) || String(x)).join(' ')}`);
      }
      real.apply(console, a);
    };
  }
  const write = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
    if (/glitch|Simple graphics|Something went wrong/i.test(text)) window.__bad.push('on screen: ' + text);
    return write.call(this, text, ...rest);
  };
}

const flagsSeen = new Set();
const screensSeen = new Set();
const called = new Set();

async function run(width, height, options) {
  const size = `${width}x${height}`;
  const { context, page, errors, go } = await open(options, {
    before: async (p) => {
      await p.addInitScript(probe);
      await p.addInitScript(handFrames);
      await p.coverage.startJSCoverage({ resetOnNavigation: false });
    },
  });
  const wait = (fn, arg) => page.waitForFunction(fn, arg, { polling: 30 });
  const step = (n) => page.evaluate((n) => window.__step(n), n);

  await page.evaluate(async () => {
    window.__hold();
    const [W, C, blocks, villagers, items, portals, shapes, session, guide, keys] = await Promise.all([
      import('/js/world/index.js'), import('/js/core/constants.js'), import('/js/content/blocks.js'),
      import('/js/interact/villagers.js'), import('/js/content/items.js'), import('/js/interact/portals.js'),
      import('/js/inventory/inventory.js'), import('/js/session/index.js'), import('/js/interact/guide.js'),
      import('/js/save/save.js'),
    ]);
    window.__m = { W, C, B: blocks.BLOCK, V: villagers, items, portals, inv: shapes, session, guide, save: keys };
  });
  await wait(() => window.__held() > 0);

  /** Note what is open now and report anything that went wrong on the way. */
  async function check(name, want) {
    await step(3);
    const got = await page.evaluate((want) => {
      const s = window.__s();
      const flags = s ? Object.keys(s.ui).filter(k => /Open$/.test(k) && s.ui[k]) : [];
      const screens = [...document.querySelectorAll('.screen')]
        .filter(e => !e.classList.contains('hidden') && e.getClientRects().length).map(e => e.id);
      const fatal = document.getElementById('bbFatal');
      if (fatal) { window.__bad.push('fatal box: ' + fatal.textContent); fatal.remove(); }
      const there = !want || flags.includes(want) || screens.includes(want)
        || !!(s && s.ui[want]) || !!document.querySelector(want.startsWith('.') || want.startsWith('[') ? want : '#' + want);
      return { flags, screens, there, bad: [...new Set(window.__bad.splice(0))] };
    }, want);
    got.flags.forEach(f => flagsSeen.add(f));
    got.screens.forEach(f => screensSeen.add(f));
    const bad = [...got.bad, ...errors.splice(0)];
    if (!got.there) bad.push(`did not open (no ${want})`);
    if (bad.length) ok(false, `${size} ${name}: ${bad.slice(0, 3).join(' | ').slice(0, 700)}`);
  }

  /** Stage point of the last button of a drawn window that matches. */
  async function press(list, match) {
    const at = await page.evaluate(([list, match]) => {
      const h = window.__s().ui[list].filter(h => Object.entries(match).every(([k, v]) => h[k] === v)).pop();
      if (!h) return null;
      const r = document.getElementById('cv').getBoundingClientRect();
      return { x: r.left + (h.x + h.w / 2) * r.width / window.__m.C.W, y: r.top + (h.y + h.h / 2) * r.height / window.__m.C.H };
    }, [list, match]);
    if (!at) return ok(false, `${size}: no ${JSON.stringify(match)} button in ${list}`);
    if (options.hasTouch) await page.touchscreen.tap(at.x, at.y);
    else await page.mouse.click(at.x, at.y);
    await step(2);
  }
  const values = (list, kind, key) => page.evaluate(([list, kind, key]) =>
    [...new Set(window.__s().ui[list].filter(h => h.kind === kind).map(h => h[key]))], [list, kind, key]);
  const each = (selector, attr) => page.$$eval(selector, (all, attr) => all.map(e => e.dataset[attr]), attr);
  const key = async (k) => { await page.keyboard.press(k); await step(2); };
  const click = async (selector) => { await go(selector); await step(2); };

  /** Everything shut, the game going, and a flat clear place to stand. */
  const reset = () => page.evaluate(() => {
    const s = window.__s();
    Object.assign(s.ui, {
      bagOpen: false, craftOpen: false, creativeOpen: false, awardsOpen: false, lookOpen: false,
      chestOpen: null, portalOpen: null, folkOpen: null, mapOpen: null, signEdit: null, travel: null,
      familyOpen: null, craftFamily: null, invPick: null, cheatItems: false,
    });
    s.paused = false;
    window.__step(2);
  });

  // ------------------------------------------------------------------ menus

  await section(`${size} menus before and between worlds`, async () => {
    await check('the play screen', null);
    await leaveWorld(click);
    await check('world list', 'screenWorlds');
    await click('.world-card-edit');
    await check('edit world', 'screenEdit');
    await click('#btnEditBack');
    await click('.create-card-tile');
    await check('create world', 'screenCreate');
    await click('#btnCreateCancel');
    await click('#btnWorldsBack');
    await check('title', 'screenTitle');
    await click('#btnHow');
    await check('how to play', 'howPanel');
    await click('#btnHow');
    await click('#btnOptions');
    await check('options', 'screenOptions');
    await click('#btnOfflineOptions');
    await check('play offline', 'screenOffline');
    await click('#btnOfflineBack');
    await click('#btnCredits');
    await check('credits', 'screenCredits');
    await click('#btnCreditsBack');
    await click('#btnKeys');
    await check('keyboard controls', 'screenKeys');
    await click('#btnKeysBack');
    await click('#btnCheats');
    if (await page.textContent('#btnCheatsMaster') === 'Cheats: Off') await click('#btnCheatsMaster');
    await check('cheat settings', 'screenCheats');
    await click('#btnCheatsBack');
    await click('#btnDebug');
    if ((await page.textContent('#btnDebugSwitch')).endsWith('Off')) await click('#btnDebugSwitch');
    await check('debug switch', 'screenDebug');
    await click('#btnDebugBack');
    await click('#btnOptionsBack');
  });

  await section(`${size} characters`, async () => {
    await click('#btnWho');
    await check('characters', '.ward-slots');
    await click('.ward-rename');
    await check('characters: name box', '.ward-dialog input');
    await key('Escape');
    await click('.ward-switch');
    await check('characters: players', '.ward-players');
    await click('.ward-add');
    await page.fill('.ward-dialog input', 'Tester');
    await key('Enter');
    await check('characters: new player', '.ward-tabs');
    await click('.ward-foot button.ward-done, .ward-done.primary');
    await click('.ward-switch');
    await click('.ward-player:not(.chosen) .ward-remove');
    await check('characters: remove', '.ward-dialog:not(.hidden)');
    await click('.ward-dialog button.primary');
    await click('.ward-removed');
    await check('characters: removed players', '.ward-restore');
    await key('Escape');
    await key('Escape');
    await click('.ward-change');
    for (const tab of await each('.ward-tab', 'tab')) {
      await click(`.ward-tab[data-tab="${tab}"]`);
      await check('characters: ' + tab, '.ward-options');
    }
    await click('.ward-tab[data-tab="hair"]');
    await click('.ward-any');
    await check('characters: any color', '.ward-dialog:not(.hidden)');
    await key('Escape');
    await key('Escape');
    await click('#screenChars .ward-done');
  });

  await section(`${size} backups`, async () => {
    await click('#btnSingleplayer');
    await click('#btnBackupAll');
    await wait(() => !!document.querySelector('#backupPanel .backup-big'));
    await check('back up', 'backupPanel');
    const [file] = await Promise.all([page.waitForEvent('download'), go('#backupPanel .backup-big')]);
    await check('backed up', '.backup-again');
    await page.setInputFiles('#backupFile', await file.path());
    await wait(() => !!document.querySelector('.backup-world'));
    await check('bring in', 'backupPanel');
    await click('#btnBackupClose');
    await page.setInputFiles('#backupFile', { name: 'no.txt', mimeType: 'text/plain', buffer: Buffer.from('not a world') });
    await wait(() => /Could Not/.test(document.getElementById('backupTitle').textContent));
    await check('bring in: a bad file', 'backupPanel');
    await click('#btnBackupClose');
    await go('#btnPlayWorld');
    await wait(() => document.body.classList.contains('is-playing') && !!window.__s());
    await step(5);
  });

  // ------------------------------------------------------------------ in the world

  await page.evaluate(() => {
    const s = window.__s();
    const { W, B } = window.__m;
    const x = Math.floor(s.player.x);
    const floor = Math.round(s.player.y);
    for (let dx = -14; dx <= 14; dx++) {
      for (let y = floor - 10; y <= floor; y++) {
        W.setTile(s.world, x + dx, y, y === floor ? B.STONE : B.AIR, { silent: true });
      }
    }
    Object.assign(s.player, { x: x + 0.5, y: floor, vx: 0, vy: 0 });
    s.timeOfDay = 0.5;
    s.folk.length = 0;
    s.world.meta.villages = [];
    s.ents.hostiles.length = 0;
    window.__at = { x, floor };
    window.__set = (dx, up, id) => W.setTile(s.world, x + dx, floor - up, id, { silent: true });
    window.__give = (id, n) => window.__m.inv.addItem(s.inv, id, n);
    s.inv.hotbar.fill(null);
    s.inv.bag.fill(null);
  });

  await section(`${size} backpack, craft, creative and chests`, async () => {
    await page.evaluate(() => {
      const { B } = window.__m;
      for (const [id, n] of [[B.WOOD, 40], [B.STONE, 60], [B.COAL, 20], ['apple', 9], ['wheat', 9], ['carrot', 9]]) window.__give(id, n);
    });
    await check('the hotbar and hearts', null);
    await click('#btnBag');
    await check('backpack', 'bagOpen');
    await press('bagHit', { kind: 'look' });
    await check('backpack > look', 'screenChars');
    await click('#screenChars .ward-done');
    await reset();

    await click('#btnCraft');
    await check('craft', 'craftOpen');
    for (const tab of await values('craftHit', 'tab', 'tab')) {
      await press('craftHit', { kind: 'tab', tab });
      await check('craft: ' + tab, 'craftOpen');
    }
    await page.evaluate(async () => (await import('/js/session/debugActions.js')).unlockAllRecipes(window.__s()));
    await press('craftHit', { kind: 'tab', tab: 'all' });
    const [fam] = await values('craftHit', 'family', 'fam');
    await press('craftHit', { kind: 'family', fam });
    await check('craft: a family open', 'craftFamily');
    await press('craftHit', { kind: 'canOnly' });
    await check('craft: can make now', 'craftOpen');
    const [make] = await values('craftHit', 'select', 'id');
    await press('craftHit', { kind: 'select', id: make });
    await press('craftHit', { kind: 'craft' });
    await check('craft: something in the list', 'craftOpen');
    await reset();
    await check('the list beside the hotbar', null);

    await page.evaluate(async () => (await import('/js/session/debugActions.js')).openItems(window.__s()));
    await check('creative', 'creativeOpen');
    for (const tab of await values('creativeHit', 'ctab', 'tab')) {
      await press('creativeHit', { kind: 'ctab', tab });
      await check('creative: ' + tab, 'creativeOpen');
      const [family] = await values('creativeHit', 'family', 'fam');
      if (family) {
        await press('creativeHit', { kind: 'family', fam: family });
        await check(`creative: ${tab}, a family open`, 'familyOpen');
      }
    }
    for (const words of ['wood', 'zzzz']) {
      await page.fill('#blockSearch', words);
      await check('creative: search ' + words, 'creativeOpen');
    }
    await reset();

    for (const treasure of [false, true]) {
      await page.evaluate((treasure) => {
        const s = window.__s();
        const { B, items } = window.__m;
        window.__set(1, 1, B.CHEST);
        if (treasure) (s.world.meta.treasure ||= {})[items.tileKey(window.__at.x + 1, window.__at.floor - 1)] = 1;
        s.player.facing = 1;
      }, treasure);
      await key('f');
      await check(treasure ? 'treasure chest' : 'chest', 'chestOpen');
      await reset();
    }
    await page.evaluate(() => window.__set(1, 1, window.__m.B.AIR));

    await page.evaluate(() => window.__set(1, 1, window.__m.B.SIGN));
    await key('f');
    await check('sign words', 'signPanel');
    await click('#btnSignCancel');
    await page.evaluate(() => window.__set(1, 1, window.__m.B.AIR));
  });

  await section(`${size} portals`, async () => {
    for (const others of [0, 1, 11]) {
      await page.evaluate((others) => {
        const s = window.__s();
        const { B, portals } = window.__m;
        const { x, floor } = window.__at;
        s.world.meta.portals = {};
        const build = (dx, up) => {
          for (let i = 0; i < 6; i++) window.__set(dx + i % 2, up + Math.floor(i / 2), B.PORTAL + i);
          portals.registerPortal(s.world, x + dx, floor - up);
        };
        build(3, 1);
        for (let i = 0; i < 11; i++) for (let c = 0; c < 6; c++) window.__set(-12 + i * 2 + c % 2, 6 + Math.floor(c / 2), B.AIR);
        for (let i = 0; i < others; i++) build(-12 + i * 2, 6);
        s.ui.portalOpen = { x: x + 3, y: floor - 1, scroll: 0 };
      }, others);
      await check(`portals, ${others} others`, 'portalOpen');
    }
    await press('portalHit', { kind: 'rename' });
    await check('portal name', 'signPanel');
    await click('#btnSignCancel');
    await press('portalHit', { kind: 'go' });
    await check('travel between portals', null);
    await step(90);
    await reset();
    await page.evaluate(() => Object.assign(window.__s().player,
      { x: window.__at.x + 0.5, y: window.__at.floor, vx: 0, vy: 0 }));
    await step(30);
  });

  await section(`${size} house sign`, async () => {
    /** A room up in the air to the left, with its sign. */
    await page.evaluate(() => {
      const s = window.__s();
      const { W, B, V } = window.__m;
      const { x, floor } = window.__at;
      window.__house = () => {
        for (let dx = -13; dx <= -4; dx++) {
          for (let up = 0; up <= 5; up++) {
            const edge = dx === -13 || dx === -4 || up === 0 || up === 5;
            window.__set(dx, up, edge ? B.PLANKS : B.AIR);
            if (!edge) W.setWall(s.world, x + dx, floor - up, 1);
          }
        }
        window.__set(-4, 1, B.DOOR);
        window.__set(-4, 2, B.DOOR_TOP);
        window.__set(-11, 1, B.TABLE);
        window.__set(-10, 1, B.CHAIR);
        window.__set(-9, 2, B.TORCH);
        window.__set(-6, 3, B.HOUSE_SIGN);
        V.noteSign(s.world.meta, x - 6, floor - 3);
      };
      window.__sign = () => ({ sx: x - 6, sy: floor - 3 });
    });
    const sign = async (name, villagers, broken = false) => {
      await page.evaluate(([villagers, broken]) => {
        const s = window.__s();
        const { B, V } = window.__m;
        window.__house();
        if (broken) window.__set(-11, 1, B.AIR);
        const { sx, sy } = window.__sign();
        s.world.meta.villagers = JSON.parse(JSON.stringify(villagers).replace(/"HERE"/g, sx).replace(/"SY"/g, sy));
        s.world.meta.milestones ||= {};
        delete s.world.meta.milestones.first_crop;
        if (villagers.ready) s.world.meta.milestones.first_crop = 1;
        s.folk.length = 0;
        s.ui.folkOpen = { type: 'house', x: sx, y: sy, report: null, at: 0 };
        void V;
      }, [villagers, broken]);
      await check('house sign: ' + name, 'folkOpen');
      await reset();
    };
    await sign('bad house', {}, true);
    await sign('good house, no villager', {});
    await sign('good house, one ready', { ready: true });
    await sign('lived in', { list: [{ kind: 'farmer', sx: 'HERE', sy: 'SY' }] });
    await sign('lived in, with a problem', { list: [{ kind: 'farmer', sx: 'HERE', sy: 'SY' }] }, true);
    await sign('everyone has a home', { list: VILLAGERS.map((v, i) => ({ kind: v.kind, sx: i, sy: 1 })) });
  });

  await section(`${size} talking to villagers`, async () => {
    const talk = async (name, kind, more, broken = false) => {
      await page.evaluate(([kind, more, broken]) => {
        const s = window.__s();
        const { B, V } = window.__m;
        const { x, floor } = window.__at;
        const { sx, sy } = window.__sign();
        window.__house();
        if (broken) window.__set(-11, 1, B.AIR);
        const resident = { kind, sx, sy, ...more };
        s.world.meta.villagers = { list: resident.village ? [] : [resident] };
        s.folk.length = 0;
        s.folk.push(V.makeWalker(resident, [x + 1, floor]));
        s.player.facing = 1;
      }, [kind, more, broken]);
      await key('f');
      await check('talk: ' + name, 'folkOpen');
      const text = await page.evaluate(() => window.__s().ui.folkOpen
        && window.__s().ui.folkHit.filter(h => h.kind === 'trade').length);
      ok(text > 0, `${size} talk: ${name} shows trades`);
      await reset();
    };
    for (const { kind } of VILLAGERS) {
      await talk(`${kind} at home`, kind, {});
      await talk(`${kind} with a problem in the house`, kind, {}, true);
      await talk(`${kind} of a village`, kind, { village: true });
      await talk(`${kind} of a Bamboo Forest village`, kind, { village: true, name: 'Mei', wear: 1 });
    }
    await page.evaluate(() => { window.__s().folk.length = 0; window.__s().world.meta.villagers = {}; });
  });

  await section(`${size} pause, awards, map and the tour`, async () => {
    await key('Escape');
    await check('paused', 'btnPauseBackup');
    await click('#btnPauseBackup');
    await wait(() => !!document.querySelector('#backupPanel .backup-big'));
    await check('back up from the pause window', 'backupPanel');
    await click('#btnBackupClose');
    await click('#btnPauseAwards');
    await check('awards', 'awardsOpen');
    await reset();
    await page.evaluate(async () => {
      const s = window.__s();
      const { unlockMilestone } = await import('/js/interact/milestones.js');
      unlockMilestone(s.world.meta, s.stats, s.ui, 'first_villager');
    });
    await check('award banner', 'awardShown');
    await key('m');
    await check('big map', 'mapOpen');
    for (const k of ['=', '-']) await key(k);
    await check('big map, zoomed', 'mapOpen');
    await reset();
    await page.evaluate(() => { const s = window.__s(); s.world.meta.guide = window.__m.guide.newGuide(); s.ui.guideCard = null; });
    await check('quick tour question', 'guideCard');
    await page.evaluate(() => { window.__s().world.meta.guide.ask = 0; });
    await check('quick tour step', 'guideCard');
    await page.evaluate(() => { delete window.__s().world.meta.guide; });
    await page.evaluate(() => { window.__s().player.hp = -1; });
    await check('falling down and waking up', null);
  });

  await section(`${size} cheats and builds`, async () => {
    await openExtras(page, click, step);
    await click('#cheatBtnmenu');
    await check('cheats', 'cheatPanel');
    for (const page_ of ['hatch', 'goplace']) {
      await click(`#cheatList [data-cheat="${page_}"]`);
      await check('cheats: ' + page_, 'cheatPanel');
      await click('#btnCheatPanelBack');
    }
    await click('#cheatList [data-cheat="build"]');
    await check('builds', 'prefabsPanel');
    for (const group of await each('#buildTabs button', 'group')) {
      await click(`#buildTabs [data-group="${group}"]`);
      // A few pictures are painted each frame.
      for (let i = 0; i < 200 && await page.$('.build-picture:not([data-painted])'); i++) await step(1);
      await check('builds: ' + group, 'prefabsPanel');
    }
    await click('#btnClosePrefabs');
  });

  await section(`${size} debug menu and shrine`, async () => {
    await openExtras(page, go, step);
    await go('#btnDebugMenu');
    await wait(() => !!document.querySelector('#debugTabs button'));
    await check('debug', 'debugPanel');
    for (const tab of await each('#debugTabs button', 'tab')) {
      await click(`#debugTabs [data-tab="${tab}"]`);
      if (tab === 'saves') await wait(() => !!document.querySelector('[data-slot="3"]'));
      await check('debug: ' + tab, 'debugPanel');
    }
    await click('#debugTabs [data-tab="player"]');
    await click('[data-opt="items"]');
    await check('debug: give any item', '.debug-grid');
    await click('#btnDebugClose');
    // Every picture drawn over the game at once.
    await click('#debugTabs [data-tab="info"]');
    await click('[data-opt="overlay"]');
    await wait(() => /On/.test(document.querySelector('[data-opt="overlay"]').textContent));
    await click('#debugTabs [data-tab="show"]');
    for (const id of await each('#debugBody [data-opt]', 'opt')) {
      await go(`[data-opt="${id}"]`);
      await wait((id) => /On/.test(document.querySelector(`[data-opt="${id}"]`).textContent), id);
    }
    await click('#btnDebugClose');
    await check('debug pictures over the game', null);
    await openExtras(page, go, step);
    await go('#btnDebugMenu');
    await click('#debugTabs [data-tab="shrines"]');
    await go('[data-opt="enterShrine"]');
    await wait(() => !!window.__s().shrine?.draw);
    await check('shrine', null);
    await key('Escape');
    await check('paused in a shrine', null);
    await key('Escape');
    await click('#btnLeaveShrine');
    await check('out of the shrine', null);
    // A finished shrine left part way through: the door asks.
    await page.evaluate(() => { window.__s().world.meta.shrines = { forest: { room: 3, done: 1 } }; });
    await openExtras(page, go, step);
    await go('#btnDebugMenu');
    await click('#debugTabs [data-tab="shrines"]');
    await click('[data-opt="enterShrine"]');
    await check('at the shrine door', 'shrinePanel');
    await click('#btnShrineNotNow');
  });

  for (const script of await page.coverage.stopJSCoverage()) {
    for (const f of script.functions) if (f.ranges[0].count > 0) called.add(f.functionName);
  }
  await context.close();
}

await run(640, 400, { viewport: { width: 640, height: 400 } });
await run(390, 600, touchDevice(390, 600));

// ------------------------------------------------------- nothing left out

/** Every match of `re` (its first group) in the files under `dir`. */
function inSource(dir, re) {
  const found = new Set();
  for (const f of fs.readdirSync(path.join(root, dir), { recursive: true })) {
    if (!f.endsWith('.js')) continue;
    for (const m of fs.readFileSync(path.join(root, dir, f), 'utf8').matchAll(re)) found.add(m[1]);
  }
  return [...found];
}

await section('Every window in the source was opened', async () => {
  const lists = [
    ['ui flag', inSource('js', /\bui\.(\w+Open)\b/g), flagsSeen],
    ['page element', [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/<div\b[^>]*>/g)]
      .map(m => m[0]).filter(tag => /class="(?:[^"]* )?screen[ "]/.test(tag))
      .map(tag => (/\bid="(\w+)"/.exec(tag) || [, tag])[1]), screensSeen],
    ['drawing function', [...new Set([
      ...inSource('js', /function (draw\w*(?:Panel|BigMap|Card|Banner))\b/g),
      ...[...fs.readFileSync(path.join(root, 'js/render/folkMenu.js'), 'utf8').matchAll(/function (draw\w+)/g)].map(m => m[1]),
    ])], called],
  ];
  for (const [what, all, seen] of lists) {
    const missing = all.filter(n => !seen.has(n));
    ok(all.length > 5 && !missing.length, missing.length
      ? `add to tests/windows.test.mjs a step that opens the window with the ${what} "${missing.join('", "')}"`
      : `all ${all.length} by ${what}`);
  }
});

await finish('windows');
