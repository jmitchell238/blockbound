/**
 * The camera. A settled view after flying, falling, climbing or swimming has
 * him in the middle, at the top and bottom of the world too; jumping and
 * building never move it; and whoever stands at the bottom is above the hotbar.
 */
globalThis.window = globalThis;
const { updateCamera, clampCamY } = await import('../js/systems/camera.js');
const C = await import('../js/core/constants.js');
const WS = await import('../js/core/worldSize.js');
const W = await import('../js/world/index.js');
const P = await import('../js/player/index.js');
const { BLOCK } = await import('../js/content/blocks.js');
const { makeInput, pollInput, tileAt } = await import('../js/input/input.js');
const { HOTBAR_SLOT, BAR_H, BAR_LIFT, hudLayout } = await import('../js/render/hudLayout.js');
const { RUN_BOOST } = await import('../js/session/debugActions.js');
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
WS.applyWorldSize(1024);

const MODES = ['kids', 'classic'];
const ZOOMS = [0.55, 1, 2];
const SCREENS = [[844, 390], [1180, 820], [390, 844], [820, 1180]];
const FLOOR = C.WORLD_H - 2; // the top of the bedrock
const HEIGHT = 1.55;
const TOP = C.SKY_LIMIT + HEIGHT; // his feet, as high as he can go

/** Open air from the sky limit to the bedrock. */
function air() {
  const world = W.makeWorld(1);
  world.tiles.fill(BLOCK.BEDROCK, FLOOR * WS.WORLD_W);
  world.surface.fill(60);
  return world;
}
const fill = (world, x0, x1, y0, y1, id) => {
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) world.tiles[W.idx(x, y)] = id;
};

/** Where the view settles on him: the middle of him in the middle (classic aims a bit higher). */
const rest = (mode, p) => clampCamY(p.y - (mode === 'kids' ? 0.8 : 1.55));

function game(mode, zoom, y, world = air()) {
  const player = P.makePlayer(300, 60);
  Object.assign(player, { x: 300.5, y, vx: 0, vy: 0, onGround: false, canFly: true, autoJump: true });
  const input = makeInput();
  const s = { world, player, input, ui: { zoom, controlMode: mode }, cam: { x: player.x, y: 0, zoom } };
  s.cam.y = rest(mode, player);
  return s;
}

/** Frames of the real game order: keys, then the man, then the camera. */
function play(s, secs, keys = [], { dt = 1 / 60, each, set } = {}) {
  for (let t = 0; t < secs - 1e-9; t += dt) {
    s.input.keys = Object.fromEntries(keys.map(k => [k, true]));
    pollInput(s.input, s.ui.controlMode, s.cam);
    if (set) set(s.input);
    P.updatePlayer(s.player, s.world, s.input, dt, 1);
    updateCamera(s, dt);
    if (each) each(s);
  }
}

const UP = 'w';
const DOWN = 's';
const RIGHT = 'd';
const SPRINT = 'shift';
const JUMP = ' ';

const ts = (s) => C.TILE * s.cam.zoom;
const screenY = (s, y) => (y - s.cam.y) * ts(s) + C.H / 2;
const screenX = (s, x) => W.wrapDeltaX(s.cam.x, x) * ts(s) + C.W / 2;
/** His whole body on the screen, across and down. */
const onScreen = (s) => screenY(s, s.player.y - HEIGHT) >= 0 && screenY(s, s.player.y) <= C.H
  && screenX(s, s.player.x) >= 0 && screenX(s, s.player.x) <= C.W;

/** Fly from `from` holding `keys`, then let go; report what the view did. */
function flight(mode, zoom, from, keys, secs, { dt = 1 / 60, boost = 1 } = {}) {
  const s = game(mode, zoom, from);
  s.player.flying = true;
  s.player.runBoost = boost;
  let off = 0;
  let hidden = 0;
  play(s, secs, keys, {
    dt,
    each: () => {
      if (!onScreen(s)) hidden++;
      off = Math.max(off, Math.abs(screenY(s, s.player.y - 0.8) - C.H / 2) / C.H);
    },
  });
  // Letting go: the view must come to rest without passing it or turning back.
  let last = s.cam.y;
  let way = 0;
  let turns = 0;
  play(s, 4, [], {
    dt,
    each: () => {
      const d = s.cam.y - last;
      if (Math.abs(d) > 0.01) {
        if (way && Math.sign(d) !== way) turns++;
        way = Math.sign(d);
      }
      last = s.cam.y;
      if (!onScreen(s)) hidden++;
    },
  });
  let stir = 0;
  const still = s.cam.y;
  play(s, 1, [], { dt, each: () => { stir = Math.max(stir, Math.abs(s.cam.y - still)); } });
  return { s, off, hidden, turns, stir, miss: Math.abs(s.cam.y - rest(mode, s.player)) };
}

