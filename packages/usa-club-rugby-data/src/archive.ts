import type { ArchiveFixturesFile, ArchiveMatchesFile, PublishedPlayersFile } from './data.ts';
import { isForfeit, markForfeits } from './forfeit.ts';
import type { Club, EligibilityRules } from './types.ts';
import { currentSeason, type FeedFixture, isResult, sortFixtures } from './feeds.ts';
import { historicalClubs, type HistoricalClub } from './historicalSides.ts';
import { clubSnapshot, listClubs } from './clubFixtures.ts';
import { inExcludedMonth } from './qualifying.ts';
import { buildParticipationSnapshot, type ParticipationSnapshot } from './snapshot.ts';
import { assignTransfers, buildPlayerIndex, clubContext } from './players.ts';
import {
  aggregatePlayerHistory,
  fetchMatchCentre,
  fetchMatchCentres,
  fetchMatches,
  MATCH_BATCH_SIZE,
  type MatchCentreData,
} from './playerHistory.ts';
import { mapConcurrent } from './api.ts';
import { rulesForSeason } from './rules.ts';
import { clubKey } from './teamSide.ts';
import { buildCompetitions, type CompetitionSeason, type PublishedCompetitionFile } from './competitions.ts';
import type { SeasonLadders } from './ladders.ts';
import { competitionMatchDetails, type MatchDetail } from './matchDetail.ts';

// The raw match archive (archive/, committed but not published). The nightly job
// saves every played match's full CMS record here, and everything published is
// calculated from it, so a format change rebuilds locally with no CMS requests.
// Seasons before the current one are locked: never read again unless the fields
// requested change or a --full-history run asks. See docs/adr/002-raw-match-archive.md.

export interface ArchiveManifest {
  /** A hash of the CMS queries the archive was read with. A change re-reads it. */
  fields: string;
  /** The season the verdicts were last for. It gets one more read as the next begins. */
  currentSeason: string;
  /** Every season in the archive, oldest first. */
  seasons: string[];
  /** Clubs whose own feeds are read, found from the crests in match records. */
  clubIds: number[];
  /** When everything was last read, quiet competitions included: Sundays (activity.ts). */
  fullReadAt?: string;
  /** A hash of the ladder query the archive's ladders were read with. A change re-reads
   *  every season's ladders, and nothing else. Absent before ladders were archived. */
  ladderFields?: string;
  /** When the archive was last read from the CMS. The published data is calculated
   *  as of this time, so it is a function of the archive alone. Absent in an archive
   *  from before it was recorded. */
  pulledAt?: string;
}

/** A season's match records by fixture id. null records a match the CMS has no
 *  details for, so a locked season doesn't ask for it again. */
export type SeasonMatches = Record<string, MatchCentreData | null>;

const hasLineup = (match: MatchCentreData | null | undefined): match is MatchCentreData =>
  !!match && match.players.length + match.substitutes.length > 0;

/** A refresh's match records, with each one the CMS answered empty for put back as the
 *  archive had it. A match that had a lineup and then comes back null or empty is a
 *  failed read, not a lost record: the CMS answers that way now and then, and replacing
 *  a good record would flag both sides "no lineup" until a later night read it again.
 *  Only matches in `pulled` are kept. */
export function keepRecordedMatches(pulled: SeasonMatches, archived: SeasonMatches | null): SeasonMatches {
  return Object.fromEntries(
    Object.entries(pulled).map(([id, match]) => {
      const before = archived?.[id];
      return [id, !hasLineup(match) && hasLineup(before) ? before : match];
    }),
  );
}

/** Which matches a targeted refill reads: the fixtures named, and/or every played fixture
 *  the archive holds `null` for (not a forfeit, whose record can be empty, nor one not
 *  played yet). Each fixture once, in the order given. */
