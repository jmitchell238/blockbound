/** The shrine's end: the way home, the record, the best time and playing again. */
import { load, ok, section, finish, disk, full, BLOCK, Save, GC, input, release } from './lib/arena.mjs';
import { S, SHRINES, SOLUTIONS, DT, frame, until, solve, enter } from './lib/shrine.mjs';

const Size = await load('js/core/worldSize.js');
const W = await load('js/world/index.js');
const B = await load('js/save/backup.js');
const { saveSession, saveOnLeave } = await load('js/systems/autosave.js');
const Door = await load('js/ui/shrineDoor.js');
const T = await load('js/session/debugTools.js');

const ROOMS = SHRINES.forest.rooms.length;
const LAST = ROOMS - 1;
const NOT_KEPT = /Could not save your progress/;

let count = 0;
async function newWorld() {
  if (S.inShrine()) S.leaveShrine();
  release();
  Save.createWorldEntry({ name: 'End' + count++, worldSizeId: 'tour', difficultyId: 'normal' });
  const s = await GC.enterPlay(false, { worldSizeId: 'tour', difficultyId: 'normal', seed: 7, input });
  s.inv.hotbar[0] = { id: 'stone_pick', count: 1, durability: 77 };
  s.inv.bag[3] = { id: BLOCK.DIRT, count: 12 };
  s.inv.worn[0] = { id: 'iron_helmet', count: 1, durability: 30 };
  s.player.hp = 64;
  s.player.hunger = 41;
  return s;
}
const { readWorldText } = await load('js/save/worldStore.js');
const payload = () => readWorldText(Save.activeWorldId);
const onDisk = () => JSON.parse(payload()).world.meta.shrines?.forest;
/** All of the outside world but the shrine's own record. */
const state = (s) => {
  const o = JSON.parse(Save.sessionSaveText(s.world, s.player, s.inv, s.timeOfDay, s.ents));
  delete o.world.meta.shrines;
  return JSON.stringify([o, s.player.x, s.player.y, s.player.hp, s.player.hunger, s.timeOfDay, s.world.meta.clock,
    Size.getWorldW(), Buffer.from(s.world.tiles).toString('base64')]);
};

/** Into the last door without playing the rooms: `as` is what the run counts as. */
function toTheDoor({ full: whole = true, t = 600 } = {}) {
  const s = GC.getSession();
  const sh = s.shrine;
  if (sh.room !== LAST) sh.goto(LAST);
  sh.solve();
  sh.full = whole;
  until(s, () => sh.engine.open, 1);
  // The clock as it stands on the last step.
  sh.t = t - DT;
  const { exit } = sh.rooms[LAST];
  Object.assign(s.player, { x: exit.x + 0.5, y: exit.y + 0.99, vx: 0, vy: 0 });
  until(s, () => !!sh.ending, 1);
  return s;
}
const playOut = () => { const s = GC.getSession(); until(s, () => !S.inShrine(), S.ENDING_SECS + 1); };
/** A whole visit that ends the shrine. */
function finishOnce(opts) {
  S.enterShrine('forest');
  toTheDoor(opts);
  playOut();
}

for (const mode of ['kids', 'classic']) {
  await section(`All eight rooms by real play, to the end and home (${mode})`, async () => {
    const out = await newWorld();
    Save.setControlMode(mode);
    const before = state(out);
    const s = enter(mode);
    ok(s.shrine.room === 0 && s.shrine.full, 'from room 1: a full run');
    const solved = SOLUTIONS.every((_, i) => solve(s, i, mode) != null);
    ok(solved && s.shrine.ending && s.shrine.engine.open, 'the last door opens, and through it the scene starts');
    const { time, newBest } = s.shrine.ending.result;
    ok(newBest && time > 5 && Math.abs(time - s.shrine.t) < 1, `a first best time, ${time} s`);
    ok(JSON.stringify(onDisk()) === JSON.stringify({ room: 0, done: 1, best: time }), 'already on disk as the scene starts: ' + JSON.stringify(onDisk()));
    ok(Size.getWorldW() === s.world.w, 'still at the shrine\'s width');
    until(s, () => !S.inShrine(), S.ENDING_SECS + 1);
    release();
    ok(GC.getSession() === out && state(out) === before, 'home: the world, the bag and the player as they were');
    ok(out.world.meta.shrines.forest.done === 1 && saveSession(out) && onDisk().best === time, 'and it stays written');
  });
}

