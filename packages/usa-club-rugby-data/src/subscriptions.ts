import { fixtureNote } from './competitions.ts';
import { type FeedFixture, isResult } from './feeds.ts';
import type { MatchEvent } from './matchDetail.ts';
import { matchUrl } from './rugbyXplorer.ts';

// Subscribable forms of the published fixtures: an RSS 2.0 feed of results and an
// iCalendar file of every fixture. Pure functions of their input: the only clock is the
// published index's `generatedAt`, so one publish always gives the same text. Feeds are
// as fresh as the nightly data and say so; they make no request of their own.

/** The most items a results feed carries, newest first. */
export const MAX_FEED_ITEMS = 50;

/** One entry in an RSS channel. Not tied to a fixture, so other kinds of item can use it. */
export interface RssItem {
  /** Stable and unique, never a link someone could change. */
  guid: string;
  title: string;
  link: string;
  description: string;
  /** When it happened, as an ISO timestamp. */
  published?: string;
}

export interface RssChannel {
  title: string;
  link: string;
  description: string;
  /** The published index's `generatedAt`, not the wall clock. */
  lastBuildDate: string;
  /** The feed's own address, for readers that want it (`atom:link rel="self"`). */
  selfUrl?: string;
  /** The address of a picture for the feed, e.g. a team's crest. */
  image?: string;
}

const xmlEscape = (text: string): string =>
  text
    // Characters XML 1.0 can't carry at all.
    // biome-ignore lint/suspicious/noControlCharactersInRegex: that is the point
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

/** RFC 822 date, e.g. "Sat, 12 Dec 2026 19:00:00 GMT". */
function rfc822(timestamp: string): string | null {
  const date = new Date(timestamp);
  return Number.isNaN(+date) ? null : date.toUTCString();
}

/** An RSS 2.0 document for a channel and its items, in the order given. */
export function buildRss(channel: RssChannel, items: RssItem[]): string {
  const built = rfc822(channel.lastBuildDate);
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    `<title>${xmlEscape(channel.title)}</title>`,
    `<link>${xmlEscape(channel.link)}</link>`,
    `<description>${xmlEscape(channel.description)}</description>`,
    '<language>en-us</language>',
    ...(built ? [`<lastBuildDate>${built}</lastBuildDate>`] : []),
    ...(channel.selfUrl
      ? [`<atom:link href="${xmlEscape(channel.selfUrl)}" rel="self" type="application/rss+xml"/>`]
      : []),
  ];
  if (channel.image) {
    lines.push(
      '<image>',
      `<url>${xmlEscape(channel.image)}</url>`,
      `<title>${xmlEscape(channel.title)}</title>`,
      `<link>${xmlEscape(channel.link)}</link>`,
      '</image>',
    );
  }
  for (const item of items) {
    const published = item.published ? rfc822(item.published) : null;
    lines.push(
      '<item>',
      `<title>${xmlEscape(item.title)}</title>`,
      `<link>${xmlEscape(item.link)}</link>`,
      `<guid isPermaLink="false">${xmlEscape(item.guid)}</guid>`,
      ...(published ? [`<pubDate>${published}</pubDate>`] : []),
      `<description>${xmlEscape(item.description)}</description>`,
      '</item>',
    );
  }
  lines.push('</channel>', '</rss>', '');
  return lines.join('\n');
}

export interface FixtureFeedOptions {
  /** The feed's or calendar's name, e.g. a club's or competition's. */
  title: string;
  /** The page the feed is about. */
  link: string;
  /** What the feed holds and that it is as fresh as the nightly data. */
  description: string;
  /** The published index's `generatedAt`. */
  generatedAt: string;
  /** The feed's own address. */
  selfUrl?: string;
  /** The address of a picture for the feed or calendar, e.g. a team's crest. */
  image?: string;
  /** Where a fixture's page is, or null for none; without a page, the match in Rugby Xplorer. */
  matchLink?: (fixture: FeedFixture) => string | null;
  /** A played fixture's events from its Match Record, when it has one. Its scores are listed
   *  under the result. */
  events?: (fixture: FeedFixture) => MatchEvent[] | undefined;
  /** A fixture's venue, when known: the calendar's location. */
  venue?: (fixture: FeedFixture) => string | undefined;
}

const linkFor = (fixture: FeedFixture, options: FixtureFeedOptions): string =>
  options.matchLink?.(fixture) ?? matchUrl(fixture.id);

/** "Home 24–17 Away" for a result, "Home v Away" for any other fixture. */
function fixtureTitle(fixture: FeedFixture, result: boolean): string {
  const { homeTeam: home, awayTeam: away } = fixture;
  return result ? `${home.name} ${home.score}–${away.score} ${away.name}` : `${home.name} v ${away.name}`;
}

const dayAndTime = (dateTime: string): string =>
  `${new Date(dateTime).toLocaleString('en-US', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' })} UTC`;

function describe(fixture: FeedFixture): string {
  const parts = [fixture.compName, fixture.round, dayAndTime(fixture.dateTime), fixtureNote(fixture)];
  return parts.filter(Boolean).join(' · ');
}

/** One line a successful score, in the record's minute order, e.g. "12' Try: Ann Test
 *  (Albany MD3)". Missed kicks, cards and substitutions aren't listed. */
