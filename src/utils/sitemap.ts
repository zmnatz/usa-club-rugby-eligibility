import type { CompetitionSeason } from '@zmnatz/usa-club-rugby-data';
import { competitionRoutes } from './competitionSlugs';
import {
  clubPath,
  competitionPath,
  competitionsPath,
  pageHref,
  seasonClubPath,
  seasonPath,
  seasonsPath,
  statsPath,
} from './paths';

// The sitemap: the pages a crawler would not otherwise find, since clubs and Locked Seasons
// are generated on first request. Players are left out: about 10,000 pages, each a cold render
// on a first crawl, and reachable from their club's page. Built from the published
// indexes, so it lists exactly what exists. The protocol allows 50,000 URLs and 50 MB a file,
// so a long list is split into parts under an index.
//
// `lastmod` is when a page's content last changed, not when the data was last calculated: a
// Locked Season's pages never change, so they carry the date of the season's last match, and
// the ones that can change carry the date the data was calculated. A date that moves for every
// page on every update teaches crawlers to ignore it and fetch everything again.

/** URLs in one sitemap file: well under the protocol's 50,000. */
export const MAX_SITEMAP_URLS = 40000;

/** What the sitemap is made from, from the published index files. */
export interface SitemapSource {
  clubKeys: string[];
  /** `lastmod` is the date of the season's last match (YYYY-MM-DD), or null when it had none. */
  lockedSeasons: { slug: string; clubKeys: string[]; lastmod: string | null }[];
  competitionSeasons: Pick<CompetitionSeason, 'slug' | 'current' | 'competitions'>[];
}

const STATIC_PAGES = ['/', '/competitions', seasonsPath, '/stats', '/unreported', '/methodology', '/assistants', '/support', '/changes', '/csv'];

/** A page in the sitemap and the day its content last changed (YYYY-MM-DD). */
export interface SitemapEntry {
  path: string;
  lastmod: string;
}

/** `lastmod` as the sitemap protocol writes a date. */
const lastmodOf = (generatedAt: string): string => new Date(generatedAt).toISOString().slice(0, 10);

/** The pages, with the trailing slash the site uses, in a stable order, each with when it last
 *  changed. Every one is a page the published data says exists. A Locked Season's pages, and its
 *  competitions', take the season's own date, never later than `generatedAt`; the rest take the
 *  day the data was calculated. */
export function sitemapEntries(source: SitemapSource, generatedAt: string): SitemapEntry[] {
  const calculated = lastmodOf(generatedAt);
  const sealed = new Map(
    source.lockedSeasons.map((season) => [
      season.slug,
      season.lastmod && season.lastmod < calculated ? season.lastmod : calculated,
    ]),
  );
  const entries: SitemapEntry[] = [];
  const add = (path: string, lastmod = calculated) => entries.push({ path: pageHref(path), lastmod });
  for (const path of STATIC_PAGES) entries.push({ path: path === '/' ? '/' : pageHref(path), lastmod: calculated });
  for (const key of source.clubKeys) add(clubPath(key));
  for (const season of source.lockedSeasons) {
    const lastmod = sealed.get(season.slug);
    add(seasonPath(season.slug), lastmod);
    add(statsPath(season.slug), lastmod);
    for (const key of season.clubKeys) add(seasonClubPath(season.slug, key), lastmod);
  }
  for (const season of source.competitionSeasons) {
    if (!season.current) add(competitionsPath(season.slug), sealed.get(season.slug));
  }
  for (const route of competitionRoutes(source.competitionSeasons)) {
    add(competitionPath(route.seasonSlug, route.slug), sealed.get(route.seasonSlug));
  }
  const seen = new Set<string>();
  return entries.filter(({ path }) => !seen.has(path) && seen.add(path));
}

const xmlEscape = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** The parts a list is split into, each under the limit. At least one, even when empty. */
export function splitSitemap<T>(items: T[], size = MAX_SITEMAP_URLS): T[][] {
  const parts: T[][] = [];
  for (let start = 0; start < items.length; start += size) parts.push(items.slice(start, start + size));
  return parts.length ? parts : [[]];
}

/** One sitemap file, each page with the day its content last changed. */
export function renderUrlset(origin: string, entries: SitemapEntry[]): string {
  const urls = entries.map(
    ({ path, lastmod }) => `<url><loc>${xmlEscape(origin + path)}</loc><lastmod>${lastmod}</lastmod></url>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/** Where part `n` (from 1) is. */
export const sitemapPartPath = (n: number): string => `/sitemaps/${n}.xml`;

/** The sitemap index, naming each part. Its date is when the data was last calculated. */
export function renderIndex(origin: string, parts: number, generatedAt: string): string {
  const lastmod = lastmodOf(generatedAt);
  const maps = Array.from(
    { length: parts },
    (_, i) => `<sitemap><loc>${xmlEscape(origin + sitemapPartPath(i + 1))}</loc><lastmod>${lastmod}</lastmod></sitemap>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${maps.join('\n')}\n</sitemapindex>\n`;
}

/** Crawlers asked to stay out entirely. A page's cost is its function running, mostly on its
 *  first request after a deploy (ADRs 014 to 016). These two made about 42,000 requests, about
 *  27,000 of them function invocations, in the week to 2026-12-19, and sent no visitors. Each
 *  name is the product token in the crawler's user agent. robots.txt is a request: a crawler
 *  that ignores it has to be stopped at the edge instead. */
export const BLOCKED_CRAWLERS = ['ShapBot', 'ExaSearchBot'];

/** robots.txt: the site is open except to `BLOCKED_CRAWLERS`, the data files and the feeds
 *  (which aren't pages) are not, and the sitemap is named when there is an origin to name it by. */
export function robotsTxt(origin: string): string {
  const lines = [
    ...BLOCKED_CRAWLERS.map((name) => `User-agent: ${name}`),
    'Disallow: /',
    '',
    'User-agent: *',
    'Allow: /',
    'Disallow: /data/',
    'Disallow: /club/*/feed/',
    'Disallow: /club/*/calendar/',
    'Disallow: /competition/*/*/feed/',
    'Disallow: /competition/*/*/calendar/',
  ];
  if (origin) lines.push('', `Sitemap: ${origin}/sitemap.xml`);
  return `${lines.join('\n')}\n`;
}
