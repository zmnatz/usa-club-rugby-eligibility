# Agent guidance: USA Club Rugby Eligibility

NCS player eligibility for every USA Club Rugby senior club, from the Rugby Xplorer match record, served by Netlify's Next.js runtime (ADR 012). Not specific to any club or union: don't add defaults, colors or copy for one.

## Commands

- `bun install`
- `bun run dev`: Next.js dev server. Uses only the archive's data, calculated locally; no CMS requests.
- `bun run build`: `next build` to `.next/`, which Netlify serves; `next start` runs it locally. Netlify builds every push to `main` and a deploy preview for each pull request. Club, player and Locked Season pages, a Locked Season's stats page and list of competitions, and each competition's and match's page aren't built: each is generated on its first request and cached until the next deploy (ADRs 014, 015, 016, 022). The all-seasons stats page, `/stats/`, is rendered on request and cached by the CDN until the next deploy (ADR 018); every other page is generated at build time. So there is one build, quick enough to check a change locally, and it covers every page.
- `bun run test`, `bun run lint`, `bun run typecheck`
- `bun run snapshot [--offline] [--full-history] [--match <fixture-id>]... [--null-records]`: refreshes `archive` from the CMS (with `--offline`, recalculates `public/data` from it; with `--match` or `--null-records`, reads only those matches and fills them in); see `docs/snapshots.md`.
- `bun run data`: calculates `public/data` from `archive` (no CMS requests). It is gitignored, not committed; `dev` and `build` run it first, so a change to the rules shows up on the next run. It keeps the Locked Seasons' files in `.next/cache/locked-seasons` and reuses them while their archive and the data package's code are unchanged (ADR 019); delete that directory to force a full recalculation.
- `node test/ci/data-diff.ts --base <dir> --head <dir> --out <file>`: compares two built `public/data` directories, ignoring the build stamp; `test/ci/changes-page.ts` adds the report to `pages/changes.mdx`. Both run in CI.
- `bun run lib`: builds the four packages in `packages/` to their `dist/`. The component packages build incrementally, so an unchanged rebuild is quick. `typecheck` and `test` do it first, and `dev` and `build` build only the data and HTML packages (`bun run lib:site`); `test` runs the data package's tests and the component tests in `src/`, `packages/usa-club-rugby-components/` and `packages/usa-club-rugby-html/`. `bun run dev` serves the HTML package's last build, so rerun `bun run lib` after changing it. Netlify skips a build whose changes are only docs, tests, CI, Markdown or the MUI package (`ignore` in `netlify.toml`).

## Structure

- `packages/usa-club-rugby-data/`: the engine, published to npm as `@zmnatz/usa-club-rugby-data`. Framework-free (no React, Next or `@/` aliases); relative imports end in `.ts`. The site imports it by that name, so it must be built (`bun run lib`) first.
  - `src/eligibility.ts`: the rules. `src/__tests__/eligibility-regulation.test.ts` holds the regulations' Figure 1; a change that breaks a row is wrong.
  - `src/rules.ts`, `src/sources.ts`: `DEFAULT_RULES` (thresholds, excluded competitions) and `DEFAULT_SOURCES` (the council and unions read each night).
  - `src/qualifying.ts`: what counts as a Qualifying Match. The rule most likely to change by season (ADR 006).
  - `src/snapshot.ts`: Match Participation and its gaps from match records. `src/clubFixtures.ts`: clubs, their sides and fixtures, and one club's slice of the record.
  - `src/schedule.ts`: possible, remaining and scheduled matches. `src/clubReport.ts`: a club's and a player's verdicts from the record, and a player's rounds.
  - `src/teamSide.ts`: club and division from a team name. `src/historicalSides.ts`: the same for a Locked Season, using competition names (ADR 006).
  - `src/ladders.ts`: each competition's ladder from the CMS (`compLadder`), archived as it is, never calculated (ADR 022). `src/competitions.ts`: the published competition files and how both component packages show a ladder and fixtures. `src/matchDetail.ts`: a played match's team sheets and events from its record, for the match pages. `src/leaders.ts`: a competition's scoring leaders from those records, and how both component packages rank and filter them.
  - `src/subscriptions.ts`: an RSS 2.0 results feed and an iCalendar file from a list of fixtures, as pure functions of the data and the published index's `generatedAt` (issue #147).
  - `src/feeds.ts`, `src/archive.ts`, `src/live.ts`: the nightly pull. `live.ts` also has the live pull of one club's record (`loadClubRecord`). `src/api.ts`: CMS requests and the shared rate-limit gate.
  - `src/published.ts`: the client for the published data, over a `PublishedReader` (`httpReader`, `memoryReader`; `fsReader` is in `src/node/`). Its file shapes are a public interface.
  - `src/reportModel.ts`, `src/sort.ts`, `src/dates.ts`: a report's columns, sorting, filtering and export text, and dates that read the same on the server and in the browser. Both component packages render them.
  - `src/node/`: the only filesystem code: `runSnapshot`, `verifyPublished`. `src/cli.ts` is the `usa-club-rugby-data` command.
