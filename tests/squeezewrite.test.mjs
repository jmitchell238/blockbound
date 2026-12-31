/**
 * New worlds are saved squeezed (bb-4e3, part 2). The regular save does the
 * squeezing in a worker; a stand-in here answers only when the test says so.
 * Whatever the worker does, no world may be lost or rolled back.
 */
import { load, ok, section, finish, disk, full, Save, GC, BLOCK, input } from './lib/arena.mjs';

const { squeeze, unsqueeze, isSqueezed } = await load('js/save/squeeze.js');
const Store = await load('js/save/worldStore.js');
const Late = await load('js/save/lateSave.js');
const B = await load('js/save/backup.js');
const A = await load('js/systems/autosave.js');
const WC = await load('js/session/worldCopies.js');
const Copies = await load('js/save/copies.js');

const copies = new Map();
Copies.setCopyStore({ get: async k => copies.get(k), set: async (k, v) => { copies.set(k, v); }, del: async k => { copies.delete(k); } });

const key = (id) => 'blockbound-w-' + id;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/** Stand-in workers. `made` lists every one the game asked for. */
function fakes({ failStart = false, failPost = false } = {}) {
  const made = [];
  let asks = 0;
  Late.setSqueezeWorker(() => {
    asks++;
    if (failStart) throw new Error('no worker here');
    const w = {
      posts: [], gone: false, onmessage: null, onerror: null, onmessageerror: null,
      postMessage(m) {
        if (failPost) throw new Error('cannot send');
        this.posts.push(m);
      },
      terminate() { this.gone = true; },
      say(data) { this.onmessage({ data }); },
      /** Answer the last thing asked, as the real worker does. */
      answer(n = this.posts.length - 1) {
        const m = this.posts[n];
        this.say({ n: m.n, small: squeeze(m.text) });
      },
    };
    made.push(w);
    return w;
  });
  return { made, get asks() { return asks; }, get w() { return made[made.length - 1]; } };
}

let s;
let meta;
let count = 1;
const stored = () => JSON.parse(Store.readWorldText(meta.id));
const raw = () => disk[key(meta.id)];
/** Something that shows in the save: how many planks he holds. */
const change = () => { s.inv.hotbar[0] = { id: BLOCK.PLANKS, count: ++count }; return count; };
const planks = () => stored().inv.hotbar[0].count;
/** The regular save, as the game's clock does it. */
const tick = () => { s.saveTimer = 12; A.tickAutosave(s, 0.05); };

/** A new world, played, and saved once. */
async function start(name = 'New') {
  meta = Save.createWorldEntry({ name, worldSizeId: 'tour', difficultyId: 'normal' });
  s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 7, input });
  change();
  A.saveSession(s);
}

function page() {
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const win = new EventTarget();
  let screen = 'play';
  A.saveOnLeave(doc, win, () => (screen === 'play' ? GC.getSession() : null));
  return {
    hide() { doc.visibilityState = 'hidden'; doc.dispatchEvent(new Event('visibilitychange')); },
    leave() { win.dispatchEvent(new Event('pagehide')); },
    screen(name) { screen = name; },
  };
}

await section('New worlds are packed; the first save is on the spot', async () => {
  const f = fakes();
  meta = Save.createWorldEntry({ name: 'First', worldSizeId: 'tour', difficultyId: 'normal' });
  ok(meta.packed === true, 'marked packed');
  s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 7, input });
  change();
  tick();
  ok(f.asks === 0 && isSqueezed(raw()) && planks() === count, 'nothing saved yet: squeezed at once, no worker');
});

await section('The regular save is squeezed by the worker and written when it answers', async () => {
  await start();
  const f = fakes();
  const was = raw();
  meta.lastPlayed = 1;
  meta.saveFailed = true;
  s.stats.blocksMined = 41;
  const n = change();
  tick();
  ok(f.w.posts.length === 1 && s.saveTimer === 0, 'the worker is asked');
  ok(raw() === was && meta.lastPlayed === 1 && meta.blocksMined !== 41, 'nothing is written or recorded before it answers');
  f.w.answer();
  ok(isSqueezed(raw()) && Store.readWorldText(meta.id) === f.w.posts[0].text && planks() === n, 'then its text is stored');
  ok(meta.lastPlayed > 1 && meta.blocksMined === 41 && meta.saveFailed === false && meta.hasData === true, 'and the list entry says so');
  ok(JSON.parse(disk['blockbound-library'] ?? 'null')?.worlds.find(w => w.id === meta.id).blocksMined === 41
    || Object.values(disk).some(v => v.includes('"blocksMined":41')), 'and the stored list too');
});

