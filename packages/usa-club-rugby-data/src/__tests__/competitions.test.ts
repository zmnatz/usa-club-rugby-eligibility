import { describe, expect, it } from 'vitest';
import {
  awaitsRecordedResult,
  buildCompetitions,
  clubCrest,
  clubCompetitionEntries,
  competitionTab,
  filterCompetitions,
  fixtureNote,
  fixtureScore,
  fixtureWinner,
  groupFixturesByDay,
  ladderColumns,
  ladderCrests,
  ladderPools,
  poolTitle,
  splitFixtures,
  teamInitials,
} from '../competitions.ts';
import type { FeedFixture } from '../feeds.ts';
import type { CompLadder, LadderTeam } from '../ladders.ts';

const NOW = new Date('2026-11-07T12:00:00Z');

const fixture = (id: string, overrides: Partial<FeedFixture> = {}): FeedFixture => ({
  id,
  compId: 'c1',
  compName: '2027 Capital Men D3',
  season: '2026/2027',
  dateTime: '2026-10-01T15:00:00Z',
  round: 'Round 1',
  status: 'Result',
  sourceType: '2',
  homeTeam: { name: 'NOVA MD3', score: '10' },
  awayTeam: { name: 'Potomac MD3', score: '12' },
  ...overrides,
});

const team = (name: string, position: number, overrides: Partial<LadderTeam> = {}): LadderTeam => ({
  id: name,
  name,
  crest: '',
  position,
  matchesPlayed: 1,
  matchesWon: 0,
  matchesLost: 0,
  matchesDrawn: 0,
  pointsFor: 0,
  pointsAgainst: 0,
  pointsDifference: 0,
  pointsRatio: 0,
  pointsADJ: 0,
  pointsForADJ: 0,
  bonusPoints3T: 0,
  bonusPoints4T: 0,
  bonusPoints7P: 0,
  totalBonusPoints: 0,
  totalMatchPoints: 0,
  totalTries: 0,
  byes: 0,
  ...overrides,
});

const ladder = (teams: LadderTeam[], poolName = 'pool-default'): CompLadder => ({
  id: 'ladder-c1',
  hasPools: false,
  ladderPools: [{ id: 'c1-pool', poolName, teams }],
});

describe('buildCompetitions', () => {
  const upcoming = fixture('m2', {
    dateTime: '2026-11-21T15:00:00Z',
    status: 'Fixture',
    homeTeam: { name: 'Potomac MD3', score: '' },
    awayTeam: { name: 'Baltimore MD3', score: '' },
  });
  const sevens = fixture('s1', { compId: 'c2', compName: '2026 Beach 7s' });
  const built = buildCompetitions(
    {
      season: '2026/2027',
      slug: '2026-27',
      current: true,
      fixtures: [fixture('m1'), upcoming, sevens],
      ladders: { c1: ladder([team('Potomac MD3', 1), team('NOVA MD3', 2)]), c2: null },
      clubs: [
        { key: 'nova', name: 'NOVA', sides: [{ teamName: 'NOVA MD3', label: 'D3' }] },
        { key: 'potomac', name: 'Potomac', sides: [{ teamName: 'Potomac MD3', label: 'D3' }] },
      ],
    },
    NOW,
  );

  it('lists each competition by name, ignoring the year, with what it holds', () => {
    expect(built.season).toMatchObject({ season: '2026/2027', slug: '2026-27', current: true });
    expect(built.season.competitions).toEqual([
      { id: 'c2', name: '2026 Beach 7s', teams: 2, results: 1, fixtures: 1, hasLadder: false, clubs: ['nova', 'potomac'] },
      { id: 'c1', name: '2027 Capital Men D3', teams: 3, results: 1, fixtures: 2, hasLadder: true, clubs: ['nova', 'potomac'] },
    ]);
  });

  it("gives each competition a file with its ladder, its fixtures and its teams' clubs", () => {
    const file = built.files.find((item) => item.id === 'c1');
    expect(file).toMatchObject({ name: '2027 Capital Men D3', season: '2026/2027', slug: '2026-27', current: true });
    expect(file?.ladder?.ladderPools[0].teams).toHaveLength(2);
    expect(file?.fixtures.map((item) => item.id)).toEqual(['m1', 'm2']);
    expect(file?.clubs).toEqual({ 'NOVA MD3': 'nova', 'Potomac MD3': 'potomac' });
  });
});

describe('splitFixtures', () => {
  it('puts results newest first and the rest soonest first, holding back a score dated later', () => {
    const early = fixture('a', { dateTime: '2026-09-01T15:00:00Z' });
    const late = fixture('b', { dateTime: '2026-10-01T15:00:00Z' });
    const keyedEarly = fixture('c', { dateTime: '2026-12-01T15:00:00Z' });
    const next = fixture('d', {
      dateTime: '2026-11-14T15:00:00Z',
      status: 'Fixture',
      homeTeam: { name: 'A', score: '' },
      awayTeam: { name: 'B', score: '' },
    });
    const { results, upcoming } = splitFixtures([keyedEarly, early, next, late], NOW);
    expect(results.map((item) => item.id)).toEqual(['b', 'a']);
    expect(upcoming.map((item) => item.id)).toEqual(['d', 'c']);
  });
});

