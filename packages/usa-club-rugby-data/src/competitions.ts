import { type FeedFixture, isResult } from './feeds.ts';
import { isForfeit } from './forfeit.ts';
import type { CompLadder, LadderPool, LadderTeam, SeasonLadders } from './ladders.ts';
import { competitionLeaders, type CompetitionLeaders } from './leaders.ts';
import type { MatchDetail } from './matchDetail.ts';
import type { Club } from './types.ts';
import { competitionLabel } from './unreported.ts';

// Competitions: each one's standings, results and fixtures, for the published
// competitions.json and competitions/<id>.json, and how both component packages show them.

/** A competition as `competitions.json` lists it. */
export interface CompetitionSummary {
  /** The CMS competition id, which is also its file name. Unique across seasons. */
  id: string;
  name: string;
  /** Distinct teams in its fixtures. */
  teams: number;
  /** Fixtures played, with a score. */
  results: number;
  /** Every fixture, played or not. */
  fixtures: number;
  /** Whether Rugby Xplorer publishes a ladder for it. */
  hasLadder: boolean;
  /** The keys of the clubs with a team in it, in order. None in data published before 0.9.1. */
  clubs?: string[];
}

/** One season's competitions in `competitions.json`. */
export interface CompetitionSeason {
  season: string;
  /** Its path segment, e.g. "2025-26". */
  slug: string;
  /** The season the eligibility verdicts are for; the others are Locked Seasons. */
  current: boolean;
  /** In name order, ignoring the year. */
  competitions: CompetitionSummary[];
}

/** `competitions.json`: every published season's competitions, newest season first. */
export interface PublishedCompetitionsFile {
  seasons: CompetitionSeason[];
}

/** `competitions/<id>.json`: one competition's ladder and fixtures. */
export interface PublishedCompetitionFile {
  id: string;
  name: string;
  season: string;
  slug: string;
  current: boolean;
  /** As Rugby Xplorer publishes it, or null when it publishes none. */
  ladder: CompLadder | null;
  /** Every fixture, in date order. A forfeit entered as a result has the Forfeit status. */
  fixtures: FeedFixture[];
  /** The key of the club each team belongs to that season, by team name, where it has one. */
  clubs: Record<string, string>;
  /** The competition's scoring leaders from its played matches' records. */
  leaders: CompetitionLeaders;
}

/** One side's standing and recent games in a competition, for a club page. */
export interface ClubCompetitionEntry {
  competitionId: string;
  competitionName: string;
  teamName: string;
  sideLabel: string;
  /** The side's row in the ladder, with its pool name and 1-based rank, or null when there is no ladder. */
  standing: (LadderTeam & { pool: string; rank: number }) | null;
  /** Played fixtures involving this side, newest first. */
  recentResults: FeedFixture[];
  /** Fixtures still to play involving this side, soonest first. */
  upcomingFixtures: FeedFixture[];
  /** The key of the club each team in this competition belongs to, for linking fixture cards. */
  clubs: Record<string, string>;
  /** Each team's crest in this competition, by team name. */
  crests: Record<string, string>;
}


/** What a season's competitions are built from: its fixtures in date order with forfeits
 *  marked, its archived ladders, its clubs, and its played matches' records by
 *  competition and fixture id. */
export interface CompetitionSource {
  season: string;
  slug: string;
  current: boolean;
  fixtures: FeedFixture[];
  ladders: SeasonLadders;
  clubs: (Club & { key: string })[];
  matches?: Record<string, Record<string, MatchDetail>>;
}

const compareLabels = (a: { name: string; id: string }, b: { name: string; id: string }) =>
  competitionLabel(a.name).localeCompare(competitionLabel(b.name)) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const fixtureMoment = (fixture: FeedFixture) => +new Date(fixture.dateTime);
const hasScore = (fixture: FeedFixture) => fixture.homeTeam.score !== '' && fixture.awayTeam.score !== '';

/** Find a side's ladder row across the competition's pools. */
export function findStanding(
  ladder: CompLadder | null,
  teamName: string,
): (LadderTeam & { pool: string; rank: number }) | null {
  if (!ladder) return null;
  for (const pool of ladder.ladderPools) {
    const index = pool.teams.findIndex((team) => team.name === teamName);
    if (index >= 0) return { ...pool.teams[index]!, pool: pool.poolName, rank: index + 1 };
  }
  return null;
}

