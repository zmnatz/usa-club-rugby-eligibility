# Nightly snapshot

The pages are static or cached per deploy. The data is calculated as of the archive's `pulledAt`, not the build time, so the site's "as of" date is the last pull and the same archive always gives the same files. Each night `usa-club-rugby-data snapshot` (`runSnapshot` in `packages/usa-club-rugby-data/src/node/snapshot.ts`) refreshes the raw match archive, which is committed, and the merge into `main` makes Netlify rebuild the site (ADR 012). Every build calculates `public/data` from the archive (`bun run data`); that directory is gitignored, never committed.

| Path | What | Published |
| --- | --- | --- |
| `archive/manifest.json` | Seasons archived, the current season, a hash of the queries (and one of the ladder query, `ladderFields`), the club ids whose feeds are read, and when the archive was last pulled (`pulledAt`) | No |
| `archive/fixtures/<season>.json` | Every senior club fixture that season, from all feeds, one per line | No |
| `archive/matches/<season>.json` | Every played match's full CMS record, one per line, `null` when the CMS has none | No |
| `archive/ladders/<season>.json` | Every competition's ladder as Rugby Xplorer publishes it, one per line, `null` for a competition with no table (ADR 022) | No |
| `public/data/index.json` | The current season's clubs, their sides and crests, and when the archive was last pulled | Yes |
| `public/data/fixtures.json` | The current season's fixtures | Yes |
| `public/data/clubs/<club>.json` | One club's Match Participation rows, gaps and result ids | Yes |
| `public/data/verdicts/<club>.json` | One club's verdicts as of the run, side by side: each side's summary and each player's status and reasons, without the rows (ADR 027) | Yes |
| `public/data/players.json` | The player index: each current-season player's name and the clubs they appear in, by CMS id, without Name Withheld players | Yes |
| `public/data/seasons.json` | The Locked Seasons published, newest first. Absent until the Archive holds one | Yes |
| `public/data/seasons/<slug>.json` | One Locked Season in a single file: its clubs, Unplaced Teams, fixtures and each club's Match Participation | Yes |
| `public/data/seasons/<slug>.players.json` | That season's player index, the same shape as `players.json`, so a player page reads only the seasons the player is in | Yes |
| `public/data/competitions.json` | Every published season's competitions, newest season first, with their teams, clubs, results and whether they have a table | Yes |
| `public/data/competitions/<id>.json` | One competition, any season: its ladder, every fixture, the club key of each of its teams, and its scoring leaders from the match records | Yes |
| `public/data/competitions/<id>.matches.json` | That competition's played matches with a record, by fixture id: each side's team sheet and the match events | Yes |
| `public/data/player-competitions/<shard>.json` | Which competitions, in any season, list each player on a team sheet, by CMS id, in 64 files by a hash of the id, so all of one player's games can be read from only those competitions (ADR 030) | Yes |

Each club's file becomes that club's page at `/club/<club-key>/`, and each player in any of them, or in a Locked Season, a page at `/player/<cms-id>/` (except players whose name is withheld; under no club, since players change clubs; the page has a tab for each season and a section for each club they appear in), so a report can be linked to and shared. Neither is built: each page is generated from `public/data` on its first request and cached until the next deploy (ADRs 014, 015), by the package's published client (`src/utils/published.ts`). A player page finds the player in `players.json` and each `seasons/<slug>.players.json`, then reads only the clubs and Locked Season files named there, so each page's HTML carries its own verdict and match table (ADR 008). An id in no index is a 404.

## What a night does

`.github/workflows/snapshot.yml` runs at 06:00 UTC:

1. Reads the council and union feeds from the current season (ADR 001).
2. Fetches the record of every played match this season, finds clubs from their crests, reads those clubs' feeds, and repeats for any new results.
3. Reads the ladder of every competition this season, up to 50 a request, and of any archived season with no ladders yet (ADR 022).
4. Writes the archive. Season files are written only when their content changes, but the manifest's `pulledAt` moves on every read, so a night that reaches the CMS commits a new manifest even when no record changed.
5. Compares the data built from the previous archive with the data built from the new one (`test/ci/data-diff.ts`). If they differ, adds the report as the newest entry on `pages/changes.mdx`, keeping the last 14.
6. Commits `archive` and the changes page to `main` if anything changed. Netlify builds that push (which calculates `public/data` from it) and deploys it.