await section('Only the regular save uses the worker', async () => {
  await start();
  const f = fakes();
  const p = page();
  const check = (what, act) => {
    const n = change();
    act();
    ok(f.asks === 0 && planks() === n && isSqueezed(raw()), what + ' saves on the spot, squeezed');
  };
  check('asking to save', () => A.saveSession(s));
  check('hiding the page', () => p.hide());
  check('pausing', () => GC.pressPause());
  check('going to the menu', () => GC.enterMenu());
});

await section('A world made before this is never squeezed and never sent to the worker', async () => {
  await start('Old friend');
  delete meta.packed;
  Save.saveLibrary();
  const f = fakes();
  const n = change();
  tick();
  const now = Save.sessionSaveText(s.world, s.player, s.inv, s.timeOfDay, s.ents);
  ok(f.asks === 0 && raw() === now && now.startsWith('{"world":') && planks() === n, 'the regular save is plain');
  change(); A.saveSession(s);
  ok(raw().startsWith('{'), 'so is any other save');
  // Even one somehow found squeezed goes back to plain: the flag decides, not what is stored.
  disk[key(meta.id)] = squeeze(raw());
  tick();
  ok(f.asks === 0 && raw().startsWith('{'), 'the flag decides, not what is stored');
  meta.packed = 'yes';
  tick();
  ok(f.asks === 0 && raw().startsWith('{'), 'and only true counts');
  GC.enterMenu();
  ok(Save.writeRestoredSave(meta.id, raw(), {}) && raw().startsWith('{'), 'a restored copy is plain');
});

await section('Leaving while a background save runs keeps the newer save', async () => {
  for (const [what, leave] of [
    ['hiding', () => page().hide()],
    ['closing', () => page().leave()],
    ['going to the menu', () => GC.enterMenu()],
    ['pausing', () => GC.pressPause()],
  ]) {
    await start();
    const f = fakes();
    change();
    tick();
    const newer = change();
    leave();
    const kept = raw();
    f.w.answer();
    ok(raw() === kept && planks() === newer, `${what}: the late answer is dropped`);
  }
});

await section('A page left on a menu screen still finishes what was waiting', async () => {
  await start();
  const f = fakes();
  const n = change();
  tick();
  const p = page();
  p.screen('chars');
  p.leave();
  ok(planks() === n && isSqueezed(raw()), 'written on the spot');
  const kept = raw();
  f.w.answer();
  ok(raw() === kept, 'and the answer that comes after is ignored');
});

await section('Deleting, restoring and new things are not undone', async () => {
  await start();
  let f = fakes();
  change(); tick();
  const gone = meta.id;
  GC.swapSession(null);
  Save.deleteWorld(gone);
  f.w.answer();
  ok(!(key(gone) in disk) && !Save.getWorldMeta(gone), 'a deleted world stays deleted');

  await start();
  f = fakes();
  const old = Store.readWorldText(meta.id);
  change(); tick();
  change(); tick();
  ok(Save.writeRestoredSave(meta.id, old, {}), 'restored');
  const kept = raw();
  f.w.answer();
  ok(raw() === kept && Store.readWorldText(meta.id) === old && isSqueezed(kept), 'the restored save stands, squeezed');
  ok(f.w.posts.length === 1, 'and the save that was waiting is not sent either');

  await start();
  f = fakes();
  change(); tick();
  await WC.makeCopy(s, '1');
  const inCopy = count;
  change(); tick();
  const r = await WC.restoreCopy(s, '1');
  s = GC.getSession();
  const after = raw();
  f.w.answer(0);
  ok(r.ok && raw() === after && planks() === inCopy && isSqueezed(after), 'so does restoring a spare copy while playing');

  await start();
  f = fakes();
  change(); tick();
  s.noSave = true;
  let was = raw();
  f.w.answer();
  ok(raw() === was, 'a session told not to save is not written');

  await start();
  f = fakes();
  change(); tick();
  was = raw();
  const mine = meta.id;
  // As after another world was picked without this one being finished first.
  Save.claimSlot(s.world, 'other');
  f.w.answer();
  ok(disk[key(mine)] === was, 'a world that no longer owns the slot is not written');

  await start();
  f = fakes();
  change(); tick();
  Store.writeWorldText(meta.id, Store.readWorldText(meta.id).replace('"timeOfDay"', '"later":1,"timeOfDay"'), { squeezed: true });
  was = raw();
  f.w.answer();
  ok(raw() === was, 'any other write of the world makes the answer stale');
});

