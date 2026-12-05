import { describe, expect, it } from 'vitest';
import type { FeedFixture } from '../feeds.ts';
import {
  type CompLadder,
  fetchLadders,
  type LadderRequest,
  ladderRequests,
  normalizeLadder,
  parseSeasonLadders,
  serializeSeasonLadders,
} from '../ladders.ts';

const ladder = (id: string): CompLadder => ({
  id: `ladder-${id}`,
  hasPools: false,
  ladderPools: [{ id: `${id}-pool-default`, poolName: 'pool-default', teams: [] }],
});

const request = (compId: string): LadderRequest => ({ compId, season: '2026/2027', sourceType: '2' });

describe('normalizeLadder', () => {
  it('reads a competition with no table, which the CMS answers with every field null, as no ladder', () => {
    expect(normalizeLadder({ id: null, hasPools: null, ladderPools: null })).toBeNull();
    expect(normalizeLadder(null)).toBeNull();
  });

  it('gives a missing number zero and a missing name an empty string', () => {
    const found = normalizeLadder({
      id: 'ladder-c1',
      hasPools: null,
      ladderPools: [{ id: 'p', poolName: 'pool-default', teams: [{ name: 'NOVA MD1', position: 1, byes: null }] }],
    });
    const [team] = found?.ladderPools[0].teams ?? [];
    expect(found?.hasPools).toBe(false);
    expect(team).toMatchObject({ id: '', name: 'NOVA MD1', crest: '', position: 1, byes: 0, totalMatchPoints: 0 });
  });
});

describe('fetchLadders', () => {
  it('asks for the ladders in batches and keys them by competition', async () => {
    const asked: string[][] = [];
    const found = await fetchLadders([request('a'), request('b'), request('c')], {
      batchSize: 2,
      fetchBatch: async (batch) => {
        asked.push(batch.map((item) => item.compId));
        return batch.map((item) => (item.compId === 'b' ? null : ladder(item.compId)));
      },
    });
    expect(asked).toEqual([
      ['a', 'b'],
      ['c'],
    ]);
    expect([...found]).toEqual([
      ['a', ladder('a')],
      ['b', null],
      ['c', ladder('c')],
    ]);
  });

  it('asks again one at a time when the CMS rejects a batch', async () => {
    const found = await fetchLadders([request('a'), request('b')], {
      fetchBatch: () => Promise.reject(new Error('too complex')),
      fetchOne: async (item) => ladder(item.compId),
    });
    expect(found.get('b')).toEqual(ladder('b'));
  });

  it('fails when a ladder still fails, rather than archive a season without it', async () => {
    await expect(
      fetchLadders([request('a')], {
        fetchBatch: () => Promise.reject(new Error('down')),
        fetchOne: () => Promise.reject(new Error('down')),
      }),
    ).rejects.toThrow('down');
  });
});

describe('ladderRequests', () => {
  it('asks once for each competition in the fixtures, in id order', () => {
    const fixture = (id: string, compId: string) =>
      ({ id, compId, season: '2026/2027', sourceType: '2' }) as FeedFixture;
    expect(ladderRequests([fixture('1', 'b'), fixture('2', 'a'), fixture('3', 'b')])).toEqual([
      request('a'),
      request('b'),
    ]);
  });
});

describe('the archived ladders', () => {
  it('reads back what it wrote, one competition per line in id order', () => {
    const text = serializeSeasonLadders('2026/2027', { b: ladder('b'), a: null });
    expect(text.split('\n')[1]).toBe('"a":null,');
    expect(parseSeasonLadders(text)).toEqual({ a: null, b: ladder('b') });
  });
});