await section('The scene: a tap skips it after a second, and it ends by itself', async () => {
  await newWorld();
  const taps = {
    tap: () => { input.tapPlace = { tx: 3, ty: 3 }; }, use: () => { input.usePressed = true; }, jump: () => { input.jumpPressed = true; },
  };
  for (const [name, tap] of Object.entries(taps)) {
    S.enterShrine('forest');
    const s = toTheDoor();
    until(s, () => false, S.SKIP_AFTER - 0.3);
    tap();
    frame();
    ok(S.inShrine(), `${name}: too soon to skip`);
    until(s, () => false, 0.4);
    ok(S.inShrine(), `${name}: an early tap is not remembered`);
    tap();
    frame();
    ok(!S.inShrine(), `${name}: then it goes home`);
  }
  S.enterShrine('forest');
  const s = toTheDoor();
  const took = () => s.shrine.ending.t;
  until(s, () => !S.inShrine(), 10);
  ok(!S.inShrine() && Math.abs(took() - S.ENDING_SECS) < 0.1 && S.ENDING_SECS >= 3 && S.ENDING_SECS <= 5, `about ${S.ENDING_SECS} s untouched`);
  S.enterShrine('forest');
  const r = toTheDoor();
  const sh = r.shrine;
  const room = sh.room;
  ok(!sh.reset() && !sh.goto(0) && !sh.solve() && !sh.helpNow() && sh.room === room && sh.ending, 'Reset and the debug jumps do nothing to it');
  input.pauseToggle = true;
  frame();
  until(r, () => false, 8);
  ok(r.paused && S.inShrine(), 'paused, it waits');
  S.leaveShrine();
});

await section('Leave, Menu or closing the page at any moment of the scene loses nothing', async () => {
  for (const at of [0, 0.1, 0.7, 1.2, 2.5, 4.3]) {
    for (const how of ['Leave', 'Menu', 'close']) {
      const out = await newWorld();
      const before = state(out);
      S.enterShrine('forest');
      const s = toTheDoor({ t: 321 });
      until(s, () => s.shrine.ending.t >= at, 6);
      let now = out;
      if (how === 'Leave') S.leaveShrine();
      else if (how === 'Menu') {
        GC.enterMenu();
        ok(JSON.parse(payload()).world.w === out.world.w, 'the outside world was saved');
      } else {
        const listen = {};
        const doc = { visibilityState: 'hidden', addEventListener: (k, f) => { listen[k] = f; } };
        saveOnLeave(doc, { addEventListener: (k, f) => { listen[k] = f; } }, () => GC.getSession());
        listen.visibilitychange();
        listen.pagehide();
        GC.swapSession(null);
        Size.applyWorldSize(out.world.w);
        Save.loadWorldData(Save.activeWorldId);
        now = await GC.enterPlay(true, { worldSizeId: 'tour', difficultyId: 'normal', input });
      }
      const rec = onDisk();
      const same = how === 'close'
        // Read back from disk, the same place and things.
        ? Math.abs(now.player.x - out.player.x) < 0.01 && now.world.w === out.world.w && now.inv.bag[3]?.count === 12
          && now.inv.worn[0]?.durability === 30 && now.player.hp === 64
        : state(out) === before;
      ok(same && Size.getWorldW() === 1024 && rec?.done === 1 && rec.best === 321 && rec.room === 0, `${how} at ${at} s: done, best and the world kept`);
    }
  }
});

