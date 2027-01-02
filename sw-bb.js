// BlockDen service worker v2 (new filename so stuck sw.js controllers are abandoned)
// Keep CACHE in sync with GAME_VERSION in js/core/constants.js
//
// The game is always served from the saved copy of one release, so it opens with
// no connection or a weak one and never mixes releases. A new release is a new
// worker: it saves the whole release first and only then may take over.
const CACHE = 'blockden-1.9.199';

const ASSETS = [
  './',
  './index.html',
  './update.html',
  './css/style.css',
  './js/main.js',
  './js/content/families.js',
  './js/render/foldGrid.js',
  './js/ui/swipe.js',
  './js/core/constants.js',
  './js/core/worldSize.js',
  './js/core/safety.js',
  './js/content/walls.js',
  './js/content/debug.js',
  './js/session/debugActions.js',
  './js/session/debugTools.js',
  './js/session/worldCopies.js',
  './js/save/copies.js',
  './js/world/additions.js',
  './js/world/additionsCheck.js',
  './js/session/newThings.js',
  './js/shrine/shrines.js',
  './js/shrine/rooms.js',
  './js/shrine/session.js',
  './js/shrine/engine.js',
  './js/shrine/view.js',
  './js/shrine/help.js',
  './js/ui/shrineDoor.js',
  './js/ui/stoneDoor.js',
  './js/interact/forestStone.js',
  './js/render/stoneArt.js',
  './js/render/shrineDraw.js',
  './js/ui/cheatPanel.js',
  './js/ui/debugMenu.js',
  './js/render/debugOverlay.js',
  './js/interact/explored.js',
  './js/render/mapView.js',
  './js/render/minimapMarks.js',
  './js/render/mapPaint.js',
  './js/render/bigMap.js',
  './js/interact/decor.js',
  './js/interact/craftQueue.js',
  './js/render/queueDraw.js',
  './js/render/pads.js',
  './js/render/decorArt.js',
  './js/render/woodTones.js',
  './js/render/lampLight.js',
  './js/render/fireworks.js',
  './js/content/crops.js',
  './js/interact/farming.js',
  './js/render/crops.js',
  './js/interact/walls.js',
  './js/interact/wear.js',
  './js/interact/grapple.js',
  './js/interact/look.js',
  './js/save/characters.js',
  './js/save/backup.js',
  './js/save/checksum.js',
  './js/save/squeeze.js',
  './js/save/worldStore.js',
  './js/save/lateSave.js',
  './js/save/squeezeWorker.js',
  './js/ui/backupPanel.js',
  './js/ui/charactersScreen.js',
  './js/ui/colorPicker.js',
  './js/ui/heroPicture.js',
  './js/render/hero/ink.js',
  './js/render/hero/hair.js',
  './js/render/hero/outfit.js',
  './js/render/hero/garments.js',
  './js/render/hero/accessories.js',
  './js/render/hero/extras.js',
  './js/core/rng.js',
  './js/core/seed.js',
  './js/core/difficulty.js',
  './js/content/blocks.js',
  './js/content/tools.js',
  './js/content/recipes.js',
  './js/content/milestones.js',
  './js/content/items.js',
  './js/content/materials.js',
  './js/content/catalog.js',
  './js/content/rarity.js',
  './js/content/loot.js',
  './js/world/treasure.js',
  './js/world/villages.js',
  './js/world/land.js',
  './js/world/ocean.js',
  './js/world/mountains.js',
  './js/entities/redpandaDraw.js',
  './js/entities/redpandaArt.js',
  './js/entities/redpandaPlain.js',
  './js/entities/spawn.js',
  './js/entities/makeWay.js',
  './js/entities/bramble.js',
  './js/entities/brambleDraw.js',
  './js/entities/brambleFight.js',
  './js/interact/keepsakes.js',
  './js/render/keepsakeArt.js',
  './js/content/spawneggs.js',
  './js/render/spawnEggArt.js',
  './js/render/eastArt.js',
  './js/world/eastVillage.js',
  './js/content/eastFolk.js',
  './js/world/underground.js',
  './js/world/flora.js',
  './js/interact/townsfolk.js',
  './js/interact/hearts.js',
  './js/content/cheats.js',
  './js/content/prefabs.js',
  './js/content/builds/kit.js',
  './js/content/builds/treehouses.js',
  './js/content/builds/houses.js',
  './js/content/builds/castles.js',
  './js/content/builds/fun.js',
  './js/content/builds/bridges.js',
  './js/content/builds/secret.js',
  './js/content/builds/farm.js',
  './js/content/builds/town.js',
  './js/content/builds/fantasy.js',
  './js/content/builds/statues.js',
  './js/content/builds/snow.js',
  './js/content/builds/bamboo.js',
  './js/render/buildPicture.js',
  './js/ui/buildMenu.js',
  './js/world/index.js',
  './js/world/prefab.js',
  './js/world/felling.js',
  './js/world/trees.js',
  './js/world/shelter.js',
  './js/world/shapes.js',
  './js/render/shapeArt.js',
  './js/player/index.js',
  './js/inventory/inventory.js',
  './js/interact/index.js',
  './js/interact/meta.js',
  './js/interact/turn.js',
  './js/interact/sitting.js',
  './js/interact/boat.js',
  './js/interact/use.js',
  './js/interact/stations.js',
  './js/interact/milestones.js',
  './js/interact/guide.js',
  './js/render/guideLayout.js',
  './js/render/guideDraw.js',
  './js/interact/unlocks.js',
  './js/interact/crafting.js',
  './js/interact/bagOps.js',
  './js/interact/autoTool.js',
  './js/interact/digging.js',
  './js/interact/fishing.js',
  './js/interact/portals.js',
  './js/interact/villagers.js',
  './js/content/villagers.js',
  './js/world/house.js',
  './js/render/folkDraw.js',
  './js/render/folkMenu.js',
  './js/entities/index.js',
  './js/entities/state.js',
  './js/entities/mobs.js',
  './js/entities/animals.js',
  './js/entities/riding.js',
  './js/entities/animalDraw.js',
  './js/entities/fish.js',
  './js/entities/fishDraw.js',
  './js/entities/draw.js',
  './js/textures/textures.js',
  './js/particles/particles.js',
  './js/render/index.js',
  './js/render/chestLayout.js',
  './js/render/menuLayout.js',
  './js/render/menus.js',
  './js/render/portalLayout.js',
  './js/render/portalMenu.js',
  './js/render/portalArt.js',
  './js/render/hudLayout.js',
  './js/render/hudDraw.js',
  './js/render/titleScene.js',
  './js/render/logo.js',
  './js/render/scale.js',
  './js/render/perf.js',
  './js/render/waterCells.js',
  './js/render/tiles.js',
  './js/render/treeLimbs.js',
  './js/render/sky.js',
  './js/render/furniture.js',
  './js/render/items.js',
  './js/render/materialArt.js',
  './js/render/iconCache.js',
  './js/render/hero/pose.js',
  './js/render/hero/animator.js',
  './js/render/hero/draw.js',
  './js/render/hero/gear.js',
  './js/world/liquid.js',
  './js/input/input.js',
  './js/input/keys.js',
  './js/audio/audio.js',
  './js/audio/blockSounds.js',
  './js/audio/clips.js',
  './js/audio/sfx.js',
  './js/audio/music.js',
  './js/audio/tracks.js',
  './js/audio/soundtrack.js',
  './js/audio/ambience.js',
  './js/audio/director.js',
  './js/audio/steps.js',
  './assets/sfx/bang.mp3',
  './assets/sfx/bounce.mp3',
  './assets/sfx/break_cloth.mp3',
  './assets/sfx/break_dirt.mp3',
  './assets/sfx/break_glass-1.mp3',
  './assets/sfx/break_glass-2.mp3',
  './assets/sfx/break_grass.mp3',
  './assets/sfx/break_leaves.mp3',
  './assets/sfx/break_metal.mp3',
  './assets/sfx/break_sand.mp3',
  './assets/sfx/break_snow.mp3',
  './assets/sfx/break_stone.mp3',
  './assets/sfx/break_wood.mp3',
  './assets/sfx/chest.mp3',
  './assets/sfx/chicken.mp3',
  './assets/sfx/cow.mp3',
  './assets/sfx/craft.mp3',
  './assets/sfx/dig_cloth-1.mp3',
  './assets/sfx/dig_cloth-2.mp3',
  './assets/sfx/dig_dirt-1.mp3',
  './assets/sfx/dig_dirt-2.mp3',
  './assets/sfx/dig_glass.mp3',
  './assets/sfx/dig_grass-1.mp3',
  './assets/sfx/dig_grass-2.mp3',
  './assets/sfx/dig_leaves-1.mp3',
  './assets/sfx/dig_leaves-2.mp3',
  './assets/sfx/dig_metal-1.mp3',
  './assets/sfx/dig_metal-2.mp3',
  './assets/sfx/dig_sand-1.mp3',
  './assets/sfx/dig_sand-2.mp3',
  './assets/sfx/dig_snow-1.mp3',
  './assets/sfx/dig_snow-2.mp3',
  './assets/sfx/dig_stone-1.mp3',
  './assets/sfx/dig_stone-2.mp3',
  './assets/sfx/dig_stone-3.mp3',
  './assets/sfx/dig_wood-1.mp3',
  './assets/sfx/dig_wood-2.mp3',
  './assets/sfx/dig_wood-3.mp3',
  './assets/sfx/donkey.mp3',
  './assets/sfx/door.mp3',
  './assets/sfx/doorshut.mp3',
  './assets/sfx/eat-1.mp3',
  './assets/sfx/eat-2.mp3',
  './assets/sfx/hammer-1.mp3',
  './assets/sfx/hammer-2.mp3',
  './assets/sfx/hatch.mp3',
  './assets/sfx/hurt-1.mp3',
  './assets/sfx/hurt-2.mp3',
  './assets/sfx/jump.mp3',
  './assets/sfx/pickup-1.mp3',
  './assets/sfx/pickup-2.mp3',
  './assets/sfx/pickup-3.mp3',
  './assets/sfx/place_cloth-1.mp3',
  './assets/sfx/place_cloth-2.mp3',
  './assets/sfx/place_dirt-1.mp3',
  './assets/sfx/place_dirt-2.mp3',
  './assets/sfx/place_glass.mp3',
  './assets/sfx/place_grass-1.mp3',
  './assets/sfx/place_grass-2.mp3',
  './assets/sfx/place_leaves-1.mp3',
  './assets/sfx/place_leaves-2.mp3',
  './assets/sfx/place_metal-1.mp3',
  './assets/sfx/place_metal-2.mp3',
  './assets/sfx/place_sand-1.mp3',
  './assets/sfx/place_sand-2.mp3',
  './assets/sfx/place_snow-1.mp3',
  './assets/sfx/place_snow-2.mp3',
  './assets/sfx/place_stone-1.mp3',
  './assets/sfx/place_stone-2.mp3',
  './assets/sfx/place_stone-3.mp3',
  './assets/sfx/place_wood-1.mp3',
  './assets/sfx/place_wood-2.mp3',
  './assets/sfx/place_wood-3.mp3',
  './assets/sfx/portal.mp3',
  './assets/sfx/redpanda.mp3',
  './assets/sfx/sheep.mp3',
  './assets/sfx/skeleton.mp3',
  './assets/sfx/sleep.mp3',
  './assets/sfx/splash-1.mp3',
  './assets/sfx/splash-2.mp3',
  './assets/sfx/step_cloth-1.mp3',
  './assets/sfx/step_cloth-2.mp3',
  './assets/sfx/step_dirt-1.mp3',
  './assets/sfx/step_dirt-2.mp3',
  './assets/sfx/step_glass.mp3',
  './assets/sfx/step_grass-1.mp3',
  './assets/sfx/step_grass-2.mp3',
  './assets/sfx/step_leaves-1.mp3',
  './assets/sfx/step_leaves-2.mp3',
  './assets/sfx/step_metal-1.mp3',
  './assets/sfx/step_metal-2.mp3',
  './assets/sfx/step_sand-1.mp3',
  './assets/sfx/step_sand-2.mp3',
  './assets/sfx/step_snow-1.mp3',
  './assets/sfx/step_snow-2.mp3',
  './assets/sfx/step_stone-1.mp3',
  './assets/sfx/step_stone-2.mp3',
  './assets/sfx/step_wood-1.mp3',
  './assets/sfx/step_wood-2.mp3',
  './assets/sfx/swing.mp3',
  './assets/sfx/toolbreak.mp3',
  './assets/sfx/whistle.mp3',
  './assets/sfx/wolf.mp3',
  './assets/sfx/zombie.mp3',
  './js/save/save.js',
  './js/session/index.js',
  './js/session/GameController.js',
  './js/systems/survival.js',
  './js/systems/camera.js',
  './js/systems/nav.js',
  './js/systems/weather.js',
  './js/systems/autosave.js',
  './js/systems/offline.js',
  './js/systems/install.js',
  './js/ui/offlinePanel.js',
  './js/ui/toast.js',
  './js/ui/scrollHint.js',
  './js/ui/playChrome.js',
  './js/ui/controlsPage.js',
  './js/compat/api.js',
  './js/compat/entities_bridge.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './apple-touch-icon.png',
  './art/cover.jpg',
  './art/buttons.webp',
  './art/redpanda.webp',
];

