# Live match data on the match page

This project doesn't pull live scores or poll for them. A match page shows what the nightly archive holds, and the site shows how fresh that is.

## Why this is out of scope

- ADR 000 dropped a live pull on the site: pages show nightly data and the browser makes no CMS requests. Live scores would reverse that for one page.
- Match pages are generated on first request and cached until the next deploy (ADR 022), so a live match would need a CMS-backed endpoint, client polling, a typed live fetch in the data package and matching changes in both component packages, for a page whose purpose is eligibility, not scoring.
- The archive never carries a "live" status, so a page can't know at render time that a match is on; the only way to find out is a request on every visit within a match window.
- Rugby Xplorer, which every match page links to, already shows live scores.

What we do instead: every fixture has a match page, and one with no result yet says that details load nightly and when they last did (#146).

## Prior requests

- #128: "Publish live and upcoming fixtures and scores more often than nightly"
