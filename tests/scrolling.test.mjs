/**
 * Every menu, at a tall phone, a short phone and a tablet: the way out is at the
 * top and stays there, and whatever scrolls says so exactly when there is more.
 */
import { SHOTS, open, hook, until, frames, ok, section, finish } from './lib/gamePage.mjs';
import { openExtras } from './lib/extras.mjs';

const SIZES = [[390, 600], [640, 400], [1024, 768]];
const shown = (id) => `#${id}:not(.hidden)`;

/** Lots of everything, so the lists have something to scroll. */
async function fill(page) {
  await page.evaluate(async () => {
    const S = await import('/js/save/save.js');
    const C = await import('/js/save/characters.js');
    S.setCheatsEnabled(true);
    S.setDebugEnabled(true);
    for (let i = 0; i < 8; i++) S.createWorldEntry({ name: 'World ' + i, seedInput: 'x' + i, difficultyId: 'normal', worldSizeId: 'tour' });
    const lib = S.library;
    for (let i = 0; i < 5; i++) C.addPlayer(lib, 'Player number ' + i, { name: 'Look', look: null });
    C.removePlayer(lib, lib.players[2].id);
    C.removePlayer(lib, lib.players[3].id);
    S.saveLibrary();
  });
}

/** From a fresh title screen. */
const click = async (page, ...path) => { for (const s of path) await page.click(s); };
const worlds = (page) => click(page, '#btnSingleplayer');
const options = (page) => click(page, '#btnOptions');
const who = (page, ...path) => click(page, '#btnWho', ...path);
async function play(page) {
  await page.click('#btnSingleplayer');
  await page.locator('.world-card:not(.create-card-tile)').last().click();
  await page.click('#btnPlayWorld');
  await until(page, () => window.__s() && window.__s().player.onGround);
}
const cheats = async (page) => { await play(page); await openExtras(page, (s) => page.click(s)); await page.click('#cheatBtnmenu'); };
async function debugItems(page) {
  await play(page);
  await openExtras(page, (s) => page.click(s));
  await page.click('#btnDebugMenu');
  await page.waitForSelector('#debugTabs button');
  for (const tab of await page.locator('#debugTabs button').all()) {
    await tab.click();
    if (await page.locator('#debugBody [data-opt="items"]').count()) break;
  }
  await page.click('#debugBody [data-opt="items"]');
}

const view = (name) => `.ward-card.view-${name}`;
/** name, how to get there, the card, its way out, where that leads, its main buttons. */
const MENUS = [
  ['help', (p) => click(p, '#btnHow'), '#howPanel', '#btnHow', '#howPanel.hidden', []],
  ['worlds', worlds, '#screenWorlds .menu-card', '#btnWorldsBack', shown('screenTitle'), ['#btnPlayWorld']],
  ['edit', async (p) => { await worlds(p); await p.locator('.world-card-edit').first().click(); },
    '#screenEdit .menu-card', '#btnEditBack', shown('screenWorlds'), ['#btnEditSave']],
  ['create', async (p) => { await worlds(p); await p.click('.create-card-tile'); },
    '#screenCreate .menu-card', '#btnCreateCancel', shown('screenWorlds'), ['#btnCreatePlay']],
  ['options', options, '#screenOptions .menu-card', '#btnOptionsBack', shown('screenTitle'), []],
  ['keys', (p) => click(p, '#btnOptions', '#btnKeys'), '#screenKeys .menu-card', '#btnKeysBack', shown('screenOptions'), ['#btnKeysReset']],
  ['cheats', (p) => click(p, '#btnOptions', '#btnCheats'), '#screenCheats .menu-card', '#btnCheatsBack', shown('screenOptions'), []],
  ['debug-switch', (p) => click(p, '#btnOptions', '#btnDebug'), '#screenDebug .menu-card', '#btnDebugBack', shown('screenOptions'), []],
  ['looks', (p) => who(p), view('slots'), '.ward-card .ward-done', shown('screenTitle'), []],
  ['players', (p) => who(p, '.ward-switch'), view('players'), '.ward-card .ward-done', view('slots'), []],
  ['removed', (p) => who(p, '.ward-switch', '.ward-removed'), view('removed'), '.ward-card .ward-done', view('players'), []],
  ['editor', (p) => who(p, '.ward-change'), view('editor'), '.ward-card .ward-done', view('slots'), []],
  ['new-look', (p) => who(p, '.ward-slot.empty >> nth=0'), view('editor'), '.ward-cancel', view('slots'), ['.ward-card .ward-done']],
  ['ask', (p) => who(p, '.ward-acts .ward-rename'), '.ward-ask', '.ward-ask .ward-no', '.ward-dialog.hidden', ['.ward-ask .primary']],
  ['color', (p) => who(p, '.ward-change', '.ward-any'), '.ward-picker', '.ward-pickback', '.ward-dialog.hidden', ['.ward-pickdone']],
  ['sign', async (p) => {
    await play(p);
    await p.evaluate(() => { window.__s().ui.signEdit = { x: 1, y: 1, text: '' }; });
  }, '#signPanel .menu-card', '#btnSignCancel', '#signPanel.hidden', ['#btnSignSave', '#btnSignClear']],
  ['cheat-panel', cheats, '#cheatPanel .menu-card', '#btnCheatPanelBack', '#cheatPanel.hidden', []],
  ['cheat-hatch', async (p) => { await cheats(p); await p.click('#cheatList [data-cheat="hatch"]'); },
    '#cheatPanel .menu-card', '#btnCheatPanelBack', '#cheatTitle:text-is("Cheats")', []],
  ['debug', async (p) => { await play(p); await openExtras(p, (s) => p.click(s)); await p.click('#btnDebugMenu'); },
    '#debugPanel .menu-card', '#btnDebugClose', '#debugPanel.hidden', []],
  ['debug-items', debugItems, '#debugPanel .menu-card', '#btnDebugClose', '#debugBody [data-opt="items"]', []],
  ['builds', async (p) => { await cheats(p); await p.click('#cheatList [data-cheat="build"]'); },
    '#prefabsPanel .menu-card', '#btnClosePrefabs', '#prefabsPanel.hidden', ['#btnUndoBuild']],
  ['look-in-game', async (p) => { await play(p); await p.evaluate(() => { window.__s().ui.lookOpen = true; }); },
    view('editor'), '.ward-card .ward-done', '#screenChars.hidden', []],
];

