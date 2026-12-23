import { type CompetitionSeason, isPlaceholderCrest, type PublishedCompetitionFile } from './competitions.ts';
import { type FeedFixture, isResult, sortFixtures } from './feeds.ts';
import type { CompLadder } from './ladders.ts';
import type { CompetitionLeaders } from './leaders.ts';
import type { PublishedPlayerHistory } from './playerCompetitions.ts';
import {
  createPublishedClient,
  httpReader,
  type PublishedClient,
  type PublishedClientOptions,
  type PublishedClub,
} from './published.ts';
import { parseTeamSide } from './teamSide.ts';

// "@zmnatz/usa-club-rugby-data/club": what one club's own website shows, for any club, from
// the published data. See ADR 030.

export { fetchLiveMatch, type LiveMatch, type LiveMatchFixture } from './liveMatch.ts';
export type { PublishedPlayerHistory } from './playerCompetitions.ts';

export interface ClubSiteOptions extends PublishedClientOptions {
  /** The club's key, as in its page's path on the eligibility site, e.g. "nova". */
  club: string;
  /** How long what has been read is kept before it is read again. 10 minutes by default. */
  maxAgeMs?: number;
  /** How long to wait for each file. 15 seconds by default. Not applied to `read`. */
  timeoutMs?: number;
}

export interface ClubSiteTeam {
  name: string;
  score: string;
  /** The team's crest, or its club's; empty when neither has one. */
  crest: string;
}

/** A published fixture with its teams' crests. */
export interface ClubSiteFixture extends Omit<FeedFixture, 'homeTeam' | 'awayTeam'> {
  homeTeam: ClubSiteTeam;
  awayTeam: ClubSiteTeam;
}

/** One season of the competitions a club plays in. */
export interface ClubSiteSeason {
  /** As the CMS names it, e.g. "2025/2026". */
  season: string;
  /** Every game in those competitions, whoever plays, in date order. */
  fixtures: ClubSiteFixture[];
  /** By competition id. A competition with no published table has none. */
  ladders: Record<string, CompLadder>;
}

export interface ClubStandings {
  /** When the data was last read from Rugby Xplorer. */
  generatedAt: string;
  /** The newest season with a result, or the newest if none has one. */
  defaultSeason: string;
  /** Newest first. */
  seasons: ClubSiteSeason[];
}

const DEFAULT_MAX_AGE_MS = 10 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 15 * 1000;

const clubNameOf = (teamName: string) => parseTeamSide(teamName)?.clubName;

/** Each team's crest: its own from any season's ladder, newest first, then its club's. */
function crestFinder(competitions: PublishedCompetitionFile[], clubs: PublishedClub[]): (teamName: string) => string {
  const byTeam = new Map<string, string>();
  const byClub = new Map<string, string>();
  const add = (crests: Map<string, string>, name: string | undefined, crest: string | undefined) => {
    if (name && crest && !isPlaceholderCrest(crest) && !crests.has(name)) crests.set(name, crest);
  };
  for (const { ladder } of competitions) {
    for (const { name, crest } of ladder?.ladderPools.flatMap((pool) => pool.teams) ?? []) {
      add(byTeam, name, crest);
      add(byClub, clubNameOf(name), crest);
    }
  }
  for (const { name, crest } of clubs) add(byClub, name, crest);
  return (teamName) => byTeam.get(teamName) ?? byClub.get(clubNameOf(teamName) ?? '') ?? '';
}

/** The published data for one club's website. Everything but `fetchLiveMatch` is for a
 *  server or a build: the files are large, and the published site doesn't let another
 *  site's pages read them. Reads are shared and kept for `maxAgeMs`; a failed one isn't
 *  kept, and rejects, so a page can keep showing the last copy it made. */
