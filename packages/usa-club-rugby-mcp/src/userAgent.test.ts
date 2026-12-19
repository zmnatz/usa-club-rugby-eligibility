import { describe, expect, it } from 'bun:test';
import { fetchAs, userAgent } from './userAgent.ts';

describe('userAgent', () => {
  it('names the package and its version, or dev when unversioned', () => {
    expect(userAgent('1.2.0')).toBe('usa-club-rugby-mcp/1.2.0');
    expect(userAgent(undefined)).toBe('usa-club-rugby-mcp/dev');
  });

  it('sends it on every request and keeps the caller’s other headers', async () => {
    const seen: Headers[] = [];
    const fetcher = fetchAs('usa-club-rugby-mcp/1.2.0', (async (_url, init) => {
      seen.push(new Headers(init?.headers));
      return new Response('{}');
    }) as typeof fetch);
    await fetcher('https://example.test/a', { headers: { 'If-None-Match': '"x"', 'User-Agent': 'node' } });
    await fetcher('https://example.test/b');
    expect(seen[0].get('user-agent')).toBe('usa-club-rugby-mcp/1.2.0');
    expect(seen[0].get('if-none-match')).toBe('"x"');
    expect(seen[1].get('user-agent')).toBe('usa-club-rugby-mcp/1.2.0');
  });
});
