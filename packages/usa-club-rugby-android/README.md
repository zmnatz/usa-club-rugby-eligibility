# Club Rugby for Android

**Alpha.** Not on Google Play yet. To install it, open the [latest Android alpha release](https://github.com/zmnatz/usa-club-rugby-eligibility/releases?q=android&expanded=true) on your phone, download `club-rugby-debug.apk` (the latest build from `develop`, no login needed) and open it, allowing "Install unknown apps" when asked. The **Android** workflow (`.github/workflows/android.yml`) builds this APK from every pull request that changes the app, as an artifact on its run, and from every push to `develop`, where it also publishes it as a new `android-<run>` pre-release (the repo's releases are immutable, so a tag can't be reused) and removes the older ones, so that link shows only the newest.

A native Android app over the published eligibility data, with a native iOS counterpart in `packages/usa-club-rugby-ios/`: clubs, a club's verdicts side by side, players, competitions and matches. It reads the files the nightly job publishes (ADR 027), keeps them on the device and answers from disk, so it works offline. It runs no eligibility rules of its own: each club's verdicts are published as `verdicts/<key>.json`.

## Layout

- `core/`: plain Kotlin, no Android. The published files' models (kotlinx.serialization), the store that downloads and keeps them (`PublishedStore`), and the questions the app answers (`ClubRugby`), one per MCP tool. Also name search (`SearchText`) and short written answers (`Summaries`). The same design as the iOS app's `ClubRugbyKit` in `packages/usa-club-rugby-ios/`.
- `app/`: the Android app. Jetpack Compose and Material 3 screens, Navigation Compose with `clubrugby://` deep links, a daily WorkManager sync, and launcher shortcuts with an App Action (`res/xml/shortcuts.xml`).
- `core/src/test/`: tests against a trimmed copy of real data (`resources/data`), and a test that decodes every file of a real build when the repo's `public/data` exists (`bun run data`).

## Build

With only a JDK (17 or later), the core builds and tests (the app needs the Android SDK, so it's left out):

```sh
CLUB_RUGBY_CORE_ONLY=1 ./gradlew :core:test
```

With Android Studio or the Android SDK (`ANDROID_HOME`, or `sdk.dir` in `local.properties`):

1. Set your own `applicationId` in `app/build.gradle.kts`, and the same value as `targetPackage` in `app/src/main/res/xml/shortcuts.xml`.
2. `./gradlew :app:installDebug`, or open this directory in Android Studio and run `app`.

The app reads the site's published data. To build one that reads another deploy's, such as a deploy preview, pass `-Pclubrugby.dataUrl=https://<deploy>/data`.

## Assistant and shortcuts

| Surface | What it opens |
|---|---|
| "Hey Google, search for *name* in Club Rugby" (App Action `actions.intent.GET_THING`) | `clubrugby://search?q=name`: matching players and clubs |
| Launcher shortcuts: Players, Clubs, Standings | `clubrugby://search`, `clubrugby://clubs`, `clubrugby://competitions` |
| Deep links | `clubrugby://club/<key>`, `clubrugby://player/<cms-id>`, `clubrugby://competition/<cms-id>` |

App Actions only work once the app is on Google Play (or uploaded for testing with the App Actions test tool).

## Data

`sync()` asks for `index.json` and stops if the device already has that night's data. Otherwise it downloads `players.json`, `competitions.json`, `seasons.json`, `fixtures.json` and every `verdicts/<key>.json` (about 6 MB) into a staging directory and swaps it in, so a failed or partial download leaves the previous night's data. It runs at launch, on pull to refresh and once a day in the background (WorkManager, on any network). A competition's files are read the first time they're opened and kept until the next night's data replaces them.
