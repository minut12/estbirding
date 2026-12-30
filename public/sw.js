// Cache name is derived from the SW's own URL: src/main.tsx registers
// /sw.js?v=<build marker>, so every build gets its own cache and `activate`
// evicts the previous one.
const SW_VERSION = (() => { try { return new URL(self.location.href).searchParams.get('v') || 'dev'; } catch (e) { return 'dev'; } })();
const CACHE_NAME = 'estbirding-' + SW_VERSION;

// P35: main.tsx also passes the Supabase URL (`su`) and publishable key (`sk`) so
// syncSubscriptionToSupabase() below can write a rotated subscription with no
// window open. searchParams is order-independent, so CACHE_NAME is unaffected.
const SW_PARAMS = (() => { try { return new URL(self.location.href).searchParams; } catch (e) { return null; } })();
const SB_URL = ((SW_PARAMS && SW_PARAMS.get('su')) || '').replace(/\/+$/, '');
const SB_KEY = (SW_PARAMS && SW_PARAMS.get('sk')) || '';
// P183: offline + slow-network caching.
// CACHE_NAME (per build, evicted on activate): shell, /assets/*, /maps/**, icons.
// The three caches below survive deploys and are size-capped.
const LIB_CACHE = 'estbirding-lib-v1';
const TILE_CACHE = 'estbirding-tiles-v1';
const AVATAR_CACHE = 'estbirding-avatars-v1';
const DATA_CACHE = 'estbirding-data-v1';
const DATA_MAX = 300;
// Leaflet is the only third-party script the maps load; without it every map is blank offline.
const LIB_URLS = ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'];
const KEEP_CACHES = [CACHE_NAME, LIB_CACHE, TILE_CACHE, AVATAR_CACHE, DATA_CACHE];
const TILE_MAX = 500;
const AVATAR_MAX = 1500;
const NET_TIMEOUT_MS = 3000;
const SB_HOST = (() => { try { return SB_URL ? new URL(SB_URL).host : ''; } catch (e) { return ''; } })();

const PRECACHE_URLS = [
  '/',
  '/manifest.json',
  '/map-placeholder.html',
  '/icon.png',
  '/icons/estbirds-96.png',
  '/maps/linnuliigid/index.html',
  '/maps/europe/index.html',
  '/maps/rariliin/index.html',
  '/maps/linnuliigid/species.json',
  '/maps/shared/map-tokens.css',
  '/maps/shared/et-strings.js',
  '/maps/shared/format-ee.js',
  '/maps/shared/gps-locate.js',
  '/maps/shared/eb-guide.js',
  '/maps/shared/guide-pesakast.png',
  '/maps/shared/map-hamburger-control.js',
  '/maps/shared/randeajad.js',
  '/maps/shared/prob-rate.js',
  '/maps/shared/rarity-style.js',
  '/maps/shared/species-meta.js',
  '/maps/shared/species-prediction-panel.js',
  '/maps/shared/migration-windows.json',
];

