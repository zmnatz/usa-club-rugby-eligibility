import { clubsInCompetitions, playingCompetitions } from './activity.ts';
import { fetchMatchRecords, matchesToRead } from './archive.ts';
import {
  CLUB_FEED_BATCH_SIZE,
  CLUB_PAGE_SIZE,
  clubIdsFromMatches,
  type FeedFixture,
  type FeedSource,
  fetchFeeds,
  keepCompetitions,
  mergeFeeds,
} from './feeds.ts';
import { type CompLadder, fetchLadders, ladderRequests } from './ladders.ts';
import { isClubSide } from './clubFixtures.ts';
import {
  aggregatePlayerHistory,
  fetchMatchCentre,
  fetchMatches,
  type FetchMatchesOptions,
  type MatchCentreData,
} from './playerHistory.ts';
import { markForfeits } from './forfeit.ts';
import { buildParticipationSnapshot, type ParticipationSnapshot } from './snapshot.ts';
import { DEFAULT_SOURCES, type SourcesConfig } from './sources.ts';
import type { Club, PlayerRow } from './types.ts';

// Live pulls from the Rugby Xplorer CMS. Every request goes through the shared
// rate-limit gate in api.ts (about 500 requests at once, then about 4 a second), so
// prefer the published data (published.ts) unless you need something it lacks.

/** Club feeds lead to more clubs; a few rounds reach every club with a result. */
export const MAX_DISCOVERY_ROUNDS = 5;

export interface DiscoverOptions {
  sources?: SourcesConfig;
  /** The earliest season to read, e.g. "2026/2027". '' reads every season the feeds list. */
  fromSeason: string;
  now?: Date;
  /** Club ids found on an earlier run, so their feeds are read from the first round. */
  knownClubIds?: Iterable<number>;
  /** Match records already in hand, which aren't requested again. */
  knownMatches?: Map<string, MatchCentreData | null>;
  /** An earlier run's fixtures and records. Given, only competitions now playing are
   *  asked about: a known club in none of them isn't read, and the others' fixtures
   *  and records are carried over. */
  previous?: { fixtures: FeedFixture[]; matches: Map<string, MatchCentreData | null> };
  log?: (message: string) => void;
}

export interface Discovery {
  fixtures: FeedFixture[];
  /** A record for every played fixture; null where the CMS has none. */
  matches: Map<string, MatchCentreData | null>;
  clubIds: number[];
  /** Each competition's ladder, by competition id; null where it has no table. */
  ladders: Map<string, CompLadder | null>;
}

/** The pull behind the nightly job: the council and union feeds define which
 *  competitions are senior club, each competition's ladder and every played match's
 *  record name the clubs in it by their crests, and the own feed of each club with a
 *  match in one adds the fixtures the others miss.
 *  Repeats until no new club turns up. Throws if any request fails for good. */
