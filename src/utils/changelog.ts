// No imports: next.config.ts reads this at startup, outside the app's `@/` aliases.

export interface Release {
  /** The release's tag, such as `v0.7.0`. The dialog opens once for each. */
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
  return {
    tag: `v${version}`,
    name: `Version ${version}`,
    body: text.slice(first.index + first[0].length, next?.index ?? text.length).trim(),
    url: `${repoUrl}/releases/tag/v${version}`,
    date: first[2] ?? '',
  };
}