Most nights it asks only about competitions now playing, and everything on Sundays (ADR 001). Every request has to succeed or nothing is written, so a failed night leaves the previous data in place. The log ends with the number of requests, rate-limit waits and total time.

Every push to `main` deploys on Netlify, and every pull request gets a deploy preview; neither runs the snapshot. The nightly job cannot push to `main` (it is protected), so it pushes a `snapshot/<run-id>` branch, opens a pull request and merges it with a merge commit (`main` takes only those, ADR 026; `merge-back.yml` then carries it into `develop`). This needs "Allow GitHub Actions to create and approve pull requests" under Settings > Actions > General. Pull requests made with `GITHUB_TOKEN` do not trigger other workflows, so any required status check must not be one that only runs on PRs, or the merge will wait forever (the job then falls back to auto-merge).

Netlify builds a push to `main` through its GitHub integration, not a workflow, so a merge made with `GITHUB_TOKEN` still deploys. If a deploy fails, retry it from the Netlify dashboard; the archive is already on `main`.

## Running it by hand

```bash
bun run snapshot                      # what the nightly job does
bun run data                          # calculate public/data from the archive, no CMS requests
                                      # (reuses the Locked Seasons in .next/cache/locked-seasons, ADR 019)
bun run snapshot --full-history   # also read every past season the feeds list
bun run snapshot --null-records        # read only the played fixtures archived as null
bun run snapshot --match <fixture-id>  # read only this match (repeat --match for more)
```

`--null-records` and `--match` fill in individual match records without the full nightly read: they skip the feeds and ladders, take seconds, and touch only those records in `archive/matches/`. A record is only ever filled in: if the CMS still answers a match with no lineup, the archive keeps what it had. They can fill a Locked Season too, as a record correction. Forfeits aren't picked by `--null-records`, since their records can be empty.

`--full-history` is an input on the workflow's manual run (Actions, "Snapshot and deploy", Run workflow).

## Locked Seasons

The Archive can hold every season the feeds list. Each one from 2022-23 on is published as its own file, `public/data/seasons/<slug>.json`, with the regulations of its year (`rulesForSeason`, ADR 006), and read by its pages, `/season/<slug>/` and `/season/<slug>/<club-key>/`, which are generated on first request (ADR 016), so past seasons add only the list of seasons to the build, plus a small stats page each at `/stats/<slug>/`, worked out at build time. The current season's files aren't affected. A Locked Season's files carry no timestamp, so later nights leave them alone.

To fill the archive:

```bash
bun run snapshot --full-history   # or run the workflow with "full_history" ticked
```

It makes thousands of CMS requests, so the workflow run is the better place for it than your own IP. Afterwards each season is in `archive/fixtures/<season>.json` and `archive/matches/<season>.json` and `manifest.json` lists them. A Locked Season is never read again by later nights, unless the requested fields change or another `--full-history` run asks. Both re-read every season in the Archive, so with many seasons filled in, editing `FEED_QUERY` or `MATCH_CENTRE_QUERY` costs a full backfill's worth of requests, and a `--full-history` rerun refetches seasons it already holds. Then commit `archive`; the workflow does this itself.

## Changing what's published

Change the calculation and run `bun run data`: nothing is committed but the code. No CMS requests are needed, because the archive holds the raw records.

## Changing what's requested

Editing `FEED_QUERY` or `MATCH_CENTRE_QUERY` changes the hash in the manifest, so the next run re-reads every archived season. Expect that run to take a while.

## Notes

- Don't hand-edit `archive/` or `public/data/`; regenerate them.
- The CMS rate limit is per IP: about 500 requests at once, then about 4 a second. The job batches 100 match records or 20 feed pages per request one request at a time, and waits the limit out; see ADR 001. A local run shares your IP's budget with anything else you're running against the CMS, such as the Rocky Gorge snapshots.
- GitHub disables a scheduled workflow after 60 days with no commits to the repository. The nightly manifest commit keeps it alive, even in a quiet off-season.