export function createClubSite({
  club: key,
  maxAgeMs = DEFAULT_MAX_AGE_MS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  read,
  baseUrl,
  fetch: fetcher = globalThis.fetch,
}: ClubSiteOptions) {
  let current: { client: PublishedClient; from: number } | undefined;

  // The client reads each file once, so a new one is how the data is read again.
  function client(): PublishedClient {
    if (!current || Date.now() - current.from > maxAgeMs) {
      const timed: typeof globalThis.fetch = Object.assign(
        (input: Parameters<typeof globalThis.fetch>[0], init?: RequestInit) =>
          fetcher(input, { ...init, signal: AbortSignal.timeout(timeoutMs) }),
        fetcher,
      );
      current = { client: createPublishedClient({ read: read ?? httpReader({ baseUrl, fetch: timed }) }), from: Date.now() };
    }
    return current.client;
  }

  /** `work`, done once per client. A failure isn't kept. */
  function shared<T>(work: (client: PublishedClient) => Promise<T>): () => Promise<T> {
    const done = new WeakMap<PublishedClient, Promise<T>>();
    return () => {
      const from = client();
      let pending = done.get(from);
      if (!pending) {
        pending = work(from);
        pending.catch(() => done.delete(from));
        done.set(from, pending);
      }
      return pending;
    };
  }

  const isClubs = ({ clubs }: PublishedCompetitionFile, teamName: string) => clubs[teamName] === key;

  // The files of every competition the club plays in, newest season first.
  const competitions = shared(async (from) => {
    const seasons: CompetitionSeason[] = await from.competitions();
    const listed = seasons.flatMap((season) => season.competitions);
    if (!listed.some(({ clubs }) => clubs)) {
      throw new Error("The published data doesn't list each competition's clubs: it needs publishing with 0.9.1 or later.");
    }
    const ids = listed.filter(({ clubs }) => clubs?.includes(key)).map(({ id }) => id);
    if (ids.length === 0) throw new Error(`No club "${key}" in the published competitions.`);
    return Promise.all(
      ids.map(async (id) => {
        const file = await from.competition(id);
        if (!file) throw new Error(`No published file for competition ${id}.`);
        return file;
      }),
    );
  });

  const league = shared(async (from) => {
    const [files, { generatedAt, clubs }] = await Promise.all([competitions(), from.index()]);
    const crestOf = crestFinder(files, clubs);
    const withCrests = (fixture: FeedFixture): ClubSiteFixture => ({
      ...fixture,
      homeTeam: { ...fixture.homeTeam, crest: crestOf(fixture.homeTeam.name) },
      awayTeam: { ...fixture.awayTeam, crest: crestOf(fixture.awayTeam.name) },
    });
    const names = [...new Set(files.map(({ season }) => season))].sort().reverse();
    const seasons = names.map((season): ClubSiteSeason => {
      const played = files.filter((file) => file.season === season);
      return {
        season,
        fixtures: sortFixtures(played.flatMap(({ fixtures }) => fixtures)).map(withCrests),
        ladders: Object.fromEntries(played.flatMap(({ id, ladder }) => (ladder ? [[id, ladder] as const] : []))),
      };
    });
    const now = new Date();
    const started = seasons.find(({ fixtures }) => fixtures.some((fixture) => isResult(fixture, now)));
    const standings: ClubStandings = { generatedAt, defaultSeason: (started ?? seasons[0]).season, seasons };
    const own = files.flatMap((file) =>
      file.fixtures.filter(({ homeTeam, awayTeam }) => isClubs(file, homeTeam.name) || isClubs(file, awayTeam.name)),
    );
    return { standings, own: sortFixtures(own).map(withCrests) };
  });

  const playerIds = shared(async (from) => {
    const found = await Promise.all(
      (await competitions()).map(async (file) => {
        const matches = await from.matches(file.id);
        return file.fixtures.flatMap(({ id, homeTeam, awayTeam }) => {
          if (!Object.hasOwn(matches, id)) return [];
          const { home, away } = matches[id].sheets;
          const sheets = [isClubs(file, homeTeam.name) && home, isClubs(file, awayTeam.name) && away];
          return sheets
            .flatMap((sheet) => (sheet ? [...sheet.starters, ...sheet.substitutes] : []))
            .filter((player) => player.id && !player.withheld)
            .map((player) => player.id);
        });
      }),
    );
    return [...new Set(found.flat())].sort();
  });

  return {
    /** Every season of the competitions the club plays in: each one's games and tables. */
    standings: async (): Promise<ClubStandings> => (await league()).standings,
    /** A season's scoring leaders by competition id, for the competitions that have any.
     *  Empty for a season the club has no competitions in. */
    async leaders(season: string): Promise<Record<string, CompetitionLeaders>> {
      const files = (await competitions()).filter((file) => file.season === season && file.leaders.games > 0);
      return Object.fromEntries(files.map(({ id, leaders }) => [id, leaders]));
    },
    /** The club's own games in every season, played or not, in date order. */
    fixtures: async (): Promise<ClubSiteFixture[]> => (await league()).own,
    /** The CMS id of everyone who has been on one of the club's team sheets, e.g. to build
     *  their pages ahead of time. */
    playerIds,
    /** Every recorded game and score of any player, with any club, or null when no team sheet
     *  names them. Reads only the competitions they've been in. */
    player: (id: string): Promise<PublishedPlayerHistory | null> => client().playerHistory(id),
  };
}

export type ClubSite = ReturnType<typeof createClubSite>;
