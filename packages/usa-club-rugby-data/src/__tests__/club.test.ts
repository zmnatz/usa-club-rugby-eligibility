import { describe, expect, it, vi } from 'vitest';
import { createClubSite, fetchLiveMatch } from '../club.ts';
import type { FeedFixture } from '../feeds.ts';
import type { LadderTeam } from '../ladders.ts';
import type { MatchDetail, MatchSheetPlayer } from '../matchDetail.ts';
import { playerCompetitionFiles, playerShard } from '../playerCompetitions.ts';
import { createPublishedClient, memoryReader, MissingPublishedFile } from '../published.ts';

const NOW = '2026/2027';
const PAST = '2025/2026';
const crest = (name: string) => `https://cdn.example/${name}.png`;

const fixture = (id: string, compId: string, home: string, away: string, over: Partial<FeedFixture> = {}): FeedFixture => ({
  id,
  compId,
  compName: compId,
  season: NOW,
  dateTime: '2026-10-10T17:00:00Z',
  round: 'Round 1',
  status: 'Result',
  sourceType: '2',
  homeTeam: { name: home, score: '10' },
  awayTeam: { name: away, score: '7' },
  ...over,
});
const player = (id: string, name: string, over: Partial<MatchSheetPlayer> = {}): MatchSheetPlayer => ({
  id,
  name,
  position: 'Prop',
  shirtNumber: '1',
  withheld: false,
  ...over,
});
const detail = (id: string, home: MatchSheetPlayer[], away: MatchSheetPlayer[]): MatchDetail => ({
  id,
  dateTime: '2026-10-10T17:00:00Z',
  venue: 'Home Field',
  sheets: {
    home: { starters: home, substitutes: [], coaches: [player('', 'Pat Coach')] },
    away: { starters: [], substitutes: away, coaches: [] },
  },
  events: [
    { kind: 'score', type: 'Try', player: 'Ann Test', side: 'home', minute: '12' },
    { kind: 'substitution', type: 'Substitution - Tactical', off: 'Kit Starter', on: 'Bea Bench', side: 'away' },
  ],
});
const ladder = (crests: Record<string, string>) => ({
  id: 'l',
  hasPools: false,
  ladderPools: [
    { id: 'p', poolName: 'pool-default', teams: Object.entries(crests).map(([name, url]) => ({ name, crest: url }) as LadderTeam) },
  ],
});

const ann = player('ann', 'Ann Test');
const bea = player('bea', 'Bea Bench');
const lee = player('lee', 'Lee Unused');
const hidden = player('hid', 'Name Withheld', { withheld: true });

interface Comp {
  id: string;
  season: string;
  slug: string;
  current: boolean;
  ladder: ReturnType<typeof ladder> | null;
  clubs: Record<string, string>;
  fixtures: FeedFixture[];
  matches: Record<string, MatchDetail>;
}

// NOVA plays in a league and, last season, a cup; Ann also guests in a 7s NOVA isn't in.
function published() {
  const comps: Comp[] = [
    {
      id: 'league',
      season: NOW,
      slug: '2026-27',
      current: true,
      ladder: ladder({ 'NOVA MD1': crest('nova'), 'Norfolk MD1': 'https://cdn.example/NonVideo/x.png' }),
      clubs: { 'NOVA MD1': 'nova', 'Norfolk MD1': 'norfolk' },
      fixtures: [
        fixture('l2', 'league', 'Norfolk MD1', 'NOVA MD1', { dateTime: '2099-01-01T17:00:00Z', homeTeam: { name: 'Norfolk MD1', score: '' }, awayTeam: { name: 'NOVA MD1', score: '' } }),
        fixture('l1', 'league', 'NOVA MD1', 'Norfolk MD1'),
      ],
      matches: { l1: detail('l1', [ann, hidden], [bea, lee]) },
    },
    {
      id: 'cup',
      season: PAST,
      slug: '2025-26',
      current: false,
      ladder: null,
      clubs: { 'NOVA MD3': 'nova', 'Boise MD3': 'boise' },
      fixtures: [
        fixture('c1', 'cup', 'NOVA MD3', 'Boise MD3', { season: PAST, dateTime: '2026-03-01T17:00:00Z' }),
        fixture('c2', 'cup', 'Raleigh MD3', 'Boise MD3', { season: PAST, dateTime: '2026-03-02T17:00:00Z' }),
      ],
      matches: { c1: detail('c1', [ann], []), c2: detail('c2', [player('ray', 'Ray Other')], []) },
    },
    {
      id: 'sevens',
      season: NOW,
      slug: '2026-27',
      current: true,
      ladder: null,
      clubs: { Barbarians: 'barbarians' },
      fixtures: [fixture('s1', 'sevens', 'Barbarians', 'Pirates', { dateTime: '2026-08-01T17:00:00Z' })],
      matches: { s1: detail('s1', [ann], []) },
    },
  ];
  const files: Record<string, unknown> = {
    'index.json': {
      generatedAt: '2026-10-11T06:00:00Z',
      season: NOW,
      clubs: [{ key: 'raleigh', name: 'Raleigh', sides: [], crest: crest('raleigh') }],
    },
    'competitions.json': {
      seasons: [NOW, PAST].map((season) => ({
        season,
        competitions: comps
          .filter((comp) => comp.season === season)
          .map(({ id, clubs }) => ({ id, name: id, clubs: Object.values(clubs) })),
      })),
    },
  };
  for (const { matches, ...comp } of comps) {
    files[`competitions/${comp.id}.json`] = {
      ...comp,
      name: comp.id,
      leaders: { games: comp.id === 'league' ? 1 : 0, gamesWithScoring: 0, unattributed: 0, players: [] },
    };
    files[`competitions/${comp.id}.matches.json`] = { id: comp.id, matches };
  }
  for (const [shard, file] of playerCompetitionFiles(Object.fromEntries(comps.map(({ id, matches }) => [id, matches])))) {
    files[`player-competitions/${shard}.json`] = file;
  }
  return files;
}
const site = (files = published(), club = 'nova') => createClubSite({ club, read: memoryReader(files) });

