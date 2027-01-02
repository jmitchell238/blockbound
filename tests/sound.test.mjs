/** Music, effects and the quiet bed: every block has a sound, the switches, the order of songs. */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let failed = 0;
const ok = (c, m) => { if (c) console.log('  ✓', m); else { console.error('  ✗', m); failed++; } };

// A pretend browser, set up before the modules load.
const store = {};
globalThis.localStorage = {
  getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; },
};
const listeners = {};
globalThis.window = { addEventListener: (t, fn) => { listeners[t] = fn; } };
const doc = {};
globalThis.document = { hidden: false, addEventListener: (t, fn) => { doc[t] = fn; } };
const timers = new Map();
let nextTimer = 1;
globalThis.setTimeout = (fn, ms) => { timers.set(nextTimer, { fn, ms }); return nextTimer++; };
globalThis.clearTimeout = (id) => timers.delete(id);
globalThis.setInterval = () => 0;
globalThis.clearInterval = () => {};
class FakeAudio {
  constructor() { this.handlers = {}; this.paused = true; this.volume = 1; this.currentTime = 0; FakeAudio.last = this; }
  addEventListener(t, fn) { this.handlers[t] = fn; }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  end() { this.paused = true; this.handlers.ended(); }
}
globalThis.Audio = FakeAudio;
const cache = new Map();
const cacheNames = [];
globalThis.caches = {
  open: async (name) => {
    cacheNames.push(name);
    return {
      match: async (k) => cache.get(k),
      put: async (k, v) => { cache.set(k, v); },
      keys: async () => [...cache.keys()].map((url) => ({ url })),
      delete: async (r) => cache.delete(r.url || r),
    };
  },
};
let online = true;
globalThis.fetch = async (url) => {
  if (!online) throw new Error('offline');
  const res = { ok: true, status: 200, blob: async () => new Blob([url]) };
  res.clone = () => res;
  return res;
};

const mod = (p) => import(new URL('../js/' + p, import.meta.url));
const { BLOCK, BLOCK_META } = await mod('content/blocks.js');
const { WALL_TYPES } = await mod('content/walls.js');
const { FAMILIES, blockFamily, wallFamily } = await mod('audio/blockSounds.js');
const { SFX_CLIPS } = await mod('audio/clips.js');
const { MUSIC_TRACKS } = await mod('audio/tracks.js');
const { createShuffle, creditsHtml } = await mod('audio/music.js');
const { makeSoundtrack, placeName, POOLS, TIMES } = await mod('audio/soundtrack.js');
const { mixFor } = await mod('audio/ambience.js');
const save = await mod('save/save.js');

console.log('• every block has a sound');
{
  const ids = [...new Set([...Object.values(BLOCK), ...Object.keys(BLOCK_META).map(Number)])].filter((id) => id !== BLOCK.AIR);
  const silent = ids.filter((id) => !FAMILIES.includes(blockFamily(id)));
  ok(!silent.length, `all ${ids.length} blocks have a family ${silent.map((id) => BLOCK_META[id]?.name || id).join(', ')}`);
  ok(blockFamily(BLOCK.AIR) === null, 'air has none');
  ok(Object.keys(WALL_TYPES).every((k) => FAMILIES.includes(wallFamily(Number(k)))), 'every back wall has one');
  ok(blockFamily(BLOCK.PINE_DOOR) === 'wood' && blockFamily(BLOCK.CHERRY_BED) === 'cloth' && blockFamily(BLOCK.STEPS_BRICK) === 'stone'
    && blockFamily(BLOCK.RED_GLASS) === 'glass' && blockFamily(BLOCK.PINE_LEAVES) === 'leaves', 'a few to be sure of');
  const used = FAMILIES.filter((f) => f !== 'water');
  ok(used.every((f) => ['dig', 'break', 'place', 'step'].every((a) => SFX_CLIPS[`${a}_${f}`])), 'each family can be dug, broken, placed and walked on');
  ok(['stone', 'wood', 'dirt', 'grass', 'sand'].every((f) => SFX_CLIPS[`dig_${f}`].files.length >= 2 && SFX_CLIPS[`step_${f}`].files.length >= 2),
    'the common ones have more than one take');
}

console.log('• files');
{
  const sw = read('sw-bb.js');
  const files = Object.values(SFX_CLIPS).flatMap((c) => c.files);
  ok(files.every((f) => fs.existsSync(path.join(root, f)) && fs.statSync(path.join(root, f)).size < 40000), `${files.length} effects, each under 40 kB`);
  ok(files.every((f) => sw.includes(`'./${f}'`)), 'every effect is saved for offline');
  ok(MUSIC_TRACKS.length === 10 && MUSIC_TRACKS.every((t) => fs.existsSync(path.join(root, t.file))), 'the ten approved songs are here');
  ok(!sw.includes("'./assets/music/") && sw.includes("path.startsWith('assets/music/')"), 'songs are not in the install list');
  const credits = read('CREDITS.md');
  const page = creditsHtml(MUSIC_TRACKS);
  ok(MUSIC_TRACKS.every((t) => credits.includes(t.title) && page.includes(t.title) && page.includes(t.licenseUrl)), 'each is credited, in the game and in CREDITS.md');
  const html = read('index.html');
  ok(['btnMusic', 'btnSounds', 'btnCredits', 'screenCredits'].every((id) => html.includes(`id="${id}"`)), 'the switches and Credits are in the page');
}