export async function discoverFixtures({
  sources = DEFAULT_SOURCES,
  fromSeason,
  now = new Date(),
  knownClubIds = [],
  knownMatches = new Map(),
  previous,
  log = () => {},
}: DiscoverOptions): Promise<Discovery> {
  const council: FeedSource = { id: sources.council.id, type: sources.council.type };
  const base = [
    { label: 'Senior Club Council', source: council },
    ...sources.unions.map((union) => ({ label: union.name, source: { id: union.id, type: 'geographical-union' } })),
  ];
  const baseFeeds = await fetchFeeds(
    base.map(({ source }) => source),
    fromSeason,
  );
  baseFeeds.forEach((feed, i) => {
    if (feed.length === 0) log(`${base[i].label}: no fixtures`);
  });
  let fixtures = mergeFeeds(baseFeeds);
  const competitions = new Set(fixtures.map((fixture) => fixture.compId));
  log(`Council and ${sources.unions.length} union feeds: ${fixtures.length} fixtures in ${competitions.size} competitions`);

  const clubIds = new Set(knownClubIds);
  const known = new Set(clubIds);
  const readClubs = new Set<number>();
  const matches = new Map(knownMatches);
  let carried: FeedFixture[] = [];
  if (previous) {
    const playing = playingCompetitions([...fixtures, ...previous.fixtures], now);
    carried = previous.fixtures.filter((fixture) => fixture.season >= fromSeason && !playing.has(fixture.compId));
    for (const { id } of carried) {
      const record = previous.matches.get(id);
      if (record) matches.set(id, record);
    }
    log(`${playing.size} competitions playing; ${carried.length} fixtures in the others carried over`);
  }

  // Every competition's ladder, so a new one's clubs are found before they play.
  const ladders = await fetchLadders(ladderRequests(mergeFeeds([fixtures, carried])));

  for (let round = 1; round <= MAX_DISCOVERY_ROUNDS; round++) {
    // A carried fixture with no record in hand is still read. A fresh copy wins.
    const all = mergeFeeds([fixtures, carried]);
    const pending = matchesToRead(all, fromSeason, now).filter((fixture) => !matches.has(fixture.id));
    for (const [id, match] of await fetchMatchRecords(pending)) matches.set(id, match);
    const found = clubIdsFromMatches([...matches.values()].flatMap((match) => (match ? [match] : [])));
    for (const id of found) clubIds.add(id);

    // Only clubs with a match scheduled or played: a known club from an earlier
    // season is left alone.
    const current = mergeFeeds([fixtures, previous?.fixtures ?? []]).filter((fixture) => fixture.season >= fromSeason);
    const wanted = clubsInCompetitions(
      previous ? playingCompetitions(current, now) : new Set(current.map((fixture) => fixture.compId)),
      current,
      new Map([...(previous?.matches ?? []), ...matches]),
      ladders,
    );
    for (const id of wanted) clubIds.add(id);
    // A club this run's records turn up is read whatever it plays in.
    const toRead = [...clubIds].filter((id) => !readClubs.has(id) && (wanted.has(id) || !known.has(id)));
    log(`Round ${round}: ${pending.length} match records, ${toRead.length} club feeds to read`);
    if (toRead.length === 0) break;
    const clubFeeds = await fetchFeeds(
      toRead.map((id) => ({ id, type: 'club' })),
      fromSeason,
      { pageSize: CLUB_PAGE_SIZE, batchSize: CLUB_FEED_BATCH_SIZE },
    );
    for (const id of toRead) readClubs.add(id);
    const before = fixtures.length;
    fixtures = mergeFeeds([fixtures, ...clubFeeds.map((feed) => keepCompetitions(feed, competitions))]);
    log(`Club feeds added ${fixtures.length - before} fixtures`);
  }
  return { fixtures: mergeFeeds([fixtures, carried]), matches, clubIds: [...clubIds].sort((a, b) => a - b), ladders };
}

/** A scheduled fixture with what a match-centre request needs. */
export interface ScheduledFixture {
  id: string;
  compId: string;
  compName: string;
  season: string;
  dateTime: string;
  round?: string;
  status?: string;
  sourceType: string;
  homeTeam: { name: string; score: string };
  awayTeam: { name: string; score: string };
}

const isScored = (fixture: { homeTeam: { score: string }; awayTeam: { score: string } }) =>
  fixture.homeTeam.score !== '' && fixture.awayTeam.score !== '';

/** The league's played fixtures: every side, competition and season in the
 *  schedule. A fixture dated later can carry a placeholder score. */
export function leagueResults(
  schedule: ScheduledFixture[],
  now: Date = new Date(),
): ScheduledFixture[] {
  return schedule.filter((fixture) => isScored(fixture) && new Date(fixture.dateTime) <= now);
}

/** Pulls one club's latest-season participation live. The schedule comes from the
 *  nightly fixture list, and each played match's score and lineup from the CMS.
 *  Throws if any match can't be fetched, since a partial count could wrongly pass
 *  or fail a player. */
