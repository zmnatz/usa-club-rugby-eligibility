import { describe, expect, it } from 'vitest';
import type { FeedFixture } from '../feeds.ts';
import {
  type CompetitionLeaders,
  competitionLeaders,
  DEFAULT_LEADER_FILTERS,
  LEADERS_PAGE_SIZE,
  leadersCoverage,
  leaderTeams,
  readLeaderFilters,
  type ScoringLeader,
  showLeaders,
} from '../leaders.ts';
import type { MatchDetail, MatchEvent, MatchSheetPlayer, MatchSide } from '../matchDetail.ts';

const fixture = (id: string, overrides: Partial<FeedFixture> = {}): FeedFixture => ({
  id,
  compId: 'c1',
  compName: '2027 Capital Men D3',
  season: '2026/2027',
  dateTime: '2026-10-01T15:00:00Z',
  round: 'Round 1',
  status: 'Result',
  sourceType: '2',
  homeTeam: { name: 'NOVA MD3', score: '17' },
  awayTeam: { name: 'Potomac MD3', score: '12' },
  ...overrides,
});

const player = (id: string, name: string, overrides: Partial<MatchSheetPlayer> = {}): MatchSheetPlayer => ({
  id,
  name,
  position: '',
  shirtNumber: '',
  withheld: false,
  ...overrides,
});

const event = (type: string, player?: string, side: MatchSide | null = null): MatchEvent => ({
  kind: 'score',
  type,
  ...(player ? { player } : {}),
  side,
});

const detail = (
  id: string,
  events: MatchEvent[],
  home: MatchSheetPlayer[],
  away: MatchSheetPlayer[],
): MatchDetail => ({
  id,
  dateTime: '2026-10-01T15:00:00Z',
  venue: '',
  sheets: {
    home: { starters: home, substitutes: [], coaches: [] },
    away: { starters: away, substitutes: [], coaches: [] },
  },
  events,
});

describe('competitionLeaders', () => {
  it('totals each kind of score and ranks by points, then tries', () => {
    const match = detail(
      'm1',
      [
        event('Try', 'Alex Ace', 'home'),
        event('Conversion', 'Alex Ace', 'home'),
        event('Penalty Goal', 'Sam Boot', 'away'),
        event('Penalty Goal', 'Sam Boot', 'away'),
        event('Field Goal', 'Sam Boot', 'away'),
      ],
      [player('a1', 'Alex Ace')],
      [player('s1', 'Sam Boot')],
    );
    const leaders = competitionLeaders([fixture('m1')], { m1: match });

    expect(leaders.games).toBe(1);
    expect(leaders.gamesWithScoring).toBe(1);
    expect(leaders.unattributed).toBe(0);
    expect(leaders.players.map((line) => line.name)).toEqual(['Sam Boot', 'Alex Ace']);
    expect(leaders.players[0]).toMatchObject({
      playerId: 's1',
      team: 'Potomac MD3',
      tries: 0,
      conversions: 0,
      penaltyGoals: 2,
      dropGoals: 1,
      points: 9,
      games: 1,
    });
    expect(leaders.players[1]).toMatchObject({
      playerId: 'a1',
      team: 'NOVA MD3',
      tries: 1,
      conversions: 1,
      points: 7,
      games: 1,
    });
  });

  it('counts a player once a match, whether they started or were only named as a substitute', () => {
    const scoring = detail('m1', [event('Try', 'Alex Ace', 'home')], [player('a1', 'Alex Ace')], []);
    const substituted = detail('m2', [], [player('a1', 'Alex Ace')], []);
    const bench = detail('m3', [], [{ ...player('a1', 'Alex Ace'), shirtNumber: '20' }], []);
    const leaders = competitionLeaders([fixture('m1'), fixture('m2'), fixture('m3')], {
      m1: scoring,
      m2: substituted,
      m3: bench,
    });
    expect(leaders.games).toBe(3);
    expect(leaders.gamesWithScoring).toBe(1);
    expect(leaders.players).toEqual([expect.objectContaining({ name: 'Alex Ace', games: 3, tries: 1 })]);
  });

  it('reports scoring events it cannot place, and leaves them out of the totals', () => {
    const match = detail(
      'm1',
      [event('Try', 'Name Withheld'), event('Try', 'Nobody Listed'), event('Try', 'Same Name')],
      [player('a1', 'Alex Ace'), player('a2', 'Same Name')],
      [player('s1', 'Sam Boot'), player('s2', 'Same Name')],
    );
    const leaders = competitionLeaders([fixture('m1')], { m1: match });

    expect(leaders.players).toEqual([]);
    expect(leaders.gamesWithScoring).toBe(1);
    expect(leaders.unattributed).toBe(3);
  });

  it('places a score from the side the record gives it, even with a repeated name', () => {
    const match = detail(
      'm1',
      [event('Try', 'Same Name', 'away')],
      [player('a2', 'Same Name')],
      [player('s2', 'Same Name')],
    );
    const leaders = competitionLeaders([fixture('m1')], { m1: match });
    expect(leaders.players).toEqual([expect.objectContaining({ playerId: 's2', team: 'Potomac MD3', tries: 1, points: 5 })]);
    expect(leaders.unattributed).toBe(0);
  });

  it('ignores a match record for a fixture that was not played, and counts a played fixture with none', () => {
    const match = detail('m2', [event('Try', 'Alex Ace', 'home')], [player('a1', 'Alex Ace')], []);
    const leaders = competitionLeaders([fixture('m1')], { m2: match });
    expect(leaders.games).toBe(1);
    expect(leaders.gamesWithScoring).toBe(0);
    expect(leaders.players).toEqual([]);
  });

  it('uses the team-sheet spelling of a name, and falls back to it without a player id', () => {
    const match = detail(
      'm1',
      [event('Try', 'ALEX ACE', 'home'), event('Try', 'Alex Ace', 'home'), event('Try', 'Ted Trial', 'away')],
      [player('a1', 'Alex Ace')],
      [{ ...player('', 'Ted  Trial'), shirtNumber: '22' }],
    );
    const leaders = competitionLeaders([fixture('m1')], { m1: match });
    expect(leaders.players.map((line) => [line.name, line.tries, line.playerId])).toEqual([
      ['Alex Ace', 2, 'a1'],
      ['Ted Trial', 1, ''],
    ]);
  });
});

