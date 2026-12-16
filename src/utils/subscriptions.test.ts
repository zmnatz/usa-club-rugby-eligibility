import { describe, expect, it } from 'bun:test';
import type { FeedFixture } from '@zmnatz/usa-club-rugby-data';
import { clubCalendarPath, clubFeedPath, sideFeedHref } from './paths';
import {
  buildClubFeed,
  buildCompetitionFeed,
  clubOwnFixtures,
  FEED_TYPES,
  findSide,
  requestOrigin,
  sendFeed,
  sideFixtures,
  sideSlug,
} from './subscriptions';

const fixture = (id: string, home: string, away: string, overrides: Partial<FeedFixture> = {}): FeedFixture => ({
  id,
  compId: 'c1',
  compName: '2027 Capital Men D3',
  season: '2026/2027',
  dateTime: '2026-12-05T15:00:00Z',
  round: 'Round 5',
  status: 'Result',
  sourceType: '2',
  homeTeam: { name: home, score: '24' },
  awayTeam: { name: away, score: '17' },
  ...overrides,
});

const club = {
  key: 'albany',
  name: 'Albany Knickerbockers',
  sides: [{ teamName: 'Albany MD3' }, { teamName: 'Albany WD1' }],
} as never;

const fixtures = [
  fixture('own', 'Albany MD3', 'Potomac MD3'),
  fixture('women', 'Hudson WD1', 'Albany WD1', { compId: 'c2' }),
  fixture('other', 'Potomac MD3', 'Hudson MD3'),
  fixture('ahead', 'Albany MD3', 'Hudson MD3', {
    status: 'Fixture',
    dateTime: '2027-01-09T15:00:00Z',
    homeTeam: { name: 'Albany MD3', score: '' },
    awayTeam: { name: 'Hudson MD3', score: '' },
  }),
];

const input = {
  club,
  fixtures,
  generatedAt: '2026-12-15T06:00:00Z',
  origin: 'https://example.test',
  competitionPaths: { c1: '/competition/2026-27/capital-men-d3' },
};

describe('feed paths', () => {
  it('sit under the club', () => {
    expect(clubFeedPath('albany')).toBe('/club/albany/feed');
    expect(clubCalendarPath('albany')).toBe('/club/albany/calendar');
  });
});

describe('a club feed', () => {
  it("is the fixtures its sides play, not every fixture in their divisions", () => {
    expect(clubOwnFixtures(fixtures, club).map((f) => f.id)).toEqual(['own', 'women', 'ahead']);
  });

  it('has an item for a known result, linked to its match page', () => {
    const rss = buildClubFeed({ ...input, kind: 'rss' });
    expect(rss).toContain('<title>Albany MD3 24–17 Potomac MD3</title>');
    expect(rss).toContain('<link>https://example.test/competition/2026-27/capital-men-d3/own/</link>');
    expect(rss).toContain('<title>Albany Knickerbockers</title>');
    expect(rss).toContain('href="https://example.test/club/albany/feed/"');
    expect(rss).not.toContain('Potomac MD3 24–17 Hudson MD3');
  });

  it('links a competition with no published page to Rugby Xplorer', () => {
    expect(buildClubFeed({ ...input, kind: 'rss' })).toContain('https://xplorer.rugby/');
  });

  it('is a valid empty feed for a club with no results yet', () => {
    const rss = buildClubFeed({ ...input, fixtures: [fixtures[3]], kind: 'rss' });
    expect(rss).toContain('<channel>');
    expect(rss).not.toContain('<item>');
  });

  it('has every fixture of its sides in the calendar, results with their score', () => {
    const ics = buildClubFeed({ ...input, kind: 'ics' });
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(ics).toContain('SUMMARY:Albany MD3 24–17 Potomac MD3');
    expect(ics).toContain('SUMMARY:Albany MD3 v Hudson MD3');
    expect(ics).toContain('URL:https://example.test/competition/2026-27/capital-men-d3/ahead/');
  });
});

describe('sending a feed', () => {
  const respond = () => {
    const headers: Record<string, string> = {};
    const res = {
      statusCode: 200,
      body: undefined as string | undefined,
      setHeader(name: string, value: string) {
        headers[name] = value;
      },
      end(body?: string) {
        this.body = body;
      },
    };
    return { res, headers };
  };

  it('sends the content type, caching and an ETag', () => {
    const { res, headers } = respond();
    sendFeed({ headers: {} }, res as never, '<rss/>', 'rss');
    expect(headers['Content-Type']).toBe(FEED_TYPES.rss);
    expect(headers['Cache-Control']).toBe('public, max-age=0, s-maxage=31536000');
    expect(headers.ETag).toMatch(/^"[0-9a-f]{40}"$/);
    expect(res.body).toBe('<rss/>');
    expect(FEED_TYPES.ics).toBe('text/calendar; charset=utf-8');
  });

  it('answers a reader that already has it with a 304', () => {
    const first = respond();
    sendFeed({ headers: {} }, first.res as never, 'BEGIN:VCALENDAR', 'ics');
    const again = respond();
    sendFeed({ headers: { 'if-none-match': first.headers.ETag } }, again.res as never, 'BEGIN:VCALENDAR', 'ics');
    expect(again.res.statusCode).toBe(304);
    expect(again.res.body).toBeUndefined();
  });
});

describe('requestOrigin', () => {
  it('reads the address the request came in on', () => {
    expect(requestOrigin({ headers: { host: 'localhost:3000' } })).toBe('http://localhost:3000');
    expect(requestOrigin({ headers: { host: 'internal', 'x-forwarded-host': 'example.test', 'x-forwarded-proto': 'https' } })).toBe(
      'https://example.test',
    );
  });
});

