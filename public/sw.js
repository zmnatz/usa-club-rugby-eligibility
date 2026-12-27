// The site's service worker (ADR 029): pages and data come from the network when it answers,
// and from the last copy kept on the device when it doesn't, so an installed site opens
// offline. The night's data is fetched ahead for someone who is likely to use it: on a
// return visit, in the installed site, or with a favorite, not on a first visit, which is
// what most bots make. The installed site is also refreshed in the background where the
// browser allows it (Periodic Background Sync, in Chromium), but only for someone who has
// opened it in the last two weeks.
//
// Plain JavaScript with no build step, served as it is from /sw.js. Netlify serves public
// files with `max-age=0, must-revalidate`, and the page registers it with
// `updateViaCache: 'none'`, so a change here reaches visitors on their next visit.

const VERSION = 1;
const PAGES = `pages-v${VERSION}`;
const ASSETS = `assets-v${VERSION}`;
/** When the site was last opened, kept apart from the pages so trimming them can't drop it. */
const STATE = 'state';

/** What is fetched ahead each night: the pages a visit starts from, and the files the
 *  search and the lists read. About 400 KB compressed. */
const NIGHTLY = [
  '/',
  '/competitions/',
  '/season/',
  '/data/index.json',
  '/data/players.json',
  '/data/competitions.json',
];

/** How many pages and files are kept; the oldest go first. */
const MAX_PAGES = 300;
const MAX_ASSETS = 400;

/** How long the network has before a kept copy is shown instead. */
const NETWORK_TIMEOUT_MS = 4000;

const TAG = 'nightly-data';

/** A visit this long after the first is a return visit, so a few pages in a row are one. */
const RETURN_AFTER_MS = 30 * 60 * 1000;

/** At most this many favorite clubs' and players' pages each are kept ahead (the site allows as many). */
const MAX_FAVORITES = 20;

/** After this long without the site being opened, the background refresh stops, and stays
 *  stopped until the site is opened again (the page registers it on each visit). */
const IDLE_MS = 14 * 24 * 60 * 60 * 1000;

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES, ASSETS, STATE]);
      for (const name of await caches.keys()) if (!keep.has(name)) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === TAG) event.waitUntil(backgroundRefresh());
});

// The page sends TAG each time it is opened: a visit, and a refresh for browsers without
// Periodic Background Sync. It says whether it is the installed site and comes with the
// visitor's favorite clubs and players, which are sent again whenever they change (ADR 029).
self.addEventListener('message', (event) => {
  const { data } = event;
  if (data?.type === TAG) event.waitUntil(visit(data));
  else if (data?.type === 'favorites') event.waitUntil(favoritesChanged(data));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Other sites (crests, analytics) and the MCP server are left to the browser.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/mcp')) return;
  // Next's built files have the build in their names and never change.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(cacheFirst(request));
    return;
  }
  event.respondWith(networkFirst(request));
});

/** The kept copy, or the network's, kept for next time. */
async function cacheFirst(request) {
  const cache = await caches.open(ASSETS);
  const kept = await cache.match(request);
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
    trim(ASSETS, MAX_ASSETS);
  }
  return response;
}

/** The network's answer, kept for when there is none; the kept copy when the network fails
 *  or is slow. */
async function networkFirst(request) {
  const cache = await caches.open(PAGES);
  const network = fetch(request).then(async (response) => {
    // Not a redirect's answer: Safari won't take one back from a service worker.
    if (response.ok && response.type === 'basic' && !response.redirected) {
      await cache.put(request, response.clone());
      trim(PAGES, MAX_PAGES);
    }
    return response;
  });
  // A page's query (a search, a tab) is read in the browser, so offline the page without it
  // will do.
  const kept =
    (await cache.match(request, { ignoreVary: true })) ??
    (request.mode === 'navigate' ? await cache.match(request, { ignoreVary: true, ignoreSearch: true }) : undefined);
  if (!kept) return request.mode === 'navigate' ? network.catch(offlinePage) : network;
  const slow = new Promise((resolve) => setTimeout(() => resolve(kept), NETWORK_TIMEOUT_MS));
  return Promise.race([network.catch(() => kept), slow]);
}

