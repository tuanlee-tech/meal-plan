/* Service Worker — Auto-updating shell (NetworkFirst + no-cache) with offline fallback & CacheFirst images */
const CACHE_VERSION = 'meal-pwa-fd9f2b1512';
const PAGES_CACHE = `${CACHE_VERSION}-pages`;
const ASSETS_CACHE = `${CACHE_VERSION}-assets`;
const MAX_ASSET_ENTRIES = 160;

const SHELL_PRECACHE_URLS = [
  './index.html',
  './styles.css?v=fd9f2b1512',
  './data.js?v=fd9f2b1512',
  './domain.js?v=fd9f2b1512',
  './app.js?v=fd9f2b1512',
  './manifest.webmanifest'
];

const IMAGE_PRECACHE_URLS = [
  './assets/icons/icon-192.png',
  './assets/icons/apple-touch-icon-180.png',
  './assets/icons/favicon-32.png',
  './assets/images/items/shop_pantry_staples.webp',
  './assets/images/toast.webp',
  './assets/images/potato.webp',
  './assets/images/chicken.webp',
  './assets/images/chicken_thigh.webp',
  './assets/images/pork.webp',
  './assets/images/basa.webp',
  './assets/images/beef.webp',
  './assets/images/shrimp.webp',
  './assets/images/cacao.webp',
  './assets/images/yogurt_snack.webp',
  './assets/images/meal_15_com_ga_cai_thia.webp',
  './assets/images/meal_28_goi_cuon_ca_nuong.webp',
  './assets/images/meal_35_banh_da_bo_kim_chi.webp',
  './assets/images/meal_43_udon_tom_rau_cu.webp'
];

async function stripRedirectFlag(res) {
  if (!res || !res.redirected) return res;
  const body = await res.clone().arrayBuffer();
  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers: new Headers(res.headers)
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const assetsCache = await caches.open(ASSETS_CACHE);
    const pagesCache = await caches.open(PAGES_CACHE);
    await assetsCache.addAll(
      SHELL_PRECACHE_URLS.map((url) => new Request(url, { cache: 'reload' }))
    );
    const rawIndex = await assetsCache.match('./index.html');
    if (rawIndex) {
      const cleanIndex = await stripRedirectFlag(rawIndex);
      await assetsCache.put('./index.html', cleanIndex.clone());
      await pagesCache.put('./index.html', cleanIndex.clone());
      await pagesCache.put('./', cleanIndex);
    }
    await Promise.allSettled(
      IMAGE_PRECACHE_URLS.map((url) =>
        assetsCache.add(new Request(url, { cache: 'reload' }))
      )
    );
    await self.skipWaiting();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== PAGES_CACHE && k !== ASSETS_CACHE)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    await Promise.all(keys.slice(0, keys.length - maxEntries).map((k) => cache.delete(k)));
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // 0. Never cache API responses or build version checks
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  if (url.pathname.endsWith('/version.json')) {
    event.respondWith(
      fetch(request.url, { cache: 'no-store', credentials: 'same-origin' })
    );
    return;
  }

  // 1. HTML Documents: NetworkFirst with no-cache revalidation
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(
      fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then(async (res) => {
          if (res && res.status === 200) {
            const clean = await stripRedirectFlag(res);
            const copy = clean.clone();
            caches.open(PAGES_CACHE).then((c) => {
              c.put('./index.html', copy);
              c.put('./', clean.clone());
            });
            return clean;
          }
          return res;
        })
        .catch(async () =>
          (await caches.match('./', { ignoreSearch: true })) ||
          (await caches.match('./index.html', { ignoreSearch: true })) ||
          (await caches.match(request))
        )
    );
    return;
  }

  // 2. App shell assets (CSS, JS, manifest): NetworkFirst with no-cache revalidation
  if (
    ['style', 'script', 'manifest'].includes(request.destination) ||
    /\.(css|js|webmanifest)$/i.test(url.pathname)
  ) {
    event.respondWith(
      fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' })
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(ASSETS_CACHE).then((c) => {
              c.put(request, copy);
              trimCache(ASSETS_CACHE, MAX_ASSET_ENTRIES);
            });
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // 3. Images (WebP/PNG/JPG): CacheFirst with entry cap
  if (request.destination === 'image') {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(ASSETS_CACHE).then((c) => {
              c.put(request, copy);
              trimCache(ASSETS_CACHE, MAX_ASSET_ENTRIES);
            });
          }
          return res;
        });
      })
    );
  }
});
