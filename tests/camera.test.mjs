/** The camera: whoever stands at the very bottom of the world is seen above the hotbar. */
globalThis.window = globalThis;
const { updateCamera, clampCamY } = await import('../js/systems/camera.js');
const C = await import('../js/core/constants.js');
const { HOTBAR_SLOT, BAR_H, BAR_LIFT } = await import('../js/render/hudLayout.js');
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

const barTop = C.H - (HOTBAR_SLOT + BAR_H + BAR_LIFT);
for (const controlMode of ['kids', 'classic']) {
  for (const zoom of [0.55, 1, 2]) {
    const player = { x: 100, y: C.WORLD_H - 2, vx: 0, vy: 0 };
    const s = { player, cam: { x: 100, y: 60, zoom }, ui: { zoom, controlMode }, input: {} };
    for (let i = 0; i < 600; i++) updateCamera(s, 1 / 60);
    const feet = (player.y - s.cam.y) * C.TILE * zoom + C.H / 2;
    ok(feet <= barTop && feet > 0, `${controlMode}, zoom ${zoom}: feet at ${feet.toFixed(0)}, hotbar from ${barTop}`);
  }
}
ok(clampCamY(-50, 1) === 8 && clampCamY(60, 1) === 60, 'the sky end and the middle are left alone');
ok(clampCamY(500, 1) < C.WORLD_H, 'and it never leaves the world behind');
console.log(failed ? failed + ' failed' : 'all passed');
process.exit(failed ? 1 : 0);