- `packages/usa-club-rugby-components/`: the eligibility UI, published to npm as `@zmnatz/usa-club-rugby-components`. React and MUI, with its peers supplied by the host. Components only: logic with no UI goes in the data package. No Next.js imports or `@/` aliases (`src/boundaries.test.ts` fails on them), and no colors, defaults or copy for one club or union. Relative imports end in `.ts` or `.tsx`. Use standard MUI components with layout on their props, so every screen renders properly under MUI's default theme; a theme only changes the look. See ADR 005. The site doesn't use it (ADR 009), but it offers the same components with the same props as the HTML package: change both together (ADR 020).
- `packages/usa-club-rugby-html/`: the site's eligibility screens, a plain HTML version of the MUI package's, published to npm as `@zmnatz/usa-club-rugby-html` (ADRs 009, 010). Components only: React with semantic HTML and one stylesheet (`src/styles.css`, exported as `@zmnatz/usa-club-rugby-html/styles.css`, `ec-` classes on `--ec-*` variables). Logic with no UI goes in the data package. No MUI or Emotion, no Next.js imports, `@/` aliases or route strings (`src/boundaries.test.ts` fails on them). Relative imports end in `.ts` or `.tsx`. Use CSS where it does the job (`<details>`, anchors) and React state for the rest, including filters; the site ships no script of its own (ADR 010). Every `ec-table` must read at phone width (390px) with no page-wide sideways scroll: a table of records gets `ec-table-stack` and a `data-label` on every cell, so each row stacks into a labeled card under 600px; a sortable or by-column table gets `ec-table-sticky`, which keeps its first column in view as it scrolls.
- `src/utils/published.ts`: the package's published client over `public/data` (`fsReader`), for `getStaticProps` and `getServerSideProps`, at build time and in the functions that render pages on request. A deployed function carries only the Locked Seasons' files (`public/data/seasons/`, which never change) and reads the rest over HTTP from its own deploy's permalink (`httpReader`, `PUBLISHED_DATA_URL` from `next.config.ts`; `lockedSeasonsFirst` in `src/utils/lockedSeasonReader.ts` picks which); the build, `next start` and `next dev` read the disk (ADRs 019, 024).
- `src/components/GoogleAnalytics.tsx`: Google Analytics 4 on every page, from `_app.tsx`, when `NEXT_PUBLIC_GOOGLE_ANALYTICS` is set at build time (set in Netlify, not in code); without it, no script loads. One click listener there also sends `subscribe`, `report_issue` and `open_rugby_xplorer` events, named by link address in `src/utils/analyticsEvents.ts` (ADR 021).
- `src/components/PageMeta.tsx`, `src/utils/pageMeta.ts`: every page's title, description, canonical address and Open Graph and Twitter tags, from the page's own title and description. Use `<PageMeta>` instead of a `<Head>` with a title. Absolute addresses (canonical, `og:url`, `og:image`) come from `NEXT_PUBLIC_SITE_ORIGIN` at build time (set in Netlify, not in code); without it they are left out. The share image is `public/share.png`.
- `pages/robots.txt.tsx`, `pages/sitemap.xml.tsx`, `pages/sitemaps/[part].tsx`, `src/utils/sitemap.ts`: `/robots.txt` and the sitemap, an index of parts of at most 40,000 URLs each, built from the published indexes and rendered on request, cached until the next deploy. Each URL's `lastmod` is when its content last changed: a Locked Season's pages and its competitions' carry the date of the season's last match, and only the current season's carry the day the data was calculated (`sitemapEntries`), so an update doesn't make every page look new. Without `NEXT_PUBLIC_SITE_ORIGIN` there is no sitemap (404) and `robots.txt` names none. `robots.txt` also shuts out the crawlers in `BLOCKED_CRAWLERS`, which request pages without sending visitors; add a crawler there when Netlify's request analytics (user agents by function invocations) shows one that does. `pages/llms.txt.tsx` and `src/utils/llmsTxt.ts` serve `/llms.txt`, a short guide for AI agents that points them at the MCP server instead of crawling, the local package (`@zmnatz/usa-club-rugby-mcp`) first and the hosted `/mcp/` second; its links are absolute when the site's origin is set.
- `src/styles/site.css`, `src/components/`: the site's own chrome, prose and links. `pages/`: the report. `index.tsx` lists the clubs, `club/[club]/index.tsx` is one club's page at `/club/<club-key>` and `club/[club]/detailed/index.tsx` its players round by round at `/club/<club-key>/detailed`, both generated on first request, `player/[player]/index.tsx` one player's at `/player/<cms-id>` and `player/[player]/[season]/index.tsx` their Locked Season at `/player/<cms-id>/<season-slug>`, all generated on first request (ADRs 008, 014, 015, 017), `season/index.tsx` lists the Locked Seasons, `season/[season]/index.tsx` one's clubs at `/season/<season-slug>` and `season/[season]/[club]/index.tsx` a club's final report at `/season/<season-slug>/<club-key>`, both generated on first request (ADR 016), with `proxy.ts` redirecting the old URLs that named a page by query (`legacyRedirect`), `stats/[season]/index.tsx` its stats at `/stats/<season-slug>`, also generated on first request (ADR 016), and `stats/index.tsx` every season's side by side, rendered on request (ADR 018), `competitions/index.tsx` the current season's competitions, `competitions/[season]/index.tsx` a Locked Season's at `/competitions/<season-slug>` `competition/[competition]/index.tsx` one competition's standings, results, fixtures and scoring leaders at `/competition/<cms-id>`, any season, and `competition/[competition]/[match]/index.tsx` one played match at `/competition/<cms-id>/<fixture-id>`, all generated on first request (ADR 022), `csv.tsx` reads a Match Participation Report, `methodology.mdx` explains the rules, and `changes.mdx` holds the last 14 nightly data changes. Routes are ordinary paths with a trailing slash, as they were on the old static host.
- `test/ci/`: the CI helpers for the published data: `data-diff.ts` compares two builds for the PR comment, and `changes-page.ts` adds one night's entry to `pages/changes.mdx`. Their logic is in `test/ci/lib/` with tests.
- `archive/`: the raw match record and each competition's ladder, refreshed and committed nightly. Never hand-edit; regenerate. `public/data/`: calculated from it at build time, gitignored. Every route excludes it from its function except `seasons/` (`outputFileTracingExcludes` and `outputFileTracingIncludes` in `next.config.ts`), since a deployed function reads the rest from the CDN (ADRs 019, 024).