describe('createClubSite', () => {
  it('has every game and table of the competitions the club plays in, newest season first', async () => {
    const { generatedAt, defaultSeason, seasons } = await site().standings();
    expect({ generatedAt, defaultSeason }).toEqual({ generatedAt: '2026-10-11T06:00:00Z', defaultSeason: NOW });
    expect(seasons.map(({ season, fixtures, ladders }) => [season, fixtures.map(({ id }) => id), Object.keys(ladders)])).toEqual([
      [NOW, ['l1', 'l2'], ['league']],
      [PAST, ['c1', 'c2'], []],
    ]);
  });

  it('opens on the newest season with a result', async () => {
    const files = published();
    const league = files['competitions/league.json'] as { fixtures: FeedFixture[] };
    league.fixtures = league.fixtures.filter(({ id }) => id === 'l2');
    expect((await site(files).standings()).defaultSeason).toBe(PAST);
  });

  it("finds a crest from the team, any season of its club, or the published club, never the CMS's placeholder", async () => {
    const [now, past] = (await site().standings()).seasons;
    expect(now.fixtures[0].homeTeam.crest).toBe(crest('nova'));
    expect(now.fixtures[0].awayTeam.crest).toBe('');
    expect(past.fixtures.map(({ homeTeam }) => homeTeam.crest)).toEqual([crest('nova'), crest('raleigh')]);
  });

  it("has a season's leaders by competition, only where there are any", async () => {
    expect(Object.keys(await site().leaders(NOW))).toEqual(['league']);
    expect(await site().leaders(PAST)).toEqual({});
  });

  it("has the club's own games, and the players on its own team sheets", async () => {
    expect((await site().fixtures()).map(({ id }) => id)).toEqual(['c1', 'l1', 'l2']);
    expect(await site().playerIds()).toEqual(['ann']);
  });

  it("has a player's games and scores in every competition, the club's or not", async () => {
    const history = await site().player('ann');
    expect(history?.games.map(({ fixtureId }) => fixtureId)).toEqual(['l1', 's1', 'c1']);
    expect(history?.competitionIds).toEqual({ l1: 'league', s1: 'sevens', c1: 'cup' });
    expect(history?.scoringEvents.map(({ comment, minute }) => [comment, minute])).toEqual(Array(3).fill(['Try - Ann Test', '12']));
    expect((await site().player('bea'))?.games[0].played).toBe(true);
    expect((await site().player('lee'))?.games[0].played).toBe(false);
  });

  it("has no history for an id no team sheet names, or a player whose profile isn't public", async () => {
    for (const id of ['nobody', 'hid', 'toString', '../index', '']) expect(await site().player(id)).toBeNull();
  });

  it('says when the club is unknown or the data is too old, rather than showing nothing', async () => {
    await expect(site(published(), 'nowhere').standings()).rejects.toThrow('No club "nowhere"');
    const old = published();
    const list = old['competitions.json'] as { seasons: { competitions: { clubs?: string[] }[] }[] };
    for (const { competitions } of list.seasons) for (const competition of competitions) delete competition.clubs;
    await expect(site(old).standings()).rejects.toThrow('0.9.1');
    delete old[`player-competitions/${playerShard('ann')}.json`];
    await expect(site(old).player('ann')).rejects.toThrow(MissingPublishedFile);
  });

  it('shares reads until they are old, and tries a failed one again', async () => {
    vi.useFakeTimers();
    try {
      const files = published();
      let down = true;
      const read = vi.fn(async (file: string) => {
        if (down) throw new Error('offline');
        return memoryReader(files)(file);
      });
      const club = createClubSite({ club: 'nova', read, maxAgeMs: 1000 });
      await expect(club.standings()).rejects.toThrow('offline');
      down = false;
      await club.standings();
      const reads = read.mock.calls.length;
      await Promise.all([club.standings(), club.fixtures(), club.leaders(NOW)]);
      expect(read).toHaveBeenCalledTimes(reads);
      vi.advanceTimersByTime(1001);
      await club.standings();
      expect(read.mock.calls.length).toBeGreaterThan(reads);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads from the address given, and gives up on a file that takes too long', async () => {
    const slow = vi.fn(
      (_url: unknown, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))),
    ) as unknown as typeof fetch;
    const club = createClubSite({ club: 'nova', baseUrl: 'https://data.example/', fetch: slow, timeoutMs: 5 });
    await expect(club.standings()).rejects.toThrow(/timeout|timed out/i);
    expect(vi.mocked(slow).mock.calls[0][0]).toBe('https://data.example/competitions.json');
  });
});

