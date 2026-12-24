import { createHash } from 'node:crypto';
import path from 'node:path';
import { requestStats, rateLimitState } from '../api.ts';
import {
  type ArchiveManifest,
  buildLockedSeason,
  buildPublished,
  type LockedSeasonData,
  fetchMatchRecords,
  fillMatchRecords,
  fixturesToRefill,
  keepRecordedMatches,
  lockedSeasons,
  parseSeasonFixtures,
  parseSeasonMatches,
  publishCompetitions,
  type PublishedData,
  refreshFrom,
  type SeasonMatches,
  seasonFile,
  seasonSlug,
  serializeSeasonFixtures,
  serializeSeasonMatches,
} from '../archive.ts';
import { currentSeason, hashFeedQueries, type FeedFixture, type FeedSource, fetchFeedPage } from '../feeds.ts';
import {
  fetchLadders,
  hashLadderQuery,
  ladderRequests,
  parseSeasonLadders,
  type SeasonLadders,
  serializeSeasonLadders,
} from '../ladders.ts';
import { discoverFixtures } from '../live.ts';
import { isFullReadDue } from '../activity.ts';
import { hashMatchCentreQueries, type MatchCentreData } from '../playerHistory.ts';
import { clubCrest } from '../competitions.ts';
import { competitionMatchDetails } from '../matchDetail.ts';
import { DEFAULT_RULES } from '../rules.ts';
import { PLAYER_COMPETITIONS_DIR, playerCompetitionFiles } from '../playerCompetitions.ts';
import { lockedSeasonPlayerIndex } from '../players.ts';
import { DEFAULT_SOURCES, type SourcesConfig } from '../sources.ts';
import type { EligibilityRules } from '../types.ts';
import { publishedVerdicts } from '../verdicts.ts';
import { listJson, prune, readJson, readText, withoutStamp, writeIfChanged } from './files.ts';
import {
  type LockedSeasonFiles,
  lockedSeasonKey,
  pruneCache,
  readCachedSeason,
  writeCachedSeason,
} from './lockedSeasonCache.ts';

// The nightly job as a library: refresh the raw archive from the CMS, calculate the
// published files from it, and check that the published files can be recalculated.
// See docs/snapshots.md.

export interface SnapshotPaths {
  /** The raw match archive: manifest.json, fixtures/, matches/ and ladders/. */
  archiveDir: string;
  /** The published data: index.json, fixtures.json, players.json, clubs/, seasons.json, seasons/,
   *  competitions.json, competitions/ and player-competitions/. */
  publishedDir: string;
}

export interface SnapshotOptions extends SnapshotPaths {
  rules?: EligibilityRules;
  sources?: SourcesConfig;
  /** Calculate from the archive only, with no CMS requests. */
  offline?: boolean;
  /** Also read every past season the feeds list. */
  fullHistory?: boolean;
  /** The time the run is for. Defaults to the archive's `pulledAt`; an archive
   *  that records none falls back to the build's own time. */
  now?: Date;
  /** A directory to keep each Locked Season's published files in between runs, reused
   *  while the season's archive and this package's code are unchanged. */
  cacheDir?: string;
  log?: (message: string) => void;
}

/** The published directories a run owns: a file in one that it doesn't make is removed. */
const PUBLISHED_DIRS = ['clubs', 'verdicts', 'seasons', 'competitions', PLAYER_COMPETITIONS_DIR];

const manifestFile = (archiveDir: string) => path.join(archiveDir, 'manifest.json');
const fixturesDir = (archiveDir: string) => path.join(archiveDir, 'fixtures');
const matchesDir = (archiveDir: string) => path.join(archiveDir, 'matches');
const laddersDir = (archiveDir: string) => path.join(archiveDir, 'ladders');
const laddersFile = (archiveDir: string, season: string) => path.join(laddersDir(archiveDir), seasonFile(season));

/** A season's archived ladders by competition id; none if they haven't been read. */
export function readSeasonLadders(archiveDir: string, season: string): SeasonLadders {
  const text = readText(laddersFile(archiveDir, season));
  return text ? parseSeasonLadders(text) : {};
}

