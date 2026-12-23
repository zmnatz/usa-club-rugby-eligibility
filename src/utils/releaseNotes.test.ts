import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { latestRelease } from './changelog';
import { shouldAutoOpen } from './releaseNotes';

const CHANGELOG = `# Changelog

Intro.

## 0.7.0 - 2026-12-19

### New

- [Setup](/assistants/)

## 0.6.2 - 2026-12-15

- Older.
`;

describe('latestRelease', () => {
  test('reads the first section of the changelog', () => {
    expect(latestRelease(CHANGELOG, 'https://example.test/r')).toEqual({
      tag: 'v0.7.0',
      name: 'Version 0.7.0',
      body: '### New\n\n- [Setup](/assistants/)',
      url: 'https://example.test/r/releases/tag/v0.7.0',
      date: '2026-12-19',
    });
  });
  test('a deploy without a release is its own entry under the same version', () => {
    const entry = latestRelease(`## 0.7.0 - 2026-12-21\n\n### Newer\n\n## 0.7.0 - 2026-12-19\n\n### New`, 'https://example.test/r');
    expect(entry).toMatchObject({ tag: 'v0.7.0@2026-12-21', name: 'Version 0.7.0', url: 'https://example.test/r/releases/tag/v0.7.0', body: '### Newer' });
  });
  test('the repo’s own changelog has an entry', () => {
    const own = latestRelease(readFileSync(new URL('../../CHANGELOG.md', import.meta.url), 'utf8'), 'x');
    expect(own?.body).toContain('###');
  });
  test('is null with no entry', () => {
    expect(latestRelease('# Changelog\n\nNothing yet.', 'x')).toBeNull();
  });
});

describe('shouldAutoOpen', () => {
  test('opens for a release not yet closed', () => {
    expect(shouldAutoOpen('v1', null, false)).toBe(true);
    expect(shouldAutoOpen('v2', 'v1', false)).toBe(true);
  });
  test('stays closed for a seen release or when turned off', () => {
    expect(shouldAutoOpen('v1', 'v1', false)).toBe(false);
    expect(shouldAutoOpen('v2', 'v1', true)).toBe(false);
  });
});
