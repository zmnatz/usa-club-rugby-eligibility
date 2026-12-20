# Published verdicts, for native apps

A native app (`packages/usa-club-rugby-ios/`, and its Android counterpart `packages/usa-club-rugby-android/`) answers eligibility questions in its own screens and through App Intents (Siri, Shortcuts, Spotlight). It can't run the rules: they are TypeScript in the data package, and the site, the client and the MCP server all work a verdict out from `clubs/<key>.json` and `fixtures.json` when it is asked for.

Decisions, so they are not "fixed" later:

- **The nightly job publishes each club's verdicts as data: `verdicts/<key>.json`.** It holds each side's summary and each player's status, reasons, doubts, pending matches and cautions, without the rows behind them (`PublishedVerdictsFile`, `publishedVerdicts` in `src/verdicts.ts`). 324 files, about 4.7 MB raw. The rules stay in one place: a rule change reaches the app with the next night's data, with no app release.
- **The verdicts are as of `generatedAt`.** Remaining matches are counted from the run's own time, the same time the index records, so `verify` re-renders them exactly and the file changes only when the data or the code does. The site still works verdicts out from the same files when a page is generated, so the two agree except where a fixture has passed between the run and the page.
- **The existing files don't change.** Adding a file is still a change to the published interface, so the next release is a minor version.
- **A function doesn't carry `verdicts/`.** The site doesn't read it; it is for readers on the CDN (ADRs 019, 024).
- **The app is a viewer of the published data, kept on the device.** It downloads the index, the player index, the competition and season lists and every club's verdicts (about 6 MB) once a night, swaps them in whole, and answers from disk. A competition's files are read the first time they are asked for. Its decoding ignores fields it doesn't know, so adding a field doesn't break an installed app.
- **Both apps share one design**: a core with no UI (Swift `ClubRugbyKit`, Kotlin `core`) holding the models, the store and one query per MCP tool, tested against the same trimmed fixtures and against a real build. The Android app reaches the Assistant through launcher shortcuts and an App Action that opens search, not per-tool intents.
- **The app's intents are the MCP server's tools**: list clubs, a club's eligibility, search players, a player's eligibility, list seasons, a competition, a match. Locked Season history for a player (`get_player` with `seasons: true`) is left out for now: it needs the season files, 34 MB.