await section('A save that fails at the end: home all the same, and said', async () => {
  const out = await newWorld();
  const before = state(out);
  S.enterShrine('forest');
  full.saves = true;
  toTheDoor({ t: 400 });
  playOut();
  full.saves = false;
  ok(GC.getSession() === out && state(out) === before, 'home, as he left it');
  ok(NOT_KEPT.test(out.ui.toast) && out.ui.toastT > 0, 'said: ' + out.ui.toast);
  ok(out.world.meta.shrines.forest.done === 1 && saveSession(out) && onDisk().best === 400, 'and the next save has it');
});

await section('The best time only gets better, and only from a whole run that was played', async () => {
  await newWorld();
  const best = () => onDisk()?.best;
  const results = [];
  S.shrineHooks.done = (outside, result) => results.push({ ...result, width: Size.getWorldW(), home: GC.getSession() === outside });
  finishOnce({ full: false, t: 5 });
  ok(onDisk().done === 1 && best() === undefined, 'not a whole run: done, and no best time');
  finishOnce({ t: 500 });
  ok(best() === 500, 'the first whole run sets it');
  finishOnce({ t: 700 });
  ok(best() === 500, 'a slower one leaves it');
  finishOnce({ t: 500 });
  ok(best() === 500 && results.at(-1).newBest === false, 'an equal one is not new');
  finishOnce({ t: 432.14 });
  ok(best() === 432.1 && results.at(-1).newBest, 'a quicker one takes it');
  finishOnce({ full: false, t: 3 });
  ok(best() === 432.1 && results.at(-1).best === 432.1 && !results.at(-1).newBest, 'a part run never does');
  ok(results.length === 6 && results[0].first && results.slice(1).every(r => !r.first)
    && results.every(r => r.home && r.width === 1024 && r.id === 'forest'), 'the hook for rewards: once each time, once he is home');
  S.shrineHooks.done = () => { throw new Error('boom'); };
  finishOnce({ t: 600 });
  ok(!S.inShrine() && Size.getWorldW() === 1024, 'a hook that breaks keeps nobody inside');
  S.shrineHooks.done = null;

  // What counts as a whole run.
  const at = (fn) => { fn(); const v = GC.getSession().shrine.full; S.leaveShrine(); return v; };
  ok(at(() => S.enterShrine('forest')), 'in at room 1');
  ok(!at(() => S.enterShrine('forest', 0)), 'the debug menu\'s room 1 is not');
  ok(!at(() => { S.enterShrine('forest'); GC.getSession().shrine.goto(0); }), 'nor after a jump');
  ok(!at(() => { S.enterShrine('forest'); GC.getSession().shrine.solve(); }), 'nor after a solve');
  GC.getSession().world.meta.shrines.forest.room = 3;
  ok(!at(() => S.enterShrine('forest')), 'nor when carried on from room 4');
  ok(at(() => { S.enterShrine('forest', undefined, { again: true }); const s = GC.getSession(); s.shrine.reset(); }), 'starting again is, and Reset keeps it so');
});

await section('Only time spent playing counts', async () => {
  await newWorld();
  S.enterShrine('forest');
  const s = GC.getSession();
  until(s, () => false, 2);
  const t = s.shrine.t;
  ok(Math.abs(t - 2) < 0.1, `two seconds of play: ${t.toFixed(2)}`);
  input.pauseToggle = true;
  until(s, () => false, 20);
  ok(s.paused && s.shrine.t === t && s.shrine.roomT === t, 'none while paused');
  input.pauseToggle = true;
  frame();
  const t2 = s.shrine.t;
  globalThis.document = { hidden: true };
  until(s, () => false, 20);
  delete globalThis.document;
  ok(s.shrine.t === t2, 'none while the page is out of sight');
  S.leaveShrine();
});