/** A page that was never opened on this device, asked for offline. */
function offlinePage() {
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Offline · USA Club Rugby Eligibility</title><meta name="color-scheme" content="light dark">
<body style="font: 16px/1.5 system-ui, sans-serif; margin: 0 auto; max-width: 36rem; padding: 24px 16px">
<h1 style="font-size: 1.5rem">You're offline</h1>
<p>This page hasn't been opened on this device yet, so there's no copy of it here. The pages you have opened, and the club list and search, work offline.</p>
<p><a href="/">All clubs</a></p></body></html>`;
  return new Response(html, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

/** A refresh the browser started on its own: none with Data Saver on, and none for someone
 *  who hasn't opened the site lately, whose background refresh is switched off instead. */
async function backgroundRefresh() {
  if (self.navigator.connection?.saveData) return;
  if (Date.now() - (await lastVisit()) > IDLE_MS) {
    await self.registration.periodicSync?.unregister(TAG).catch(() => {});
    return;
  }
  await refresh();
}

/** The visitor's favorite clubs and players, whose pages are kept for offline: club keys and
 *  player ids only, each checked, so nothing else can be asked for. */
async function saveFavorites({ favorites, players }) {
  const only = (list, pattern) =>
    Array.isArray(list) ? list.filter((item) => typeof item === 'string' && pattern.test(item)).slice(0, MAX_FAVORITES) : [];
  const kept = { clubs: only(favorites, /^[a-z0-9-]+$/), players: only(players, /^[A-Za-z0-9_-]+$/) };
  await (await caches.open(STATE)).put('/favorites', new Response(JSON.stringify(kept)));
}

async function favoritePages() {
  const kept = await (await caches.open(STATE)).match('/favorites');
  const { clubs = [], players = [] } = kept ? await kept.json().catch(() => ({})) : {};
  return [...clubs.map((key) => `/club/${key}/`), ...players.map((id) => `/player/${id}/`)];
}

async function visit(data) {
  await saveFavorites(data);
  const returning = await noteVisit();
  if (returning || data.installed || (await favoritePages()).length > 0) await refresh();
}

/** A visitor with a favorite has the night's files fetched ahead from then on. */
async function favoritesChanged(data) {
  await saveFavorites(data);
  if ((await favoritePages()).length === 0) return;
  await refresh();
  await keepFavoritePages();
}

/** Fetches the favorites' pages that aren't kept yet, as soon as one is added. */
async function keepFavoritePages() {
  const cache = await caches.open(PAGES);
  for (const path of await favoritePages()) {
    if (await cache.match(path)) continue;
    const response = await fetch(path).catch(() => undefined);
    if (response?.ok && !response.redirected) await cache.put(path, response);
  }
}

/** Records the visit, and says whether it is a return visit. Someone seen before the first
 *  visit was recorded counts from their last one. */
async function noteVisit() {
  const cache = await caches.open(STATE);
  const now = Date.now();
  const kept = (await cache.match('/first-visit')) ?? (await cache.match('/last-visit'));
  const first = (kept && Number(await kept.text())) || now;
  await cache.put('/first-visit', new Response(String(first)));
  await cache.put('/last-visit', new Response(String(now)));
  return now - first >= RETURN_AFTER_MS;
}

/** When the site was last opened, or 0 if never recorded. */
async function lastVisit() {
  const kept = await (await caches.open(STATE)).match('/last-visit');
  return kept ? Number(await kept.text()) || 0 : 0;
}

/** Fetches the night's files when the published data has changed since they were last
 *  fetched ahead. That is recorded apart from the kept index, which any page that reads it
 *  replaces. */
async function refresh() {
  const cache = await caches.open(PAGES);
  const fresh = await fetch('/data/index.json', { cache: 'no-cache' });
  if (!fresh.ok) return;
  const state = await caches.open(STATE);
  const { generatedAt } = await fresh.clone().json();
  const fetched = await state.match('/fetched-ahead');
  if (fetched && (await fetched.text()) === generatedAt) return;
  // With the visitor's favorite clubs' and players' pages, so those open offline with the night's data.
  const paths = [...NIGHTLY.filter((path) => path !== '/data/index.json'), ...(await favoritePages())];
  await Promise.all(
    paths.map(async (path) => {
      const response = await fetch(path, { cache: 'no-cache' });
      // Not a redirect's answer: a player in no club this season is sent to a past season, and
      // Safari won't take a redirected response back from a service worker.
      if (response.ok && !response.redirected) await cache.put(path, response);
    }),
  );
  await cache.put('/data/index.json', fresh);
  // Last, so a refresh cut short is tried again next time.
  await state.put('/fetched-ahead', new Response(generatedAt));
}

/** Drops the oldest entries over the limit. A cache lists them in the order they were put. */
async function trim(name, limit) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - limit))) await cache.delete(key);
}
