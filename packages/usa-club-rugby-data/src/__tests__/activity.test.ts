import { afterEach, describe, expect, it, vi } from 'vitest';
import { clubsInCompetitions, isFullReadDue, playingCompetitions } from '../activity.ts';
import type { FeedFixture } from '../feeds.ts';
import { discoverFixtures } from '../live.ts';
import type { MatchCentreData } from '../playerHistory.ts';

const now = new Date('2026-12-24T12:00:00Z');
const fixture = (id: string, compId: string, dateTime: string, home: string, away: string): FeedFixture => ({
  id,
  compId,
  compName: compId,
  season: '2026/2027',
  dateTime,
  round: '',
  status: '',
  sourceType: '2',
  homeTeam: { name: home, score: '' },
  awayTeam: { name: away, score: '' },
});
const record = (home: number, away: number) =>
  ({
    fixture: { homeTeam: { crest: `/ru/team/${home}.png` }, awayTeam: { crest: `/ru/team/${away}.png` } },
  }) as unknown as MatchCentreData;

describe('playingCompetitions', () => {
  it('has those with a match within a month either side', () => {
    const playing = playingCompetitions(
      [
        fixture('1', 'just-played', '2026-11-28T18:00:00Z', 'A', 'B'),
        fixture('2', 'coming', '2027-01-20T18:00:00Z', 'C', 'D'),
        fixture('3', 'over', '2026-11-07T18:00:00Z', 'E', 'F'),
        fixture('4', 'spring', '2027-03-06T18:00:00Z', 'E', 'F'),
      ],
      now,
    );
    expect([...playing].sort()).toEqual(['coming', 'just-played']);
  });
});

describe('clubsInCompetitions', () => {
  it('finds clubs by crest, and by team name for a match with no record', () => {
    const fixtures = [
      fixture('1', 'over', '2026-11-07T18:00:00Z', 'A', 'B'),
      fixture('2', 'on', '2026-12-20T18:00:00Z', 'C', 'D'),
      fixture('3', 'on', '2027-01-05T18:00:00Z', 'A', 'C'),
    ];
    const matches = new Map([
      ['1', record(1, 2)],
      ['2', record(3, 4)],
    ]);
    expect([...clubsInCompetitions(new Set(['on']), fixtures, matches, new Map())].sort()).toEqual([1, 3, 4]);
  });
});

describe('isFullReadDue', () => {
  it('is due once from each Sunday, and when there was none', () => {
    const at = (day: string) => new Date(`${day}T13:00:00Z`);
    // 2026-12-20 and 2026-12-27 are Sundays.
    expect(isFullReadDue(undefined, now)).toBe(true);
    expect(isFullReadDue('2026-12-20T13:00:00Z', at('2026-12-26'))).toBe(false);
    expect(isFullReadDue('2026-12-20T13:00:00Z', at('2026-12-27'))).toBe(true);
    // Sunday's run failed, so Monday's makes it up.
    expect(isFullReadDue('2026-12-20T13:00:00Z', at('2026-12-28'))).toBe(true);
    expect(isFullReadDue('2026-12-28T13:00:00Z', at('2026-12-29'))).toBe(false);
  });
});

describe('discoverFixtures with an earlier run', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads only the clubs in a playing competition, and carries over the rest', async () => {
    const quiet = fixture('1', 'over', '2026-11-07T18:00:00Z', 'A', 'B');
    const soon = fixture('2', 'on', '2027-01-05T18:00:00Z', 'C', 'D');
    const later = fixture('3', 'on', '2027-01-12T18:00:00Z', 'C', 'D');
    const clubsRead = new Set<number>();
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      const { variables } = JSON.parse(init.body) as { variables: Record<string, string | number> };
      const data: Record<string, FeedFixture[]> = {};
      for (let i = 0; `e${i}` in variables; i++) {
        if (variables[`t${i}`] === 'club') clubsRead.add(Number(variables[`e${i}`]));
        data[`f${i}`] = variables[`t${i}`] === 'council' && variables[`k${i}`] === 'fixtures' ? [soon, later] : [];
      }
      return new Response(JSON.stringify({ data }));
    });
    const played = { ...soon, id: '4', dateTime: '2026-10-01T18:00:00Z' };

    const found = await discoverFixtures({
      sources: { council: { id: 1, type: 'council', slug: 'council' }, unions: [] },
      fromSeason: '2026/2027',
      now,
      knownClubIds: [10, 11, 12, 13],
      previous: {
        fixtures: [quiet, soon, played],
        matches: new Map([
          ['1', record(10, 11)],
          ['4', record(12, 13)],
        ]),
      },
    });

    expect([...clubsRead].sort()).toEqual([12, 13]);
    expect(found.fixtures.map(({ id }) => id).sort()).toEqual(['1', '2', '3']);
    expect(found.matches.get('1')).toEqual(record(10, 11));
  });

  it("reads the clubs a current competition's ladder lists, before they play, and no old ones", async () => {
    const starting = fixture('1', 'new', '2027-01-05T18:00:00Z', 'Alpha MD2', 'Newcomers MD2');
    const clubsRead = new Set<number>();
    const team = (name: string, id: number) => ({ name, crest: `/ru/team/${id}.png` });
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      const { query, variables } = JSON.parse(init.body) as { query: string; variables: Record<string, string | number> };
      if (query.includes('compLadder')) {
        const teams = [team('Alpha MD2', 10), team('Newcomers MD2', 20)];
        return new Response(JSON.stringify({ data: { l0: { id: 'ladder', ladderPools: [{ teams }] } } }));
      }
      const data: Record<string, FeedFixture[]> = {};
      for (let i = 0; `e${i}` in variables; i++) {
        if (variables[`t${i}`] === 'club') clubsRead.add(Number(variables[`e${i}`]));
        data[`f${i}`] = variables[`t${i}`] === 'council' && variables[`k${i}`] === 'fixtures' ? [starting] : [];
      }
      return new Response(JSON.stringify({ data }));
    });

    await discoverFixtures({
      sources: { council: { id: 1, type: 'council', slug: 'council' }, unions: [] },
      fromSeason: '2026/2027',
      now,
      knownClubIds: [10, 99],
    });

    expect([...clubsRead].sort()).toEqual([10, 20]);
  });
});
