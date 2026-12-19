import { XMLParser, XMLValidator } from 'fast-xml-parser';
import ICAL from 'ical.js';
import { describe, expect, it } from 'vitest';
import type { FeedFixture } from '../feeds.ts';
import { buildCalendar, buildResultsFeed, buildRss, foldLine, MAX_FEED_ITEMS } from '../subscriptions.ts';

const GENERATED = '2026-12-15T06:00:00Z';

const fixture = (id: string, overrides: Partial<FeedFixture> = {}): FeedFixture => ({
  id,
  compId: 'c1',
  compName: '2027 Capital Men D3',
  season: '2026/2027',
  dateTime: '2026-12-05T15:00:00Z',
  round: 'Round 5',
  status: 'Result',
  sourceType: '2',
  homeTeam: { name: "Albany Knick's & Co MD3", score: '24' },
  awayTeam: { name: 'Potomac, MD3', score: '17' },
  ...overrides,
});

const upcoming = (id: string, overrides: Partial<FeedFixture> = {}) =>
  fixture(id, {
    status: 'Fixture',
    dateTime: '2027-01-09T15:00:00Z',
    homeTeam: { name: 'Albany MD3', score: '' },
    awayTeam: { name: 'Potomac MD3', score: '' },
    ...overrides,
  });

const options = { title: 'Albany Knickerbockers', link: 'https://example.test/club/albany/', description: 'Nightly data.', generatedAt: GENERATED };

const events = (text: string) => {
  const calendar = new ICAL.Component(ICAL.parse(text));
  return calendar.getAllSubcomponents('vevent');
};

describe('buildResultsFeed', () => {
  const feed = (fixtures: FeedFixture[]) => buildResultsFeed(fixtures, options);

  it('is well-formed RSS 2.0 with the channel and an item per result, newest first', () => {
    const xml = feed([fixture('old', { dateTime: '2026-11-01T15:00:00Z' }), fixture('new'), upcoming('later')]);
    expect(XMLValidator.validate(xml)).toBe(true);
    const rss = new XMLParser({ ignoreAttributes: false }).parse(xml).rss;
    expect(rss['@_version']).toBe('2.0');
    expect(rss.channel.title).toBe('Albany Knickerbockers');
    expect(rss.channel.lastBuildDate).toBe('Tue, 15 Dec 2026 06:00:00 GMT');
    expect(rss.channel.item.map((item: { guid: { '#text': string } }) => item.guid['#text'])).toEqual(['new', 'old']);
    expect(rss.channel.item[0].guid['@_isPermaLink']).toBe('false');
  });

  it('titles a result with its score and escapes team names', () => {
    const xml = feed([fixture('new')]);
    expect(xml).toContain("<title>Albany Knick&apos;s &amp; Co MD3 24–17 Potomac, MD3</title>");
    const item = new XMLParser().parse(xml).rss.channel.item;
    expect(item.title).toBe("Albany Knick's & Co MD3 24–17 Potomac, MD3");
    expect(item.description).toContain('Round 5');
  });

  it('links the match page when the host has one, else Rugby Xplorer', () => {
    expect(buildResultsFeed([fixture('new')], { ...options, matchLink: (f) => `https://example.test/match/${f.id}/` })).toContain(
      '<link>https://example.test/match/new/</link>',
    );
    expect(feed([fixture('new')])).toContain('xplorer.rugby');
  });

  it('leaves out a fixture with no result, and is valid when there are none', () => {
    const xml = feed([upcoming('later'), upcoming('placeholder', { dateTime: '2026-12-01T00:00:00Z' })]);
    expect(xml).not.toContain('<item>');
    expect(XMLValidator.validate(xml)).toBe(true);
  });

  it('caps the items', () => {
    const many = Array.from({ length: MAX_FEED_ITEMS + 10 }, (_, i) => fixture(`m${i}`, { dateTime: new Date(Date.UTC(2026, 0, 1 + i)).toISOString() }));
    expect(feed(many).match(/<item>/g)).toHaveLength(MAX_FEED_ITEMS);
  });

  it('is the same text for the same input', () => {
    expect(feed([fixture('a'), fixture('b')])).toBe(feed([fixture('b'), fixture('a')]));
  });
});

describe('buildRss', () => {
  it('serves items that are not fixtures, and drops characters XML can not carry', () => {
    const xml = buildRss({ title: 'Changes', link: 'https://example.test/', description: 'd', lastBuildDate: GENERATED }, [
      { guid: 'night-1', title: 'A\u0001B', link: 'https://example.test/changes/', description: 'x' },
    ]);
    expect(XMLValidator.validate(xml)).toBe(true);
    expect(xml).toContain('<title>AB</title>');
  });
});