describe('playerHistory', () => {
  it('reads only the competitions the player is in', async () => {
    const files = published();
    const read = vi.fn(memoryReader(files));
    await createPublishedClient({ read }).playerHistory('bea');
    expect(read.mock.calls.map(([file]) => file).sort()).toEqual([
      'competitions.json',
      'competitions/league.json',
      'competitions/league.matches.json',
      `player-competitions/${playerShard('bea')}.json`,
    ]);
  });

  it('spreads players evenly over the files', () => {
    const counts = new Map<string, number>();
    for (let id = 0; id < 6400; id++) counts.set(playerShard(`p${id}`), (counts.get(playerShard(`p${id}`)) ?? 0) + 1);
    expect(counts.size).toBe(64);
    expect(Math.max(...counts.values())).toBeLessThan(160);
  });
});

describe('fetchLiveMatch', () => {
  const team = (name: string) => ({ id: '1', name, teamId: '2', score: '5', crest: crest(name) });
  const item = { id: 'l1', compId: 'league', compName: 'League', dateTime: '2026-10-10T17:00:00Z', round: null, venue: '', isLive: true, status: null, homeTeam: team('NOVA MD1'), awayTeam: team('Norfolk MD1') };
  const answer = (body: unknown) => {
    const fetcher = vi.fn(async (_url: unknown, _init?: RequestInit) => Response.json(body));
    return { fetcher, transport: { fetch: fetcher as unknown as typeof fetch } };
  };
  const wanted = { id: 'l1', compId: 'league', season: NOW };

  it('has the score now, whether it is live, and its team sheets once there are any', async () => {
    const lineUp = { players: [{ id: 'ann__1', name: 'Ann Test', position: 'Prop', shirtNumber: '1', isHome: true }], substitutes: null, coaches: null };
    const { fetcher, transport } = answer({ data: { getFixtureItem: item, allMatchCommentary: null, allMatchStatsSummary: { lineUp } } });
    const match = await fetchLiveMatch(wanted, transport);
    expect(match?.fixture).toMatchObject({ id: 'l1', season: NOW, isLive: true, round: '', status: '', sourceType: '2', homeTeam: { score: '5' } });
    expect(match?.detail?.sheets.home.starters[0].id).toBe('ann');
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body)).variables.comp).toEqual({ id: 'league', season: NOW, fixture: 'l1', sourceType: '2' });

    const early = answer({ data: { getFixtureItem: item, allMatchCommentary: [], allMatchStatsSummary: null } });
    expect((await fetchLiveMatch(wanted, early.transport))?.detail).toBeNull();
  });

  it('is null for a match the CMS has none of, and rejects when it answers with an error', async () => {
    const none = { getFixtureItem: null, allMatchCommentary: null, allMatchStatsSummary: null };
    expect(await fetchLiveMatch(wanted, answer({ data: none }).transport)).toBeNull();
    await expect(fetchLiveMatch(wanted, answer({ data: null, errors: [{ message: 'busy' }] }).transport)).rejects.toThrow('busy');
  });
});
