# Splitting each Locked Season's published file per club

This project doesn't split a Locked Season's published file (`seasons/<slug>.json`, about 830 KB gzipped) into one small file per club. A consumer that needs one club reads the whole season.

## Why this is out of scope

- The site's functions no longer download the season files at all: ADR 024 (#192) carries them in the functions instead. The split's original motivation — the functions re-downloading 8 MB per page generation — is gone, and parsing is cheap anyway (about 17 ms for the 2025-26 file).
- What still downloads a whole season over HTTP is the npm package's HTTP consumers and `usa-club-rugby-mcp --no-bundled`. The MCP server's disk cache with ETag revalidation (#187, PR #191) already means those consumers download the season once and revalidate for a few hundred bytes afterwards, so the split's remaining benefit is one cold download, not a recurring cost.
- The cost is out of proportion: a breaking change to the published JSON shapes (a new minor version per AGENTS.md), about 1,700 more files per deploy, and changes to the site's reads (`lockedSeason()`, `src/utils/published.ts`), the sitemap, `data-diff` and what the MCP package bundles.

If the package's HTTP consumers ever show that the cold season download matters, this is the design to pick up again: a small shared file (`fixtures`, `clubs`, `unplacedTeams`) plus `seasons/<slug>/<club-key>.json`, keeping the combined file for one release.

## Prior requests

- #193: "Split each Locked Season's file per club, for consumers that download it over HTTP"
