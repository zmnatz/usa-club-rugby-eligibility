// No imports: next.config.ts reads this at startup, outside the app's `@/` aliases.

export interface Release {
  /** What the dialog remembers: the release's tag, such as `v0.7.0`, or for a deploy-only entry
   *  under a version that already has one, the tag and the entry's date (`v0.9.0@2026-12-23`).
   *  The dialog opens once for each. */
  tag: string;
  name: string;
  /** Markdown, as written under the release's heading in CHANGELOG.md. */
  body: string;
  /** The release's page on GitHub. */
  url: string;
  /** `YYYY-MM-DD`. */
  date: string;
}

/** The newest entry of CHANGELOG.md: the first `## <version> - <date>` section, up to the next
 *  one. Null if the file has none. */
export function latestRelease(changelog: string, repoUrl: string): Release | null {
  const text = changelog.replace(/\r\n?/g, '\n');
  const heading = /^## v?(\d+\.\d+\.\d+(?:-[\w.]+)?)(?:\s+-\s+(\d{4}-\d{2}-\d{2}))?\s*$/gm;
  const first = heading.exec(text);
  if (!first) return null;
  const next = heading.exec(text);
  const version = first[1]!;
  // A deploy without a release has no tag of its own: its entry goes above the version's, under the
  // same version and a newer date. The release's link and name stay the version's.
  let again = false;
  for (let other = next; other; other = heading.exec(text)) again ||= other[1] === version;
  const date = first[2] ?? '';
  return {
    tag: again && date ? `v${version}@${date}` : `v${version}`,
    name: `Version ${version}`,
    body: text.slice(first.index + first[0].length, next?.index ?? text.length).trim(),
    url: `${repoUrl}/releases/tag/v${version}`,
    date,
  };
}
