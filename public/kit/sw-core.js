// The offline cache, shared by the games. A classic script: the game's sw.js sets its name, version and file list,
// then loads this with importScripts and calls kitWorker. Nothing here knows about any one game.
//
// - Every file of the version goes into the cache `<app>-v<version>` on install and is served from it from then on;
//   a page the cache does not know falls back to index.html (a deep link opened offline).
// - A new version installs in the background and waits: the page shows its update button, and a tap on it sends
//   'skip', which lets the new version take over (the page then reloads, kit/update.js). Untapped, it takes over once
//   every window of the game is closed.
// - Music (`/music/`) is not part of a version: a track goes into its own cache `<app>-music-<n>` when first played
//   and stays there across versions, so an update does not download the music again.
// - legacy(cacheNames): true when the old version on the device can't show the button (a game moved onto the kit
//   from its own worker): then the new version takes over at once, as the old one expected.
/* global self, caches */
// eslint-disable-next-line no-unused-vars
function kitWorker({ app, version, assets, music = 1, legacy = null }) {
  const CACHE = `${app}-v${version}`;
  const MUSIC = `${app}-music-${music}`;

  self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE).then((c) => c.addAll(assets)).then(async () => {
      if (legacy && legacy(await caches.keys())) await self.skipWaiting();
    }));
  });

  self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });

  self.addEventListener('activate', (e) => {
    e.waitUntil(
      caches.keys()
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith(app + '-') && k !== CACHE && k !== MUSIC).map((k) => caches.delete(k))))
        .then(() => self.clients.claim()),
    );
  });

  self.addEventListener('fetch', (e) => {
    const req = e.request;
    const url = new URL(req.url);
    if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/healthz') || url.pathname.endsWith('/ws')) return;
    if (url.pathname.includes('/music/')) {
      e.respondWith(caches.open(MUSIC).then(async (c) => {
        const hit = await c.match(req, { ignoreSearch: true });
        if (hit) return hit;
        const r = await fetch(req.url);
        if (r.ok && r.status === 200) e.waitUntil(c.put(req.url, r.clone()).catch(() => {}));   // the worker must not be stopped mid-write
        return r;
      }));
      return;
    }
    e.respondWith(
      caches.open(CACHE).then(async (c) => {
        const hit = await c.match(req, { ignoreSearch: true });
        if (hit) return hit;
        if (req.mode === 'navigate') {
          const page = await c.match('index.html');
          if (page) return page;
        }
        return fetch(req);
      }),
    );
  });
}
