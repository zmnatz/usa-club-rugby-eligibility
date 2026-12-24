# Releasing the npm packages

`@zmnatz/usa-club-rugby-data`, `@zmnatz/usa-club-rugby-components`, `@zmnatz/usa-club-rugby-html` and `@zmnatz/usa-club-rugby-mcp` are released together, at one version, in batches, by gitflow ([ADR 026](adr/026-gitflow.md)).

## Branches

- `develop` is the next release, and the default branch. Start every change from it and open its pull request into it, squash-merged.
- `main` is the latest release, and what Netlify serves in production. It moves only when a release or hotfix merges into it, and when the nightly snapshot merges its archive.

| Branch | Starts from | Merges into | How |
| --- | --- | --- | --- |
| a change: `feat/…`, `fix/…`, `docs/…` | `develop` | `develop` | squash |
| `develop` itself, to deploy the site | | `main`, then `main` into `develop` | merge commit |
| `release/<version>`, when the packages changed | `develop` | `main`, then `main` into `develop` | merge commit |
| `hotfix/<version>` | `main` | `main`, then `main` into `develop` | merge commit |
| `snapshot/<run-id>` (the nightly job) | `main` | `main`, then `main` into `develop` | merge commit |

**Never squash or rebase into `main`, or from `main` back into `develop`.** A squash gives `main` commits `develop` never has, and the next release conflicts with them. The rulesets allow only merge commits into `main`.

## The version

The repo records the version in `VERSION` at the root, which only a release changes. The tag `v<version>` is made from it when the release merges into `main`. No `package.json` in the repo has a `version`. Each component package's peer dependency on the data package is `workspace:*`. Just before publishing, the job sets each package's `version` from the tag, and each component package's `@zmnatz/usa-club-rugby-data` peer (the MCP package's dependency) to that same version. It fails before publishing if the tag isn't a version such as `v1.2.3` (a pre-release such as `v1.2.3-beta.1` is allowed).

The latest version is the newest tag: `git tag --list 'v*' --sort=-v:refname | head -1`. Older tags named for one package (`usa-club-rugby-data-v0.4.1`, `usa-club-rugby-components-v0.4.1`) are from when the packages were versioned separately.

## Deploying without a release

Most batches change the site, not the packages. To deploy one, open a pull request from `develop` into `main` and merge it **with a merge commit**. `VERSION` is untouched and already tagged, so `tag.yml` tags nothing and `publish.yml` doesn't run. Netlify deploys `main`, and `merge-back.yml` carries the merge into `develop`.

Cut a release (below) only when something under `packages/` changed since the last tag: `git diff --stat "$(git tag --list 'v*' --sort=-v:refname | head -1)" develop -- packages/`.

## Cutting a release

1. Pick the next version: a new minor version (a new major from 1.0) if any package has a breaking change since the last release, otherwise a patch. It must be above every package's version on npm.
2. Run **Actions > release > Run workflow** with that version (or `patch`, `minor`, `major`). It cuts `release/<version>` from `develop`, writes `VERSION` with `.github/scripts/prepare-release.sh`, and opens a pull request into `main`. CI's release check fails if `v<version>` is already tagged.
3. Before you merge, add the release's entry to `CHANGELOG.md` on the `release/<version>` branch (see "Writing the changelog" below). Then merge the pull request into `main` **with a merge commit**.
4. After the merge, these steps are automatic:
   - `tag.yml` tags the merge `v<version>`, and does nothing else. A push to `main` whose `VERSION` is already tagged, such as the nightly snapshot's, tags nothing.
   - `publish.yml` runs on the tag: tests, stages each package, and creates the GitHub release with generated notes.
   - `merge-back.yml` merges `main` into `develop` with a merge commit. On a conflict it leaves the pull request open with the steps to resolve it, and fails; rerun it from **Actions > merge-back** afterwards.
   - Netlify deploys `main`.
5. The job stages each package. Approve them with 2FA on npmjs.com (Staged Packages), or with `npm stage approve <stage-id>`, and they go public. Approve the data package first, as the others need it.

### A hotfix

