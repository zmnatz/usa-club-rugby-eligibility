import { describe, expect, it } from 'bun:test';
import {
  clubPath,
  competitionPath,
  legacyCompetitionPath,
  competitionsPath,
  competitionTabHref,
  matchPath,
  legacyRedirect,
  pageHref,
  playerPath,
  playerSeasonPath,
  matchReportUrl,
  readClubTab,
  readStatusFilters,
  reportProblemUrl,
  seasonClubPath,
  seasonPath,
  seasonsPath,
  writeStatusFilters,
} from './paths';

describe('reportProblemUrl', () => {
  it('opens the issues with nothing to fill in', () => {
    expect(reportProblemUrl()).toBe('https://github.com/zmnatz/usa-club-rugby-eligibility/issues');
  });

  it('opens a new rules-engine issue filled in with the season and club', () => {
    const url = new URL(
      reportProblemUrl({ kind: 'rules-engine', season: '2024/2025', club: { key: 'harbor-city', name: 'Harbor City' } }),
    );
    expect(url.origin + url.pathname).toBe('https://github.com/zmnatz/usa-club-rugby-eligibility/issues/new');
    expect(url.searchParams.get('labels')).toBe('rules-engine');
    expect(url.searchParams.get('title')).toBe('Harbor City 2024/2025: ');
    expect(url.searchParams.get('body')).toContain('Kind: rules-engine');
    expect(url.searchParams.get('body')).toContain('Season: 2024/2025');
    expect(url.searchParams.get('body')).toContain('Club: Harbor City (`harbor-city`)');
  });

  it('opens an archive-correction issue for a whole season', () => {
    const url = new URL(reportProblemUrl({ kind: 'archive-correction', season: '2023/2024' }));
    expect(url.searchParams.get('labels')).toBe('archive-correction');
    expect(url.searchParams.get('title')).toBe('2023/2024: ');
    expect(url.searchParams.get('body')).toContain('Season: 2023/2024');
    expect(url.searchParams.get('body')).not.toContain('Club:');
  });
});

describe('matchReportUrl', () => {
  const match = {
    season: '2026/2027',
    competition: { id: 'dtRvBMCGAzMh77mmn', name: 'MAC Men D1' },
    fixtureId: '1052f61547a0905e3',
    home: { name: 'Schuylkill River MD1', score: '33', starters: 15, substitutes: 8 },
    away: { name: 'Baltimore Chesapeake MD1', score: '12', starters: 0, substitutes: 0 },
    dateTime: '2026-10-31T17:00:00Z',
    events: 28,
    pageUrl: 'https://site.example/competition/dtRvBMCGAzMh77mmn/1052f61547a0905e3/',
    xplorerUrl: 'https://xplorer.example/match/1052f61547a0905e3',
  };

  it('opens a match-record issue whose body has one `Key: value` line per fact a CI check can compare to the CMS', () => {
    const url = new URL(matchReportUrl(match));
    expect(url.origin + url.pathname).toBe('https://github.com/zmnatz/usa-club-rugby-eligibility/issues/new');
    expect(url.searchParams.get('labels')).toBe('match-record');
    expect(url.searchParams.get('title')).toBe('Schuylkill River MD1 v Baltimore Chesapeake MD1 (MAC Men D1, 2026/2027): ');
    const body = url.searchParams.get('body') ?? '';
    const fields = Object.fromEntries(
      body.split('\n').flatMap((line) => (/^[A-Za-z ]+: /.test(line) ? [[line.split(': ')[0], line.slice(line.indexOf(': ') + 2)]] : [])),
    );
    expect(fields).toMatchObject({
      Kind: 'match-record',
      Season: '2026/2027',
      Competition: 'MAC Men D1 (`dtRvBMCGAzMh77mmn`)',
      Fixture: '`1052f61547a0905e3`',
      Kickoff: '2026-10-31T17:00:00Z',
      Home: 'Schuylkill River MD1 | score 33 | starters 15 | substitutes 8',
      Away: 'Baltimore Chesapeake MD1 | score 12 | starters 0 | substitutes 0',
      Events: '28',
      Page: 'https://site.example/competition/dtRvBMCGAzMh77mmn/1052f61547a0905e3/',
      'Rugby Xplorer': 'https://xplorer.example/match/1052f61547a0905e3',
    });
  });

  it('says the archive holds no record when the match has none', () => {
    const body = new URL(matchReportUrl({ ...match, home: { ...match.home, starters: null, substitutes: null }, away: { ...match.away, starters: null, substitutes: null }, events: null })).searchParams.get('body');
    expect(body).toContain('Home: Schuylkill River MD1 | score 33 | no record');
    expect(body).toContain('Events: no record');
  });
});

describe('player paths', () => {
  it('gives each player a page of their own, and one for each Locked Season they are in', () => {
    expect(playerPath('27ZCFXTnfWs8iEaz9')).toBe('/player/27ZCFXTnfWs8iEaz9');
    expect(playerSeasonPath('27ZCFXTnfWs8iEaz9', '2024-25')).toBe('/player/27ZCFXTnfWs8iEaz9/2024-25');
  });
});