const settle = async (page) => { await frames(page); await frames(page); };

/** The way out as it is on screen right now. */
const exitState = (page, card, exit) => page.evaluate(([card, exit]) => {
  const c = document.querySelector(card);
  const b = document.querySelector(exit);
  const r = b.getBoundingClientRect(), k = c.getBoundingClientRect();
  // The middle and near each corner: nothing may sit over any of it.
  const clear = [[0.5, 0.5], [0.1, 0.2], [0.9, 0.2], [0.1, 0.8], [0.9, 0.8]]
    .every(([u, v]) => b.contains(document.elementFromPoint(r.x + r.width * u, r.y + r.height * v)));
  const others = [...c.querySelectorAll('button')].filter(e => e !== b && e.offsetParent
    // "Back up" saves a copy; it is no way out.
    && /^\W*(back(?! up)|close|cancel)\b/i.test(e.textContent));
  return {
    at: [r.x, r.y, r.width, r.height].map(Math.round).join(),
    inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5
      && clear,
    big: r.width >= 43.5 && r.height >= 43.5,
    // At the top of its card, against the left or the right side.
    top: r.top - k.top < 40, side: Math.min(r.left - k.left, k.right - r.right) < 40,
    others: others.map(e => e.textContent),
    size: Math.round(r.width / (+getComputedStyle(c).zoom || 1)) + 'x' + Math.round(r.height / (+getComputedStyle(c).zoom || 1)),
  };
}, [card, exit]);

/** Every scroller on screen, found by its style, against what its hint says. */
const scrollers = (page) => page.evaluate(() => [...document.querySelectorAll('#stage *')].filter((e) => {
  const s = getComputedStyle(e);
  return e.clientHeight && !['TEXTAREA', 'INPUT', 'SELECT'].includes(e.tagName)
    && /auto|scroll/.test(s.overflowX + s.overflowY);
}).map((e) => {
  const s = getComputedStyle(e);
  const x = /auto|scroll/.test(s.overflowX) ? e.scrollWidth - e.clientWidth : 0;
  const y = /auto|scroll/.test(s.overflowY) ? e.scrollHeight - e.clientHeight : 0;
  const want = [y > 4 && e.scrollTop > 4 && 'up', y - e.scrollTop > 4 && 'down',
    x > 4 && e.scrollLeft > 4 && 'left', x - e.scrollLeft > 4 && 'right'].filter(Boolean);
  const hint = e.nextElementSibling?.classList.contains('scroll-hint') ? e.nextElementSibling : null;
  const edges = hint && getComputedStyle(hint).display !== 'none'
    ? [...hint.children].filter(i => getComputedStyle(i).display !== 'none') : [];
  const r = e.getBoundingClientRect();
  const placed = edges.every((i) => {
    const h = i.getBoundingClientRect();
    return h.width > 0 && h.left >= r.left - 2 && h.right <= r.right + 2 && h.top >= r.top - 2 && h.bottom <= r.bottom + 2
      && Math.abs({ up: h.top - r.top, down: h.bottom - r.bottom, left: h.left - r.left, right: h.right - r.right }[i.dataset.edge]) <= 2;
  });
  return {
    name: e.id || e.className, want: want.join(), got: edges.map(i => i.dataset.edge).join(), placed,
    taps: !hint || getComputedStyle(hint).pointerEvents === 'none',
  };
}));