/** A club's entries for the competitions its sides appear in, in competition name order. */
export function clubCompetitionEntries(
  club: Club & { key: string },
  competitions: PublishedCompetitionFile[],
  {
    recent = 3,
    upcoming = 1,
  }: { recent?: number; upcoming?: number } = {},
): ClubCompetitionEntry[] {
  const entries: ClubCompetitionEntry[] = [];
  for (const competition of competitions) {
    for (const side of club.sides) {
      const fixtures = competition.fixtures.filter(
        (fixture) => fixture.homeTeam.name === side.teamName || fixture.awayTeam.name === side.teamName,
      );
      if (fixtures.length === 0) continue;
      const played = fixtures.filter(hasScore).sort((a, b) => fixtureMoment(b) - fixtureMoment(a));
      if (played.length === 0) continue;
      const ahead = fixtures.filter((fixture) => !hasScore(fixture)).sort((a, b) => fixtureMoment(a) - fixtureMoment(b));
      entries.push({
        competitionId: competition.id,
        competitionName: competition.name,
        teamName: side.teamName,
        sideLabel: side.label,
        standing: findStanding(competition.ladder, side.teamName),
        recentResults: played.slice(0, recent),
        upcomingFixtures: ahead.slice(0, upcoming),
        clubs: competition.clubs,
        crests: ladderCrests(competition.ladder),
      });
    }
  }
  return entries.sort(
    (a, b) =>
      competitionLabel(a.competitionName).localeCompare(competitionLabel(b.competitionName)) ||
      a.sideLabel.localeCompare(b.sideLabel) ||
      (a.competitionId < b.competitionId ? -1 : a.competitionId > b.competitionId ? 1 : 0),
  );
}


/** A season's competitions, listed and one file each, as of `now`. */
export function buildCompetitions(
  { season, slug, current, fixtures, ladders, clubs, matches }: CompetitionSource,
  now: Date,
): { season: CompetitionSeason; files: PublishedCompetitionFile[] } {
  const clubOf = new Map(clubs.flatMap((club) => club.sides.map((side) => [side.teamName, club.key] as const)));
  const byComp = new Map<string, FeedFixture[]>();
  for (const fixture of fixtures) {
    if (!fixture.compId) continue;
    const list = byComp.get(fixture.compId);
    if (list) list.push(fixture);
    else byComp.set(fixture.compId, [fixture]);
  }
  const files: PublishedCompetitionFile[] = [...byComp].map(([id, list]) => {
    const ladder = ladders[id] ?? null;
    const teams = new Set([
      ...list.flatMap((fixture) => [fixture.homeTeam.name, fixture.awayTeam.name]),
      ...(ladder?.ladderPools.flatMap((pool) => pool.teams.map((team) => team.name)) ?? []),
    ]);
    teams.delete('');
    const teamClubs = [...teams]
      .sort()
      .flatMap((team) => (clubOf.has(team) ? [[team, clubOf.get(team) as string] as const] : []));
    return {
      id,
      // The newest name, should a competition be renamed during the season.
      name: list[list.length - 1].compName,
      season,
      slug,
      current,
      ladder,
      fixtures: list,
      clubs: Object.fromEntries(teamClubs),
      leaders: competitionLeaders(
        list.filter((fixture) => isResult(fixture, now)),
        matches?.[id] ?? {},
      ),
    };
  });
  files.sort(compareLabels);
  return {
    season: {
      season,
      slug,
      current,
      competitions: files.map((file) => ({
        id: file.id,
        name: file.name,
        teams: new Set(file.fixtures.flatMap((fixture) => [fixture.homeTeam.name, fixture.awayTeam.name])).size,
        results: file.fixtures.filter((fixture) => isResult(fixture, now)).length,
        fixtures: file.fixtures.length,
        hasLadder: ladderPools(file.ladder).length > 0,
        clubs: [...new Set(Object.values(file.clubs))].sort(),
      })),
    },
    files,
  };
}

/** The competitions whose name, without its year, contains the text, ignoring case. */
export function filterCompetitions<C extends { name: string }>(competitions: C[], text: string): C[] {
  const wanted = text.trim().toLowerCase();
  return wanted ? competitions.filter((item) => competitionLabel(item.name).toLowerCase().includes(wanted)) : competitions;
}

/** The fixtures played, newest first, and those still to play (or called off), soonest
 *  first. A score on a fixture dated later isn't a result yet. */