const PREFIX = 'blockden-';
// Releases up to 1.9.178 saved under this one; their copies are still ours.
const FIRST_PREFIX = 'blockbound-';
const VERSION = CACHE.slice(PREFIX.length);
const TRIES = 3;
const AT_ONCE = 6;
const FILE_LIMIT_MS = 30000;
const PAGE_LIMIT_MS = 4000;

/** One file from the server, never from the browser's own cache. */
async function fetchFresh(url) {
  for (let attempt = 1; ; attempt++) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), FILE_LIMIT_MS);
    try {
      const res = await fetch(url, { cache: 'reload', signal: stop.signal });
      if (!res.ok) throw new Error(url + ' answered ' + res.status);
      return new Response(await res.blob(), { headers: res.headers });
    } catch (err) {
      if (attempt >= TRIES) throw err;
      await new Promise(r => setTimeout(r, 300 * attempt));
    } finally {
      clearTimeout(timer);
    }
  }
}

/** The server can still be handing out another release for a while after one ships. */
async function checkRelease(files) {
  const has = async (url, text) => (await files.get(url).clone().text()).includes(text);
  if (!await has('./js/core/constants.js', "GAME_VERSION = '" + VERSION + "'") ||
      !await has('./index.html', "var BUILD = '" + VERSION + "'")) {
    throw new Error('the server is not on release ' + VERSION);
  }
}