export function readManifest(archiveDir: string): ArchiveManifest | null {
  return readJson<ArchiveManifest>(manifestFile(archiveDir));
}

const readSeasonText = (archiveDir: string, season: string) => ({
  fixturesText: readText(path.join(fixturesDir(archiveDir), seasonFile(season))),
  matchesText: readText(path.join(matchesDir(archiveDir), seasonFile(season))),
});

/** A season's archived fixtures and match records (those the CMS had). */
export function readSeason(archiveDir: string, season: string): { fixtures: FeedFixture[]; matches: MatchCentreData[] } {
  return parseSeason(readSeasonText(archiveDir, season));
}

function parseSeason({ fixturesText, matchesText }: ReturnType<typeof readSeasonText>): {
  fixtures: FeedFixture[];
  matches: MatchCentreData[];
} {
  return {
    fixtures: fixturesText ? parseSeasonFixtures(fixturesText) : [],
    matches: matchesText
      ? Object.values(parseSeasonMatches(matchesText)).flatMap((match) => (match ? [match] : []))
      : [],
  };
}

type MatchDetails = NonNullable<PublishedData['matchDetails']>;

/** A Locked Season's published files, and its match details to split by competition. */
const renderLockedSeason = (locked: LockedSeasonData, details: MatchDetails): LockedSeasonFiles => ({
  file: JSON.stringify(locked),
  players: JSON.stringify(lockedSeasonPlayerIndex(locked)),
  matches: JSON.stringify(details),
});

/** The files the nightly job publishes, by path under the published directory.
 *  `generatedAt` is the one field that differs between two runs over the same data.
 *  `lockedFiles` holds Locked Seasons' files already rendered, by slug. */
export function renderPublished(
  data: PublishedData,
  generatedAt: string,
  lockedFiles: ReadonlyMap<string, LockedSeasonFiles> = new Map(),
): Map<string, string> {
  const files = new Map<string, string>();
  files.set('fixtures.json', JSON.stringify({ season: data.season, fixtures: data.fixtures }));
  files.set('players.json', JSON.stringify(data.players));
  for (const [key, snapshot] of Object.entries(data.clubFiles)) {
    files.set(`clubs/${key}.json`, JSON.stringify({ ...snapshot, generatedAt }));
  }
  // Each club's verdicts as of this run, for readers that can't run the rules.
  for (const club of data.clubs) {
    const snapshot = data.clubFiles[club.key];
    if (!snapshot) continue;
    files.set(`verdicts/${club.key}.json`, JSON.stringify(publishedVerdicts(snapshot, data.fixtures, club, generatedAt)));
  }
  // Each club's crest from this season's ladders, for readers that list clubs.
  const ladders = (data.competitions?.files ?? []).filter((competition) => competition.season === data.season);
  const clubs = data.clubs.map((club) => {
    const crest = clubCrest(club, ladders);
    return crest ? { ...club, crest } : club;
  });
  files.set('index.json', JSON.stringify({ generatedAt, season: data.season, clubs }));
  const history = data.history ?? [];
  if (history.length > 0) {
    files.set(
      'seasons.json',
      JSON.stringify({
        seasons: history.map(({ season, slug, clubs, unplacedTeams }) => ({
          season,
          slug,
          clubs: clubs.length,
          unplacedTeams: unplacedTeams.length,
        })),
      }),
    );
  }
  // Each competition's ladder and fixtures, and the list of them by season.
  if (data.competitions) {
    files.set('competitions.json', JSON.stringify({ seasons: data.competitions.seasons }));
    for (const competition of data.competitions.files) {
      files.set(`competitions/${competition.id}.json`, JSON.stringify(competition));
    }
  }
  // Each published competition's match details, when it has any.
  for (const competition of data.competitions?.files ?? []) {
    const matches = data.matchDetails?.[competition.id];
    if (matches && Object.keys(matches).length > 0) {
      files.set(`competitions/${competition.id}.matches.json`, JSON.stringify({ id: competition.id, matches }));
    }
  }
  // Which competitions each player is in, for finding all their games.
  if (data.competitions) {
    const published = new Set(data.competitions.files.map((competition) => competition.id));
    const details = Object.entries(data.matchDetails ?? {}).filter(([id]) => published.has(id));
    for (const [shard, players] of playerCompetitionFiles(Object.fromEntries(details))) {
      files.set(`${PLAYER_COMPETITIONS_DIR}/${shard}.json`, JSON.stringify(players));
    }
  }
  // One file a season, and its player index. A Locked Season doesn't change, so neither
  // carries a time.
  for (const locked of history) {
    const { file, players } = lockedFiles.get(locked.slug) ?? renderLockedSeason(locked, {});
    files.set(`seasons/${locked.slug}.json`, file);
    files.set(`seasons/${locked.slug}.players.json`, players);
  }
  return files;
}