function scoringLines(fixture: FeedFixture, events: MatchEvent[] = []): string[] {
  return events
    .filter((event) => event.kind === 'score')
    .map(({ minute, type, player, side }) => {
      const team = side === 'home' ? fixture.homeTeam.name : side === 'away' ? fixture.awayTeam.name : '';
      return [minute ? `${minute}'` : '', player ? `${type}: ${player}` : type, team ? `(${team})` : '']
        .filter(Boolean)
        .join(' ');
    });
}

/** A reader shows an RSS description as HTML, so its lines are escaped and broken as HTML. */
const htmlLines = (lines: string[]): string =>
  lines.map((line) => line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')).join('<br/>');

/** An RSS feed of the fixtures with a recorded result, newest first, at most
 *  `MAX_FEED_ITEMS`. A fixture the site shows no score for isn't in it. */
export function buildResultsFeed(fixtures: FeedFixture[], options: FixtureFeedOptions): string {
  const now = new Date(options.generatedAt);
  const results = fixtures
    .filter((fixture) => isResult(fixture, now))
    .sort((a, b) => +new Date(b.dateTime) - +new Date(a.dateTime) || a.id.localeCompare(b.id))
    .slice(0, MAX_FEED_ITEMS);
  const items = results.map((fixture): RssItem => ({
    guid: fixture.id,
    title: fixtureTitle(fixture, true),
    link: linkFor(fixture, options),
    description: htmlLines([describe(fixture), ...scoringLines(fixture, options.events?.(fixture))]),
    published: fixture.dateTime,
  }));
  return buildRss(
    {
      title: options.title,
      link: options.link,
      description: options.description,
      lastBuildDate: options.generatedAt,
      selfUrl: options.selfUrl,
      image: options.image,
    },
    items,
  );
}

// ---- iCalendar (RFC 5545) ----

const CRLF = '\r\n';
const LINE_OCTETS = 75;
/** A match runs about this long; a calendar wants an end. */
const MATCH_DURATION = 'PT2H';

/** Escapes a TEXT value: backslash, semicolon, comma and newlines. */
function icsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
}

/** Folds a content line at 75 octets, never inside a character; each continuation starts
 *  with a space, which counts toward its 75. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = '';
  let size = 0;
  for (const char of line) {
    const width = encoder.encode(char).length;
    if (size + width > LINE_OCTETS) {
      out.push(current);
      current = ' ';
      size = 1;
    }
    current += char;
    size += width;
  }
  out.push(current);
  return out.join(CRLF);
}

/** "20261212T190000Z" from a timestamp, or null when it doesn't read. */
function icsUtc(timestamp: string): string | null {
  const date = new Date(timestamp);
  if (Number.isNaN(+date)) return null;
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** A revision number that rises with each change a fixture goes through, so a calendar app
 *  updates an event it has (same `UID`): 0 as scheduled, +1 once canceled, +1 once it has a
 *  score. The published data has no per-fixture history, so this counts the stages the
 *  fixture's state shows; it stays the same on the nights between. */
const sequence = (result: boolean, canceled: boolean): number => Number(canceled) + Number(result);

/** An iCalendar file of every fixture, past and future. The `UID` of an event is its
 *  fixture's id, the same in any calendar it appears in. */
export function buildCalendar(fixtures: FeedFixture[], options: FixtureFeedOptions): string {
  const now = new Date(options.generatedAt);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//USA Club Rugby Eligibility//Fixtures//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsText(options.title)}`,
    `X-WR-CALDESC:${icsText(options.description)}`,
    // RFC 7986. Calendar apps that don't know it ignore it.
    ...(options.image ? [`IMAGE;VALUE=URI;DISPLAY=BADGE:${options.image}`] : []),
  ];
  const sorted = [...fixtures].sort(
    (a, b) => +new Date(a.dateTime) - +new Date(b.dateTime) || a.id.localeCompare(b.id),
  );
  for (const fixture of sorted) {
    const start = icsUtc(fixture.dateTime);
    if (!start) continue;
    const result = isResult(fixture, now);
    const venue = options.venue?.(fixture);
    // Its own start, not the publish time, so an event's text doesn't change each night.
    lines.push(
      'BEGIN:VEVENT',
      `UID:${icsText(fixture.id)}@usa-club-rugby-eligibility`,
      `DTSTAMP:${start}`,
      `SEQUENCE:${sequence(result, fixture.status === 'Cancelled')}`,
      `DTSTART:${start}`,
      `DURATION:${MATCH_DURATION}`,
      `SUMMARY:${icsText(fixtureTitle(fixture, result))}`,
      `DESCRIPTION:${icsText(
        [
          [fixture.compName, fixture.round, fixtureNote(fixture)].filter(Boolean).join(' · '),
          ...(result ? scoringLines(fixture, options.events?.(fixture)) : []),
        ].join('\n'),
      )}`,
      ...(venue ? [`LOCATION:${icsText(venue)}`] : []),
      `URL:${linkFor(fixture, options)}`,
      ...(fixture.status === 'Cancelled' ? ['STATUS:CANCELLED'] : []),
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join(CRLF) + CRLF;
}
