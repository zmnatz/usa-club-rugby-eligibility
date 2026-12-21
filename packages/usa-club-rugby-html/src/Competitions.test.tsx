import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  type CompetitionLeaders as Leaders,
  type CompetitionSummary,
  type CompLadder,
  DEFAULT_LEADER_FILTERS,
  type FeedFixture,
  type LadderTeam,
  type LeaderFilters,
  type ScoringLeader,
} from '@zmnatz/usa-club-rugby-data';
import type { ReactNode } from 'react';
import { CompetitionDirectory, CompetitionFixtures, CompetitionLeaders, CompetitionStandings } from './Competitions.tsx';
import { EligibilityLinksProvider, type EligibilityRoutes } from './links.tsx';

const routes: EligibilityRoutes = {
  club: (key) => `/club/${key}`,
  player: (id) => `/player/${id}`,
  methodology: () => '/about',
  competition: (id) => `/competition/${id}`,
};

const withLinks = (children: ReactNode, given: EligibilityRoutes = routes) =>
  render(
    <EligibilityLinksProvider Link="a" routes={given}>
      {children}
    </EligibilityLinksProvider>,
  );

const competitions: CompetitionSummary[] = [
  { id: 'c1', name: '2027 Capital Men D1', teams: 6, results: 12, fixtures: 30, hasLadder: true },
  { id: 'c2', name: 'NERFU Women D2', teams: 4, results: 3, fixtures: 3, hasLadder: false },
];

describe('CompetitionDirectory', () => {
  it('lists each competition without its year, linking to its page', () => {
    withLinks(<CompetitionDirectory competitions={competitions} />);
    expect(screen.getByRole('link', { name: 'Capital Men D1' }).getAttribute('href')).toBe('/competition/c1');
    expect(screen.getByText('12 of 30')).toBeTruthy();
  });

  it('filters by name, keeping the filter its host gives it', () => {
    const changes: string[] = [];
    withLinks(<CompetitionDirectory competitions={competitions} filter="nerfu" onFilterChange={(next) => changes.push(next)} />);
    expect(screen.queryByRole('link', { name: 'Capital Men D1' })).toBeNull();
    expect(screen.getByRole('link', { name: 'NERFU Women D2' })).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'capital' } });
    expect(changes).toEqual(['capital']);
  });

  it('leaves out its box for a host whose search is elsewhere', () => {
    withLinks(<CompetitionDirectory competitions={competitions} searchBox={false} />);
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });

  it("doesn't link a competition when the host has no page for one", () => {
    const { competition: _, ...withoutCompetitions } = routes;
    withLinks(<CompetitionDirectory competitions={competitions} />, withoutCompetitions);
    expect(screen.queryByRole('link', { name: 'Capital Men D1' })).toBeNull();
    expect(screen.getByText('Capital Men D1')).toBeTruthy();
  });
});

const team = (name: string, position: number, points: number): LadderTeam => ({
  id: name,
  name,
  crest: '',
  position,
  matchesPlayed: 2,
  matchesWon: points > 4 ? 2 : 0,
  matchesLost: points > 4 ? 0 : 2,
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
  totalMatchPoints: points,
  totalTries: 0,
  byes: 0,
});

const ladder: CompLadder = {
  id: 'ladder-c1',
  hasPools: false,
  ladderPools: [{ id: 'p', poolName: 'pool-default', teams: [team('Potomac MD1', 2, 2), team('NOVA MD1', 1, 10)] }],
};