async function pullClubParticipation(
  club: Club,
  fixtures: ScheduledFixture[],
  fetchMatch: (fixture: ScheduledFixture) => Promise<MatchCentreData | null>,
  now: Date,
  pullOptions: FetchMatchesOptions,
  saved: ParticipationSnapshot | null,
): Promise<ParticipationSnapshot | null> {
  const started = fixtures.filter((fixture) => new Date(fixture.dateTime) <= now);
  const season = started.reduce((latest, fixture) => (fixture.season > latest ? fixture.season : latest), '');
  // Build on the snapshot when it covers this club and season; otherwise pull it all.
  const base =
    saved?.resultIds &&
    saved.season === season &&
    club.sides.every((side) => saved.rows.some((row) => row.teamName === side.teamName))
      ? saved
      : null;
  const involvesClub = (fixture: ScheduledFixture) =>
    isClubSide(club, fixture.homeTeam.name) || isClubSide(club, fixture.awayTeam.name);
  const isStartedClubFixture = (fixture: ScheduledFixture) =>
    fixture.season === season && fixture.status !== 'Postponed' && involvesClub(fixture);
  const known = new Set(base?.resultIds);
  // A result can be listed but still carry a gap: the CMS had no full record
  // when the snapshot was written. Re-read it while it's still a played fixture
  // in this season, so a late lineup can replace the gap.
  const scoredClubFixtureIds = new Set(
    started
      .filter((fixture) => isStartedClubFixture(fixture) && isScored(fixture))
      .map((fixture) => fixture.id),
  );
  const gapsToRePull = new Set(
    (base?.gaps ?? [])
      .filter((gap) => scoredClubFixtureIds.has(gap.fixtureId) && known.has(gap.fixtureId))
      .map((gap) => gap.fixtureId),
  );
  for (const id of gapsToRePull) known.delete(id);
  const own = started.filter((fixture) => isStartedClubFixture(fixture) && !known.has(fixture.id));
  // Every played fixture already has a result, so no requests are needed.
  if (base && own.length === 0) {
    return null;
  }
  const toFetch = own;

  const { matches, failed } = await fetchMatches(toFetch, fetchMatch, {
    concurrency: 2,
    // Someone is waiting and the snapshot is the fallback, so don't sit out a
    // rate limit here.
    stopOnFailure: true,
    ...pullOptions,
  });
  if (failed.length > 0) {
    throw new Error(`${failed.length} of ${toFetch.length} matches could not be fetched`);
  }

  // A lineup can be posted before kickoff, so only scored matches count. A gap
  // whose CMS record is still scored replaces the saved fixture; one that comes
  // back empty keeps its saved contribution and gap.
  const played = matches.filter((match) => isScored(match.fixture));
  const playedIds = new Set(played.map((match) => match.fixture.id));
  const replaced = new Set([...gapsToRePull].filter((id) => playedIds.has(id)));
  const results = markForfeits(
    own.filter(
      (fixture) =>
        (!gapsToRePull.has(fixture.id) || replaced.has(fixture.id)) &&
        (playedIds.has(fixture.id) || isScored(fixture)),
    ),
    played,
  );

  const pulled: ParticipationSnapshot = {
    ...buildParticipationSnapshot(aggregatePlayerHistory(played).values(), results, now),
    season,
  };
  return base ? addParticipation(withoutFixtures(base, replaced), pulled) : pulled;
}

/** Drops fixtures whose corrected records were pulled, so their old rows and
 *  gaps are replaced rather than added to. */
