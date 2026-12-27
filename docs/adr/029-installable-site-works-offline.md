# The site installs on a phone and works offline

People check eligibility at the field, where the signal is often poor, and the data changes only once a night. The native apps (ADR 027) keep it on the device, but they're in alpha testing, installed without a store. So the site installs too: from Safari's Share menu on an iPhone, and from Chrome's install prompt on Android. The phone layout (ADR 028) is what it shows.

Decisions, so they are not "fixed" later:

- **A web app manifest and three icons.** `public/manifest.webmanifest` names the site, opens it at `/` in its own window (`standalone`), and has shortcuts to the competitions and past seasons. The icons (`public/icons/`) are the site's rugby ball on its blue, inside the middle 80%, so one picture serves as both the plain and the masked icon. A club's or player's page still offers its crest as the home-screen icon (`PageMeta`), so a club page added from Safari gets the club's crest.
- **In its own window, the pages keep their breadcrumbs and links.** There is no back button of ours. Android has its own, and an iPhone goes back with a swipe from the left edge.
- **A service worker, `public/sw.js`, in plain JavaScript with no build step.** It is the one script of the site's own besides React (ADR 010 otherwise holds). `ServiceWorker.tsx` registers it, in production builds only, so `next dev` always shows the latest change.
- **The network comes first and the device's copy second.** A page or data file comes from the network when it answers within 4 seconds, and each answer is kept. With no answer, the kept copy is shown, and every page already says when its data was updated. A page never opened on the device gets a short "You're offline" page. Next's built files (`/_next/static/`) never change, so they come from the device first. Up to 300 pages and 400 files are kept, the oldest dropped first. Other sites (crests, analytics) and `/mcp/` are left to the browser.
- **The night's data comes from the site's own `/data/`, not from GitHub.** GitHub holds the raw record (`archive/`), and the verdicts are worked out from it at build time (ADR 019), so the published files are the ones to keep. Asking the site's own address also avoids cross-origin requests and GitHub's rate limits.
- **Each night, the worker fetches ahead what a visit starts from, for someone likely to use it.** That is a return visit (30 minutes or more after the first), the installed site, or a visitor with a favorite. A first visit fetches nothing ahead: most bots make only one, with a fresh browser each time, and their downloads were over 80% of the site's bandwidth in the 24 hours to 2026-12-27. So a first-time visitor who goes offline has only what their browser read after the worker started. What is fetched is the home page, the competitions page, the seasons page, and the index, player index and competition list, about 400 KB compressed. It compares the index's `generatedAt` with the one it last fetched ahead and fetches the rest only when they differ. That is recorded last, so a refresh cut short is tried again. The search works offline from the kept player index. Club pages are kept as they are opened, not ahead, since there are 300 of them, except the visitor's favorite clubs, which are fetched with the night's data (below).
- **In the background only for people who use the site.** Chromium on Android runs Periodic Background Sync for an installed site, at most every 12 hours, and less often as the site is used less. On top of that, the worker fetches nothing in the background with Data Saver on, and nothing for someone who hasn't opened the site in 14 days: it switches the background refresh off instead, and the page switches it back on at the next visit. Safari has no background sync, so on an iPhone the refresh runs only when the site is opened. Someone who never opens the site downloads nothing.
- **No SQLite or IndexedDB.** The data is published as files and a few hundred kilobytes, and the browser's own HTTP cache and Cache API keep files as they are.
- **Favorite clubs and players are kept on the phone with the rest.** A Favorite button on this season's club page, and on a player's page, lists the club or player first on the home page, and the worker keeps their pages: at once when added, then with each night's data. The lists are in `localStorage` (`favorite-clubs` as keys, `favorite-players` as an id, a name and the keys of their clubs, so the home page lists them, with their clubs' current names, without loading the player index), at most 20 of each, not in the URL: they are a visitor's preference, like the "What's new" opt-out, and a shared link shouldn't carry them. There are no accounts, so they stay on that device. They are read after the page loads, so every page's HTML is the same for everyone. A player who isn't in this season's record has a page that redirects to a past season, so it isn't kept offline.

## Changing or removing the service worker

A phone keeps the worker it has until the site serves it a new `/sw.js`. Netlify serves it with `max-age=0, must-revalidate` and it is registered with `updateViaCache: 'none'`, so a browser checks for a new one each time the site is opened, and at least once a day while it is in use.

- **To drop what phones have kept** (a bad caching rule, stale pages), bump `VERSION` in `public/sw.js`. The new worker deletes the old caches when it takes over.
- **To remove the worker, don't delete `public/sw.js`.** A browser that gets a 404 for it keeps running the one it has. Instead:
  1. Replace `public/sw.js` with a worker that deletes everything it kept, unregisters itself and reloads open pages from the network:

     ```js
     // Removes the site's service worker and everything it kept (ADR 029).
     self.addEventListener('install', () => self.skipWaiting());
     self.addEventListener('activate', (event) => {
       event.waitUntil(
         (async () => {
           for (const name of await caches.keys()) await caches.delete(name);
           await self.registration.unregister();
           // Reload open pages so they load straight from the network.
           for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
         })(),
       );
     });
     ```

  2. Remove `<ServiceWorker />` from `pages/_app.tsx`, so no phone registers one again. The manifest and icons can stay: Safari and Chrome install a site without a service worker.
  3. Deploy, and leave that `sw.js` up for a few months, to reach phones that open the site rarely. Then delete it. A phone that never opens the site again keeps the old worker, but it runs only when the site is opened, which is when it is replaced.

  This was tested in Chromium on 2026-12-21: after one visit with that worker, the phone had no service worker and no kept caches.
- **As a backup,** a `Clear-Site-Data: "storage"` header from Netlify clears a browser's copy of the site, its worker included. Safari only started supporting it recently, so it doesn't replace the steps above.