describe('a side feed', () => {
  const side = 'Albany MD3';

  it('names a side by its team name, URL-safe, and finds it again', () => {
    expect(sideSlug('Albany MD3')).toBe('albany-md3');
    expect(findSide(club, 'albany-md3')).toBe('Albany MD3');
    expect(findSide(club, 'albany-wd2')).toBeNull();
    expect(sideFeedHref('albany', 'feed', 'albany-md3')).toBe('/club/albany/feed/?side=albany-md3');
  });

  it("has only that team's fixtures, and the club's has the union of its sides'", () => {
    const sideIds = (name: string) => sideFixtures(fixtures, name).map((f) => f.id);
    expect(sideIds('Albany MD3')).toEqual(['own', 'ahead']);
    expect(sideIds('Albany WD1')).toEqual(['women']);
    expect(clubOwnFixtures(fixtures, club).map((f) => f.id).sort()).toEqual([...sideIds('Albany MD3'), ...sideIds('Albany WD1')].sort());
  });

  it("titles the feed with the side's team name and links to its own address", () => {
    const rss = buildClubFeed({ ...input, kind: 'rss', side });
    expect(rss).toContain('<title>Albany MD3</title>');
    expect(rss).toContain('href="https://example.test/club/albany/feed/?side=albany-md3"');
    expect(rss).not.toContain('Hudson WD1');
  });

  it('gives a game the same UID in the side and club calendar', () => {
    const uids = (ics: string) => ics.match(/^UID:.*$/gm) ?? [];
    const sideUids = uids(buildClubFeed({ ...input, kind: 'ics', side }));
    const clubUids = uids(buildClubFeed({ ...input, kind: 'ics' }));
    expect(sideUids.length).toBe(2);
    for (const uid of sideUids) expect(clubUids).toContain(uid);
  });

  it('is a valid empty feed for a side with no results yet', () => {
    const rss = buildClubFeed({ ...input, fixtures: [fixtures[3]], kind: 'rss', side: 'Albany WD1' });
    expect(rss).toContain('<channel>');
    expect(rss).not.toContain('<item>');
  });
});

describe('a competition feed', () => {
  const competition = (fixtureList: FeedFixture[], current = true) => ({
    name: '2027 Capital Men D3',
    season: '2026/2027',
    current,
    fixtures: fixtureList,
  });
  const base = { path: '/competition/2026-27/capital-men-d3', origin: 'https://example.test' };
  const night1 = { ...base, generatedAt: '2026-12-15T06:00:00Z' };
  const night2 = { ...base, generatedAt: '2026-12-16T06:00:00Z' };
  const before = [fixture('a', 'Albany MD3', 'Hudson MD3'), upcoming('b')];
  const after = [fixture('a', 'Albany MD3', 'Hudson MD3'), upcoming('b', { status: 'Result', homeTeam: { name: 'Albany MD3', score: '31' }, awayTeam: { name: 'Hudson MD3', score: '5' }, dateTime: '2026-12-15T15:00:00Z' })];
  function upcoming(id: string, overrides: Partial<FeedFixture> = {}) {
    return fixture(id, 'Albany MD3', 'Hudson MD3', {
      status: 'Fixture',
      dateTime: '2026-12-15T15:00:00Z',
      homeTeam: { name: 'Albany MD3', score: '' },
      awayTeam: { name: 'Hudson MD3', score: '' },
      ...overrides,
    });
  }

  it('covers every team, linking each match to its page', () => {
    const rss = buildCompetitionFeed({ ...night1, competition: competition(before), kind: 'rss' });
    expect(rss).toContain('<title>2027 Capital Men D3 2026/2027</title>');
    expect(rss).toContain('<link>https://example.test/competition/2026-27/capital-men-d3/a/</link>');
    expect(rss).toContain('href="https://example.test/competition/2026-27/capital-men-d3/feed/"');
    expect(rss).toContain('Updated nightly');
  });

  it('says a Locked Season is closed', () => {
    expect(buildCompetitionFeed({ ...night1, competition: competition(before, false), kind: 'rss' })).toContain('closed');
  });

  it('shows a new nightly score as a new item and an updated event with the same UID and a higher SEQUENCE', () => {
    const itemsOf = (rss: string) => rss.match(/<guid[^>]*>[^<]*<\/guid>/g) ?? [];
    const rss1 = buildCompetitionFeed({ ...night1, competition: competition(before), kind: 'rss' });
    const rss2 = buildCompetitionFeed({ ...night2, competition: competition(after), kind: 'rss' });
    expect(itemsOf(rss1)).toHaveLength(1);
    expect(itemsOf(rss2)).toHaveLength(2);

    const eventB = (ics: string) => ics.split('BEGIN:VEVENT').find((event) => event.includes('UID:b@')) ?? '';
    const ics1 = eventB(buildCompetitionFeed({ ...night1, competition: competition(before), kind: 'ics' }));
    const ics2 = eventB(buildCompetitionFeed({ ...night2, competition: competition(after), kind: 'ics' }));
    const field = (event: string, name: string) => event.match(new RegExp(`^${name}:(.*)$`, 'm'))?.[1] ?? '';
    expect(field(ics2, 'UID')).toBe(field(ics1, 'UID'));
    expect(Number(field(ics2, 'SEQUENCE'))).toBeGreaterThan(Number(field(ics1, 'SEQUENCE')));
    expect(field(ics1, 'SUMMARY')).toBe('Albany MD3 v Hudson MD3');
    expect(field(ics2, 'SUMMARY')).toBe('Albany MD3 31–5 Hudson MD3');
  });

  it('is a valid empty feed for a competition with no results yet', () => {
    const rss = buildCompetitionFeed({ ...night1, competition: competition([upcoming('b')]), kind: 'rss' });
    expect(rss).toContain('<channel>');
    expect(rss).not.toContain('<item>');
  });
});
