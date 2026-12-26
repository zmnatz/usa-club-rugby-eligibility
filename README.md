# USA Club Rugby Eligibility

**[usa-club-rugby-eligibility.netlify.app](https://usa-club-rugby-eligibility.netlify.app/)**

Which players are eligible for the National Championship Series, for every USA Club Rugby senior club, worked out from the lineups and substitutions entered in Rugby Xplorer. Pick a club, and click any player to check their count round by round against the Rugby Xplorer match reports. A Match Participation Report CSV can be checked too.

It applies the 2026-27 Senior Club Regulations (§3.4.2, §3.5) to clubs with any number of sides. Each club has its own page at `/club/<club-key>` (for example `/club/rocky-gorge/`) and each player in any record one at `/player/<cms-id>`, under no club because players move, and the page's [methodology](https://usa-club-rugby-eligibility.netlify.app/methodology/) explains the rules, the data and its limits.

**This is a guide, not an official tool.** The Rugby Xplorer Match Participation Report is the official count, and registration isn't checked. For official guidance, see [USA Club Rugby's eligibility page](https://usaclub.rugby/eligibility/).

## How the data is kept current

Each night a GitHub Action reads every senior club fixture from the Senior Club Council's, the unions' and the clubs' feeds, fetches every played match's record, archives the raw records in `archive/`, and merges the archive into `main`. Netlify builds and serves the site from every push to `main`, the latest release (code reaches it in batches, from `develop`: [docs/releasing.md](docs/releasing.md)) (with a deploy preview for each pull request), calculating each club's participation from it into `public/data/` at build time. See [docs/snapshots.md](docs/snapshots.md).

## Use the data

The engine is published as [`@zmnatz/usa-club-rugby-data`](packages/usa-club-rugby-data/README.md): a typed client for the published teams, players and verdicts, the eligibility rules as pure functions, and a rate-limited CMS client.

The screens are published as [`@zmnatz/usa-club-rugby-components`](packages/usa-club-rugby-components/README.md): React and MUI components for the club directory, eligibility report and player detail, for any app built on that package. A plain HTML version, with one stylesheet and no UI framework, is [`@zmnatz/usa-club-rugby-html`](packages/usa-club-rugby-html/README.md); the site uses it. [`@zmnatz/usa-club-rugby-mcp`](packages/usa-club-rugby-mcp/README.md) is an MCP server that lets an AI agent ask about clubs, players, competitions and matches.

```ts
import { createPublishedClient } from '@zmnatz/usa-club-rugby-data';
const players = await createPublishedClient().players('rocky-gorge');
```

## Native apps (alpha)

A native Android app over the same data, in [`packages/usa-club-rugby-android`](packages/usa-club-rugby-android/README.md), is in alpha testing. It isn't on Google Play yet, but you can install it directly:

1. On your Android phone, open the **[latest Android alpha release](https://github.com/zmnatz/usa-club-rugby-eligibility/releases?q=android&expanded=true)** and download `club-rugby-debug.apk` from it. It's the latest build from `develop`, rebuilt on every Android change, and needs no GitHub login.
2. Open the downloaded file. When Android asks, allow "Install unknown apps" for your browser (or Files app).

It's a debug build, signed with the debug key committed in `packages/usa-club-rugby-android/app/debug.keystore`, so a later build installs over it and keeps its data. A build of an unmerged pull request is an artifact on that pull request's **Android** workflow run in the Actions tab (GitHub login required).

The native iOS app, [`packages/usa-club-rugby-ios/`](packages/usa-club-rugby-ios/README.md), is also in alpha testing: it builds in the iOS Simulator with Xcode and no Apple account, and running it on an iPhone over a cable needs only a free Apple ID. See its README for the steps.

## Reproducing the numbers

`bun run data` calculates all of `public/data` from the committed raw match archive; nothing else is stored. See [docs/reproducing.md](docs/reproducing.md).

## Development

```bash
bun install
bun run dev        # calculates the data from the committed archive
bun run test       # the package's tests
bun run snapshot   # refresh the data from the CMS
```

Google Analytics loads only when `NEXT_PUBLIC_GOOGLE_ANALYTICS` (a GA4 measurement ID, `G-…`) is set at build time; it is set in Netlify, so local and CI builds send nothing. See [ADR 021](docs/adr/021-google-analytics.md).

## Corrections

If a verdict looks wrong, first check the match reports linked on the player's page: most errors are lineups or substitutions missing in Rugby Xplorer, and correcting them there fixes the count the next night. Otherwise, open an issue with the club and player.
