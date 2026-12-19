#!/usr/bin/env bash
# Prepares a release or hotfix branch for the shared gitflow-release workflow
# (zmnatz/github-workflows). Run with HOW (patch, minor, major or a version such
# as 0.8.0) and KIND (release or hotfix) set. Writes the new version to VERSION,
# the repo's record of it on main, and prints it as the last line.
set -euo pipefail

how="${HOW:?HOW is not set}"
current="$(tr -d '[:space:]' < VERSION)"

if [[ "$how" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]]; then
  next="$how"
else
  IFS=. read -r major minor patch <<< "$current"
  case "$how" in
    major) next="$((major + 1)).0.0" ;;
    minor) next="$major.$((minor + 1)).0" ;;
    patch) next="$major.$minor.$((patch + 1))" ;;
    *) echo "HOW must be patch, minor, major or a version such as 0.8.0, not '$how'." >&2; exit 1 ;;
  esac
fi

echo "$next" > VERSION
echo "$next"