describe('pageHref', () => {
  it("ends a page's path in the slash its page is served at, for a plain anchor", () => {
    expect(pageHref(clubPath('harbor-city'))).toBe('/club/harbor-city/');
    expect(pageHref(seasonClubPath('2024-25', 'harbor-city'))).toBe('/season/2024-25/harbor-city/');
  });
});

describe('season paths', () => {
  it('gives the seasons, each season and each of its clubs a path', () => {
    expect(seasonsPath).toBe('/season');
    expect(seasonPath('2024-25')).toBe('/season/2024-25');
    expect(seasonClubPath('2024-25', 'harbor-city')).toBe('/season/2024-25/harbor-city');
  });
});

describe('legacyRedirect', () => {
  it('sends an old season or season club URL to its path', () => {
    expect(legacyRedirect('/season/', '?season=2024-25')).toBe('/season/2024-25/');
    expect(legacyRedirect('/season', '?season=2024-25&club=harbor-city')).toBe('/season/2024-25/harbor-city/');
  });

  it("sends a player opened over a club report to the player's page for that season", () => {
    expect(legacyRedirect('/club/harbor-city/', '?player=27ZCFX')).toBe('/player/27ZCFX/');
    expect(legacyRedirect('/season/2024-25/harbor-city/', '?player=27ZCFX')).toBe('/player/27ZCFX/2024-25/');
    expect(legacyRedirect('/season/', '?season=2024-25&club=harbor-city&player=27ZCFX')).toBe('/player/27ZCFX/2024-25/');
  });

  it("sends a player page's season tab to the season's path", () => {
    expect(legacyRedirect('/player/27ZCFX/', '?season=2024-25')).toBe('/player/27ZCFX/2024-25/');
    expect(legacyRedirect('/player/27ZCFX', '?season=current')).toBe('/player/27ZCFX/');
  });

  it('sends a /player/?id=<cms-id> URL to the player\'s page', () => {
    expect(legacyRedirect('/player/', '?id=27ZCFX')).toBe('/player/27ZCFX/');
    expect(legacyRedirect('/player', '?id=27ZCFX')).toBe('/player/27ZCFX/');
  });

  it('leaves every other URL alone', () => {
    expect(legacyRedirect('/season/', '')).toBeNull();
    expect(legacyRedirect('/season/', '?season=')).toBeNull();
    expect(legacyRedirect('/season/', '?club=harbor-city')).toBeNull();
    expect(legacyRedirect('/club/harbor-city/', '')).toBeNull();
    expect(legacyRedirect('/club/harbor-city/', '?player=')).toBeNull();
    expect(legacyRedirect('/player/', '')).toBeNull();
    expect(legacyRedirect('/player/27ZCFX/', '')).toBeNull();
    expect(legacyRedirect('/player/27ZCFX/2024-25/', '?season=2023-24')).toBeNull();
    expect(legacyRedirect('/methodology/', '?player=27ZCFX')).toBeNull();
    expect(legacyRedirect('/club/%E0/', '?player=27ZCFX')).toBeNull();
  });
});

describe('competition paths', () => {
  it("gives the current season's competitions no slug and a Locked Season's its own", () => {
    expect(competitionsPath()).toBe('/competitions');
    expect(competitionsPath('2024-25')).toBe('/competitions/2024-25');
    expect(competitionPath('2026-27', 'mac-men-d1')).toBe('/competition/2026-27/mac-men-d1');
    expect(legacyCompetitionPath('wa2qruTx4gcHZLaHn')).toBe('/competition/wa2qruTx4gcHZLaHn');
    expect(matchPath('/competition/2026-27/mac-men-d1', 'f1')).toBe('/competition/2026-27/mac-men-d1/f1');
  });

  it("links a competition's default tab to its own path and any other by query", () => {
    const path = '/competition/2026-27/mac-men-d1';
    expect(competitionTabHref(path, 'standings', 'standings')).toBe(`${path}/`);
    expect(competitionTabHref(path, 'results', 'standings')).toBe(`${path}/?tab=results`);
  });
});

describe("a club page's address", () => {
  const sides = ['D1', 'D3 2nd XV'];

  it('opens the first side unless it names another or the results', () => {
    expect(readClubTab(undefined, sides)).toBe('D1');
    expect(readClubTab('d3 2nd xv', sides)).toBe('D3 2nd XV');
    expect(readClubTab('results', sides)).toBeNull();
    expect(readClubTab('d9', sides)).toBe('D1');
  });

  it('keeps each filter by side, leaving out the defaults', () => {
    const filters = { D1: 'eligible', 'D3 2nd XV': 'ineligible' } as const;
    expect(writeStatusFilters(filters)).toBe('d1.eligible_d3 2nd xv.ineligible');
    expect(readStatusFilters(writeStatusFilters(filters), sides)).toEqual(filters);
    expect(writeStatusFilters({ D1: 'all' })).toBeUndefined();
  });

  it('ignores a side or a status it doesn’t know', () => {
    expect(readStatusFilters('d9.eligible_d1.nonsense', sides)).toEqual({});
  });
});
