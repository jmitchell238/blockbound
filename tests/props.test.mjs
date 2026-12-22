/**
 * Creature, furniture, item and particle drawing, against a recording stub ctx.
 */
import { TOOLS, FOOD, ITEM_NAMES } from '../js/content/tools.js';
import { RECIPES } from '../js/content/recipes.js';
import { BLOCK } from '../js/content/blocks.js';
import { creativeCatalog } from '../js/core/difficulty.js';
import { MOB, makeMob, makeEntityState, spawnDrop } from '../js/entities/mobs.js';
import { drawEntities, drawCreature, drawDrop, drawMobShadow, drawWalkLegs } from '../js/entities/draw.js';
import { drawItemArt, hasItemArt, itemGrip, itemRest, ITEM_ART_IDS } from '../js/render/items.js';
import { drawItemCached, getItemCanvas } from '../js/render/iconCache.js';
import { drawFurniturePiece, drawTorchSprite, drawLanternSprite, FURNITURE_IDS } from '../js/render/furniture.js';
import { makeParticleSystem, spawnBurst, updateParticles, drawParticles } from '../js/particles/particles.js';
import { WORLD_W } from '../js/core/worldSize.js';

let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };
console.log('BlockBound prop art tests\n');

/** Counts calls, and flags non-finite numbers and unbalanced save/restore. */
function stubCtx() {
  const state = { calls: 0, bad: [], depth: 0, minDepth: 0, translates: [] };
  const grad = { addColorStop() {} };
  const ctx = new Proxy({ globalAlpha: 1 }, {
    get(t, k) {
      if (k === 'state') return state;
      if (k in t) return t[k];
      if (k === 'getTransform') return () => ({ a: 2, b: 0 });
      return (...args) => {
        state.calls++;
        if (args.some((a) => typeof a === 'number' && !Number.isFinite(a))) state.bad.push(String(k));
        if (k === 'save') state.depth++;
        if (k === 'restore') state.minDepth = Math.min(state.minDepth, --state.depth);
        if (k === 'translate') state.translates.push(args);
        return String(k).includes('Gradient') ? grad : undefined;
      };
    },
    set(t, k, v) {
      if (typeof v === 'number' && !Number.isFinite(v)) state.bad.push(String(k));
      t[k] = v;
      return true;
    },
  });
  return ctx;
}
const clean = (ctx) => ctx.state.calls > 0 && !ctx.state.bad.length && ctx.state.depth === 0 && ctx.state.minDepth === 0;

function deepFreeze(o) {
  Object.values(o).forEach((v) => { if (v && typeof v === 'object') deepFreeze(v); });
  return Object.freeze(o);
}

// ─── Items ──────────────────────────────────────────────────────────────────
const ids = new Set([
  ...Object.keys(TOOLS).filter((id) => id !== 'hand'),
  ...Object.keys(FOOD),
  ...Object.keys(ITEM_NAMES),
  ...creativeCatalog().filter((id) => typeof id === 'string'),
]);
for (const r of RECIPES) {
  for (const id of [r.out[0], ...r.in.map((i) => i[0])]) if (typeof id === 'string') ids.add(id);
}
const missing = [...ids].filter((id) => !hasItemArt(id));
ok(!missing.length, `art for all ${ids.size} catalog items ${missing.join(' ')}`);

const badArt = ITEM_ART_IDS.filter((id) => {
  const ctx = stubCtx();
  return !(drawItemArt(ctx, id, 0, 0, 32) && clean(ctx));
});
ok(!badArt.length, `every item paints cleanly ${badArt.join(' ')}`);
ok(ITEM_ART_IDS.every((id) => {
  const g = itemGrip(id);
  return g.gx >= 0 && g.gx <= 1 && g.gy >= 0 && g.gy <= 1 && Number.isFinite(itemRest(id));
}), 'grips inside the box, rest angles finite');
const tools = ITEM_ART_IDS.filter((id) => /_(pick|axe|shovel|sword)$/.test(id));
ok(new Set(tools.map((id) => JSON.stringify([itemGrip(id), itemRest(id)]))).size === 1, 'all tools share grip and axis');
ok(itemGrip('wood_pick').gx < 0.5 && itemGrip('wood_pick').gy > 0.5, 'tool handle is lower-left');
ok(drawItemArt(stubCtx(), 'nope', 0, 0, 8) === false && drawItemArt(stubCtx(), BLOCK.DIRT, 0, 0, 8) === false, 'unknown ids return false');
ok(drawItemCached(stubCtx(), 'apple', 0, 0, 24) === true && drawItemCached(stubCtx(), 'nope', 0, 0, 24) === false, 'cached draw works without a DOM');
ok(getItemCanvas('apple', 32) === null, 'no canvas is made without a DOM');

