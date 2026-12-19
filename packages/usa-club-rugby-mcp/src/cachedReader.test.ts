import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MissingPublishedFile } from '@zmnatz/usa-club-rugby-data';
import { cachedReader } from './cachedReader.ts';

const BASE = 'https://example.test/data';

/** A site serving `files` with ETags that change with their content; records each request. */
function site(files: Record<string, unknown>) {
  const requests: { file: string; conditional: boolean }[] = [];
  let down = false;
  const fetch = (async (url: string, init?: RequestInit) => {
    if (down) throw new Error('offline');
    const file = url.slice(BASE.length + 1);
    const headers = new Headers(init?.headers);
    requests.push({ file, conditional: headers.has('If-None-Match') });
    if (!Object.hasOwn(files, file)) return new Response('', { status: 404 });
    const body = JSON.stringify(files[file]);
    const etag = `"${Bun.hash(body)}"`;
    if (headers.get('If-None-Match') === etag) return new Response(null, { status: 304 });
    return new Response(body, { headers: { etag } });
  }) as unknown as typeof globalThis.fetch;
  return {
    fetch,
    requests,
    files,
    offline: () => {
      down = true;
    },
  };
}

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'mcp-cache-'));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const night1 = () => ({
  'index.json': { generatedAt: 'night-1', clubs: [] },
  'players.json': { players: { p1: 'Ann' } },
});

describe('cachedReader', () => {
  it('downloads each file once, then serves later sessions without asking for it', async () => {
    const remote = site(night1());
    await cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch })('players.json');
    remote.requests.length = 0;

    // A new session: the index is revalidated (a 304), the players file isn't requested.
    const second = cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch });
    expect(await second('players.json')).toEqual({ players: { p1: 'Ann' } });
    expect(remote.requests).toEqual([{ file: 'index.json', conditional: true }]);
  });

  it('revalidates a file after a new night and keeps it when unchanged (304)', async () => {
    const remote = site(night1());
    await cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch })('players.json');
    remote.files['index.json'] = { generatedAt: 'night-2', clubs: [] };
    remote.requests.length = 0;

    const reader = cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch });
    expect(await reader('players.json')).toEqual({ players: { p1: 'Ann' } });
    expect(remote.requests).toEqual([
      { file: 'index.json', conditional: true },
      { file: 'players.json', conditional: true },
    ]);

    // Now marked current for night 2: the next session doesn't ask for it again.
    remote.requests.length = 0;
    await cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch })('players.json');
    expect(remote.requests.map((request) => request.file)).toEqual(['index.json']);
  });

  it('replaces a file that changed', async () => {
    const remote = site(night1());
    await cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch })('players.json');
    remote.files['index.json'] = { generatedAt: 'night-2', clubs: [] };
    remote.files['players.json'] = { players: { p1: 'Ann', p2: 'Bob' } };
    expect(await cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch })('players.json')).toEqual({
      players: { p1: 'Ann', p2: 'Bob' },
    });
  });

  it('refetches a damaged cache entry', async () => {
    const remote = site(night1());
    await cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch })('players.json');
    const [home] = await readdir(dir);
    await writeFile(path.join(dir, home, 'players.json'), '{"players": ');
    remote.requests.length = 0;
    expect(await cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch })('players.json')).toEqual({
      players: { p1: 'Ann' },
    });
    expect(remote.requests).toContainEqual({ file: 'players.json', conditional: false });
  });

  it('uses the copy on disk when the site is unreachable, and says so', async () => {
    const remote = site(night1());
    await cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch })('players.json');
    remote.files['index.json'] = { generatedAt: 'night-2', clubs: [] };
    remote.offline();
    const stale: string[] = [];
    const reader = cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch, onStale: (file) => stale.push(file) });
    expect(await reader('players.json')).toEqual({ players: { p1: 'Ann' } });
    expect(stale).toEqual(['index.json']);
  });

  it('fails when the site is unreachable and nothing is cached', async () => {
    const remote = site(night1());
    remote.offline();
    await expect(cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch })('players.json')).rejects.toThrow('offline');
  });

  it('reports a file the site lacks as missing', async () => {
    const remote = site(night1());
    const reader = cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch });
    await expect(reader('competitions.json')).rejects.toBeInstanceOf(MissingPublishedFile);
  });

  it('keeps each deployment in its own directory', async () => {
    const remote = site(night1());
    await cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch })('index.json');
    const other = (async () => new Response('{"generatedAt":"x","other":true}', { headers: { etag: '"o"' } })) as unknown as typeof fetch;
    expect(await cachedReader({ dir, baseUrl: 'https://other.test/data', fetch: other })('index.json')).toMatchObject({
      other: true,
    });
    expect(await readdir(dir)).toHaveLength(2);
  });

  it('refuses a file name that leaves the cache directory', async () => {
    const remote = site({ ...night1(), '../escape.json': {} });
    await expect(cachedReader({ dir, baseUrl: BASE, fetch: remote.fetch })('../escape.json')).rejects.toThrow('outside');
  });
});
