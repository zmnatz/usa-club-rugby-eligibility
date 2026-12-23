# @zmnatz/usa-club-rugby-data

USA Club Rugby senior club **teams, players and NCS eligibility**, from the Rugby Xplorer match record. It is the engine behind [the eligibility report](https://usa-club-rugby-eligibility.netlify.app/), packaged so other apps can read the same data and so anyone can reproduce the numbers.

> A guide, not an official tool. The Rugby Xplorer Match Participation Report is the official count, and registration isn't checked.

```bash
npm install @zmnatz/usa-club-rugby-data   # Node 20+, Bun, Deno or a bundler; no dependencies
```

## Read the published data

The nightly job publishes static JSON, so reading it costs nothing and has no rate limit.

```ts
import { createPublishedClient } from '@zmnatz/usa-club-rugby-data';

const client = createPublishedClient(); // or { baseUrl } for your own deployment

const clubs = await client.clubs();               // every club and its sides
const teams = await client.teams();               // every team, with parsed gender/division
const players = await client.players('rocky-gorge'); // a verdict per player per side
const report = await client.eligibility('rocky-gorge'); // the same, grouped by side
const ann = await client.player('12345');          // one player's verdict on every side they're listed on
const past = await client.seasons();               // the Locked Seasons published
const comps = await client.competitions();         // every season's competitions, newest first
const table = await client.competition('wa2qruTx4gcHZLaHn'); // one competition's ladder and fixtures
const game = await client.match('wa2qruTx4gcHZLaHn', fixtureId); // a played match's team sheets and events
```

The client reads each file once and keeps it. It reads through a `PublishedReader`, `(file) => Promise<unknown>`, given a path such as `clubs/rocky-gorge.json`. By default that is `httpReader({ baseUrl, fetch })`. Pass `read` for anything else: `fsReader(dir)` from `@zmnatz/usa-club-rugby-data/node` reads a checkout's generated `public/data` (see [Reproduce the published data](#reproduce-the-published-data)), and `memoryReader(files)` reads from an object, which is handy in tests. A reader rejects with `MissingPublishedFile` when a file isn't there.

```ts
import { fsReader } from '@zmnatz/usa-club-rugby-data/node';

const local = createPublishedClient({ read: fsReader('public/data') });
```

`playerIndex()` is the published `players.json`, and `player(id)` with no options finds the player there and reads only the clubs it names. Pass options (custom `rules` or a `now`) and both work out every club's verdicts under them on the first lookup instead; later lookups with the same options object reuse them, so pass a new options object to count from a new `now`. `playerSeasons(id)` reads each Locked Season's published `seasons/<slug>.players.json` and then the file of only the seasons the player is in.

A player record carries `participation` (Match Participation: matches started plus matches entered as a substitute), `eligible`, `reasons` for a failure, `pending` for the matches an eligible player still needs, `cautions` when one more upper-side match would end an eligible player's eligibility for the rest of the season, and per-round detail in `rows[].rounds`.

Everything the client does is also a pure function: `clubSeason(snapshot, fixtures, club, { rules, now })` (verdicts, gaps and the club's fixtures under one set of rules; `now` is the only non-deterministic input, and a Locked Season ignores it), `computeBreakdown`, `parseTeamSide`, `possibleFixtures` and so on. The same inputs always give the same verdicts. Pass your own `EligibilityRules` to apply a different season's thresholds; `DEFAULT_RULES` are the 2026-27 Senior Club Regulations (§3.4.2, §3.5).

`playerHistory(id)` is every recorded game of a player in every competition and season, not only Qualifying Matches. It reads the published index of which competitions they're in, then only those.

## Build a club's website

`@zmnatz/usa-club-rugby-data/club` gives one club's own site what its pages need. `club` is the key in the club's path on the eligibility site.

```ts
import { createClubSite } from '@zmnatz/usa-club-rugby-data/club';

const site = createClubSite({ club: 'nova' }); // once, in a module the pages share

const { seasons, defaultSeason } = await site.standings(); // games, tables and crests of the competitions it plays in
const leaders = await site.leaders(defaultSeason);         // their scoring leaders, by competition id
const games = await site.fixtures();                       // the club's own games, every season
const ids = await site.playerIds();                        // everyone on its team sheets, to build their pages
const history = await site.player(ids[0]);                 // any player's games and scores, with any club
```

Call it on a server or in a build: the files are large, and the published site doesn't let another site's pages read them. What it reads is shared and kept for 10 minutes (`maxAgeMs`), and each file is given 15 seconds (`timeoutMs`). When a read fails the call rejects, so keep the last page you made. Games a person only coached aren't in their history, since team sheets are published without coaches' ids.

The published data is a night old. To follow a game as it is played, read it from the CMS in the browser:

```ts
import { fetchLiveMatch } from '@zmnatz/usa-club-rugby-data/club';

const match = await fetchLiveMatch(fixture); // { fixture, detail }, or null; fixture.isLive while it's on
```

## Types for all of the data

Every file the pipeline reads or writes has a named type, and `@zmnatz/usa-club-rugby-data/types` exports them with no runtime code:

```ts
import type { PublishedClubFile, PublishedFixturesFile, PublishedIndexFile } from '@zmnatz/usa-club-rugby-data/types';
```

| File | Type |
| --- | --- |
| `index.json` | `PublishedIndexFile` |
| `fixtures.json` | `PublishedFixturesFile` (`FeedFixture[]`) |
| `clubs/<key>.json` | `PublishedClubFile` (`PlayerRow[]`, `ParticipationGap[]`) |
| `verdicts/<key>.json` | `PublishedVerdictsFile` (`PublishedVerdictSide[]`, `PublishedVerdict[]`) |
| `players.json` | `PublishedPlayersFile` |
| `seasons/<slug>.players.json` | `PublishedPlayersFile` |
| `competitions.json` | `PublishedCompetitionsFile` (`CompetitionSeason[]`) |
| `competitions/<id>.json` | `PublishedCompetitionFile` (`CompLadder`, `FeedFixture[]`, `CompetitionLeaders`) |
| `competitions/<id>.matches.json` | `PublishedCompetitionMatchesFile` (`MatchDetail` by fixture id) |
| `player-competitions/<shard>.json` | `PublishedPlayerCompetitionsFile` |
| `archive/manifest.json` | `ArchiveManifest` |
| `archive/fixtures/<season>.json` | `ArchiveFixturesFile` |
| `archive/matches/<season>.json` | `ArchiveMatchesFile` (the raw CMS record, `MatchCentreData`) |
| `archive/ladders/<season>.json` | `ArchiveLaddersFile` (`CompLadder`, as Rugby Xplorer publishes it) |

The verdict types (`PlayerEligibility`, `EligibilityRules`, `Side`, `Club`) are there too. They are also exported from the main entry point.

## Show a report in your own UI

The component packages render these; an app with its own UI can use them directly.

```ts
import { buildReport, filterPlayers, getColumns, sortPlayers } from '@zmnatz/usa-club-rugby-data';

const side = breakdown.sides[0];
const columns = getColumns(['D1'], 'record');                       // the table's columns, with each other side's count
const rows = sortPlayers(filterPlayers(side.players, 'caution'), 'participation', 'desc');
const text = buildReport(breakdown, { title: club.name, source: 'record', season, gaps, recordsUpdated }, new Date());
```

| Export | What |
| --- | --- |
| `getColumns`, `sortValue`, `sortsNumerically`, `otherSideCount` | A report table's columns and each cell's value |
| `sortPlayers`, `compareValues` | Sorting rows by a column; missing values sort last |
| `filterPlayers`, `matchesFilters`, `statusGroups` | The status filter (`all`, `eligible`, `caution`, `ineligible`) |
| `buildReport`, `gapText` | The exported text report, and a record gap as a sentence |
| `CAUTION_ADVICE` | What to tell a player under Caution |
| `formatDate`, `formatDateTime` | Dates in en-US and UTC, so a page reads the same on the server and in the browser |

`ReportSource` (`record` or `csv`) says where a report's rows came from: only a CSV report has USA IDs and registration dates.

## Games to chase, and forfeits

```ts
import { unreportedGames, rulesForSeason } from '@zmnatz/usa-club-rugby-data';

const games = unreportedGames({ fixtures, gaps, clubs, rules: rulesForSeason(season), now: new Date() });
```

| Export | What |
| --- | --- |
| `unreportedGames`, `UNREPORTED_LEEWAY_DAYS`, `FULL_SIDE` | This season's Qualifying Matches more than 14 days past kickoff with no result, a side with no lineup, or a side that listed more than 15 players with no substitute coming on. Forfeits, canceled and postponed games and byes are left out. `gaps` is every club file's gaps; repeats are ignored |
| `competitionLabel` | A competition's name without its year, e.g. "2027 Midwest Men's D1 - Eastern" as "Midwest Men's D1 - Eastern" |
| `isForfeit`, `markForfeits`, `isPenaltyTryForfeit`, `FORFEIT_PENALTY_TRIES` | A forfeit: marked Forfeit in Rugby Xplorer, or entered as a result where one side scored nothing and every score was a penalty try, at least three. The nightly job marks the second kind Forfeit in the published fixtures, so Reg 3.4(h) applies to it |

A `no-substitutions` gap in a club file carries `rostered`, how many players that side listed.

## Pull live from the CMS

```ts
import { discoverFixtures, fetchClubRecord } from '@zmnatz/usa-club-rugby-data';

const { fixtures, matches } = await discoverFixtures({ fromSeason: '2026/2027' }); // the nightly job's pull
const record = await fetchClubRecord(club, fixtures, { saved: snapshot });          // one club, counted now
```

Requests share one rate-limit gate (the CMS allows about 500 requests at once, then about 4 a second per IP), and a pull throws rather than return a partial count. A full `discoverFixtures` run is thousands of requests; prefer the published data unless you need something fresher.

## Reproduce the published data

The site's published data is built from the raw match archive in the repository, not committed (issue #80). From a checkout:

```bash
bun install
bun run data        # calculates public/data from archive/, with no CMS requests
```

`bun run data` wraps the `build` command: it reads `archive/` and writes `public/data/` as of the archive manifest's `pulledAt`, so the same archive gives the same files. `verify` then checks an existing published directory against the archive at its index's `generatedAt`:

```bash
npx @zmnatz/usa-club-rugby-data build --archive archive
npx @zmnatz/usa-club-rugby-data verify --archive archive --published public/data
```

It fails if a file differs from the recalculation, is missing, or has no source in the archive. Other commands:

| Command | What |
| --- | --- |
| `snapshot [--offline] [--full-history]` | Refresh the archive from the CMS, then calculate the published data |
| `snapshot --match <fixture-id> [--match …] [--null-records]` | Read only those matches (and/or every played fixture archived as `null`) and fill them into the archive, then calculate the published data. Skips the feeds and ladders; a record is only filled in, never replaced by an empty one |
| `build` | Calculate the published data from the archive alone (`snapshot --offline`) |
| `verify` | Recalculate and compare; exit 1 on any difference |
| `rules` | Print the rules and sources in effect |

The same operations are available from `@zmnatz/usa-club-rugby-data/node` (`runSnapshot`, `verifyPublished`, `publishFromArchive`, and `fsReader` for the client), which is the only entry point that touches the filesystem. The full walkthrough is in [docs/reproducing.md](https://github.com/zmnatz/usa-club-rugby-eligibility/blob/main/docs/reproducing.md).

## Development

```bash
bun install
bun run test      # in this package
bun run build     # dist/, ESM with declarations
```

Releases are published from GitHub releases by `.github/workflows/publish.yml`, using npm trusted publishing (no stored token). The workflow stages the version; approve it with 2FA on npmjs.com to release it.

## Feeds and calendars

`buildResultsFeed(fixtures, options)` returns an RSS 2.0 feed of the fixtures with a result (newest first, at most 50), and `buildCalendar(fixtures, options)` an iCalendar file of every fixture. `buildRss(channel, items)` serves any other list of items. They are pure: the only clock is the published index's `generatedAt`, so one publish always gives the same text, and they say nothing fresher than the nightly data.

```ts
const rss = buildResultsFeed(fixtures, { title, link, description, generatedAt: index.generatedAt });
const ics = buildCalendar(fixtures, { title, link, description, generatedAt: index.generatedAt });
```

An event's `UID` is its fixture id, so it is the same in any calendar it is in. `SEQUENCE` is 0 for a scheduled fixture and rises by one when it is canceled and by one when it has a score, and `DTSTAMP` is the fixture's start, so an event is the same text each night until it is canceled or its score arrives and a calendar app then updates it.