// ─── Creatures ──────────────────────────────────────────────────────────────
for (const kind of Object.keys(MOB)) {
  const ctx = stubCtx();
  for (let i = 0; i < 64; i++) {
    for (const [vx, facing] of [[1.2, 1], [-1.2, -1], [0, 1]]) {
      const m = makeMob(kind, 4, 10);
      Object.assign(m, { vx, facing, anim: (i / 64) * Math.PI * 4, hp: m.maxHp / 2, atkCd: (i % 8) / 6, drawHop: i % 5 ? 0 : 0.2, hurtT: i % 9 ? 0 : 0.2 });
      const before = JSON.stringify(m);
      drawCreature(ctx, deepFreeze(m), 100, 100, 28);
      if (JSON.stringify(m) !== before) ctx.state.bad.push('mutated');
    }
  }
  ok(clean(ctx), `${kind}: finite, balanced, no mutation ${ctx.state.bad.slice(0, 3).join(' ')}`);
}

// ─── Drops and the world seam ───────────────────────────────────────────────
{
  const ents = makeEntityState();
  [...ids, BLOCK.DIRT, BLOCK.TORCH, BLOCK.LANTERN, BLOCK.CHEST, BLOCK.DOOR].forEach((id, i) => spawnDrop(ents, 1, 5, id, 1 + (i % 2)));
  ents.critters.push(makeMob('rabbit', 1, 5));
  ents.hostiles.push(makeMob('zombie', 2, 5));
  deepFreeze(ents);
  const ctx = stubCtx();
  let threw = null;
  try { drawEntities(ctx, ents, { x: 2, y: 5 }, 28); } catch (e) { threw = e; }
  ok(!threw && clean(ctx), `drawEntities draws drops and mobs without mutating ${threw ? threw.message : ''}`);

  const seam = stubCtx();
  const e2 = makeEntityState();
  e2.critters.push(makeMob('rabbit', WORLD_W - 2, 5));
  drawEntities(seam, e2, { x: 0.5, y: 5 }, 28);
  ok(seam.state.calls > 0 && Math.abs(seam.state.translates[0][0]) < 2000, 'mob just across the wrap seam is visible');

  const one = stubCtx();
  drawDrop(one, { id: 'apple', count: 1, bob: 0, life: 1 }, 10, 10, 76);
  drawMobShadow(one, 20);
  drawWalkLegs(one, 1, '#000', 10, 4, 3);
  ok(clean(one), 'drawDrop and legacy helpers');
}

// ─── Furniture, torches, lanterns ───────────────────────────────────────────
for (const id of [BLOCK.DOOR, BLOCK.DOOR_TOP, BLOCK.BED, BLOCK.CHEST, BLOCK.FURNACE, BLOCK.WORKBENCH, BLOCK.PLATFORM, BLOCK.CAMPFIRE, BLOCK.SIGN, BLOCK.LADDER]) {
  const ctx = stubCtx();
  const drawn = [false, true].every((doorOpen) => [0, 0.4, 1].every((light) =>
    drawFurniturePiece(ctx, 3, 4, 40, id, { light, doorOpen, seed: 2, now: 1234 })));
  ok(FURNITURE_IDS.includes(id) && drawn && clean(ctx), `furniture ${id}`);
}
ok(drawFurniturePiece(stubCtx(), 0, 0, 28, BLOCK.DIRT) === false, 'furniture ignores other blocks');
{
  const ctx = stubCtx();
  for (const f of ['floor', 'left', 'right', 'ceil']) drawTorchSprite(ctx, 0, 0, 28, f, 3);
  for (const f of ['hang', 'floor']) drawLanternSprite(ctx, 0, 0, 28, f, 3);
  ok(clean(ctx), 'torch and lantern variants');
}

// ─── Particles ──────────────────────────────────────────────────────────────
{
  const ps = makeParticleSystem();
  spawnBurst(ps, 0, 0, '#a5703f', 40);
  updateParticles(ps, 0.05);
  const before = JSON.stringify(ps);
  const ctx = stubCtx();
  drawParticles(ctx, deepFreeze(ps), { x: 0, y: 0 }, 76);
  ok(clean(ctx) && JSON.stringify(ps) === before, 'particles finite and unmodified');
}

console.log(failed ? `\n${failed} FAILED` : '\nAll prop art tests passed');
process.exit(failed ? 1 : 0);