1. Run **Actions > release > Run workflow** with **kind** `hotfix` and version `patch`. It cuts `hotfix/<version>` from `main` and opens a draft pull request.
2. Push the fix to that branch and mark the pull request ready.
3. Merge it into `main` with a merge commit. The automatic steps are those of a release.

## Writing the changelog

`CHANGELOG.md` tells the people who use the site what is new. Think of a club secretary or a coach, not a programmer. The site shows the newest entry in a "What's new" window, the first time someone visits after a release.

How to write an entry:

1. Add it at the top, just under the introduction. The heading is the version, a dash and the date, like `## 0.8.0 - 2027-01-15`. Leave off the `v`.
2. Give each change its own small heading that starts with `###`, then a sentence or two about it. A short list with `-` is fine if it helps.
3. Say what a person can now do, or what looks different. Don't copy the titles of the pull requests.
4. Use everyday words. If a word would puzzle a coach, leave it out or explain it. Skip anything only a developer cares about.
5. Add a link wherever someone could go and see the change. For a page on this site, write `[the assistants page](/assistants/)`, with the slash at the end. For another website, write the whole address.
6. A change deployed without a release (see "Deploying without a release") that a visitor would notice gets an entry too: add it at the top under the current version and the day it deploys, such as `## 0.9.0 - 2026-12-23`, above the release's own entry. The window opens once for it, and its link is still that version's release notes.
7. If a release has nothing a visitor would notice, don't write an entry. Then the window stays closed.
8. Developer details, such as a change to the published data or a package, go in the GitHub release's notes. Link to them from the entry as "full release notes".

The window can show headings, paragraphs, lists, **bold**, `code` and links, and nothing fancier. Nightly data updates don't go here. They are on the Data changes page.

## The nightly snapshot

The snapshot merges into `main`, not `develop`, so fresh data still deploys every night without a release. Each merge is a merge commit, and `merge-back.yml` carries it into `develop`, which keeps `archive/` the same on both branches. The job merges with `RELEASE_TOKEN` (below) so that `merge-back.yml` runs. A pull request into `develop` must not edit `archive/`.

## Setting up the repository

Done once, by an administrator ([issue #200](https://github.com/zmnatz/usa-club-rugby-eligibility/issues/200)): the `RELEASE_TOKEN` Actions secret, and `scripts/setup-gitflow.sh` from [zmnatz/github-workflows](https://github.com/zmnatz/github-workflows#setting-up-a-repository), which sets the `main` and `develop` rulesets and makes `develop` the default branch. `RELEASE_TOKEN` is a fine-grained token for this repository with **Contents** and **Pull requests: read and write**. GitHub starts no workflows for what a workflow's own token does, so the release pull request would get no checks and the tag would publish nothing. When it expires, renew it and update the secret.

## One-time npm setup for a package

npm has to trust this repository before the workflow can publish a package. All four packages are set up. A new package needs this before the release that includes it (the job stages packages in order, so a missing setup fails after the earlier ones are staged):

1. Sign in to npmjs.com with an account that can publish under the `@zmnatz` scope.
2. If the package doesn't exist yet, npm can't trust a publisher for it, so publish a throwaway version by hand. Run `bun run lib`, then, in the package's directory under `packages/`:
   ```sh
   npm pkg set version=0.0.0-test.0
   npm pkg set 'peerDependencies.@zmnatz/usa-club-rugby-data=^<released data version>'   # for the MCP package, set dependencies.* instead
   npm publish --tag test
   git checkout package.json
   ```
   Setting the peer matters: `npm publish` ships `workspace:*` as it is. Don't commit either change or push a tag for it, and don't unpublish it afterwards: unpublishing a package's only version deletes the package and its trusted publisher. Deprecate it instead: `npm deprecate <package>@0.0.0-test.0 "Test publish"`.
3. Open the package's Settings, then Trusted Publisher, and choose GitHub Actions (not GitLab).
4. Enter this repository and the workflow file `publish.yml`, leave the environment blank, and leave `npm publish` unchecked, so the job can only stage a version for approval.
5. Add the package to the loop in `publish.yml`, after the data package.