describe('CompetitionStandings', () => {
  it('shows the table in position order, linking each team with a club to its page', () => {
    withLinks(<CompetitionStandings ladder={ladder} clubs={{ 'NOVA MD1': 'nova' }} />);
    const rows = within(screen.getByRole('table', { name: 'Standings' })).getAllByRole('row');
    expect(rows[1].textContent).toContain('NOVA MD1');
    expect(rows[2].textContent).toContain('Potomac MD1');
    expect(screen.getByRole('link', { name: 'NOVA MD1' }).getAttribute('href')).toBe('/club/nova');
    expect(screen.queryByRole('link', { name: 'Potomac MD1' })).toBeNull();
  });

  it("links a team to a past season's club page when given where", () => {
    withLinks(<CompetitionStandings ladder={ladder} clubs={{ 'NOVA MD1': 'nova' }} clubHref={(key) => `/season/2024-25/${key}`} />);
    expect(screen.getByRole('link', { name: 'NOVA MD1' }).getAttribute('href')).toBe('/season/2024-25/nova');
  });

  it('says so when Rugby Xplorer publishes no table', () => {
    withLinks(<CompetitionStandings ladder={null} clubs={{}} />);
    expect(screen.getByText(/publishes no table/)).toBeTruthy();
  });
});

const fixture = (id: string, overrides: Partial<FeedFixture> = {}): FeedFixture => ({
  id,
  compId: 'c1',
  compName: 'Capital Men D1',
  season: '2026/2027',
  dateTime: '2026-10-01T15:00:00Z',
  round: 'Round 1',
  status: 'Result',
  sourceType: '2',
  homeTeam: { name: 'NOVA MD1', score: '24' },
  awayTeam: { name: 'Potomac MD1', score: '17' },
  ...overrides,
});