/** Calculates the published data from the archive alone. */
export function publishFromArchive(
  archiveDir: string,
  rules: EligibilityRules,
  now: Date,
): PublishedData {
  return publishWithCache(archiveDir, rules, now).data;
}

/** `publishFromArchive`, reusing and refreshing the Locked Seasons kept in `cacheDir`, if
 *  given. Returns the Locked Seasons' files too, rendered, so they aren't rendered twice. */
function publishWithCache(
  archiveDir: string,
  rules: EligibilityRules,
  now: Date,
  cacheDir?: string,
  log: (message: string) => void = () => {},
): { data: PublishedData; lockedFiles: Map<string, LockedSeasonFiles> } {
  const manifest = readManifest(archiveDir);
  if (!manifest) throw new Error(`No archive at ${archiveDir}: run without --offline first.`);
  const { fixtures, matches } = readSeason(archiveDir, manifest.currentSeason);
  const lockedFiles = new Map<string, LockedSeasonFiles>();
  const keys: { slug: string; key: string }[] = [];
  const reused: string[] = [];
  const lockedDetails: MatchDetails[] = [];
  const history = lockedSeasons(manifest).map((season) => {
    const text = readSeasonText(archiveDir, season);
    if (!cacheDir) {
      const parsed = parseSeason(text);
      const locked = buildLockedSeason(parsed.fixtures, parsed.matches, season, now);
      lockedDetails.push(competitionMatchDetails(locked.fixtures, parsed.matches));
      return locked;
    }
    const slug = seasonSlug(season);
    const key = lockedSeasonKey(season, text.fixturesText ?? '', text.matchesText ?? '');
    keys.push({ slug, key });
    const cached = readCachedSeason(cacheDir, slug, key);
    if (cached) {
      reused.push(season);
      lockedFiles.set(slug, cached);
      lockedDetails.push(JSON.parse(cached.matches) as MatchDetails);
      return JSON.parse(cached.file) as LockedSeasonData;
    }
    const parsed = parseSeason(text);
    const locked = buildLockedSeason(parsed.fixtures, parsed.matches, season, now);
    const details = competitionMatchDetails(locked.fixtures, parsed.matches);
    lockedDetails.push(details);
    const files = renderLockedSeason(locked, details);
    writeCachedSeason(cacheDir, slug, key, files);
    lockedFiles.set(slug, files);
    return locked;
  });
  if (cacheDir) {
    pruneCache(cacheDir, keys);
    log(`Locked Seasons: ${reused.length} of ${history.length} reused from ${cacheDir}`);
  }
  const current = buildPublished(fixtures, matches, rules, now);
  // A competition id is unique across seasons; should one repeat, the newest season's wins,
  // as its competition file does.
  const matchDetails = Object.assign({}, ...[...lockedDetails].reverse(), current.matchDetails) as MatchDetails;
  const data: PublishedData = { ...current, history, matchDetails };
  data.competitions = publishCompetitions(data, (season) => readSeasonLadders(archiveDir, season), now);
  return { data, lockedFiles };
}

/** Writes the published files, changing only those whose content changed: a
 *  differing `generatedAt` alone doesn't count as a change. */