- `packages/usa-club-rugby-mcp/`: a read-only MCP server (stdio, and `handleMcpRequest` for Streamable HTTP, which the site serves at `/mcp/` from `app/mcp/route.ts`, ADR 025) over the data package's published client, published to npm as `@zmnatz/usa-club-rugby-mcp` (command `usa-club-rugby-mcp`). `src/server.ts` has the tools, `src/bundledReader.ts` serves the Locked Seasons' files from the package's `data/` (gitignored; `bun run --cwd packages/usa-club-rugby-mcp bundle` copies it from `public/data`, and the release job does that) and everything else from the site through `src/cachedReader.ts`, which keeps what it downloads in `~/.cache/usa-club-rugby-mcp`, revalidated by ETag once the index's `generatedAt` changes. The SDK and `zod` are its dependencies, not the data package's. Tests use `bun test`. The Siri Shortcuts in `public/shortcuts/` hardcode its tool and argument names and the response fields they read: when you change `src/server.ts`, check them against `shortcuts/README.md`, and rebuild and re-sign if one changed.

## State is in the URL

- Everything a visitor can change that affects what a page shows lives in the URL, so Back and Forward step through it and a link shares it: a filter or sort, a toggle. A season, club or player is a page with its own path (`/season/<season-slug>/<club-key>`, `/player/<cms-id>/<season-slug>`), not a query. For the rest use a query parameter on the page, read it from the router, and change it by link or `router.push(..., { shallow: true, scroll: false })`. Don't hold it in `useState`, `localStorage` or a hidden variable.
- The page's default (no parameter) is what the static HTML shows, so prerender and first hydration match. An unknown value falls back to the default.
- Parameter names and the helpers that build and read them are in `src/utils/paths.ts`. The component packages take the value and a way to change it as props, and keep no state of their own for it (ADR 010). Existing filters, sorts and toggles in `packages/usa-club-rugby-html/` still use React state; move them to the URL when you change them.

