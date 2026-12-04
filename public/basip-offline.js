/* global self, caches, fetch, URL, clients */
const cacheName = 'basip-apply-v1';
const shell = '/apply';
const isApplicationPage = (path) => /^\/apply(?:\/(?:personal|posts|requirements|documents|review))?\/?$/.test(path);
const isAsset = (url) => url.origin === self.location.origin &&
  (url.pathname.startsWith('/_next/static/') || url.pathname === '/apply/image-worker');
let generation = 0;

self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(clients.claim()));

async function refreshShell(path) {
  const stamp = generation;
  const response = await fetch(path, { cache: 'no-store' });
  if (!response.ok || response.redirected || stamp !== generation) return;
  const cache = await caches.open(cacheName);
  if (stamp !== generation) return;
  if (path !== shell) await cache.put(path, response.clone());
  await cache.put(shell, response);
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'clear') {
    generation++;
    event.waitUntil(caches.delete(cacheName).finally(() => event.ports[0]?.postMessage('cleared')));
  }
  if (event.data?.type === 'cache' && isApplicationPage(new URL(event.source.url).pathname)) {
    const stamp = generation;
    event.waitUntil(Promise.allSettled(
      event.data.assets.filter((asset) => isAsset(new URL(asset))).map(async (asset) => {
        const response = await fetch(asset);
        if (response.ok && stamp === generation) {
          const cache = await caches.open(cacheName);
          if (stamp === generation) await cache.put(new URL(asset).pathname, response);
        }
      }),
    ).then(() => { if (stamp === generation) return refreshShell(new URL(event.source.url).pathname); }));
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate' && isApplicationPage(url.pathname)) {
    event.respondWith((async () => {
      const stamp = generation;
      try {
        const response = await fetch(request);
        if (response.ok && !response.redirected && stamp === generation) {
          const copy = response.clone();
          event.waitUntil(caches.open(cacheName).then((cache) => {
            if (stamp === generation) return cache.put(url.pathname, copy);
          }));
        } else if (response.redirected) {
          await caches.delete(cacheName);
        }
        return response;
      } catch {
        return (await (await caches.open(cacheName)).match(url.pathname)) ||
          (await (await caches.open(cacheName)).match(shell)) || Response.error();
      }
    })());
  } else if (isAsset(url)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      const stamp = generation;
      try {
        const response = await fetch(request);
        if (response.ok && stamp === generation) event.waitUntil(cache.put(url.pathname, response.clone()));
        return response;
      } catch {
        return (await cache.match(url.pathname)) || Response.error();
      }
    })());
  }
});