export function writePublished(publishedDir: string, files: Map<string, string>): boolean {
  let changed = false;
  const keep = new Map(PUBLISHED_DIRS.map((dir) => [dir, new Set<string>()]));
  for (const [name, content] of files) {
    if (name === 'index.json') continue;
    keep.get(path.posix.dirname(name))?.add(path.posix.basename(name));
    changed = writeIfChanged(path.join(publishedDir, name), content) || changed;
  }
  for (const [dir, names] of keep) {
    changed = prune(path.join(publishedDir, dir), names) > 0 || changed;
  }
  changed = writeIfChanged(path.join(publishedDir, 'index.json'), files.get('index.json') as string) || changed;
  return changed;
}

async function refreshArchive(
  archiveDir: string,
  manifest: ArchiveManifest | null,
  { sources = DEFAULT_SOURCES, fullHistory = false, now = new Date(), log = () => {} }: SnapshotOptions,
): Promise<ArchiveManifest> {
  const hash = createHash('sha256');
  hashFeedQueries((text) => hash.update(text));
  hashMatchCentreQueries((text) => hash.update(text));
  const fields = hash.digest('hex').slice(0, 12);
  const council: FeedSource = { id: sources.council.id, type: sources.council.type };
  // The newest result says which season is current; results come newest first.
  const firstPage = await fetchFeedPage(council, 0, 100, 'results');
  const latest = firstPage.reduce((max, fixture) => (fixture.season > max ? fixture.season : max), '');
  const from = refreshFrom(manifest, latest, { fields, fullHistory });
  const fieldsChanged = manifest !== null && manifest.fields !== fields;
  log(`Reading ${from ? `seasons from ${from}` : 'every season'}${fieldsChanged ? ' (fields changed)' : ''}`);

  // A new season, changed queries or a new week (from Sunday): read everything.
  const full =
    !manifest || fullHistory || fieldsChanged || from !== manifest.currentSeason || isFullReadDue(manifest.fullReadAt, now);
  let previous: Parameters<typeof discoverFixtures>[0]['previous'];
  if (!full) {
    const archived = manifest.seasons.filter((season) => season >= from).map((season) => readSeasonText(archiveDir, season));
    previous = {
      fixtures: archived.flatMap(({ fixturesText }) => (fixturesText ? parseSeasonFixtures(fixturesText) : [])),
      matches: new Map(archived.flatMap(({ matchesText }) => (matchesText ? Object.entries(parseSeasonMatches(matchesText)) : []))),
    };
  }
  log(full ? 'Full read' : 'Reading competitions now playing');

  const { fixtures, matches, clubIds, ladders } = await discoverFixtures({
    previous,
    sources,
    fromSeason: from,
    now,
    knownClubIds: manifest?.clubIds ?? [],
    log,
  });

  // Each refreshed season's files hold exactly this run's fixtures and records, so a
  // fixture dropped from every feed goes too. Locked seasons aren't touched.
  const refreshed = [...new Set(fixtures.map((fixture) => fixture.season))].sort();

  // Ladders for the refreshed seasons, and for any other season whose ladders haven't been
  // read with this query. All are read before anything is written, so a failure leaves
  // the archive as it was.
  const ladderHash = createHash('sha256');
  hashLadderQuery((text) => ladderHash.update(text));
  const ladderFields = ladderHash.digest('hex').slice(0, 12);
  const stale = (manifest?.seasons ?? []).filter(
    (season) =>
      !refreshed.includes(season) &&
      (manifest?.ladderFields !== ladderFields || readText(laddersFile(archiveDir, season)) === null),
  );
  const ladderSeasons = [
    ...refreshed.map((season) => ({ season, fixtures: fixtures.filter((fixture) => fixture.season === season) })),
    ...stale.map((season) => ({ season, fixtures: readSeason(archiveDir, season).fixtures })),
  ];
  const requests = ladderSeasons.flatMap((item) => ladderRequests(item.fixtures));
  // Discovery has read the refreshed seasons' ladders already.
  const unread = requests.filter(({ compId }) => !ladders.has(compId));
  log(`Reading ${unread.length} more ladders across ${ladderSeasons.length} seasons`);
  for (const [compId, ladder] of await fetchLadders(unread)) ladders.set(compId, ladder);
  for (const season of refreshed) {
    const seasonFixtures = fixtures.filter((fixture) => fixture.season === season);
    const seasonMatches: SeasonMatches = {};
    for (const fixture of seasonFixtures) {
      if (matches.has(fixture.id)) seasonMatches[fixture.id] = matches.get(fixture.id) ?? null;
    }
    const fixturesChanged = writeIfChanged(
      path.join(fixturesDir(archiveDir), seasonFile(season)),
      serializeSeasonFixtures(season, seasonFixtures),
    );
    // A read that comes back empty for a match the archive holds is kept as archived.
    const archivedText = readSeasonText(archiveDir, season).matchesText;
    const kept = keepRecordedMatches(seasonMatches, archivedText ? parseSeasonMatches(archivedText) : null);
    const matchesChanged = writeIfChanged(
      path.join(matchesDir(archiveDir), seasonFile(season)),
      serializeSeasonMatches(season, kept),
    );
    log(
      `${season}: ${seasonFixtures.length} fixtures, ${Object.keys(kept).length} match records${fixturesChanged || matchesChanged ? '' : ' (unchanged)'}`,
    );
  }
  for (const item of ladderSeasons) {
    const seasonLadders: SeasonLadders = Object.fromEntries(
      ladderRequests(item.fixtures).map(({ compId }) => [compId, ladders.get(compId) ?? null]),
    );
    const changed = writeIfChanged(laddersFile(archiveDir, item.season), serializeSeasonLadders(item.season, seasonLadders));
    const tables = Object.values(seasonLadders).filter(Boolean).length;
    log(`${item.season}: ${tables} ladders${changed ? '' : ' (unchanged)'}`);
  }

  return {
    fields,
    currentSeason: currentSeason(fixtures, now) || manifest?.currentSeason || latest,
    seasons: [...new Set([...(manifest?.seasons ?? []), ...refreshed])].sort(),
    clubIds,
    fullReadAt: full ? now.toISOString() : manifest?.fullReadAt,
    ladderFields,
    pulledAt: now.toISOString(),
  };
}

