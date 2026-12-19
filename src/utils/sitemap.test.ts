import { describe, expect, it } from 'bun:test';
import { createPublishedClient, memoryReader } from '@zmnatz/usa-club-rugby-data';
import {
  BLOCKED_CRAWLERS,
  MAX_SITEMAP_URLS,
  renderIndex,
  renderUrlset,
  robotsTxt,
  type SitemapSource,
  sitemapEntries,
  splitSitemap,
} from './sitemap';
import { collectSitemapSource } from './sitemapPage';

const source: SitemapSource = {
  clubKeys: ['nova', 'potomac'],
  lockedSeasons: [{ slug: '2025-26', clubKeys: ['nova'], lastmod: '2026-06-28' }],
  competitionSeasons: [
    { slug: '2026-27', current: true, competitions: [{ id: 'c1', name: '2027 Capital Men D3' }] },
    { slug: '2025-26', current: false, competitions: [{ id: 'c0', name: '2026 Capital Men D3' }] },
  ] as never,
};

const CALCULATED = '2026-12-15T06:00:00Z';

describe('sitemapEntries', () => {
  const entries = sitemapEntries(source, CALCULATED);
  const paths = entries.map((entry) => entry.path);
  const lastmodOf = (path: string) => entries.find((entry) => entry.path === path)?.lastmod;

  it('lists the site, clubs, seasons, competitions, each with a trailing slash', () => {
    expect(paths).toContain('/');
    expect(paths).toContain('/club/nova/');
    expect(paths).toContain('/season/2025-26/');
    expect(paths).toContain('/season/2025-26/nova/');
    expect(paths).toContain('/stats/2025-26/');
    expect(paths).toContain('/competitions/2025-26/');
    expect(paths).toContain('/competition/2026-27/capital-men-d3/');
    expect(paths.some((path) => path.startsWith('/player/'))).toBe(false);
    for (const path of paths) expect(path).toMatch(/\/$/);
  });

  it('lists only what the published data has: no club it does not name', () => {
    expect(paths).not.toContain('/club/unknown/');
    expect(paths).not.toContain('/season/2025-26/potomac/');
    expect(paths).not.toContain('/competitions/2026-27/');
  });

  it('has no repeats', () => {
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('dates what can change by when the data was calculated', () => {
    for (const path of ['/', '/club/nova/', '/stats/', '/competition/2026-27/capital-men-d3/', '/season/']) {
      expect(lastmodOf(path)).toBe('2026-12-15');
    }
  });

  it("dates a Locked Season's pages, and its competitions', by the season's last match, not the calculation", () => {
    for (const path of [
      '/season/2025-26/',
      '/season/2025-26/nova/',
      '/stats/2025-26/',
      '/competitions/2025-26/',
      '/competition/2025-26/capital-men-d3/',
    ]) {
      expect(lastmodOf(path)).toBe('2026-06-28');
    }
  });

  it('keeps a Locked Season page the same date when the data is recalculated', () => {
    const later = sitemapEntries(source, '2026-12-19T06:00:00Z');
    expect(later.find((entry) => entry.path === '/season/2025-26/nova/')?.lastmod).toBe('2026-06-28');
    expect(later.find((entry) => entry.path === '/club/nova/')?.lastmod).toBe('2026-12-19');
  });

  it('never dates a page after the calculation, or when a season had no match', () => {
    const early = sitemapEntries(
      { ...source, lockedSeasons: [{ slug: '2025-26', clubKeys: ['nova'], lastmod: '2027-01-01' }] },
      CALCULATED,
    );
    expect(early.find((entry) => entry.path === '/season/2025-26/')?.lastmod).toBe('2026-12-15');
    const none = sitemapEntries(
      { ...source, lockedSeasons: [{ slug: '2025-26', clubKeys: ['nova'], lastmod: null }] },
      CALCULATED,
    );
    expect(none.find((entry) => entry.path === '/season/2025-26/')?.lastmod).toBe('2026-12-15');
  });
});

describe('a sitemap split', () => {
  it('holds every URL under the limit, in order', () => {
    const list = Array.from({ length: MAX_SITEMAP_URLS * 2 + 5 }, (_, i) => `/p/${i}/`);
    const parts = splitSitemap(list);
    expect(parts).toHaveLength(3);
    for (const part of parts) expect(part.length).toBeLessThanOrEqual(MAX_SITEMAP_URLS);
    expect(parts.flat()).toEqual(list);
  });

  it('is one empty part for no URLs', () => {
    expect(splitSitemap([])).toEqual([[]]);
  });
});

describe('the sitemap files', () => {
  it("writes the protocol: a urlset of absolute locs, each with its own page's lastmod", () => {
    const xml = renderUrlset('https://example.test', [
      { path: '/club/nova/', lastmod: '2026-12-15' },
      { path: '/season/2025-26/a&b/', lastmod: '2026-06-28' },
    ]);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain('<url><loc>https://example.test/club/nova/</loc><lastmod>2026-12-15</lastmod></url>');
    expect(xml).toContain('https://example.test/season/2025-26/a&amp;b/</loc><lastmod>2026-06-28</lastmod>');
  });

  it('writes an index naming each part', () => {
    const xml = renderIndex('https://example.test', 2, '2026-12-15T06:00:00Z');
    expect(xml).toContain('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).toContain('<loc>https://example.test/sitemaps/1.xml</loc>');
    expect(xml).toContain('<loc>https://example.test/sitemaps/2.xml</loc>');
  });
});

describe('robotsTxt', () => {
  it('opens the site, closes the data and feeds, and names the sitemap with an origin', () => {
    const text = robotsTxt('https://example.test');
    expect(text).toContain('Allow: /');
    expect(text).toContain('Disallow: /data/');
    expect(text).toContain('Disallow: /club/*/feed/');
    expect(text).toContain('Sitemap: https://example.test/sitemap.xml');
  });

  it('names no sitemap without one', () => {
    expect(robotsTxt('')).not.toContain('Sitemap');
  });

  it('shuts the blocked crawlers out in a group of their own, ahead of the open one', () => {
    const text = robotsTxt('https://example.test');
    const groups = text.split('\n\n');
    expect(groups[0]).toBe(`${BLOCKED_CRAWLERS.map((name) => `User-agent: ${name}`).join('\n')}\nDisallow: /`);
    expect(groups[1]).toMatch(/^User-agent: \*\nAllow: \//);
    expect(BLOCKED_CRAWLERS).toEqual(['ShapBot', 'ExaSearchBot']);
  });
});

describe('collecting the source from published files', () => {
  const club = (key: string) => ({ key, name: key, sides: [] });
  const files = {
    'index.json': { generatedAt: '2026-12-15T06:00:00Z', season: '2026/2027', clubs: [club('nova'), club('potomac')] },
    'players.json': { generatedAt: '', season: '2026/2027', players: { p1: {}, p2: {} } },
    'seasons.json': { generatedAt: '', seasons: [{ season: '2025/2026', slug: '2025-26', clubs: 1, unplacedTeams: 0 }] },
    'seasons/2025-26.json': {
      season: '2025/2026',
      slug: '2025-26',
      clubs: [club('nova')],
      fixtures: [
        { dateTime: '2026-03-01T15:00:00Z' },
        { dateTime: '2026-06-28T18:30:00Z' },
        { dateTime: 'not a date' },
        { dateTime: '2926-04-25T15:00:00Z' }, // a typo in the record: after the data was calculated
      ],
    },
    'competitions.json': { generatedAt: '', seasons: [] },
  };

  it('lists every club, Locked Season club the files name, and no other', async () => {
    const client = createPublishedClient({ read: memoryReader(files) });
    const collected = await collectSitemapSource(client);
    expect(collected.clubKeys).toEqual(['nova', 'potomac']);
    expect(collected.lockedSeasons).toEqual([{ slug: '2025-26', clubKeys: ['nova'], lastmod: '2026-06-28' }]);
    const paths = sitemapEntries(collected, '2026-12-15T06:00:00Z').map((entry) => entry.path);
    expect(paths).toContain('/season/2025-26/nova/');
    expect(paths).not.toContain('/season/2025-26/potomac/');
  });
});