console.log('\nFlying to the top, the bottom and between');
const speeds = [['normal', [], 1], ['fast', [SPRINT], 1], ['fastest', [SPRINT, RIGHT], RUN_BOOST]];
for (const [sw, sh] of SCREENS) {
  C.applyViewport(sw, sh);
  for (const mode of MODES) {
    for (const zoom of ZOOMS) {
      const bad = [];
      for (const [name, extra, boost] of speeds) {
        for (const [where, from, key, secs, end] of [
          ['top', 40, UP, 7, TOP], ['bottom', 90, DOWN, 7, FLOOR], ['middle', 75, UP, 1.5, null],
        ]) {
          const r = flight(mode, zoom, from, [key, ...extra], secs, { boost });
          const p = r.s.player;
          if (end != null && Math.abs(p.y - end) > 0.3) bad.push(`${name} ${where}: stopped at ${p.y.toFixed(1)}`);
          if (r.miss > 0.05) bad.push(`${name} ${where}: rests ${r.miss.toFixed(2)} tiles off`);
          if (r.hidden) bad.push(`${name} ${where}: off the screen for ${r.hidden} frames`);
          if (r.off > 0.3) bad.push(`${name} ${where}: got ${(r.off * 100).toFixed(0)}% of the screen from the middle`);
          if (r.turns) bad.push(`${name} ${where}: wobbled`);
          if (r.stir > 0.001) bad.push(`${name} ${where}: still moving after settling`);
          // Clear of the hearts and hotbar.
          const bars = hudLayout(C.W, C.H, 8).bars.hp.y;
          if (screenY(r.s, p.y) > bars) bad.push(`${name} ${where}: feet at ${screenY(r.s, p.y).toFixed(0)}, hearts at ${bars}`);
        }
      }
      ok(!bad.length, `${sw}x${sh}, ${mode}, zoom ${zoom}: centred and kept in view${bad.length ? ' | ' + bad.join(' | ') : ''}`);
    }
  }
}
C.applyViewport(844, 390);

console.log('\nLong frames');
for (const mode of MODES) {
  for (const zoom of ZOOMS) {
    const a = flight(mode, zoom, 40, [UP, SPRINT], 7, { dt: 0.05 });
    const b = flight(mode, zoom, 90, [DOWN, SPRINT], 7, { dt: 0.05 });
    ok([a, b].every(r => r.miss < 0.05 && !r.hidden && !r.turns && r.stir < 0.001),
      `${mode}, zoom ${zoom}: no overshoot or wobble at 20 frames a second`);
  }
}

console.log('\nJumping and building leave the view alone');
/** A man settled on the ground at row 60. */
function grounded(zoom = 1, world = air()) {
  fill(world, 280, 340, 60, 63, BLOCK.STONE);
  const s = game('kids', zoom, 60, world);
  play(s, 1);
  return s;
}
function unmoved(name, s, secs, keys, opts = {}) {
  const y = s.cam.y;
  let most = 0;
  let high = s.player.y;
  play(s, secs, keys, { ...opts, each: () => {
    most = Math.max(most, Math.abs(s.cam.y - y));
    high = Math.min(high, s.player.y);
    if (opts.each) opts.each(s);
  } });
  ok(most < 0.001, `${name} (rose ${(60 - high).toFixed(1)}, view moved ${most.toFixed(3)})`);
}
// (Zoomed right in, a jump reaches the edge of the screen and is nudged, as ever.)
for (const zoom of [0.55, 1]) {
  unmoved(`jumping on the spot, zoom ${zoom}`, grounded(zoom), 2.5, [JUMP]);
}
unmoved('jumping while walking', grounded(), 2, [JUMP, RIGHT]);
{
  const s = grounded();
  let row = 59;
  unmoved('a pillar built under himself, three high', s, 3, [], { set: (input) => {
    input.jump = row > 56 && s.player.onGround;
    if (!s.player.onGround && s.player.y < row - 0.1 && row > 56) {
      s.world.tiles[W.idx(300, row)] = BLOCK.STONE;
      row--;
    }
  } });
  ok(Math.abs(s.player.y - 57) < 0.1, `and he is up on it (${s.player.y.toFixed(1)})`);
}
{
  const world = air();
  world.tiles[W.idx(300, 59)] = BLOCK.TRAMPOLINE;
  const s = grounded(0.55, world);
  Object.assign(s.player, { y: 58 });
  play(s, 1);
  unmoved('bouncing on a trampoline', s, 3);
}
{
  const world = air();
  const s = grounded(0.55, world);
  s.player.worn = [null, null, null, { id: 'cloud_boots' }];
  let n = 0;
  unmoved('two jumps in one with cloud boots', s, 1.5, [], { set: (input) => {
    n++;
    input.jump = input.jumpByHand = (n < 8) || (n > 18 && n < 26);
  } });
}
{
  const s = grounded();
  s.player.ride = { kind: 'donkey' };
  unmoved('a donkey jumping', s, 2, [JUMP]);
}
{
  const world = air();
  fill(world, 304, 340, 59, 59, BLOCK.STONE);
  const s = grounded(1, world);
  unmoved('walking up a step', s, 1.5, [RIGHT]);
  ok(s.player.y === 59 || Math.abs(s.player.y - 59) < 0.1, 'and he got up it');
}