function withoutFixtures(snapshot: ParticipationSnapshot, ids: Set<string>): ParticipationSnapshot {
  const rows = snapshot.rows.flatMap((row) => {
    const removed = Object.entries(row.rounds).filter(([fixtureId]) => ids.has(fixtureId));
    if (removed.length === 0) return [row];
    let { appearances, played, substitute } = row;
    for (const [, round] of removed) {
      if (round === 'Start') {
        appearances -= 1;
        played -= 1;
      } else if (round === 'Sub') {
        appearances -= 1;
        substitute -= 1;
      }
    }
    const rounds = Object.fromEntries(
      Object.entries(row.rounds).filter(([fixtureId]) => !ids.has(fixtureId)),
    );
    return Object.keys(rounds).length === 0 ? [] : [{ ...row, appearances, played, substitute, rounds }];
  });
  return {
    ...snapshot,
    resultIds: (snapshot.resultIds ?? []).filter((id) => !ids.has(id)),
    rows,
    gaps: snapshot.gaps.filter((gap) => !ids.has(gap.fixtureId)),
  };
}

/** Adds newly pulled matches to a snapshot's totals. */
function addParticipation(
  base: ParticipationSnapshot,
  pulled: ParticipationSnapshot,
): ParticipationSnapshot {
  const key = (row: PlayerRow) => `${row.teamName}\0${row.competition}\0${row.playerId}`;
  const rows = new Map(base.rows.map((row) => [key(row), row]));
  for (const row of pulled.rows) {
    const existing = rows.get(key(row));
    rows.set(
      key(row),
      existing
        ? {
            ...existing,
            appearances: existing.appearances + row.appearances,
            played: existing.played + row.played,
            substitute: existing.substitute + row.substitute,
            rounds: { ...existing.rounds, ...row.rounds },
          }
        : row,
    );
  }
  return {
    ...base,
    resultIds: [...(base.resultIds ?? []), ...(pulled.resultIds ?? [])],
    rows: [...rows.values()],
    gaps: [...base.gaps, ...pulled.gaps],
  };
}

/** A club's participation and where it came from. */
export interface ClubRecord {
  snapshot: ParticipationSnapshot;
  source: 'live' | 'saved';
  /** When the data was read or written, if known. */
  asOf?: string;
  /** True when this is the saved snapshot because a live pull failed. */
  liveFailed: boolean;
}

interface ClubRecordDeps {
  /** Pull from the CMS; otherwise use only the saved snapshot (dev and tests). */
  live: boolean;
  fixtures: ScheduledFixture[];
  fetchMatch: (fixture: ScheduledFixture) => Promise<MatchCentreData | null>;
  loadSaved: () => Promise<ParticipationSnapshot | null>;
  now?: Date;
  pullOptions?: FetchMatchesOptions;
}

export async function loadClubRecord(
  club: Club,
  { live, fixtures, fetchMatch, loadSaved, now = new Date(), pullOptions = {} }: ClubRecordDeps,
): Promise<ClubRecord> {
  let liveFailed = false;
  // A failed load only costs the head start when pulling live.
  const saved = await (live ? loadSaved().catch(() => null) : loadSaved());
  if (live) {
    try {
      const pulled = await pullClubParticipation(club, fixtures, fetchMatch, now, pullOptions, saved);
      if (pulled) {
        return { snapshot: pulled, source: 'live', asOf: now.toISOString(), liveFailed: false };
      }
    } catch {
      liveFailed = true;
    }
  }

  const hasClub = saved?.rows.some((row) => isClubSide(club, row.teamName));
  if (!saved || !hasClub) {
    throw new Error(`No saved match data for ${club.name}.`);
  }
  return { snapshot: saved, source: 'saved', asOf: saved.generatedAt, liveFailed };
}

/** One club's latest-season participation, counted from the CMS now. `fixtures` is
 *  the fixture list (published `fixtures.json` works), and `saved` an earlier
 *  snapshot to build on, such as the club's published file. */
export function fetchClubRecord(
  club: Club,
  fixtures: ScheduledFixture[],
  { saved = null, now = new Date() }: { saved?: ParticipationSnapshot | null; now?: Date } = {},
): Promise<ClubRecord> {
  return loadClubRecord(club, {
    live: true,
    fixtures,
    fetchMatch: fetchMatchCentre,
    loadSaved: async () => saved,
    now,
  });
}

export { fetchMatchRecords };