console.log('• the two switches and an old mute');
{
  const fresh = (lib) => {
    for (const k of Object.keys(store)) delete store[k];
    if (lib) store['blockbound-library-v1'] = JSON.stringify(lib);
    save.loadSave();
    return save.save;
  };
  ok(fresh().musicOn && save.save.soundsOn, 'both on to begin with');
  ok(!fresh({ muted: true }).musicOn && !save.save.soundsOn, 'a mute from before turns both off');
  save.save.soundsOn = true;
  save.writeSave();
  save.loadSave();
  ok(save.save.soundsOn && !save.save.musicOn && !save.save.muted, 'and each is kept on its own');
  for (const k of Object.keys(store)) delete store[k];
}

console.log('• places and their songs');
{
  const ids = MUSIC_TRACKS.map((t) => t.id);
  ok(Object.values(POOLS).every((p) => p.length >= 3 && p.every((id) => ids.includes(id))), 'every place has three or more real songs');
  ok(ids.every((id) => Object.values(POOLS).some((p) => p.includes(id))), 'every song is heard somewhere');
  const at = (w) => placeName({ inWorld: true, ...w });
  ok(placeName({ inWorld: false }) === 'title' && at({}) === 'day' && at({ night: true }) === 'night'
    && at({ night: true, underground: true }) === 'underground' && at({ night: true, village: true }) === 'village', 'title, day, night, underground, village');
  const s = createShuffle(ids);
  let last = '';
  let twice = false;
  const places = Object.values(POOLS);
  for (let i = 0; i < 3000; i++) {
    const id = s.pick(places[i % places.length]);
    s.take(id);
    twice = twice || id === last;
    last = id;
  }
  ok(!twice, 'never the same song twice running, as the places change');
}

console.log('• the music comes and goes');
{
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r)); };
  const fire = async () => { const [id, t] = [...timers][0]; timers.delete(id); t.fn(); await settle(); };
  const within = ([lo, hi]) => { const w = track.music.status().waitMs; return w >= lo * 1000 && w <= hi * 1000; };
  let on = true;
  const track = makeSoundtrack({ enabled: () => on });
  track.music.listen();
  listeners.click();
  await settle();
  ok(!track.music.status().current && within(TIMES.title), 'the first tap does not blare at once');
  track.setPlace('day');
  track.entered();
  ok(within(TIMES.enter), `into a world: the first piece is ${TIMES.enter.join(' to ')} s away`);
  await fire();
  const first = track.music.status().current;
  ok(POOLS.day.includes(first), `a day piece plays (${first})`);
  track.setPlace('underground');
  track.left();
  ok(track.music.status().current === first, 'it plays on when the place changes');
  FakeAudio.last.end();
  ok(within(TIMES.gap), `then ${TIMES.gap.join(' to ')} s of quiet`);
  track.setPlace('underground');
  await fire();
  ok(POOLS.underground.includes(track.music.status().current), 'underground, an underground piece');
  ok(cacheNames.length && cacheNames.every((n) => !n.startsWith('blockden-') && !n.startsWith('blockbound-')), 'its cache is one no release clears');
  FakeAudio.last.end();
  online = false;
  for (const k of [...cache.keys()].slice(1)) cache.delete(k);
  await fire();
  const kept = MUSIC_TRACKS.find((t) => cache.has(t.file))?.id;
  ok(track.music.status().current === kept, 'offline, a song already saved is played');
  online = true;
  on = false;
  track.music.refresh();
  ok(!track.music.status().current && !timers.size && FakeAudio.last.paused, 'the Music switch stops it');
}

console.log('• the quiet bed');
{
  const day = mixFor({ inWorld: true });
  const night = mixFor({ inWorld: true, night: true });
  const cave = mixFor({ inWorld: true, underground: true });
  const wet = mixFor({ inWorld: true, rain: 1 });
  ok(day.wind && day.birds && !day.crickets, 'by day, wind and birds');
  ok(night.crickets && !night.birds, 'by night, crickets');
  ok(cave.drips && !cave.birds && !cave.rain, 'in a cave, drips');
  ok(wet.rain && !wet.birds && !day.rain, 'rain when it rains');
  ok(Object.values(mixFor({ inWorld: false })).every((v) => v === 0), 'nothing in the menus');
  ok([day, night, wet].every((m) => m.wind < 0.05 && m.rain <= 0.05), 'all very quiet');
}

process.exit(failed ? 1 : 0);
