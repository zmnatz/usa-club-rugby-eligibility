import { afterAll, beforeAll, describe, expect, it } from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MissingPublishedFile, memoryReader } from '@zmnatz/usa-club-rugby-data';
import { bundledReader } from './bundledReader.ts';

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'bundled-'));
  await mkdir(path.join(dir, 'seasons'));
  await writeFile(path.join(dir, 'seasons', '2024-25.json'), JSON.stringify({ from: 'bundle' }));
  await writeFile(path.join(dir, 'index.json'), JSON.stringify({ from: 'bundle' }));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('bundledReader', () => {
  const remote = (requested: string[]) => {
    const memory = memoryReader({ 'index.json': { from: 'site' }, 'seasons/2026-27.json': { from: 'site' } });
    return (file: string) => {
      requested.push(file);
      return memory(file);
    };
  };

  it('reads a bundled Locked Season from disk without a request', async () => {
    const requested: string[] = [];
    expect(await bundledReader(dir, remote(requested))('seasons/2024-25.json')).toEqual({ from: 'bundle' });
    expect(requested).toEqual([]);
  });

  it('asks the site for a season published after the bundle', async () => {
    const requested: string[] = [];
    expect(await bundledReader(dir, remote(requested))('seasons/2026-27.json')).toEqual({ from: 'site' });
    expect(requested).toEqual(['seasons/2026-27.json']);
  });

  it('reads only Locked Season files from the bundle', async () => {
    expect(await bundledReader(dir, remote([]))('index.json')).toEqual({ from: 'site' });
  });

  it('reports a file neither has as missing', async () => {
    await expect(bundledReader(dir, remote([]))('seasons/1999-00.json')).rejects.toBeInstanceOf(MissingPublishedFile);
  });
});