export function fixturesToRefill(
  fixtures: FeedFixture[],
  archived: SeasonMatches,
  { ids = [], nullRecords = false }: { ids?: string[]; nullRecords?: boolean },
  now: Date,
): FeedFixture[] {
  const named = new Set(ids);
  return fixtures.filter(
    (fixture) =>
      named.has(fixture.id) ||
      (nullRecords && archived[fixture.id] === null && !isForfeit(fixture) && isResult(fixture, now)),
  );
}

/** A season's archived records with the pulled ones filled in: a pulled record that has a
 *  lineup replaces what the archive held, and anything else leaves it as it was, so a
 *  refill can fill a record in but never take one away. A match the archive didn't list
 *  is added as the CMS answered. */
export function fillMatchRecords(
  archived: SeasonMatches,
  pulled: Map<string, MatchCentreData | null>,
): SeasonMatches {
  const filled = { ...archived };
  for (const [id, match] of pulled) {
    if (hasLineup(match) || !(id in archived)) filled[id] = match;
  }
  return filled;
}

/** The first season with regulations encoded and match records in Rugby Xplorer. */
export const FIRST_PUBLISHED_SEASON = '2022/2023';

/** The Locked Seasons to publish, newest first. */
export function lockedSeasons(manifest: Pick<ArchiveManifest, 'seasons' | 'currentSeason'>): string[] {
  return manifest.seasons
    .filter((season) => season >= FIRST_PUBLISHED_SEASON && season < manifest.currentSeason)
    .sort()
    .reverse();
}

/** A season's page path and directory, e.g. "2025/2026" -> "2025-26". */
export function seasonSlug(season: string): string {
  const [from, to] = season.split('/');
  return to ? `${from}-${to.slice(2)}` : season.replace(/[^0-9A-Za-z]+/g, '-');
}

export function seasonFile(season: string): string {
  return `${season.replace(/[^0-9A-Za-z]+/g, '-')}.json`;
}

/** One line per entry in id order, so a night's diff shows only what changed and
 *  git stores it as a small delta. */
function linesById<T>(open: string, entries: [string, T][], close: string): string {
  const sorted = [...entries].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `${open}\n${sorted.map(([id, value]) => `${JSON.stringify(id)}:${JSON.stringify(value)}`).join(',\n')}\n${close}\n`;
}

export function serializeSeasonMatches(season: string, matches: SeasonMatches): string {
  return linesById(`{"season":${JSON.stringify(season)},"matches":{`, Object.entries(matches), '}}');
}

export function serializeSeasonFixtures(season: string, fixtures: FeedFixture[]): string {
  return linesById(
    `{"season":${JSON.stringify(season)},"fixtures":{`,
    fixtures.map((fixture) => [fixture.id, fixture]),
    '}}',
  );
}

export function parseSeasonFixtures(text: string): FeedFixture[] {
  return Object.values((JSON.parse(text) as ArchiveFixturesFile).fixtures);
}

export function parseSeasonMatches(text: string): SeasonMatches {
  return (JSON.parse(text) as ArchiveMatchesFile).matches;
}

/** The earliest season to read from the CMS; anything before it stays as archived.
 *  '' reads every season the feeds list. */
export function refreshFrom(
  manifest: ArchiveManifest | null,
  latestSeason: string,
  { fields, fullHistory = false }: { fields: string; fullHistory?: boolean },
): string {
  if (fullHistory) return '';
  // A first run reads the latest season only; --full-history fills in the rest.
  if (!manifest) return latestSeason;
  if (manifest.fields !== fields) return manifest.seasons[0] ?? latestSeason;
  // The season saved as current gets a last read as the next one begins.
  const saved = manifest.currentSeason || latestSeason;
  return saved < latestSeason ? saved : latestSeason;
}

/** The fixtures whose match records a run reads: played, in a season being
 *  refreshed. A forfeit is read too, since the winning side's roster counts
 *  (Reg 3.4(h)). */
export function matchesToRead(fixtures: FeedFixture[], fromSeason: string, now: Date): FeedFixture[] {
  return fixtures.filter((fixture) => fixture.season >= fromSeason && isResult(fixture, now));
}