// Never cache the reset page
const DENY_CACHE = ['/reset/', '/reset/index.html'];
// Same-origin static files served cache-first from the build cache.
const CACHE_FIRST_SAME_ORIGIN = ['/assets/', '/icons/', '/icon.png', '/manifest.json', '/map-placeholder.html'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // One by one so a single missing file cannot fail the whole install.
    await Promise.allSettled(PRECACHE_URLS.map((u) => cache.add(u)));
    const lib = await caches.open(LIB_CACHE);
    await Promise.allSettled(LIB_URLS.map((u) => lib.add(new Request(u, { mode: 'cors', credentials: 'omit' }))));
    // Hashed bundle names are only known from the shell; pull them out of it.
    try {
      const shell = await cache.match('/');
      const html = shell ? await shell.text() : '';
      const assets = Array.from(new Set(html.match(/\/assets\/[^"'\s)]+/g) || []));
      await Promise.allSettled(assets.map((u) => cache.add(u)));
    } catch (e) {}
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => KEEP_CACHES.indexOf(k) === -1).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network first, but answer from cache once the full download has taken
// NET_TIMEOUT_MS (slow link) or failed (offline). The body is buffered so the
// timeout covers the whole transfer, not just the headers. A late network
// answer still refreshes the cache.
function networkFirst(event, key, cacheName) {
  let saved = Promise.resolve();
  const network = fetch(event.request).then((res) => {
    if (!res || !res.ok || res.redirected) return res;
    return res.blob().then((body) => {
      const init = { status: res.status, statusText: res.statusText, headers: res.headers };
      saved = caches.open(cacheName || CACHE_NAME).then((c) => c.put(key, new Response(body, init)).then(() => (cacheName === DATA_CACHE ? trimCache(c, DATA_MAX) : null))).catch(() => {});
      return new Response(body, init);
    });
  });
  event.waitUntil(network.then(() => saved, () => {}));

  return new Promise((resolve) => {
    let done = false;
    const finish = (res) => { if (!done && res) { done = true; resolve(res); } };
    const fromCache = () => caches.match(key);
    const timer = setTimeout(() => { fromCache().then(finish); }, NET_TIMEOUT_MS);
    network.then((res) => { clearTimeout(timer); finish(res); }, () => {
      clearTimeout(timer);
      fromCache().then((hit) => finish(hit || Response.error()));
    });
  });
}

// P215: Netlify answers unknown paths with index.html and status 200, so an HTML answer is never a usable bundle file.
const isRealAsset = (res) => !!res && res.ok && !/text\/html/i.test(res.headers.get('Content-Type') || '');
const shellAssets = (html) => Array.from(new Set(html.match(/\/assets\/[^"'\s)]+/g) || []));

// P215: fetch the newest shell in the background. Its /assets/ files are stored first, so the saved shell never points
// at a bundle that is not saved too; if any of them fails, the old shell stays.
async function refreshShell(cache) {
  try {
    const res = await fetch('/', { cache: 'no-cache' });
    if (!res.ok || res.redirected) return;
    const html = await res.text();
    const assets = shellAssets(html);
    if (!assets.length) return;
    await Promise.all(assets.map(async (u) => {
      if (isRealAsset(await cache.match(u))) return;
      const asset = await fetch(u);
      if (!isRealAsset(asset)) throw new Error('not a bundle file: ' + u);
      await cache.put(u, asset);
    }));
    await cache.put('/', new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
  } catch (e) {}
}

// P215: open the app from the saved shell at once, so the start screen does not wait for the network.
// Only when every file it names is saved and usable; ?v= (Varskenda, hard reset) and ?reset= still ask the network first.
function shellFirst(event) {
  const q = new URL(event.request.url).searchParams;
  if (q.has('v') || q.has('reset')) return networkFirst(event, '/');
  return caches.open(CACHE_NAME).then(async (cache) => {
    const hit = await cache.match('/');
    const assets = hit ? shellAssets(await hit.clone().text()) : [];
    const saved = await Promise.all(assets.map((u) => cache.match(u)));
    if (!assets.length || !saved.every(isRealAsset)) return networkFirst(event, '/');
    event.waitUntil(refreshShell(cache));
    return hit;
  });
}

// Cache first; on a miss fetch, keep a copy, trim to `max` entries.
// Cross-origin files are re-requested in CORS mode so the cached copy is a real
// response, not an opaque one (Chrome counts each opaque entry as ~7 MB of quota).
function cacheFirst(event, cacheName, max) {
  const req = event.request;
  const crossOrigin = new URL(req.url).origin !== self.location.origin;
  return caches.open(cacheName).then((cache) => cache.match(req, { ignoreVary: true }).then((hit) => {
    if (hit) return hit;
    const netReq = crossOrigin ? new Request(req.url, { mode: 'cors', credentials: 'omit' }) : req;
    return fetch(netReq).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        event.waitUntil(cache.put(req, copy).then(() => (max ? trimCache(cache, max) : null)).catch(() => {}));
      }
      return res;
    }, () => (crossOrigin ? fetch(req) : Response.error()));
  }));
}

// shortcut: evicts oldest-inserted (FIFO), not least-recently-used; upgrade if the cap is hit in practice.
function trimCache(cache, max) {
  return cache.keys().then((keys) =>
    Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => cache.delete(k)))
  );
}

// P183h: offline, a tile never viewed at this zoom is cut from a cached lower-zoom tile (up to 4 levels) and
// scaled up, so zooming in shows a blurry map instead of grey. OSM forbids bulk prefetch, so this is the fallback.
async function upscaledTile(tileUrl) {
  if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return null;
  const m = /^\/(\d+)\/(\d+)\/(\d+)\.png$/.exec(new URL(tileUrl).pathname);
  if (!m) return null;
  const z = Number(m[1]), x = Number(m[2]), y = Number(m[3]);
  const cache = await caches.open(TILE_CACHE);
  const keys = await cache.keys();
  for (let d = 1; d <= 4 && z - d >= 0; d++) {
    const px = x >> d, py = y >> d;
    const path = '/' + (z - d) + '/' + px + '/' + py + '.png';
    const hit = keys.find((k) => new URL(k.url).pathname === path); // any a/b/c subdomain
    const res = hit ? await cache.match(hit) : null;
    if (!res) continue;
    const bmp = await createImageBitmap(await res.blob());
    const size = 256 >> d;
    const canvas = new OffscreenCanvas(256, 256);
    canvas.getContext('2d').drawImage(bmp, (x - (px << d)) * size, (y - (py << d)) * size, size, size, 0, 0, 256, 256);
    return new Response(await canvas.convertToBlob({ type: 'image/png' }), { headers: { 'Content-Type': 'image/png' } });
  }
  return null;
}

function tileWithFallback(event) {
  return cacheFirst(event, TILE_CACHE, TILE_MAX)
    .then((res) => (res && res.ok ? res : upscaledTile(event.request.url).then((up) => up || res)))
    .catch(() => upscaledTile(event.request.url).then((up) => up || Response.error()));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (DENY_CACHE.some((p) => url.pathname.startsWith(p))) return;
    if (url.pathname.startsWith('/maps/')) {
      // Keyed by path so the ?v=/&spv=/&fv= cache-busters still hit offline.
      const path = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
      event.respondWith(networkFirst(event, path));
      return;
    }
    if (CACHE_FIRST_SAME_ORIGIN.some((p) => url.pathname.startsWith(p))) {
      event.respondWith(cacheFirst(event, CACHE_NAME, 0));
      return;
    }
    // P21: only top-level documents are the shell; iframe navigations never overwrite '/'.
    if (req.mode === 'navigate' && req.destination === 'document') {
      event.respondWith(shellFirst(event));
    }
    return; // /api/, /.netlify/, /sw.js and anything else: browser default
  }

  if (url.hostname === 'unpkg.com') { event.respondWith(cacheFirst(event, LIB_CACHE, 0)); return; }
  if (/(^|\.)tile\.openstreetmap\.org$/.test(url.hostname)) { event.respondWith(tileWithFallback(event)); return; }
  // P183c: Elurikkus per-observation pins live only in the map's memory; keep the last answer for offline.
  if (SB_HOST && url.host === SB_HOST && url.pathname === '/functions/v1/get-elurikkus-recent-obs') {
    event.respondWith(networkFirst(event, url.origin + url.pathname + url.search, DATA_CACHE));
    return;
  }
  // P183g: last answer of every database GET (tables, views), so Uudised, Uritused, Ulevaade and map panels work offline.
  // shortcut: keyed by URL only; a .single() and a list read of the same URL would share an entry (none today).
  if (SB_HOST && url.host === SB_HOST && url.pathname.indexOf('/rest/v1/') === 0) {
    event.respondWith(networkFirst(event, url.href, DATA_CACHE));
    return;
  }
  if (SB_HOST && url.host === SB_HOST && url.pathname.indexOf('/storage/v1/object/public/bird-avatars/') === 0) {
    event.respondWith(cacheFirst(event, AVATAR_CACHE, AVATAR_MAX));
    return;
  }
  // Supabase API, eBird, relay, xeno-canto, Windy: untouched.
});

// === Push Notification Handler ===
self.addEventListener('push', function(event) {
  let payload = {};
  try {
    if (event.data) payload = event.data.json();
  } catch (e) {
    try {
      payload = { species: event.data.text() };
    } catch (e2) {}
  }

  const species = payload.species || '';
  const title = payload.title || 'EstBirds';
  const body = payload.body || ((species || 'Tundmatu liik') + ' on märgatud!');
  const url = payload.url || '/';
  const tag = payload.tag || ('estbirding-' + String(species).replace(/[^a-zA-ZäöüõÄÖÜÕ0-9]/g, '-'));

  // P210b: the species avatar when the sender has one (Android and desktop; iPhone always shows the app icon).
  const icon = typeof payload.icon === 'string' && payload.icon.indexOf('https://') === 0 ? payload.icon : '/icon.png';

  const options = {
    body: body,
    icon: icon,
    badge: '/icon.png',
    tag: tag,
    data: { url: url, species: species },
    vibrate: [200, 100, 200],
    requireInteraction: false
  };

  event.waitUntil(
    self.registration.showNotification(title, options).then(function() {
      return self.clients.matchAll({ type: 'window' });
    }).then(function(allClients) {
      allClients.forEach(function(client) {
        try {
          client.postMessage({ type: 'PUSH_RECEIVED', species: species });
        } catch (e) {}
      });
    }).catch(function() {})
  );
});

self.addEventListener('notificationclick', function(event) {
  event.notification.close();
  var urlToOpen = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function(clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          // P210b: a push with its own page opens that page in the open window too.
          if (urlToOpen === '/' || !('navigate' in client)) return client.focus();
          return client.focus().then(function(c) { return c.navigate(urlToOpen); }).catch(function() { return clients.openWindow(urlToOpen); });
        }
      }
      return clients.openWindow(urlToOpen);
    })
  );
});