/** The nightly job: refresh the archive from the CMS (unless offline), then
 *  calculate the published files from it. Nothing is written until every request
 *  has succeeded, so a failed run leaves the previous data in place. */
export async function runSnapshot(options: SnapshotOptions): Promise<{ changed: boolean; season: string; clubs: number }> {
  const { archiveDir, publishedDir, rules = DEFAULT_RULES, offline = false, log = () => {} } = options;
  let manifest = readManifest(archiveDir);
  if (!offline) {
    manifest = await refreshArchive(archiveDir, manifest, options);
    writeIfChanged(manifestFile(archiveDir), `${JSON.stringify(manifest, null, 2)}\n`);
  }
  if (!manifest) throw new Error('No archive yet: run without --offline first.');
  // Calculated as of the last pull, so the same archive always gives the same data
  // once it records one. An archive from before `pulledAt` falls back to now.
  if (!options.now && !manifest.pulledAt) {
    log('No pulledAt in the archive: building as of now, so this build is not reproducible. Run a snapshot to record it.');
  }
  const now = options.now ?? (manifest.pulledAt ? new Date(manifest.pulledAt) : new Date());
  const { data, lockedFiles } = publishWithCache(archiveDir, rules, now, options.cacheDir, log);
  const changed = writePublished(publishedDir, renderPublished(data, now.toISOString(), lockedFiles));
  log(
    `Published ${data.season}: ${data.clubs.length} clubs, ${data.fixtures.length} fixtures${changed ? '' : ' (unchanged)'}` +
      ` (requests ${requestStats.requests}, rate-limit pauses ${rateLimitState.pauses})`,
  );
  return { changed, season: data.season, clubs: data.clubs.length };
}

export interface RefillOptions extends SnapshotPaths {
  rules?: EligibilityRules;
  /** Fixtures to read again, by id, in any season. */
  ids?: string[];
  /** Also read every played fixture the archive holds `null` for. */
  nullRecords?: boolean;
  now?: Date;
  cacheDir?: string;
  log?: (message: string) => void;
}