describe('CompetitionFixtures', () => {
  const results = [
    fixture('m1'),
    fixture('m2', { dateTime: '2026-09-24T15:00:00Z', status: 'Forfeit', awayTeam: { name: 'Potomac MD1', score: '0' } }),
  ];

  it("shows each result as a card, a row per side with its score, linking to the match", () => {
    withLinks(<CompetitionFixtures kind="results" fixtures={results} clubs={{ 'NOVA MD1': 'nova' }} />);
    const [first] = screen.getAllByRole('listitem');
    expect(first.textContent).toContain('NOVA MD1');
    expect(first.textContent).toContain('24');
    expect(first.textContent).toContain('17');
    expect(within(first).getByRole('link', { name: /In Rugby Xplorer/ }).getAttribute('href')).toContain('/match-centre/m1');
    expect(within(first).getByRole('link', { name: 'NOVA MD1' }).getAttribute('href')).toBe('/club/nova');
    expect(screen.getByText('Forfeit')).toBeTruthy();
  });

  it('groups the games by day, with a jump link to each', () => {
    withLinks(<CompetitionFixtures kind="results" fixtures={results} clubs={{}} />);
    expect(screen.getByRole('heading', { name: /Thursday, October 1, 2026/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Thursday, September 24, 2026/ })).toBeTruthy();
    const jumps = within(screen.getByRole('navigation', { name: 'Jump to a day' })).getAllByRole('link');
    expect(jumps.map((link) => link.getAttribute('href'))).toEqual(['#ec-results-2026-10-01', '#ec-results-2026-09-24']);
  });

  it("shows a team's crest from those given, and its initials without one", () => {
    const { container } = withLinks(
      <CompetitionFixtures kind="results" fixtures={[fixture('m1')]} clubs={{}} crests={{ 'NOVA MD1': 'https://cdn/91262.png' }} />,
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://cdn/91262.png');
    expect(screen.getByText('PM')).toBeTruthy();
  });

  it('lists fixtures to play with no score and no match link', () => {
    withLinks(
      <CompetitionFixtures
        kind="fixtures"
        fixtures={[fixture('m3', { status: 'Fixture', homeTeam: { name: 'A', score: '' }, awayTeam: { name: 'B', score: '' } })]}
        clubs={{}}
      />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByRole('link', { name: /In Rugby Xplorer/ })).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('says so when there is nothing to list', () => {
    withLinks(<CompetitionFixtures kind="results" fixtures={[]} clubs={{}} />);
    expect(screen.getByText('No results yet.')).toBeTruthy();
  });
});

describe('CompetitionFixtures with match pages', () => {
  it("links each result to its match page when the host has one", () => {
    withLinks(<CompetitionFixtures kind="results" fixtures={[fixture('m1')]} clubs={{}} matchHref={(id) => `/competition/c1/${id}`} />);
    expect(screen.getByRole('link', { name: 'Match center' }).getAttribute('href')).toBe('/competition/c1/m1');
    expect(screen.queryByRole('link', { name: /In Rugby Xplorer/ })).toBeNull();
  });

  it('links a fixture still to play to its match page too', () => {
    withLinks(<CompetitionFixtures kind="fixtures" fixtures={[fixture('m2')]} clubs={{}} matchHref={(id) => `/competition/c1/${id}`} />);
    expect(screen.getByRole('link', { name: 'Match center' }).getAttribute('href')).toBe('/competition/c1/m2');
  });

  it('gives a fixture still to play no link without a match page', () => {
    withLinks(<CompetitionFixtures kind="fixtures" fixtures={[fixture('m2')]} clubs={{}} />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});

const scorer = (name: string, team: string, points: number, tries = 0): ScoringLeader => ({
  playerId: name === 'No Id' ? '' : name.toLowerCase().replace(/ /g, '-'),
  name,
  team,
  tries,
  conversions: 0,
  penaltyGoals: 0,
  dropGoals: 0,
  points,
  games: 2,
});

const leaders: Leaders = {
  games: 3,
  gamesWithScoring: 2,
  unattributed: 1,
  players: [
    scorer('Kicker', 'NOVA MD1', 20, 0),
    scorer('Winger', 'Potomac MD1', 15, 3),
    scorer('Center', 'NOVA MD1', 15, 3),
    scorer('No Id', 'Potomac MD1', 5, 1),
  ],
};

describe('CompetitionLeaders', () => {
  const clubs = { 'NOVA MD1': 'nova' };
  const playerHref = (id: string) => (id === 'kicker' ? `/player/${id}` : null);
  // Each row's rank, player and (shown on a phone) team.
  const names = () =>
    screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getByRole('rowheader').textContent);

  it('ranks scorers by points, sharing a rank on a tie, and links players and teams that have pages', () => {
    withLinks(<CompetitionLeaders leaders={leaders} clubs={clubs} playerHref={playerHref} />);
    expect(names()).toEqual(['1KickerNOVA MD1', '2CenterNOVA MD1', '2WingerPotomac MD1', '4No IdPotomac MD1']);
    expect(screen.getByRole('link', { name: 'Kicker' }).getAttribute('href')).toBe('/player/kicker');
    expect(screen.queryByRole('link', { name: 'Winger' })).toBeNull();
    expect(// The team column is out of sight below 600px, which a test can't measure.
    screen.getAllByRole('link', { name: 'NOVA MD1', hidden: true }).map((link) => link.getAttribute('href'))).toContain('/club/nova');
    expect(screen.getByText(/From 2 of 3 played games with scoring recorded; 1 score/)).toBeTruthy();
  });

  it('shows the filters its host gives it, and asks the host to change them', () => {
    const changes: LeaderFilters[] = [];
    withLinks(
      <CompetitionLeaders
        leaders={leaders}
        clubs={clubs}
        filters={{ ...DEFAULT_LEADER_FILTERS, team: 'Potomac MD1' }}
        onFiltersChange={(next) => changes.push(next)}
      />,
    );
    expect(names()).toEqual(['1WingerPotomac MD1', '2No IdPotomac MD1']);
    fireEvent.click(screen.getByRole('button', { name: /^Tries/ }));
    expect(changes).toEqual([{ sort: 'tries', team: 'Potomac MD1', all: false }]);
  });

  it('re-ranks by another tally on its own when no host keeps the filters', () => {
    withLinks(<CompetitionLeaders leaders={leaders} clubs={clubs} />);
    fireEvent.click(screen.getByRole('button', { name: /^Tries/ }));
    expect(names()).toEqual(['1CenterNOVA MD1', '1WingerPotomac MD1', '3No IdPotomac MD1', '4KickerNOVA MD1']);
  });

  it('says so when no score has been credited', () => {
    withLinks(<CompetitionLeaders leaders={{ games: 2, gamesWithScoring: 0, unattributed: 0, players: [] }} clubs={clubs} />);
    expect(screen.getByText(/No scoring has been credited/)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});