{
  const world = air();
  for (let x = 280; x <= 340; x++) fill(world, x, x, 60 + Math.max(0, Math.min(4, x - 301)), 66, BLOCK.STONE);
  const s = game('kids', 0.55, 60, world);
  play(s, 1);
  const y = s.cam.y;
  play(s, 1.5, [RIGHT]);
  ok(s.player.y > 62 && Math.abs(s.cam.y - y) < 0.001, `walking down a hill is as it was (down ${(s.player.y - 60).toFixed(0)})`);
}
{
  const world = air();
  fill(world, 280, 340, 90, 93, BLOCK.STONE);
  const s = game('kids', 1, 60, world);
  play(s, 1.5);
  let n = 0;
  while (!s.player.onGround && n++ < 600) play(s, 1 / 60);
  // Jumping and walking at once, while the view is still coming to rest.
  play(s, 3, [JUMP, RIGHT]);
  ok(Math.abs(s.cam.y - rest('kids', { y: 90 })) < 0.05, `jumps while the view settles after a fall do not move it (${(s.cam.y - rest('kids', { y: 90 })).toFixed(2)})`);
}

console.log('\nOther ways up and down');
/** Do it, see him kept in view and, while still at it or just stopped, settled in the middle. */
function ends(name, s, secs, keys, moved) {
  const from = s.player.y;
  let most = 0;
  let hidden = 0;
  const each = () => {
    most = Math.max(most, Math.abs(s.player.y - from));
    if (!onScreen(s)) hidden++;
  };
  play(s, secs, keys, { each });
  const lag = Math.abs(s.cam.y - rest(s.ui.controlMode, s.player));
  play(s, 4, [], { each });
  // Still sinking through water, the view trails him a little.
  const miss = Math.abs(s.cam.y - rest(s.ui.controlMode, s.player));
  const slack = s.player.swimming && !s.player.onGround ? 0.8 : 0.05;
  ok(most > moved && lag < 1.6 && miss < slack && !hidden,
    `${name}: ${most.toFixed(0)} tiles, ${lag.toFixed(2)} off on the way, rests ${miss.toFixed(2)} off, hidden ${hidden} frames`);
}
for (const mode of MODES) {
  for (const zoom of ZOOMS) {
    ends(`${mode} zoom ${zoom}, a long fall to the bedrock`, game(mode, zoom, 20), 4, [], 100);

    const ladder = air();
    fill(ladder, 300, 300, 30, FLOOR - 1, BLOCK.LADDER);
    ends(`${mode} zoom ${zoom}, up a long ladder and letting go`, game(mode, zoom, FLOOR, ladder), 5, [UP], 12);

    const sea = air();
    fill(sea, 260, 340, 40, FLOOR - 1, BLOCK.WATER);
    ends(`${mode} zoom ${zoom}, swimming up`, game(mode, zoom, 90, sea), 6, [UP, JUMP], 8);
    ends(`${mode} zoom ${zoom}, sinking`, game(mode, zoom, 60, sea), 6, [DOWN], 8);

    const hook = game(mode, zoom, 80);
    hook.player.grapple = { path: [[300.5, 72]], hx: 300.5, hy: 70, tx: 300, ty: 70, hung: false, armed: false };
    ends(`${mode} zoom ${zoom}, pulled up by the hook`, hook, 1, [], 6);
  }
}

