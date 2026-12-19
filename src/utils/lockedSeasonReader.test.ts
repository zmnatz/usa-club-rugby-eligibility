import { describe, expect, it } from 'bun:test';
import { MissingPublishedFile, memoryReader } from '@zmnatz/usa-club-rugby-data';
import { lockedSeasonsFirst } from './lockedSeasonReader';

describe('lockedSeasonsFirst', () => {
  const setup = () => {
    const requested: string[] = [];
    const remote = memoryReader({ 'index.json': 'site', 'seasons/2026-27.json': 'site', 'seasons/2024-25.json': 'site' });
    const reader = lockedSeasonsFirst(
      memoryReader({ 'seasons/2024-25.json': 'carried', 'seasons/2024-25.players.json': 'carried', 'index.json': 'carried' }),
      (file) => {
        requested.push(file);
        return remote(file);
      },
    );
    return { reader, requested };
  };

  it('reads a carried Locked Season file without a request', async () => {
    const { reader, requested } = setup();
    expect(await reader('seasons/2024-25.json')).toBe('carried');
    expect(await reader('seasons/2024-25.players.json')).toBe('carried');
    expect(requested).toEqual([]);
  });

  it('asks the site for a season the function does not carry', async () => {
    const { reader, requested } = setup();
    expect(await reader('seasons/2026-27.json')).toBe('site');
    expect(requested).toEqual(['seasons/2026-27.json']);
  });

  it('reads everything else from the site, even a file the local copy has', async () => {
    const { reader } = setup();
    expect(await reader('index.json')).toBe('site');
  });

  it('reports a file neither has as missing', async () => {
    const { reader } = setup();
    await expect(reader('seasons/1999-00.json')).rejects.toBeInstanceOf(MissingPublishedFile);
  });
});