export function splitFixtures(fixtures: FeedFixture[], now: Date): { results: FeedFixture[]; upcoming: FeedFixture[] } {
  const time = (fixture: FeedFixture) => new Date(fixture.dateTime).getTime();
  const results = fixtures.filter((fixture) => isResult(fixture, now)).sort((a, b) => time(b) - time(a));
  const upcoming = fixtures.filter((fixture) => !isResult(fixture, now)).sort((a, b) => time(a) - time(b));
  return { results, upcoming };
}

/** A result's score, home first, e.g. "24–17". */
export const fixtureScore = (fixture: FeedFixture): string => `${fixture.homeTeam.score}–${fixture.awayTeam.score}`;

/** What to say about a fixture's status beside its score or date, or null when there's
 *  nothing to add: a forfeit, or a fixture canceled, postponed or disputed. */
export function fixtureNote(fixture: FeedFixture): string | null {
  if (isForfeit(fixture)) return 'Forfeit';
  // The CMS spells it "Cancelled"; shown in US spelling.
  if (fixture.status === 'Cancelled') return 'Canceled';
  return ['Postponed', 'Disputed', 'Abandoned'].includes(fixture.status) ? fixture.status : null;
}

/** Statuses that explain a fixture with no result, so its page needs no note. */
const EXPLAINED_STATUSES = new Set(['Cancelled', 'Postponed', 'Disputed', 'Abandoned']);

/** A fixture whose kickoff has passed and that has no recorded result, with nothing in its
 *  status to say why: the page someone might expect to be filled in. Rugby Xplorer's
 *  results are read nightly, so it may just not have been loaded yet. A future fixture, a
 *  forfeit and a canceled, postponed, disputed or abandoned one are explained as they are. */
export function awaitsRecordedResult(fixture: FeedFixture, now: Date): boolean {
  if (isForfeit(fixture) || EXPLAINED_STATUSES.has(fixture.status)) return false;
  const kickoff = new Date(fixture.dateTime);
  if (Number.isNaN(+kickoff) || kickoff > now) return false;
  return fixture.homeTeam.score === '' || fixture.awayTeam.score === '';
}

/** Which side won a result, or null for a draw or a fixture with no score. */
export function fixtureWinner(fixture: FeedFixture): 'home' | 'away' | null {
  const home = Number(fixture.homeTeam.score);
  const away = Number(fixture.awayTeam.score);
  if (fixture.homeTeam.score === '' || fixture.awayTeam.score === '' || Number.isNaN(home) || Number.isNaN(away)) {
    return null;
  }
  return home > away ? 'home' : away > home ? 'away' : null;
}

/** A ladder column: the field it shows, its heading and what the heading stands for. */
export interface LadderColumn {
  field: keyof LadderTeam;
  label: string;
  title: string;
  /** Left out where there's no room for every column, so the points stay in view. */
  minor?: boolean;
}

/** The columns a ladder shows after the team, in order. Byes and adjustments show only
 *  when a team in the pool has any. */
export function ladderColumns(pool: LadderPool): LadderColumn[] {
  const any = (field: keyof LadderTeam) => pool.teams.some((team) => team[field] !== 0);
  const columns: (LadderColumn | false)[] = [
    { field: 'matchesPlayed', label: 'P', title: 'Played', minor: true },
    { field: 'matchesWon', label: 'W', title: 'Won' },
    { field: 'matchesDrawn', label: 'D', title: 'Drawn' },
    { field: 'matchesLost', label: 'L', title: 'Lost' },
    any('byes') && { field: 'byes', label: 'Bye', title: 'Byes' },
    { field: 'pointsFor', label: 'PF', title: 'Points for', minor: true },
    { field: 'pointsAgainst', label: 'PA', title: 'Points against', minor: true },
    { field: 'pointsDifference', label: 'PD', title: 'Points difference' },
    { field: 'totalBonusPoints', label: 'BP', title: 'Bonus points', minor: true },
    any('pointsADJ') && { field: 'pointsADJ', label: 'Adj', title: 'Points adjustment' },
    { field: 'totalMatchPoints', label: 'Pts', title: 'Competition points' },
  ];
  return columns.filter((column): column is LadderColumn => column !== false);
}

/** A ladder's pools with teams in them, each in position order. */
export function ladderPools(ladder: CompLadder | null): LadderPool[] {
  return (ladder?.ladderPools ?? [])
    .filter((pool) => pool.teams.length > 0)
    .map((pool) => ({ ...pool, teams: [...pool.teams].sort((a, b) => a.position - b.position) }));
}