const scrollTo = (page, part) => page.evaluate((part) => {
  for (const e of document.querySelectorAll('#stage *')) {
    const s = getComputedStyle(e);
    if (!/auto|scroll/.test(s.overflowX + s.overflowY)) continue;
    e.scrollTop = (e.scrollHeight - e.clientHeight) * part;
    e.scrollLeft = (e.scrollWidth - e.clientWidth) * part;
  }
}, part);

const reachable = (page, selector) => page.evaluate((selector) => {
  const b = document.querySelector(selector);
  const r = b.getBoundingClientRect();
  return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 0.5
    && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
}, selector);

/** One size: every rule on every menu. Returns what broke, and how much was seen. */
async function sweep(width, height) {
  const { context, page, errors } = await open({ viewport: { width, height } });
  await fill(page);
  const bad = { exit: [], stays: [], works: [], hint: [], main: [] };
  const sizes = new Set();
  let hidden = 0;
  for (const [name, go, card, exit, after, mains] of MENUS) {
    try {
      await page.reload();
      await hook(page);
      await go(page);
      await page.waitForSelector(card);
      await settle(page);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${width}x${height}-${name}.png` });

      const first = await exitState(page, card, exit);
      sizes.add(first.size);
      if (!first.inView || !first.big || !first.top || !first.side || first.others.length) bad.exit.push(name + ' ' + JSON.stringify(first));
      for (const m of mains) if (!await reachable(page, m)) bad.main.push(`${name} ${m}`);

      for (const part of [0, 0.5, 1]) {
        await scrollTo(page, part);
        await settle(page);
        for (const s of await scrollers(page)) {
          if (s.want) hidden++;
          if (s.want !== s.got || !s.placed || !s.taps) bad.hint.push(`${name} ${s.name} at ${part}: ${JSON.stringify(s)}`);
        }
        if (SHOTS && part === 1) await page.screenshot({ path: `${SHOTS}/${width}x${height}-${name}-end.png` });
      }
      const last = await exitState(page, card, exit);
      if (last.at !== first.at || !last.inView) bad.stays.push(`${name} ${first.at} then ${last.at}`);

      await page.click(exit, { timeout: 3000 });
      await page.waitForSelector(after, { state: 'attached', timeout: 3000 });
    } catch (e) {
      bad.works.push(`${name}: ${e.message.split('\n')[0]}`);
    }
  }
  // A scroller nobody has told the helper about, as a new menu would be.
  await page.reload();
  await page.click('#btnOptions');
  await page.evaluate(() => {
    const box = document.createElement('div');
    box.id = 'newList';
    box.style.cssText = 'height:100px;width:200px;overflow:auto';
    box.innerHTML = '<div style="height:300px"></div>';
    document.querySelector('#screenOptions .menu-body').prepend(box);
  });
  await settle(page);
  const fresh = (await scrollers(page)).find(s => s.name === 'newList');
  await page.evaluate(() => { document.querySelector('#newList > div').style.height = '50px'; });
  await settle(page);
  const short = (await scrollers(page)).find(s => s.name === 'newList');
  await context.close();
  return { bad, sizes: [...sizes], hidden, fresh, short, errors };
}

const results = await Promise.all(SIZES.map(([w, h]) => sweep(w, h).catch(e => ({ e }))));
for (const [i, [w, h]] of SIZES.entries()) {
  await section(`${w}x${h}: ${MENUS.length} menus`, async () => {
    const r = results[i];
    if (r.e) throw r.e;
    const say = (list, what) => ok(!list.length, what + (list.length ? ':\n      ' + list.slice(0, 8).join('\n      ') : ''));
    say(r.bad.exit, 'the one way out is at the top corner of each card, in view and 44px');
    say(r.bad.stays, 'and stays there with everything scrolled to the end');
    say(r.bad.works, 'and every menu opens and its way out works');
    say(r.bad.main, 'main buttons are in reach on opening');
    say(r.bad.hint, `a fade and arrow exactly where there is more (${r.hidden} seen with more)`);
    ok(r.sizes.length === 1, 'the way out is one size everywhere: ' + r.sizes.join(' '));
    ok(r.hidden > 0, 'something did scroll, so the hint rule was tried');
    ok(r.fresh?.want === 'down' && r.fresh.got === 'down' && r.short?.got === '',
      'a list the helper was never told about gets one, and loses it when all fits');
    ok(!r.errors.length, 'no page errors ' + r.errors.join(' | '));
  });
}

await finish('scrolling');
