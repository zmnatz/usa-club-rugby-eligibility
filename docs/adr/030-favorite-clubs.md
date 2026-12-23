# Favorite clubs, kept on the device

Most visitors follow one or two clubs and come back to them all season. A Favorite button on a club's page puts it first on the home page, and keeps its page on the phone for offline use (ADR 029).

Decisions, so they are not "fixed" later:

- **Favorites are kept in `localStorage`, not in the URL.** State that changes what a page shows lives in the URL, so a link shows everyone the same page. Favorites are a visitor's preference, like the "What's new" opt-out, and a shared link to the home page shouldn't carry someone else's. The key is `favorite-clubs`, a JSON list of club keys, newest first, at most 20 (`src/utils/favorites.ts`).
- **No accounts and no syncing between devices.** That would need sign-in and a server, for a list of a few clubs.
- **Clubs, not players or competitions.** A club's page holds what a coach checks: its sides' verdicts and its results. Players and competitions could follow the same way.
- **Only this season's club pages have the button.** A Locked Season's page is the same club, so its key would match, but its page doesn't change. A favorite that isn't a club this season stays stored, and comes back once the club has a fixture.
- **The page's HTML is the same for everyone.** The list and the button's state are read after the page loads (`useSyncExternalStore`, with none on the server), so a page served from the CDN or the service worker matches its first render. The home page's list appears once the page has loaded. A change in one tab shows in the others through the `storage` event.
- **A toggle button, `aria-pressed`.** Its label stays "Favorite", and a star shows whether it's on.
- **Their pages are kept for offline.** The page tells the service worker the favorites on each visit and whenever they change. It saves a newly added club's page at once, and every favorite's page with each night's data, in the background where the browser allows it (ADR 029). That stops with the rest of the background refresh after 14 days without a visit.
- **Counted in Google Analytics** as `add_favorite` and `remove_favorite`, with the club's key (ADR 021).
- **Not in the native apps yet.** They would keep the same list in the phone's own settings (`UserDefaults`, `DataStore`), and could use it for widgets and Siri. That is a separate change to both apps.