/** The two files that say which release the server is on, proven to be this one. */
async function proveRelease() {
  const files = new Map();
  for (const url of ['./js/core/constants.js', './index.html']) files.set(url, await fetchFresh(url));
  await checkRelease(files);
  return files;
}

/** Tell this game's open pages how far a save has got. */
function report(news) {
  self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(pages => {
    for (const p of pages) {
      if (p.url.indexOf(self.registration.scope) === 0) p.postMessage({ type: 'BB_PROGRESS', version: VERSION, ...news });
    }
  }).catch(() => {});
}

/** Save these files: all of them, or none. Pages hear of each file, and of how it ended. */
async function download(urls) {
  const total = ASSETS.length;
  let done = total - urls.length;
  let over = false;
  const tell = (more) => report({ done, total, ...more });
  tell();
  try {
    await fetchAndKeep(urls, () => { done++; if (!over) tell(); });
  } catch (err) {
    over = true;
    tell({ ended: true, ok: false });
    throw err;
  }
  over = true;
  tell({ ended: true, ok: true });
}

async function fetchAndKeep(urls, got) {
  // Asked first, so a server on another release costs two files and not all of them.
  const first = await proveRelease();
  const todo = urls.filter(url => !first.has(url));
  for (let i = urls.length - todo.length; i > 0; i--) got();
  const files = new Map();
  let failed = false;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (todo.length && !failed) {
      const url = todo.shift();
      try { files.set(url, await fetchFresh(url)); got(); }
      catch (err) { failed = true; console.warn('[sw-bb] could not save', url, err); throw err; }
    }
  }));
  // And asked again: a release can ship while the files are coming.
  for (const [url, res] of await proveRelease()) files.set(url, res);
  const had = await caches.has(CACHE);
  try {
    const cache = await caches.open(CACHE);
    for (const [url, res] of files) await cache.put(url, res);
  } catch (err) {
    if (!had) await caches.delete(CACHE);
    throw err;
  }
}