console.log('\nHovering and looking around');
{
  const s = game('kids', 1, 60);
  s.player.flying = true;
  play(s, 1);
  const y = s.cam.y;
  // Little nudges, as when lining up a block.
  play(s, 0.1, [UP]);
  play(s, 1);
  play(s, 0.1, [DOWN]);
  play(s, 1);
  ok(Math.abs(s.cam.y - y) < 0.001, `a small nudge while hovering does not move the view (${(s.cam.y - y).toFixed(3)})`);
}
for (const [name, flying] of [['hovering', true], ['standing', false]]) {
  const s = flying ? game('kids', 1, 60) : grounded();
  s.player.flying = flying;
  play(s, 1);
  s.input.camUserPanned = true;
  s.input.panFreelookT = 3;
  s.cam.y -= 2;
  const y = s.cam.y;
  play(s, 6);
  ok(Math.abs(s.cam.y - y) < 0.001, `a look around is left alone while ${name}`);
}
for (const [name, key, pad] of [['a key', UP], ['the up pad', null, '_touchFlyUp'], ['the down pad', null, '_touchFlyDown']]) {
  const s = game('kids', 1, 60);
  s.player.flying = true;
  play(s, 1);
  s.input.camUserPanned = true;
  s.input.panFreelookT = 3;
  s.cam.y -= 4;
  if (pad) s.input[pad] = true;
  play(s, 1, key ? [key] : []);
  if (pad) s.input[pad] = false;
  play(s, 4);
  ok(Math.abs(s.cam.y - rest('kids', s.player)) < 0.05, `flying with ${name} ends the look around and centres him`);
}
{
  const s = game('kids', 1, 20);
  s.input.camUserPanned = true;
  play(s, 4);
  play(s, 4);
  ok(Math.abs(s.cam.y - rest('kids', s.player)) < 0.05, 'a long fall after an old look around is followed');
}
{
  const s = game('kids', 1, 60);
  s.player.flying = true;
  play(s, 2, [UP]);
  s.input._panning = true;
  s.cam.y += 5;
  const y = s.cam.y;
  play(s, 1);
  ok(Math.abs(s.cam.y - y) < 0.001, 'a finger dragging holds the view, even while it was settling');
}
{
  // Dragging on and on stops with the end of the world in the middle.
  for (const [drag, end] of [[-500, 0], [500, FLOOR]]) {
    const s = game('kids', 1, 60);
    s.input._panning = true;
    s.cam.y += drag;
    updateCamera(s, 1 / 60);
    ok(s.cam.y === end, `a drag stops at ${end}`);
  }
}
{
  const s = game('kids', 1, 30);
  s.player.flying = true;
  play(s, 1, [UP]);
  s.player.y = 100; // taken somewhere else at once
  const y = s.cam.y;
  updateCamera(s, 1 / 60);
  ok(Math.abs(s.cam.y - y) < 3, 'a teleport is not taken for flying');
}

console.log('\nTaps at the ends of the world');
for (const [sw, sh] of SCREENS) {
  C.applyViewport(sw, sh);
  const bad = [];
  for (const mode of MODES) {
    for (const zoom of ZOOMS) {
      for (const y of [TOP, FLOOR]) {
        const s = game(mode, zoom, y);
        play(s, 1);
        for (const [tx, ty] of [[300, Math.floor(y - 0.5)], [302, Math.floor(y) - 1], [298, y === FLOOR ? FLOOR : C.SKY_LIMIT]]) {
          const got = tileAt({ x: screenX(s, tx + 0.5), y: screenY(s, ty + 0.5) }, s.cam);
          if (got.tx !== tx || got.ty !== ty) bad.push(`${mode} ${zoom} at ${y}: ${got.tx},${got.ty} for ${tx},${ty}`);
        }
      }
    }
  }
  ok(!bad.length, `${sw}x${sh}: a tap hits the tile under the finger${bad.length ? ' | ' + bad[0] : ''}`);
}
C.applyViewport(844, 390);
{
  const world = air();
  const s = game('kids', 1, TOP, world);
  const before = world.tiles.slice();
  for (const ty of [-5, -1, C.WORLD_H, C.WORLD_H + 5]) {
    W.setTile(world, 300, ty, BLOCK.STONE);
    ok(!P.tryPlace(s.player, world, 300, ty, BLOCK.STONE), `nothing is built at row ${ty}`);
  }
  ok(before.every((v, i) => v === world.tiles[i]), 'and nothing in the world changed');
}

console.log('\nStanding on the bedrock');
const barTop = C.H - (HOTBAR_SLOT + BAR_H + BAR_LIFT);
for (const controlMode of MODES) {
  for (const zoom of ZOOMS) {
    const player = { x: 100, y: C.WORLD_H - 2, vx: 0, vy: 0, onGround: true };
    const s = { player, cam: { x: 100, y: 60, zoom }, ui: { zoom, controlMode }, input: {} };
    for (let i = 0; i < 600; i++) updateCamera(s, 1 / 60);
    const feet = screenY(s, player.y);
    ok(feet <= barTop && feet > 0, `${controlMode}, zoom ${zoom}: feet at ${feet.toFixed(0)}, hotbar from ${barTop}`);
  }
}
ok(clampCamY(-50) === 0 && clampCamY(60) === 60 && clampCamY(500) === FLOOR,
  'the middle of the screen stays between the top of the sky and the top of the bedrock');
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