const line = (name: string, team: string, tallies: Partial<ScoringLeader> = {}): ScoringLeader => ({
  playerId: name.toLowerCase().replace(/ /g, '-'),
  name,
  team,
  tries: 0,
  conversions: 0,
  penaltyGoals: 0,
  dropGoals: 0,
  points: 0,
  games: 1,
  ...tallies,
});

const leadersOf = (players: ScoringLeader[]): CompetitionLeaders => ({
  games: 4,
  gamesWithScoring: 3,
  unattributed: 1,
  players,
});

describe('showLeaders', () => {
  const leaders = leadersOf([
    line('Kicker', 'NOVA MD3', { conversions: 6, penaltyGoals: 2, points: 18 }),
    line('Winger', 'Potomac MD3', { tries: 3, points: 15 }),
    line('Center', 'NOVA MD3', { tries: 3, points: 15 }),
    line('Prop', 'Potomac MD3', { tries: 1, points: 5 }),
  ]);
  const names = (rows: { player: ScoringLeader }[]) => rows.map((row) => row.player.name);

  it('ranks by points, sharing a rank on a tie', () => {
    const { rows, total } = showLeaders(leaders, DEFAULT_LEADER_FILTERS);
    expect(total).toBe(4);
    expect(rows.map((row) => [row.player.name, row.rank])).toEqual([
      ['Kicker', 1],
      ['Center', 2],
      ['Winger', 2],
      ['Prop', 4],
    ]);
  });

  it('ranks by another tally, then points', () => {
    const { rows } = showLeaders(leaders, { ...DEFAULT_LEADER_FILTERS, sort: 'tries' });
    expect(names(rows)).toEqual(['Center', 'Winger', 'Prop', 'Kicker']);
    expect(rows.map((row) => row.rank)).toEqual([1, 1, 3, 4]);
  });

  it("narrows to one team's players", () => {
    const { rows, total } = showLeaders(leaders, { ...DEFAULT_LEADER_FILTERS, team: 'Potomac MD3' });
    expect(names(rows)).toEqual(['Winger', 'Prop']);
    expect(total).toBe(2);
  });

  it(`lists the top ${LEADERS_PAGE_SIZE} until asked for all`, () => {
    const many = leadersOf(
      Array.from({ length: LEADERS_PAGE_SIZE + 5 }, (_, i) => line(`Player ${i}`, 'NOVA MD3', { points: 100 - i })),
    );
    expect(showLeaders(many, DEFAULT_LEADER_FILTERS)).toMatchObject({ total: LEADERS_PAGE_SIZE + 5 });
    expect(showLeaders(many, DEFAULT_LEADER_FILTERS).rows).toHaveLength(LEADERS_PAGE_SIZE);
    expect(showLeaders(many, { ...DEFAULT_LEADER_FILTERS, all: true }).rows).toHaveLength(LEADERS_PAGE_SIZE + 5);
  });

  it("lists the teams with a scorer, and reads filters from a URL's values", () => {
    expect(leaderTeams(leaders)).toEqual(['NOVA MD3', 'Potomac MD3']);
    expect(readLeaderFilters('tries', 'NOVA MD3', '1', leaders)).toEqual({ sort: 'tries', team: 'NOVA MD3', all: true });
    expect(readLeaderFilters('bogus', 'Nobody', undefined, leaders)).toEqual(DEFAULT_LEADER_FILTERS);
    expect(readLeaderFilters(['tries'], 7, 'yes', leaders)).toEqual(DEFAULT_LEADER_FILTERS);
  });

  it('says what the leaders cover', () => {
    expect(leadersCoverage(leaders)).toBe(
      "From 3 of 4 played games with scoring recorded; 1 score couldn't be credited to a player.",
    );
  });
});
