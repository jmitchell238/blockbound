/**
 * Every creature there is a spawn egg for: tapped, fed everything, made a friend
 * where it will be, hit until defeated. Whatever one leaves or gives is real.
 */
import { section, finish } from './lib/gamePage.mjs';
import { sweep, ok } from './lib/sweep.mjs';
import { creaturePage } from './lib/sweepCreatures.mjs';

const t = await sweep();
const { page, report, clean } = t;
const eggs = await creaturePage(page);

await section('tapped, and fed everything that can be eaten or sown', async () => {
  const got = await page.evaluate(async (eggs) => {
    const { SEED_ITEMS } = await import('/js/content/crops.js');
    const { tools, animals } = window.__m;
    const s = window.__s();
    const bad = { count: [], tame: [], gift: [], errors: [] };
    const foods = [...Object.keys(tools.FOOD), ...SEED_ITEMS, 'wheat', 'pumpkin', 'bamboo', null]
      .map(x => (x === 'bamboo' ? window.__m.B.BAMBOO : x));
    let tries = 0;
    let fed = 0;
    for (const egg of eggs) {
      const name = window.__eggs[egg].called;
      const kind = window.__eggs[egg].kind;
      try {
        for (const food of foods) {
          for (const mode of ['classic', 'kids']) {
            const c = window.__hatch(egg);
            if (typeof c === 'string') break;
            tries++;
            window.__mode(mode);
            Object.assign(s.player, { hunger: 30, hp: 50 });
            c.timer = 1e9;
            if (food != null) window.__hold1(food, 5);
            const where = `${name} ${food ?? 'empty hand'} ${mode}`;
            window.__tapAt(Math.floor(c.x), Math.floor(c.y - 0.2), 4);
            s.input.usePressed = true;
            window.__tick(4);
            window.__render();
            const slot = s.inv.hotbar[0];
            if (slot && (!Number.isInteger(slot.count) || slot.count < 1 || slot.count > 5)) bad.count.push([where, JSON.stringify(slot)]);
            if (c.fed) fed++;
          }
        }
        // One that takes to a food can be made a friend, and then gives what it gives.
        const c = window.__hatch(egg);
        const liked = typeof c !== 'string' && s.ents.animals.includes(c) && foods.find(f => f != null && animals.likes(kind, f));
        if (!liked) continue;
        s.player.friendly = true;
        window.__hold1(liked, 5);
        animals.useAnimal(s.ents, s.world, c, s.inv, s.player);
        delete s.player.friendly;
        if (!c.tame) bad.tame.push([name, 'did not become a friend']);
        window.__tick(30);
        const gift = animals.ANIMALS[kind].gift;
        if (!gift) continue;
        window.__reset();
        s.ents.animals.push(c);
        Object.assign(c, { x: s.player.x + 1, y: s.player.y, ready: 0, timer: 1e9 });
        // A cow is milked into an empty bucket.
        window.__hold1(kind === 'cow' ? 'bucket' : 'stick', 1);
        s.input.usePressed = true;
        window.__tick(4);
        const got = window.__tally();
        if (!got[gift] || !window.__real(gift)) bad.gift.push([name, `gave ${JSON.stringify(got)}, not ${gift}`]);
      } catch (e) { bad.errors.push([name, e.message]); }
      for (const e of window.__errors()) bad.errors.push([name, e]);
    }
    return { bad, tries, fed };
  }, eggs);
  report('counts stay sound', got.tries, got.bad.count);
  report('those that like a food become friends', eggs.length, got.bad.tame);
  report('friends give what they give', eggs.length, got.bad.gift);
  report('nothing complained', got.tries, got.bad.errors);
  ok(got.fed > 0, 'some were fed by tapping');
  await clean('feeding');
});

await section('hit until defeated, and what they leave', async () => {
  const got = await page.evaluate((eggs) => {
    const s = window.__s();
    const bad = { stays: [], drops: [], errors: [] };
    let n = 0;
    for (const egg of eggs) {
      const name = window.__eggs[egg].called;
      // A swing does not reach into water: fish are caught, not hit.
      if (window.__eggs[egg].family === 'fish') continue;
      n++;
      try {
        // Several times each, for what is left only now and then.
        for (const mode of ['classic', 'kids', 'classic', 'kids', 'classic', 'kids']) {
          const c = window.__hatch(egg);
          if (typeof c === 'string') break;
          window.__mode(mode);
          window.__hold1(window.__weapon);
          for (let i = 0; i < 60 && window.__listOf(c); i++) {
            Object.assign(c, { x: s.player.x + 1, y: s.player.y });
            s.player.facing = 1;
            s.player.hp = s.player.maxHp;
            if (i % 2) window.__tapAt(Math.floor(c.x), Math.floor(c.y - 0.2), 1);
            else { s.input.attackPressed = true; window.__tick(1); }
            window.__tick(8);
          }
          if (window.__listOf(c)) { bad.stays.push([`${name} ${mode}`, `still has ${c.hp} health`]); break; }
          window.__tick(10);
          const left = Object.keys(window.__tally()).filter(id => id !== window.__weapon);
          for (const id of left) {
            const real = window.__real(/^\d+$/.test(id) ? Number(id) : id);
            if (!real) bad.drops.push([name, `left ${id}`]);
          }
          window.__render();
        }
      } catch (e) { bad.errors.push([name, e.message]); }
      for (const e of window.__errors()) bad.errors.push([name, e]);
    }
    return { bad, n };
  }, eggs);
  report('each can be defeated', got.n, got.bad.stays);
  report('what they leave is real', got.n, got.bad.drops);
  report('nothing complained', got.n, got.bad.errors);
  await clean('fighting');
});

finish('creature use sweep');