interface MatchRecordFetchers {
  fetchBatch?: typeof fetchMatchCentres;
  fetchOne?: typeof fetchMatchCentre;
  batchSize?: number;
  concurrency?: number;
}

/** Match records by fixture id, a batch of up to 100 per request. A batch the CMS
 *  rejects is asked again a match at a time. Throws if any match still fails, since
 *  a partial pull could wrongly pass or fail a player. */
export async function fetchMatchRecords(
  fixtures: FeedFixture[],
  {
    fetchBatch = fetchMatchCentres,
    fetchOne = fetchMatchCentre,
    batchSize = MATCH_BATCH_SIZE,
    concurrency = 1,
  }: MatchRecordFetchers = {},
): Promise<Map<string, MatchCentreData | null>> {
  const batches: FeedFixture[][] = [];
  for (let start = 0; start < fixtures.length; start += batchSize) {
    batches.push(fixtures.slice(start, start + batchSize));
  }
  const records = new Map<string, MatchCentreData | null>();
  const rejected: FeedFixture[] = [];
  await mapConcurrent(batches, concurrency, async (batch) => {
    try {
      for (const [id, match] of await fetchBatch(batch)) records.set(id, match);
    } catch {
      rejected.push(...batch);
    }
  });
  const { matches, failed } = await fetchMatches(
    rejected,
    async (fixture) => ({ id: fixture.id, match: await fetchOne(fixture) }),
    { gapMs: 0 },
  );
  if (failed.length > 0) {
    throw new Error(`${failed.length} of ${fixtures.length} match records failed: ${failed.map((f) => f.id).join(', ')}`);
  }
  for (const { id, match } of matches) records.set(id, match);
  return records;
}

/** The site's own pages, which a club's page path mustn't take. */
export const RESERVED_PATHS = new Set(['csv', 'methodology', '404', 'data', 'index']);

/** What the site publishes: the current season's fixtures, its clubs, and each
 *  club's Match Participation. */
export interface PublishedData {
  season: string;
  fixtures: FeedFixture[];
  clubs: (Club & { key: string })[];
  clubFiles: Record<string, ParticipationSnapshot>;
  /** Which clubs each player is in the record of, by CMS id, under the same rules and time. */
  players: PublishedPlayersFile;
  /** The Locked Seasons published beside it, newest first. */
  history?: LockedSeasonData[];
  /** Every published season's competitions, newest season first, and a file for each. */
  competitions?: { seasons: CompetitionSeason[]; files: PublishedCompetitionFile[] };
  /** Each competition's match details, by competition id then fixture id: the current
   *  season's and every Locked Season's. */
  matchDetails?: Record<string, Record<string, MatchDetail>>;
}

/** What the site publishes for one Locked Season. */
export interface LockedSeasonData {
  season: string;
  slug: string;
  fixtures: FeedFixture[];
  clubs: (HistoricalClub & { key: string })[];
  clubFiles: Record<string, ParticipationSnapshot>;
  unplacedTeams: string[];
}

/** Gives each club its page path and file name. Two names can make one file name
 *  ("St. Louis", "St Louis"), so a repeat is numbered. */
function withClubKeys<C extends Club>(clubs: C[]): (C & { key: string })[] {
  const used = new Map<string, number>();
  return clubs.map((club) => {
    const key = clubKey(club.name);
    const base = RESERVED_PATHS.has(key) ? `${key}-club` : key;
    const count = (used.get(base) ?? 0) + 1;
    used.set(base, count);
    return { ...club, key: count === 1 ? base : `${base}-${count}` };
  });
}

/** Calculates the published data from archived fixtures and matches, with no
 *  CMS requests. */