## Docs

- Write US English in code, comments, docs and copy ("color", "center", "behavior", "canceled"). Names that come from elsewhere keep their spelling: the CMS's (`MatchCentre` query names, the "Cancelled" status, `match-centre` URLs) and HTML's (`aria-labelledby`).
- `GLOSSARY.md`: domain terms. Use them.
- `docs/adr/`: decisions, including ones carried from the Rocky Gorge tool (000). Read before changing a rule, the nightly job or the package.
- `docs/reproducing.md`: the pipeline from CMS to verdict and how to check each stage.
- `docs/releasing.md`: gitflow, releasing the npm packages together (ADR 026), and how to write the changelog entry for a release, in plain English for non-technical readers.
- `CHANGELOG.md`: what's new in each release, for the people who use the site, not developers. Its newest entry shows in the site's "What's new" window (`next.config.ts` reads it at startup). Add the entry in the release's pull request.
- Keep `pages/methodology.mdx` in step with any change to the rules or data.
- A change to the shape of the published JSON, or to an export of the package, is a breaking change to the npm package, so its next release is a new minor version (a new major from 1.0). The same goes for the exports of the two component packages. The packages share one version, which lives in `VERSION` at the root (only a release changes it; the tag `v<version>` is made from it, see `docs/releasing.md`), not in `package.json`: don't add one, and keep the component packages' peer on the data package at `workspace:*`. Say in the PR when a change is breaking.

## Pull Requests

- **Branches (ADR 026):** start from `develop` and open the pull request into `develop`, not `main`; it is squash-merged. Leave `VERSION` alone: only a release changes it, and a release (tag and npm publish) is only for changes under `packages/`; to deploy anything else, merge `develop` into `main` with a merge commit. `main` is the latest release, and moves only by a release, a hotfix, or the nightly snapshot, each a merge commit. Never squash or rebase into `main`.

- CI screenshots each PR at desktop and mobile sizes and keeps one comment on it up to date, from a build made inside the job and served with `next start`. The job is the shared workflow in `zmnatz/github-workflows`, called from `.github/workflows/ci.yml`; its README documents the inputs. For a PR that changes UI, add a `## Screenshots` section to the description listing the pages to capture, one path per line (e.g. `/csv/`). Any club or player page can be listed (`/club/<club-key>/`, `/player/<cms-id>/`), since they are generated on request.
- Add `wait: <selector>` or `delay: <ms>` after a path for pages that fill in after load.
- Without the section the run captures `/` plus any routes mapped from changed files in `.github/screenshots/rules.yml`.
- The `data-diff` job builds `public/data` from the PR's base and head and keeps one comment on the PR up to date with what changed, from `test/ci/data-diff.ts`. It detects its comment by `<!-- pr-data-diff -->`. The nightly job appends the same report to `pages/changes.mdx`, keeping the last 14 entries.

## Agent skills

### Issue tracker

Issues live in GitHub Issues on this repo, using the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