describe('a fixture as shown', () => {
  it('reads its score home first and names the winner', () => {
    expect(fixtureScore(fixture('m1'))).toBe('10–12');
    expect(fixtureWinner(fixture('m1'))).toBe('away');
    expect(fixtureWinner(fixture('m1', { awayTeam: { name: 'X', score: '10' } }))).toBeNull();
    expect(fixtureWinner(fixture('m1', { awayTeam: { name: 'X', score: '' } }))).toBeNull();
  });

  it('notes a forfeit or a fixture called off, and nothing else', () => {
    expect(fixtureNote(fixture('m1', { status: 'Forfeit' }))).toBe('Forfeit');
    expect(fixtureNote(fixture('m1', { status: 'Postponed' }))).toBe('Postponed');
    expect(fixtureNote(fixture('m1', { status: 'Cancelled' }))).toBe('Canceled');
    expect(fixtureNote(fixture('m1'))).toBeNull();
    expect(fixtureNote(fixture('m1', { status: 'Fixture' }))).toBeNull();
  });
});

describe('a fixture awaiting its recorded result', () => {
  const unscored = (overrides: Partial<FeedFixture> = {}) =>
    fixture('m1', {
      status: 'Fixture',
      homeTeam: { name: 'NOVA MD3', score: '' },
      awayTeam: { name: 'Potomac MD3', score: '' },
      ...overrides,
    });

  it('is a fixture past kickoff with no score and nothing to explain it', () => {
    expect(awaitsRecordedResult(unscored(), NOW)).toBe(true);
    expect(awaitsRecordedResult(unscored({ status: 'Result' }), NOW)).toBe(true);
    expect(awaitsRecordedResult(unscored({ awayTeam: { name: 'X', score: '3' } }), NOW)).toBe(true);
  });

  it('is not one still to be played, or with a score', () => {
    expect(awaitsRecordedResult(unscored({ dateTime: '2026-11-08T15:00:00Z' }), NOW)).toBe(false);
    expect(awaitsRecordedResult(fixture('m1'), NOW)).toBe(false);
  });

  it('is not one its status already explains', () => {
    for (const status of ['Forfeit', 'Cancelled', 'Postponed', 'Disputed', 'Abandoned']) {
      expect(awaitsRecordedResult(unscored({ status }), NOW)).toBe(false);
    }
  });

  it('is not one with a date that does not read', () => {
    expect(awaitsRecordedResult(unscored({ dateTime: '' }), NOW)).toBe(false);
  });
});

describe('a ladder as shown', () => {
  it('shows byes and adjustments only in a pool where a team has any', () => {
    const plain = ladderColumns(ladder([team('A', 1)]).ladderPools[0]).map((column) => column.label);
    expect(plain).toEqual(['P', 'W', 'D', 'L', 'PF', 'PA', 'PD', 'BP', 'Pts']);
    const withAdjustment = ladderColumns(ladder([team('A', 1, { pointsADJ: -5, byes: 1 })]).ladderPools[0]);
    expect(withAdjustment.map((column) => column.label)).toEqual(['P', 'W', 'D', 'L', 'Bye', 'PF', 'PA', 'PD', 'BP', 'Adj', 'Pts']);
  });

  it('orders a pool by position and leaves out empty pools', () => {
    const pools = ladderPools({
      ...ladder([team('B', 2), team('A', 1)]),
      ladderPools: [...ladder([team('B', 2), team('A', 1)]).ladderPools, { id: 'x', poolName: 'Pool B', teams: [] }],
    });
    expect(pools).toHaveLength(1);
    expect(pools[0].teams.map((row) => row.name)).toEqual(['A', 'B']);
  });

  it('titles a pool only when the competition is split', () => {
    const pool = ladder([team('A', 1)]).ladderPools[0];
    expect(poolTitle(pool, 1)).toBeNull();
    expect(poolTitle({ ...pool, poolName: 'Pool A' }, 2)).toBe('Pool A');
  });
});

describe('competitionTab', () => {
  it('opens on the standings, or the results when there is no ladder, for an unknown value', () => {
    expect(competitionTab(undefined, ladder([team('A', 1)]))).toBe('standings');
    expect(competitionTab('nonsense', null)).toBe('results');
    expect(competitionTab('fixtures', null)).toBe('fixtures');
  });
});

