/**
 * LEGACY bridge worker (filename sw.js).
 * Stuck iPads still poll sw.js?v=1.9.038 — when they receive THIS file they
 * activate immediately and navigate every open client to update.html.
 * New installs register sw-bb.js only.
 */
const BRIDGE = 'blockbound-legacy-bridge-042';

self.addEventListener('install', (e) => {
  e.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        // Caches belong to the whole site: only this game's may go.
        await Promise.all(keys.filter((k) => k.indexOf('blockden-') === 0 || k.indexOf('blockbound-') === 0).map((k) => caches.delete(k)));
      } catch (_) {}
      await self.clients.claim();
      // Retire the bridge. Its whole job is this one handoff; leaving it
      // registered lets a later activation wipe sw-bb.js's fresh cache and
      // bounce the tab to update.html all over again. Before the handoff, so
      // that update.html does not come through this worker.
      try { await self.registration.unregister(); } catch (_) {}
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of clients) {
        // Uncontrolled clients include other apps of the same site.
        if (typeof c.url === 'string' && c.url.indexOf(self.registration.scope) !== 0) continue;
        // Never bounce a client that is already on the unstick page — doing so
        // restarts its cleanup mid-flight and ping-pongs the tab forever.
        if (typeof c.url === 'string' && c.url.indexOf('update.html') !== -1) continue;
        const dest = self.registration.scope + 'update.html?from=legacy-sw&t=' + Date.now();
        const ask = () => { try { c.postMessage({ type: 'BB_GOTO_UPDATE' }); } catch (_) {} };
        // Not awaited: the page can be waiting for this very event to end.
        if (c.navigate) c.navigate(dest).catch(ask);
        else ask();
      }
    })()
  );
});

// Always prefer network so we never keep feeding the broken shell
self.addEventListener('fetch', (e) => {
  e.respondWith(
    fetch(e.request, { cache: 'no-store' }).catch(() =>
      caches.match(e.request).then((h) => h || Response.error())
    )
  );
});
