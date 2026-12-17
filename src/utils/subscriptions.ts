import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  buildCalendar,
  buildResultsFeed,
  type FeedFixture,
  type MatchDetail,
  type PublishedClub,
} from '@zmnatz/usa-club-rugby-data';
import { slugify } from './competitionSlugs';
import {
  clubCalendarPath,
  clubFeedPath,
  clubPath,
  competitionCalendarPath,
  competitionFeedPath,
  matchPath,
  pageHref,
  sideFeedHref,
} from './paths';

// RSS feeds and calendars for clubs (and, in time, sides and competitions): the data
// package builds the text from the published fixtures, and this serves it. Everything here
// is for getServerSideProps; the page's function writes the response itself.

export type FeedKind = 'rss' | 'ics';

export const FEED_TYPES: Record<FeedKind, string> = {
  rss: 'application/rss+xml; charset=utf-8',
  ics: 'text/calendar; charset=utf-8',
};

/** Fresh at the CDN for a year, which a deploy cuts short, like the pages (ADR 014); a
 *  reader always asks again and gets a 304 until the data changes. */
export const UNTIL_NEXT_DEPLOY = 'public, max-age=0, s-maxage=31536000';

/** The address a request came in on, e.g. "https://example.test", for the links in a feed. */
export function requestOrigin(req: Pick<IncomingMessage, 'headers'>): string {
  const forwarded = req.headers['x-forwarded-proto'];
  const proto = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() || 'http';
  const host = req.headers['x-forwarded-host'] ?? req.headers.host ?? 'localhost';
  return `${proto}://${Array.isArray(host) ? host[0] : host}`;
}

/** Writes a feed: its content type, caching and an ETag, and a 304 for a reader that has it. */
export function sendFeed(
  req: Pick<IncomingMessage, 'headers'>,
  res: Pick<ServerResponse, 'setHeader' | 'end' | 'statusCode'>,
  body: string,
  kind: FeedKind,
): void {
  const etag = `"${createHash('sha1').update(body).digest('hex')}"`;
  res.setHeader('Content-Type', FEED_TYPES[kind]);
  res.setHeader('Cache-Control', UNTIL_NEXT_DEPLOY);
  res.setHeader('ETag', etag);
  if (req.headers['if-none-match'] === etag) {
    res.statusCode = 304;
    res.end();
    return;
  }
  res.end(body);
}

/** The fixtures a club's sides play in, not every fixture in their divisions. */
export function clubOwnFixtures(fixtures: FeedFixture[], club: Pick<PublishedClub, 'sides'>): FeedFixture[] {
  const teams = new Set(club.sides.map((side) => side.teamName));
  return fixtures.filter((fixture) => teams.has(fixture.homeTeam.name) || teams.has(fixture.awayTeam.name));
}

/** A side's slug for `?side=`: its team name, URL-safe. */
export const sideSlug = (teamName: string): string => slugify(teamName);

/** The side of a club a slug names, or null when it names none (or, rarely, two). */
export function findSide(club: Pick<PublishedClub, 'sides'>, slug: string): string | null {
  const names = club.sides.map((side) => side.teamName).filter((name) => sideSlug(name) === slug);
  return names.length === 1 ? names[0] : null;
}

/** The fixtures one team plays in. */
export const sideFixtures = (fixtures: FeedFixture[], teamName: string): FeedFixture[] =>
  fixtures.filter((fixture) => fixture.homeTeam.name === teamName || fixture.awayTeam.name === teamName);

export interface ClubFeedInput {
  club: Pick<PublishedClub, 'key' | 'name' | 'sides'>;
  /** The season's fixtures, any club's. */
  fixtures: FeedFixture[];
  /** The published index's `generatedAt`. */
  generatedAt: string;
  origin: string;
  /** Each competition's path, by CMS id; a fixture in one with none links to Rugby Xplorer. */
  competitionPaths: Record<string, string>;
  kind: FeedKind;
  /** The team name of one of the club's sides, to cover only it. */
  side?: string;
  /** Played matches' records by fixture id, for their scoring events. */
  matches?: Record<string, MatchDetail>;
  /** The side's or club's crest. */
  image?: string | null;
}

/** A club's feed or calendar over every one of its sides, or over one of them. Event ids are
 *  the fixtures', so a game is the same event in the side's calendar and the club's. */
export function buildClubFeed({ club, fixtures, generatedAt, origin, competitionPaths, kind, side, matches = {}, image }: ClubFeedInput): string {
  const own = side ? sideFixtures(fixtures, side) : clubOwnFixtures(fixtures, club);
  const name = side ?? club.name;
  const selfPath = side
    ? sideFeedHref(club.key, kind === 'rss' ? 'feed' : 'calendar', sideSlug(side))
    : pageHref(kind === 'rss' ? clubFeedPath(club.key) : clubCalendarPath(club.key));
  const options = {
    title: name,
    link: `${origin}${pageHref(clubPath(club.key))}`,
    description: `${kind === 'rss' ? 'Results' : 'Fixtures'} for ${name} from Rugby Xplorer. Updated nightly, not as a match ends.`,
    image: image ?? undefined,
    generatedAt,
    selfUrl: `${origin}${selfPath}`,
    matchLink: (fixture: FeedFixture) => {
      const path = competitionPaths[fixture.compId];
      return path ? `${origin}${pageHref(matchPath(path, fixture.id))}` : null;
    },
    events: (fixture: FeedFixture) => matches[fixture.id]?.events,
  };
  return kind === 'rss' ? buildResultsFeed(own, options) : buildCalendar(own, options);
}

export interface CompetitionFeedInput {
  competition: { name: string; season: string; current: boolean; fixtures: FeedFixture[] };
  /** The competition's own path, e.g. "/competition/2026-27/mac-men-d1". */
  path: string;
  generatedAt: string;
  origin: string;
  kind: FeedKind;
  /** Played matches' records by fixture id, for their scoring events. */
  matches?: Record<string, MatchDetail>;
}

/** A competition's feed or calendar, across every team in it. A Locked Season's says it is
 *  closed; it is the same file until the next deploy either way. */
export function buildCompetitionFeed({ competition, path, generatedAt, origin, kind, matches = {} }: CompetitionFeedInput): string {
  const title = `${competition.name} ${competition.season}`;
  const status = competition.current ? 'Updated nightly, not as a match ends.' : 'This season is closed, so this will not change.';
  const options = {
    title,
    link: `${origin}${pageHref(path)}`,
    description: `${kind === 'rss' ? 'Results' : 'Fixtures'} in ${title} from Rugby Xplorer. ${status}`,
    generatedAt,
    selfUrl: `${origin}${pageHref(kind === 'rss' ? competitionFeedPath(path) : competitionCalendarPath(path))}`,
    matchLink: (fixture: FeedFixture) => `${origin}${pageHref(matchPath(path, fixture.id))}`,
    events: (fixture: FeedFixture) => matches[fixture.id]?.events,
  };
  return kind === 'rss' ? buildResultsFeed(competition.fixtures, options) : buildCalendar(competition.fixtures, options);
}