describe('filterCompetitions', () => {
  it("matches the name without its year, ignoring case", () => {
    const list = [{ name: '2027 Capital Men D3' }, { name: 'NERFU Women D2' }];
    expect(filterCompetitions(list, 'capital')).toEqual([list[0]]);
    expect(filterCompetitions(list, '2027')).toEqual([]);
    expect(filterCompetitions(list, ' ')).toEqual(list);
  });
});

describe('clubCompetitionEntries', () => {
  it("includes a side's competition only when it has played games", () => {
    const club = { key: 'nova', name: 'NOVA', sides: [{ teamName: 'NOVA MD1', label: 'D1' }] };
    const noLeaders = { games: 0, gamesWithScoring: 0, unattributed: 0, players: [] };
    const competitions: import('../competitions.ts').PublishedCompetitionFile[] = [
      {
        id: 'played',
        name: '2026 Capital Men D1',
        season: '2025/2026',
        slug: '2025-26',
        current: true,
        ladder: ladder([team('NOVA MD1', 1), team('Other', 2)]),
        fixtures: [
          fixture('r1', { compId: 'played', compName: '2026 Capital Men D1', season: '2025/2026', homeTeam: { name: 'NOVA MD1', score: '10' }, awayTeam: { name: 'Other', score: '5' }, dateTime: '2026-04-01T15:00:00Z' }),
        ],
        clubs: { 'NOVA MD1': 'nova', Other: 'other' },
        leaders: noLeaders,
      },
      {
        id: 'unplayed',
        name: '2026 Capital Men D3',
        season: '2025/2026',
        slug: '2025-26',
        current: true,
        ladder: ladder([team('NOVA MD1', 1), team('Another', 2)]),
        fixtures: [
          fixture('f1', { compId: 'unplayed', compName: '2026 Capital Men D3', season: '2025/2026', homeTeam: { name: 'NOVA MD1', score: '' }, awayTeam: { name: 'Another', score: '' }, dateTime: '2026-12-01T15:00:00Z' }),
        ],
        clubs: { 'NOVA MD1': 'nova', Another: 'another' },
        leaders: noLeaders,
      },
    ];
    const entries = clubCompetitionEntries(club, competitions);
    expect(entries.map((entry) => entry.competitionId)).toEqual(['played']);
    expect(entries[0].standing?.rank).toBe(1);
    expect(entries[0].recentResults).toHaveLength(1);
  });
});

describe('a scoreboard', () => {
  it('groups fixtures by their UTC day in the order given, with their rounds', () => {
    const days = groupFixturesByDay([
      fixture('a', { dateTime: '2025-10-25T23:30:00Z', round: 'Round 7' }),
      fixture('b', { dateTime: '2025-10-25T15:00:00Z', round: 'Round 7' }),
      fixture('c', { dateTime: '2025-10-18T15:00:00Z', round: 'Round 6' }),
    ]);
    expect(days.map((day) => [day.day, day.fixtures.map((item) => item.id), day.rounds])).toEqual([
      ['2025-10-25', ['a', 'b'], ['Round 7']],
      ['2025-10-18', ['c'], ['Round 6']],
    ]);
    expect(days[0]).toMatchObject({ label: 'Saturday, October 25, 2025', short: 'Sat, Oct 25' });
  });

  it("takes each team's crest from the ladder, leaving out the placeholder", () => {
    const crests = ladderCrests(
      ladder([
        team('NOVA MD1', 1, { crest: 'https://cdn/ru/team/91262.png' }),
        team('Potomac MD1', 2, { crest: 'https://cdn/NonVideo/placeholder.png' }),
      ]),
    );
    expect(crests).toEqual({ 'NOVA MD1': 'https://cdn/ru/team/91262.png' });
    expect(ladderCrests(null)).toEqual({});
  });

  it("takes a club's crest from its first side with one in a ladder", () => {
    const competitions = [
      { ladder: ladder([team('Rocky Gorge MD3', 1, { crest: 'https://cdn/ru/team/3.png' })]) },
      {
        ladder: ladder([
          team('Rocky Gorge MD1', 1, { crest: 'https://cdn/NonVideo/placeholder.png' }),
          team('Rocky Gorge MD2', 2, { crest: 'https://cdn/ru/team/2.png' }),
        ]),
      },
      { ladder: null },
    ];
    const sides = (...names: string[]) => ({ sides: names.map((teamName) => ({ teamName })) });
    expect(clubCrest(sides('Rocky Gorge MD1', 'Rocky Gorge MD2', 'Rocky Gorge MD3'), competitions)).toBe(
      'https://cdn/ru/team/2.png',
    );
    expect(clubCrest(sides('NOVA MD1'), competitions)).toBeUndefined();
  });

  it('stands initials in for a crest', () => {
    expect(teamInitials('Rocky Gorge MD1')).toBe('RGM');
    expect(teamInitials('NOVA')).toBe('N');
    expect(teamInitials('')).toBe('?');
  });
});