await section('New things are written squeezed into a packed world, plain into an old one', async () => {
  for (const packed of [true, false]) {
    fakes();
    // As though saved by a version without them.
    meta = Save.createWorldEntry({ name: 'Things ' + packed, worldSizeId: 'standard', difficultyId: 'normal' });
    if (!packed) delete meta.packed;
    s = await GC.enterPlay(false, { worldSizeId: 'standard', difficultyId: 'normal', seed: 7, input, additions: [] });
    GC.enterMenu();
    const data = stored();
    delete data.world.meta.tracked;
    Store.writeWorldText(meta.id, JSON.stringify(data), { squeezed: packed });
    const was = raw();
    Save.loadWorldData(meta.id);
    s = await GC.enterPlay(true, { worldSizeId: 'standard', difficultyId: 'normal', input });
    ok(raw() !== was && stored().world.meta.added['forest-stone'] && isSqueezed(raw()) === packed, packed ? 'squeezed' : 'plain');
    GC.enterMenu();
  }
});

await section('One job at a time, and only the newest waits', async () => {
  await start();
  const f = fakes();
  const one = change(); tick();
  change(); tick();
  const three = change(); tick();
  ok(f.w.posts.length === 1 && f.made.length === 1, 'only one is being squeezed');
  f.w.answer();
  ok(planks() === one && f.w.posts.length === 2, 'the first is written, then the next is sent');
  f.w.answer();
  ok(planks() === three && f.w.posts.length === 2, 'which is the newest; the one between was dropped');

  change(); tick();
  change(); tick();
  const newer = change();
  A.saveSession(s);
  f.w.answer();
  ok(f.w.posts.length === 3 && planks() === newer, 'a waiting save older than one made on the spot is not sent');

});

await section('Storage full: the last good save stays and the player is told', async () => {
  await start();
  const f = fakes();
  const good = raw();
  meta.lastPlayed = 1;
  change(); tick();
  s.ui.toast = '';
  full.saves = true;
  f.w.answer();
  ok(raw() === good, 'the last good save is still there');
  ok(meta.saveFailed === true && meta.hasData === true && meta.lastPlayed > 1, 'the list entry says it failed');
  ok(/Could not save — device storage is full/.test(s.ui.toast), 'and the player is told');
  full.saves = false;
  const n = change(); tick();
  s.ui.toast = '';
  f.w.answer();
  ok(planks() === n && meta.saveFailed === false && /Saved again/.test(s.ui.toast), 'then told when it saves again');

  full.saves = true;
  change(); tick();
  change(); tick();
  f.w.answer();
  full.saves = false;
  f.w.answer();
  ok(planks() === count, 'a save waiting behind a failed one is still tried');
});

await section('No worker, or one that will not start: saved on the spot, and not asked again', async () => {
  await start();
  Late.setSqueezeWorker(null);
  ok(typeof Worker === 'undefined', '(Node has none)');
  let n = change(); tick();
  ok(planks() === n && isSqueezed(raw()), 'no worker at all');

  let f = fakes({ failStart: true });
  n = change(); tick();
  ok(planks() === n && isSqueezed(raw()), 'it cannot be made');
  n = change(); tick();
  ok(planks() === n && f.asks === 1, 'and is not tried again');

  f = fakes({ failPost: true });
  n = change(); tick();
  ok(planks() === n && f.w.gone, 'it cannot be sent to');
  n = change(); tick();
  ok(planks() === n && f.asks === 1, 'and is not tried again');

  f = fakes();
  n = change(); tick();
  const stopped = [];
  f.w.onerror({ preventDefault() { stopped.push(1); } });
  ok(planks() === n && f.w.gone && stopped.length === 1, 'it errors before it ever answers');
  n = change(); tick();
  ok(planks() === n && f.asks === 1, 'and is not tried again');
});

await section('A worker that never answers, or stops answering', async () => {
  await start();
  Late.lateWait.ms = 30;
  let f = fakes();
  const was = raw();
  let n = change(); tick();
  ok(raw() === was, 'waited for');
  await sleep(80);
  ok(planks() === n && f.w.gone, 'then saved on the spot');
  f.w.answer();
  ok(planks() === n, 'an answer after that changes nothing');
  n = change(); tick();
  ok(planks() === n && f.asks === 1, 'one that never answered is not tried again');

  f = fakes();
  change(); tick();
  f.w.answer();
  n = change(); tick();
  await sleep(80);
  ok(planks() === n && f.w.gone, 'one that hangs later: saved on the spot');
  change(); tick();
  ok(f.made.length === 2, 'and a fresh one is tried');

  f = fakes();
  change(); tick();
  const newest = change(); tick();
  await sleep(80);
  ok(planks() === newest, 'with a newer save waiting, the newer is the one written');

  f = fakes();
  change(); tick();
  A.saveSession(s);
  const kept = raw();
  await sleep(80);
  ok(raw() === kept, 'and nothing stale is written when its time runs out');
  Late.lateWait.ms = 10000;
});