describe('buildCalendar', () => {
  it('is CRLF throughout, folded at 75 octets, and parses as iCalendar', () => {
    const text = buildCalendar([fixture('a', { compName: `${'Long competition name '.repeat(8)}ü–` })], options);
    expect(text).toMatch(/\r\n$/);
    expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    for (const line of text.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(events(text)).toHaveLength(1);
  });

  it('has an event for every fixture, a result with its score and an upcoming one without', () => {
    const [played, ahead] = events(buildCalendar([upcoming('ahead'), fixture('played')], options));
    expect(played.getFirstPropertyValue('summary')).toBe("Albany Knick's & Co MD3 24–17 Potomac, MD3");
    expect(played.getFirstPropertyValue('uid')).toBe('played@usa-club-rugby-eligibility');
    expect(ahead.getFirstPropertyValue('summary')).toBe('Albany MD3 v Potomac MD3');
    expect((played.getFirstPropertyValue('dtstart') as ICAL.Time).toJSDate().toISOString()).toBe('2026-12-05T15:00:00.000Z');
    expect(played.getFirstPropertyValue('description')).toContain('Round 5');
  });

  it('escapes commas and semicolons in text', () => {
    const text = buildCalendar([fixture('a')], { ...options, venue: () => 'Field 2; North, Albany' });
    expect(text).toContain('LOCATION:Field 2\\; North\\, Albany');
    expect(events(text)[0].getFirstPropertyValue('location')).toBe('Field 2; North, Albany');
  });

  it('marks a canceled fixture and has no location without a venue', () => {
    const [event] = events(buildCalendar([upcoming('c', { status: 'Cancelled' })], options));
    expect(event.getFirstPropertyValue('status')).toBe('CANCELLED');
    expect(event.getFirstProperty('location')).toBeNull();
  });

  it('keeps the UID when a score changes and raises SEQUENCE', () => {
    const before = events(buildCalendar([upcoming('a')], options))[0];
    const after = events(
      buildCalendar([fixture('a', { dateTime: '2027-01-09T15:00:00Z' })], { ...options, generatedAt: '2027-01-10T06:00:00Z' }),
    )[0];
    expect(after.getFirstPropertyValue('uid')).toBe(before.getFirstPropertyValue('uid'));
    const sequenceOf = (event: ICAL.Component) => Number(event.getFirstPropertyValue('sequence'));
    expect(sequenceOf(after)).toBeGreaterThan(sequenceOf(before));
    expect(after.getFirstPropertyValue('summary')).toContain('24–17');
  });

  it('raises SEQUENCE when a fixture is canceled', () => {
    const sequenceOf = (f: FeedFixture) =>
      Number(events(buildCalendar([f], options))[0].getFirstPropertyValue('sequence'));
    expect(sequenceOf(upcoming('c', { status: 'Cancelled' }))).toBeGreaterThan(sequenceOf(upcoming('c')));
  });

  it('leaves an event unchanged from one night to the next until its score arrives', () => {
    const night = (generatedAt: string) => buildCalendar([upcoming('a')], { ...options, generatedAt });
    expect(night('2027-01-02T06:00:00Z')).toBe(night('2027-01-03T06:00:00Z'));
  });

  it('is the same text for the same input, and independent of the order given', () => {
    const a = buildCalendar([fixture('a'), upcoming('b')], options);
    expect(buildCalendar([upcoming('b'), fixture('a')], options)).toBe(a);
  });

  it('skips a fixture whose date does not read', () => {
    expect(events(buildCalendar([fixture('a', { dateTime: '' })], options))).toHaveLength(0);
  });
});

describe('foldLine', () => {
  it('leaves a short line alone and never splits a character', () => {
    expect(foldLine('short')).toBe('short');
    const folded = foldLine(`X:${'é'.repeat(100)}`);
    expect(folded.replace(/\r\n /g, '')).toBe(`X:${'é'.repeat(100)}`);
  });
});

describe('scoring events', () => {
  const played = fixture('a', { homeTeam: { name: 'A & B', score: '7' }, awayTeam: { name: 'Potomac', score: '0' } });
  const scoring = {
    ...options,
    events: () => [
      { minute: '12', kind: 'score' as const, type: 'Try', player: 'Ann <Test>', side: 'home' as const },
      { kind: 'score' as const, type: 'Conversion', side: null },
      { minute: '20', kind: 'miss' as const, type: 'Penalty Goal Unsuccessful', side: 'away' as const },
      { minute: '30', kind: 'card' as const, type: 'Yellow Card', side: 'away' as const },
    ],
  };

  it('lists the successful scores under a result in the feed, as escaped HTML', () => {
    const { item } = new XMLParser().parse(buildResultsFeed([played], scoring)).rss.channel;
    expect(item.description).toContain("<br/>12' Try: Ann &lt;Test&gt; (A &amp; B)<br/>Conversion");
    expect(item.description).not.toContain('Penalty');
    expect(item.description).not.toContain('Yellow');
  });

  it('lists them in the calendar event, and not on a fixture still to play', () => {
    const [done, ahead] = events(buildCalendar([played, upcoming('b')], scoring)).map((event) =>
      String(event.getFirstPropertyValue('description')),
    );
    expect(done).toContain("\n12' Try: Ann <Test> (A & B)\nConversion");
    expect(ahead).not.toContain('Try');
  });
});

describe('a feed image', () => {
  const image = 'https://cdn.test/ru/team/1.png?v=2';

  it('is the RSS channel image and the calendar image', () => {
    const { channel } = new XMLParser().parse(buildResultsFeed([fixture('a')], { ...options, image })).rss;
    expect(channel.image.url).toBe(image);
    expect(buildCalendar([fixture('a')], { ...options, image }).replace(/\r\n /g, '')).toContain(`IMAGE;VALUE=URI;DISPLAY=BADGE:${image}`);
  });

  it('is left out without one', () => {
    expect(buildResultsFeed([fixture('a')], options)).not.toContain('<image>');
    expect(buildCalendar([fixture('a')], options)).not.toContain('IMAGE');
  });
});