export function buildPublished(
  fixtures: FeedFixture[],
  matches: MatchCentreData[],
  rules: EligibilityRules,
  now: Date,
): PublishedData {
  const season = currentSeason(fixtures, now);
  const seasonMatches = matches.filter((match) => match.fixture.season === season);
  const seasonFixtures = sortFixtures(
    markForfeits(
      fixtures.filter((fixture) => fixture.season === season),
      seasonMatches,
    ),
  );
  // A summer 7s match counts for no one, so it gives no rows or gaps.
  const results = seasonFixtures.filter((fixture) => isResult(fixture, now) && !inExcludedMonth(fixture, rules));
  const participation = buildParticipationSnapshot(aggregatePlayerHistory(seasonMatches).values(), results, now);
  const clubs = withClubKeys(listClubs(seasonFixtures, rules));
  const clubFiles = Object.fromEntries(
    clubs.map((club) => [club.key, clubSnapshot(participation, club, results)]),
  );
  // Published so a player can be found from their id without working out every club.
  const players = buildPlayerIndex(
    season,
    clubs.map((club) => ({
      club,
      breakdown: clubContext(club, clubFiles[club.key], seasonFixtures, { rules, now }).breakdown,
    })),
  );
  return {
    season,
    fixtures: seasonFixtures,
    clubs,
    clubFiles,
    players,
    matchDetails: competitionMatchDetails(seasonFixtures, seasonMatches),
  };
}

/** Calculates one Locked Season's published data from its archive. Its clubs come
 *  from the team and competition names of that season, and its files are final. */
export function buildLockedSeason(
  fixtures: FeedFixture[],
  matches: MatchCentreData[],
  season: string,
  now: Date,
  rules: EligibilityRules = rulesForSeason(season),
): LockedSeasonData {
  const seasonMatches = matches.filter((match) => match.fixture.season === season);
  const seasonFixtures = sortFixtures(
    markForfeits(
      fixtures.filter((fixture) => fixture.season === season),
      seasonMatches,
    ),
  );
  const results = seasonFixtures.filter((fixture) => isResult(fixture, now) && !inExcludedMonth(fixture, rules));
  const participation = buildParticipationSnapshot(aggregatePlayerHistory(seasonMatches).values(), results, now);
  const { clubs: found, unplacedTeams } = historicalClubs(seasonFixtures, rules);
  const clubs = withClubKeys(found);
  const clubFiles = assignTransfers(
    clubs.map((club) => ({
      club,
      fixtures: seasonFixtures,
      snapshot: { ...clubSnapshot(participation, club, results), season, locked: true },
    })),
    rules,
  );
  return { season, slug: seasonSlug(season), fixtures: seasonFixtures, clubs, clubFiles, unplacedTeams };
}

/** The competitions of the current season and every Locked Season published beside it,
 *  newest first, from their fixtures and archived ladders. A season with no ladders
 *  archived still lists its competitions and their fixtures. */
export function publishCompetitions(
  data: PublishedData,
  ladders: (season: string) => SeasonLadders,
  now: Date,
): NonNullable<PublishedData['competitions']> {
  const sources = [
    { season: data.season, slug: seasonSlug(data.season), current: true, fixtures: data.fixtures, clubs: data.clubs },
    ...(data.history ?? []).map(({ season, slug, fixtures, clubs }) => ({ season, slug, current: false, fixtures, clubs })),
  ];
  // A competition id is the CMS's, unique across seasons, and names its file. Should one
  // ever repeat, the newest season keeps it rather than one file overwriting another.
  const seen = new Set<string>();
  const built = sources.map((source) => {
    const { season, files } = buildCompetitions(
      { ...source, ladders: ladders(source.season), matches: data.matchDetails },
      now,
    );
    const fresh = files.filter((file) => !seen.has(file.id));
    for (const file of fresh) seen.add(file.id);
    const kept = new Set(fresh.map((file) => file.id));
    return { season: { ...season, competitions: season.competitions.filter((item) => kept.has(item.id)) }, files: fresh };
  });
  return { seasons: built.map((item) => item.season), files: built.flatMap((item) => item.files) };
}