/** This release's saved copy of an address, whatever its ?query says. */
const savedCopy = (url) => caches.match(url, { cacheName: CACHE, ignoreSearch: true, ignoreVary: true });

async function missingFiles() {
  const hits = await Promise.all(ASSETS.map(savedCopy));
  return ASSETS.filter((_, i) => !hits[i]);
}

async function status() {
  const missing = (await missingFiles()).length;
  return { version: VERSION, complete: missing === 0, saved: ASSETS.length - missing, total: ASSETS.length };
}

self.addEventListener('install', e => {
  // No skipWaiting: the page says when it is safe to change over.
  e.waitUntil(download(ASSETS));
});

/** The prefix of a cache of this game, or nothing: other apps' caches are not ours to judge. */
const ourPrefix = (name) => [PREFIX, FIRST_PREFIX].find(p => name.indexOf(p) === 0);

/** Is cache `name` from an earlier release of this game? */
function isOlder(name) {
  const prefix = ourPrefix(name);
  if (name === CACHE || !prefix) return false;
  const other = name.slice(prefix.length);
  if (!/^\d+\.\d+\.\d+$/.test(other)) return true;
  // This release's number under the first prefix is an older copy too: only CACHE is served.
  return other.localeCompare(VERSION, 'en', { numeric: true }) <= 0;
}

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => {
      // A leftover cache from a different version is the one piece of evidence
      // that survives the worker swap, so it is how we tell an upgrade from a
      // first install. A fresh worker's own memory is always empty and cannot
      // answer this.
      const isUpgrade = keys.some(k => ourPrefix(k) && k !== CACHE);
      return Promise.all(keys.filter(isOlder).map(k => caches.delete(k)))
        .then(() => self.clients.claim())
        .then(() => self.clients.matchAll({ type: 'window' }))
        .then(clients => {
          // Only nudge pages that were already running an older build. Telling
          // a brand-new page to reload turns a clean first load into a flicker
          // loop: it reloads, gets claimed again, and is told to reload again.
          if (!isUpgrade) return;
          clients.forEach(c => {
            try { c.postMessage({ type: 'BB_RELOAD', cache: CACHE }); } catch (_) {}
          });
        });
    })
  );
});