/** A pool's heading, or null for a competition with one unnamed pool. */
export const poolTitle = (pool: LadderPool, pools: number): string | null =>
  pools > 1 || pool.poolName !== 'pool-default' ? (pool.poolName === 'pool-default' ? 'Table' : pool.poolName) : null;

/** The tabs of a competition's page, in order. */
export const COMPETITION_TABS = [
  ['standings', 'Standings'],
  ['results', 'Results'],
  ['fixtures', 'Fixtures'],
  ['leaders', 'Leaders'],
] as const;

export type CompetitionTab = (typeof COMPETITION_TABS)[number][0];

/** The tab a competition's page opens on: its standings, or its results when Rugby
 *  Xplorer publishes no ladder for it. */
export const defaultCompetitionTab = (ladder: CompLadder | null): CompetitionTab =>
  ladderPools(ladder).length > 0 ? 'standings' : 'results';

/** A tab from a URL's value: an unknown one, or none, is the default. */
export const competitionTab = (value: unknown, ladder: CompLadder | null): CompetitionTab =>
  COMPETITION_TABS.some(([key]) => key === value) ? (value as CompetitionTab) : defaultCompetitionTab(ladder);

/** Whether a crest is the CMS's generic placeholder, which most teams carry instead of a
 *  logo: shown as initials rather than a wall of identical badges. */
export const isPlaceholderCrest = (url: string | null | undefined): boolean => !!url && url.includes('/NonVideo/');

/** Each team's crest in a ladder, by team name, leaving out the placeholder. A fixture
 *  carries no crest, so a competition's scoreboard takes its teams' crests from here. */
export function ladderCrests(ladder: CompLadder | null): Record<string, string> {
  const crests: Record<string, string> = {};
  for (const team of ladder?.ladderPools.flatMap((pool) => pool.teams) ?? []) {
    if (team.crest && !isPlaceholderCrest(team.crest) && !crests[team.name]) crests[team.name] = team.crest;
  }
  return crests;
}

/** A club's crest: the first of its sides, in order, with a real crest in one of these
 *  competitions' ladders. Undefined when none has one. */
export function clubCrest(
  club: { sides: { teamName: string }[] },
  competitions: readonly Pick<PublishedCompetitionFile, 'ladder'>[],
): string | undefined {
  const crests: Record<string, string> = {};
  for (const competition of competitions) {
    for (const [team, crest] of Object.entries(ladderCrests(competition.ladder))) crests[team] ??= crest;
  }
  for (const side of club.sides) {
    if (crests[side.teamName]) return crests[side.teamName];
  }
  return undefined;
}

/** Up to three initials standing in for a team's crest, e.g. "Rocky Gorge MD1" as "RGM". */
export function teamInitials(teamName: string): string {
  const letters = teamName
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z]/g, '').charAt(0))
    .join('')
    .toUpperCase();
  return letters.slice(0, 3) || '?';
}

/** One day of a scoreboard: its fixtures, and the rounds they're in. */
export interface FixtureDay {
  /** The day, e.g. "2025-10-25": a link target, unique in the list. */
  day: string;
  /** e.g. "Saturday, October 25, 2025". */
  label: string;
  /** e.g. "Sat, Oct 25", for a jump link. */
  short: string;
  rounds: string[];
  fixtures: FeedFixture[];
}

/** Fixtures grouped by the day they're dated, in the order given: `splitFixtures` gives
 *  results newest first and fixtures still to play soonest first. Days are UTC, as every
 *  date here is, so the static page reads the same in every browser. */
export function groupFixturesByDay(fixtures: FeedFixture[]): FixtureDay[] {
  const days = new Map<string, FeedFixture[]>();
  for (const fixture of fixtures) {
    const day = new Date(fixture.dateTime).toISOString().slice(0, 10);
    const list = days.get(day);
    if (list) list.push(fixture);
    else days.set(day, [fixture]);
  }
  return [...days].map(([day, list]) => {
    const date = new Date(`${day}T12:00:00Z`);
    const format = (options: Intl.DateTimeFormatOptions) => date.toLocaleDateString('en-US', { timeZone: 'UTC', ...options });
    return {
      day,
      label: format({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
      short: format({ weekday: 'short', month: 'short', day: 'numeric' }),
      rounds: [...new Set(list.map((fixture) => fixture.round).filter(Boolean))],
      fixtures: list,
    };
  });
}