/** Reads only the matches asked for from the CMS and fills them into the archive, then
 *  calculates the published files again. It never reads the feeds or ladders, so it takes
 *  seconds, and a record is only ever filled in: one the CMS answers with no lineup stays
 *  as the archive had it. Seasons already locked can be filled too, for a correction. */
export async function runRefill(options: RefillOptions): Promise<{ read: number; filled: string[]; changed: boolean }> {
  const { archiveDir, ids = [], nullRecords = false, now = new Date(), log = () => {} } = options;
  const manifest = readManifest(archiveDir);
  if (!manifest) throw new Error('No archive yet: run a full snapshot first.');
  const seasons = manifest.seasons.map((season) => {
    const { fixturesText, matchesText } = readSeasonText(archiveDir, season);
    return {
      season,
      fixtures: fixturesText ? parseSeasonFixtures(fixturesText) : [],
      matches: matchesText ? parseSeasonMatches(matchesText) : ({} as SeasonMatches),
    };
  });
  const known = new Set(seasons.flatMap(({ fixtures }) => fixtures.map((fixture) => fixture.id)));
  const unknown = ids.filter((id) => !known.has(id));
  if (unknown.length > 0) throw new Error(`Not in the archive's fixtures: ${unknown.join(', ')}`);

  const targets = seasons.map(({ fixtures, matches }) => fixturesToRefill(fixtures, matches, { ids, nullRecords }, now));
  const read = targets.reduce((sum, list) => sum + list.length, 0);
  log(`Reading ${read} match records`);
  // Nothing is written until every request has succeeded.
  const pulled = await fetchMatchRecords(targets.flat());
  const filled: string[] = [];
  seasons.forEach(({ season, matches }, index) => {
    const mine = new Map(targets[index].map((fixture) => [fixture.id, pulled.get(fixture.id) ?? null] as const));
    const next = fillMatchRecords(matches, mine);
    for (const [id, match] of Object.entries(next)) if (match !== matches[id]) filled.push(id);
    writeIfChanged(path.join(matchesDir(archiveDir), seasonFile(season)), serializeSeasonMatches(season, next));
  });
  log(`Filled ${filled.length} of ${read}${filled.length ? `: ${filled.join(', ')}` : ''}`);
  const result = await runSnapshot({ ...options, offline: true });
  return { read, filled, changed: result.changed };
}

export interface VerifyResult {
  ok: boolean;
  /** The time the published data was calculated for: its index's `generatedAt`. */
  asOf: string;
  /** Published files whose content differs from the recalculation. */
  different: string[];
  /** Files the recalculation makes that aren't published. */
  missing: string[];
  /** Published files the recalculation doesn't make. */
  extra: string[];
  checked: number;
}

/** Recalculates the published files from the archive and compares them with what
 *  is published. The calculation is a pure function of the archive, the rules and
 *  the time, and the published index records that time, so any difference means
 *  the archive, the rules or the code changed without the data being regenerated
 *  (or the published files were edited by hand). */
export function verifyPublished(options: SnapshotPaths & { rules?: EligibilityRules; now?: Date }): VerifyResult {
  const { archiveDir, publishedDir, rules = DEFAULT_RULES } = options;
  const index = readJson<{ generatedAt: string }>(path.join(publishedDir, 'index.json'));
  if (!index) throw new Error(`No published data at ${publishedDir}.`);
  const now = options.now ?? new Date(index.generatedAt);
  const expected = renderPublished(publishFromArchive(archiveDir, rules, now), index.generatedAt);

  const different: string[] = [];
  const missing: string[] = [];
  for (const [name, content] of expected) {
    const saved = readText(path.join(publishedDir, name));
    if (saved === null) missing.push(name);
    else if (withoutStamp(saved) !== withoutStamp(content)) different.push(name);
  }
  const extra = PUBLISHED_DIRS
    .flatMap((dir) => listJson(path.join(publishedDir, dir)).map((name) => `${dir}/${name}`))
    .filter((name) => !expected.has(name));
  return {
    ok: different.length + missing.length + extra.length === 0,
    asOf: index.generatedAt,
    different,
    missing,
    extra,
    checked: expected.size,
  };
}