// iOS/Android/Desktop + host, same format as src/lib/bellSpecies.ts formatDeviceLabel.
function swDeviceLabel() {
  var ua = (self.navigator && self.navigator.userAgent) || '';
  var platform = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : 'Desktop';
  return platform + ' - ' + self.location.host;
}

// P35: write the rotated subscription to push_subscriptions from the SW itself.
// postMessage alone loses the rotation whenever the app is closed, which is how
// the last live subscription was orphaned. Carries the species list across from
// the old row, then removes it. Never throws — the app-shell reconcile is the
// next safety net.
async function syncSubscriptionToSupabase(subJson, oldEndpoint) {
  try {
    if (!SB_URL || !SB_KEY || !subJson || !subJson.endpoint) return;

    var headers = {
      'Content-Type': 'application/json',
      'apikey': SB_KEY,
      'Authorization': 'Bearer ' + SB_KEY,
    };
    // P181: push_sub_rotate carries the species list across and drops the old
    // row in one call; the table itself is no longer open to anon.
    await fetch(SB_URL + '/rest/v1/rpc/push_sub_rotate', {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({
        p_old_endpoint: oldEndpoint || null,
        p_endpoint: subJson.endpoint,
        p_p256dh: subJson.keys ? subJson.keys.p256dh : null,
        p_auth: subJson.keys ? subJson.keys.auth : null,
        p_device_label: swDeviceLabel(),
      }),
    });
  } catch (e) {
    // Silent by design — see above.
  }
}

// Chrome periodically rotates push subscriptions. Without this handler the
// rotation is silent and the old endpoint in push_subscriptions is orphaned.
self.addEventListener('pushsubscriptionchange', function(event) {
  event.waitUntil((async () => {
    try {
      var oldSub = event.oldSubscription;
      var appServerKey =
        (event.newSubscription && event.newSubscription.options && event.newSubscription.options.applicationServerKey) ||
        (oldSub && oldSub.options && oldSub.options.applicationServerKey) ||
        null;

      var newSub = event.newSubscription;
      if (!newSub) {
        newSub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey,
        });
      }

      await syncSubscriptionToSupabase(
        newSub ? newSub.toJSON() : null,
        oldSub ? oldSub.endpoint : null
      );

      var clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      var payload = {
        type: 'PUSH_SUBSCRIPTION_ROTATED',
        oldEndpoint: oldSub ? oldSub.endpoint : null,
        newSubscription: newSub ? newSub.toJSON() : null,
        at: new Date().toISOString(),
      };
      clientList.forEach(function(c) { try { c.postMessage(payload); } catch (e) {} });
    } catch (e) {
      // Silent — startup reconciliation is the safety net.
    }
  })());
});