await section('Playing again: done and best are never lost', async () => {
  const out = await newWorld();
  const rec = () => JSON.stringify(onDisk());
  finishOnce({ t: 250 });
  ok(!S.doorChoice('forest'), 'just finished: the door just opens');
  S.enterShrine('forest');
  ok(GC.getSession().shrine.room === 0 && GC.getSession().shrine.full, 'and starts at room 1, a whole run');
  S.leaveShrine();
  ok(rec() === '{"room":0,"done":1,"best":250}' && !S.doorChoice('forest'), 'a look into room 1 asks nothing');

  // Half way through again.
  S.enterShrine('forest');
  let s = GC.getSession();
  Save.setControlMode('kids');
  solve(s, 0, 'kids');
  release();
  S.leaveShrine();
  ok(rec() === '{"room":1,"done":1,"best":250}' && S.doorChoice('forest')?.room === 1, 'left in room 2: it can ask');

  // Saved, read back, carried to another device.
  saveSession(out);
  GC.swapSession(null);
  Save.loadWorldData(Save.activeWorldId);
  let again = await GC.enterPlay(true, { worldSizeId: 'tour', difficultyId: 'normal', input });
  ok(JSON.stringify(again.world.meta.shrines.forest) === '{"room":1,"done":1,"best":250}', 'there after opening again');
  const made = await B.packBackup([{ id: Save.activeWorldId, meta: Save.getWorldMeta(Save.activeWorldId), save: payload() }], Save.library.players);
  const read = await B.readBackup(made.text ?? made);
  const brought = read.worlds && B.bringIn(read.worlds[0]);
  const copy = brought && JSON.parse(readWorldText(brought.id ?? brought.meta?.id) || 'null');
  ok(JSON.stringify(copy?.world.meta.shrines?.forest) === '{"room":1,"done":1,"best":250}', 'and in a backup brought in');

  again = await newWorld();
  again.world.meta.shrines = { forest: { room: 4, done: 1, best: 250 } };
  S.enterShrine('forest');
  ok(GC.getSession().shrine.room === 4 && !GC.getSession().shrine.full, 'go on: room 5');
  S.leaveShrine();
  full.saves = true;
  const r = S.enterShrine('forest', undefined, { again: true });
  full.saves = false;
  ok(!r.ok && again.world.meta.shrines.forest.room === 4, 'start again with no room to save: not entered, nothing forgotten');
  S.enterShrine('forest', undefined, { again: true });
  ok(GC.getSession().shrine.room === 0 && rec() === '{"room":0,"done":1,"best":250}', 'start again: room 1, done and best kept');
  S.leaveShrine();

  // An unfinished shrine carries on as before, without a question.
  again.world.meta.shrines = { forest: { room: 3 } };
  ok(!S.doorChoice('forest') && Door.openShrineDoor('forest').ok && GC.getSession().shrine.room === 3, 'not done: straight to room 4');
  S.leaveShrine();
  again.world.meta.shrines = { forest: { room: 3, done: 1 } };
  await T.runDebug(again, 'enterShrine', true);
  ok(S.inShrine(), 'the debug menu comes through the same door (with no page, straight in)');
  S.leaveShrine();
});

await section('Broken records are cleaned and never stop the game', async () => {
  await newWorld();
  const read = (forest) => W.serializeWorld(W.deserializeWorld({ ...JSON.parse(payload() ?? 'null')?.world, meta: { shrines: { forest } } })).meta.shrines?.forest;
  S.enterShrine('forest');
  S.leaveShrine();
  for (const best of ['9', NaN, Infinity, -1, 0, 1e9, null, {}]) {
    ok(JSON.stringify(read({ room: 0, done: 1, best })) === '{"room":0,"done":1}', `best ${String(best)} is dropped`);
  }
  ok(JSON.stringify(read({ room: 0, done: 0, best: 3, seen: [1], time: 9 })) === '{"room":0,"best":3}', 'done: 0 and unknown fields go');
  const s = GC.getSession();
  s.world.meta.shrines = { forest: { room: 99, done: 1, best: 'x' } };
  ok(!S.doorChoice('forest') && S.enterShrine('forest').ok && GC.getSession().shrine.room === LAST, 'a room past the last: the last');
  S.leaveShrine();
  s.world.meta.shrines = { forest: { room: 0, done: 1, best: 'x' } };
  finishOnce({ t: 90 });
  ok(onDisk().best === 90, 'a nonsense best gives way to a real one');
});

finish('shrineend');