await section('A worker that answers wrongly', async () => {
  await start();
  for (const [what, small] of [
    ['nonsense', 'Z1.nonsense'],
    ['plain text', '{"world":null}'],
    ['nothing', undefined],
    ['some other text squeezed', squeeze('{"world":null}')],
    ['cut short', null],
  ]) {
    const f = fakes();
    const n = change(); tick();
    const m = f.w.posts[0];
    f.w.say({ n: m.n, small: small === null ? squeeze(m.text).slice(0, -3) : small });
    ok(planks() === n && isSqueezed(raw()), `${what}: saved on the spot instead`);
  }
  let f = fakes();
  let n = change(); tick();
  f.w.say({ n: f.w.posts[0].n, error: 'does not come back' });
  ok(planks() === n, 'it says it could not: saved on the spot');
  change(); tick();
  ok(f.made.length === 1 && f.w.posts.length === 2, 'and it is still used');

  f = fakes();
  n = change(); tick();
  const was = raw();
  f.w.say({ n: -5, small: squeeze('x') });
  f.w.say(null);
  ok(raw() === was, 'an answer to nothing asked is ignored');
  f.w.answer();
  ok(planks() === n, 'and the right one still counts');
});

await section('Backing up or opening during a job finishes it first', async () => {
  await start();
  let f = fakes();
  let n = change(); tick();
  change(); n = count; tick();
  const got = Save.worldForBackup(meta.id).save;
  ok(JSON.parse(got).inv.hotbar[0].count === n && planks() === n, 'the backup has the newest, and so has the device');
  const kept = raw();
  f.w.answer();
  ok(raw() === kept, 'the answer is ignored');

  f = fakes();
  n = change(); tick();
  Save.loadWorldData(meta.id);
  ok(Save.save.inv.hotbar[0].count === n, 'loading reads the newest');

  f = fakes();
  n = change(); tick();
  const mine = meta.id;
  const other = Save.createWorldEntry({ name: 'Next', worldSizeId: 'tour', difficultyId: 'normal' });
  ok(JSON.parse(Store.readWorldText(mine)).inv.hotbar[0].count === n, 'making another world writes it first');
  Save.loadWorldData(mine);
  Save.claimSlot(s.world, mine);
  n = change(); tick();
  Save.selectWorld(other.id);
  ok(JSON.parse(Store.readWorldText(mine)).inv.hotbar[0].count === n, 'so does picking another');
  ok(!(key(other.id) in disk), 'and nothing goes into the one picked');
});

await section('A backup keeps packed, and only that', async () => {
  fakes();
  await start('Travels');
  GC.enterMenu();
  const text = Store.readWorldText(meta.id);
  const pack = async (entry) => B.packBackup([entry], Save.library.players, { gzip: false, now: 1 });
  const made = await pack({ ...Save.worldForBackup(meta.id) });
  const entry = JSON.parse(JSON.parse(made.text).data).worlds[0];
  ok(entry.meta.packed === true && entry.save === text && entry.save.startsWith('{'), 'the file says packed and holds plain text');
  ok(Object.keys(JSON.parse(made.text)).join() === 'mark,format,version,made,count,gz,data' && JSON.parse(made.text).format === 1,
    'the file format is the same');

  const bring = async (file) => {
    const read = await B.readBackup(file);
    const r = B.bringIn(read.worlds[0]);
    return { r, m: Save.getWorldMeta(r.id), stored: disk[key(r.id)] };
  };
  let got = await bring(made.text);
  ok(got.r.ok && got.m.packed === true && isSqueezed(got.stored) && unsqueeze(got.stored) === text, 'brought in packed and squeezed');

  delete meta.packed;
  const old = await pack({ meta, save: text });
  ok(!('packed' in JSON.parse(JSON.parse(old.text).data).worlds[0].meta), 'an old world has no such word in its file');
  got = await bring(old.text);
  ok(got.r.ok && !('packed' in got.m) && got.stored === text, 'and is brought in plain');

  for (const odd of ['true', 1]) {
    const file = JSON.parse(old.text);
    const inner = JSON.parse(file.data);
    const e = inner.worlds[0];
    e.meta.packed = odd;
    e.sum = B.checksum(JSON.stringify([e.meta, e.players, e.save]));
    file.data = JSON.stringify(inner);
    got = await bring(JSON.stringify(file));
    ok(got.r.ok && !('packed' in got.m) && got.stored === text, `packed: ${JSON.stringify(odd)} is not true`);
  }
});

Late.setSqueezeWorker(null);
finish('squeezewrite');
