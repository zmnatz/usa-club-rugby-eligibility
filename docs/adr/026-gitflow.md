# Gitflow, with the nightly snapshot on main

Releases are batched: work merges into `develop`, and `main` moves only when a release or hotfix merges into it, plus the nightly snapshot. The same pattern as `open-webui-plugin-protocol`, with the shared workflows in `zmnatz/github-workflows` doing the branching, tagging and merge-back.

Decisions, so they are not "fixed" later:

- **Changes squash into `develop`; anything into `main`, and `main` back into `develop`, is a merge commit.** A squash would give `main` commits `develop` never has, and every later release would conflict with them. So `main`'s ruleset allows merge commits only and has no linear-history rule.
- **The version is in `VERSION`, at the root.** This supersedes "the version lives only in release tags" (`docs/releasing.md` and `AGENTS.md` before this). A release branch needs something to change for its pull request to carry, and the tag workflow needs something on `main` to read. `package.json` files still have no `version`: the publish job sets them from the tag.
- **Tagging moved off the GitHub release.** `tag.yml` pushes `v<version>` when a release merges into `main`; `publish.yml` runs on the tag and creates the GitHub release, rather than running when one is published by hand.
- **The nightly snapshot still merges into `main`**, as a merge commit, so production data stays fresh without a release. `merge-back.yml` runs on every push to `main`, so each night's merge reaches `develop` too. The alternative, snapshots into `develop`, would have held production data until the next release.
- **Only a package change is tagged.** Merging `develop` into `main` deploys the site and leaves `VERSION` alone, so nothing is tagged or published. A release branch, which bumps `VERSION`, is for when `packages/` changed.
- **Netlify's production branch stays `main`.** Pull requests into `develop` get deploy previews as before.

## Consequences

- `develop` and `main` both change `archive/` only through the snapshot, so the nightly merge-back has no conflicts unless a change edits `archive/` by hand, which is already forbidden.
- A nightly merge-back pull request into `develop` appears on every snapshot that changes the archive.
- A release must be started by a person, from Actions; the batch's size and timing are theirs to choose. Nothing checks that `packages/` changed before `VERSION` stays put, so a package change merged to `main` without a release would not be published.
