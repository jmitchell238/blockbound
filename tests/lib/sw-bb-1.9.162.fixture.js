// BlockBound service worker v2 (new filename so stuck sw.js controllers are abandoned)
// Keep CACHE in sync with GAME_VERSION in js/core/constants.js
const CACHE = 'blockbound-1.9.162';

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
  './js/entities/redpandaDraw.js',
  './js/entities/redpandaArt.js',
  './js/entities/redpandaPlain.js',
  './js/entities/spawn.js',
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
  './js/save/save.js',
  './js/session/index.js',
  './js/session/GameController.js',
  './js/systems/survival.js',
  './js/systems/camera.js',
  './js/systems/nav.js',
  './js/systems/weather.js',
  './js/systems/autosave.js',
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

function precacheAll(cache) {
  return Promise.allSettled(
    ASSETS.map(url =>
      cache.add(url).catch(err => console.warn('[sw-bb] precache failed', url, err))
    )
  );
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(precacheAll).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => {
      // A leftover cache from a different version is the one piece of evidence
      // that survives the worker swap, so it is how we tell an upgrade from a
      // first install. A fresh worker's own memory is always empty and cannot
      // answer this.
      const isUpgrade = keys.some(k => k.indexOf('blockbound-') === 0 && k !== CACHE);
      return Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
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

self.addEventListener('message', e => {
  if (e.data === 'SKIP_WAITING' || (e.data && e.data.type === 'SKIP_WAITING')) {
    self.skipWaiting();
  }
});

function sameOrigin(url) {
  try { return new URL(url).origin === self.location.origin; }
  catch { return false; }
}

function networkFirst(request) {
  return fetch(request, { cache: 'no-store' }).then(res => {
    if (res.ok && sameOrigin(request.url)) {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(request, copy));
    }
    return res;
  }).catch(() => caches.match(request).then(hit => hit || Response.error()));
}

function cacheFirst(request) {
  return caches.match(request).then(hit => hit ||
    fetch(request).then(res => {
      if (res.ok && sameOrigin(request.url)) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(request, copy));
      }
      return res;
    }));
}

function isShell(url) {
  const path = new URL(url).pathname;
  return path.endsWith('.html') || path.endsWith('/') ||
    path.includes('/css/') || path.includes('/js/') ||
    path.endsWith('manifest.webmanifest') ||
    path.endsWith('/sw.js') || path.endsWith('/sw-bb.js');
}

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET') return;
  if (!sameOrigin(request.url)) return;
  const url = new URL(request.url);
  // Never intercept the worker scripts
  if (url.pathname.endsWith('/sw.js') || url.pathname.endsWith('/sw-bb.js')) return;
  // update.html must always hit network (escape hatch)
  if (url.pathname.endsWith('/update.html')) {
    e.respondWith(fetch(request, { cache: 'no-store' }).catch(() => caches.match(request)));
    return;
  }
  if (request.mode === 'navigate' || isShell(request.url)) {
    e.respondWith(networkFirst(request));
    return;
  }
  e.respondWith(cacheFirst(request));
});