/** The save of missing files under way: a second asker waits for it, not for one of its own. */
let saving = null;

// BB_STATUS asks how much is saved. BB_SAVE saves what is missing (`all`: every
// file again) and then answers the same way.
self.addEventListener('message', e => {
  const type = e.data && (e.data.type || e.data);
  if (type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  const port = e.ports && e.ports[0];
  if (type !== 'BB_STATUS' && type !== 'BB_SAVE') return;
  e.waitUntil((async () => {
    if (type === 'BB_SAVE') {
      const failed = err => console.warn('[sw-bb] save failed', err);
      if (e.data.all) await download(ASSETS).catch(failed);
      else {
        saving = saving || missingFiles()
          .then(want => (want.length ? download(want) : null))
          .catch(failed)
          .finally(() => { saving = null; });
        await saving;
      }
    }
    if (port) port.postMessage(await status());
  })());
});

/** The server's answer, or the saved one when it fails or takes too long. */
function serverFirst(request) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), PAGE_LIMIT_MS);
  return fetch(request.url, { cache: 'no-store', signal: stop.signal })
    .catch(() => savedCopy(request.url).then(hit => hit || Response.error()))
    .finally(() => clearTimeout(timer));
}

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const scope = self.registration.scope;
  const url = new URL(request.url);
  const address = url.origin + url.pathname;
  if (!address.startsWith(scope)) return;
  const path = address.slice(scope.length);
  // Never intercept the worker scripts
  if (path === 'sw.js' || path === 'sw-bb.js') return;
  // The page keeps the songs itself, in a cache of their own (js/audio/music.js).
  if (path.startsWith('assets/music/')) return;
  // `?_=` asks what the server has now.
  if (url.searchParams.has('_')) return;
  // update.html is the escape hatch, so it comes from the server when it can.
  if (path === 'update.html') {
    e.respondWith(serverFirst(request));
    return;
  }
  const key = path === '' ? scope + 'index.html' : address;
  e.respondWith(savedCopy(key).then(hit => hit || fetch(request)));
});
