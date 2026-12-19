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

/** URLs in one sitemap file: well under the protocol's 50,000. */
export const MAX_SITEMAP_URLS = 40000;

/** What the sitemap is made from, from the published index files. */
export interface SitemapSource {
  clubKeys: string[];
  lockedSeasons: { slug: string; clubKeys: string[] }[];
  competitionSeasons: Pick<CompetitionSeason, 'slug' | 'current' | 'competitions'>[];
}

const STATIC_PAGES = ['/', '/competitions', seasonsPath, '/stats', '/unreported', '/methodology', '/changes', '/csv'];

/** The paths, with the trailing slash the site uses, in a stable order. Every one is a page
 *  the published data says exists. */
export function sitemapPaths(source: SitemapSource): string[] {
  const paths = STATIC_PAGES.map((path) => (path === '/' ? '/' : pageHref(path)));
  for (const key of source.clubKeys) paths.push(pageHref(clubPath(key)));
  for (const season of source.lockedSeasons) {
    paths.push(pageHref(seasonPath(season.slug)), pageHref(statsPath(season.slug)));
    for (const key of season.clubKeys) paths.push(pageHref(seasonClubPath(season.slug, key)));
  }
  for (const season of source.competitionSeasons) {
    if (!season.current) paths.push(pageHref(competitionsPath(season.slug)));
  }
  for (const route of competitionRoutes(source.competitionSeasons)) {
    paths.push(pageHref(competitionPath(route.seasonSlug, route.slug)));
  }
  return [...new Set(paths)];
}

const xmlEscape = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

/** `lastmod` as the sitemap protocol writes a date. */
const lastmodOf = (generatedAt: string): string => new Date(generatedAt).toISOString().slice(0, 10);

/** The parts a list is split into, each under the limit. At least one, even when empty. */
export function splitSitemap(paths: string[], size = MAX_SITEMAP_URLS): string[][] {
  const parts: string[][] = [];
  for (let start = 0; start < paths.length; start += size) parts.push(paths.slice(start, start + size));
  return parts.length ? parts : [[]];
}

/** One sitemap file. `lastmod` is when the data was last calculated, so it changes only when the data does. */
export function renderUrlset(origin: string, paths: string[], generatedAt: string): string {
  const lastmod = lastmodOf(generatedAt);
  const urls = paths.map((path) => `<url><loc>${xmlEscape(origin + path)}</loc><lastmod>${lastmod}</lastmod></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

/** Where part `n` (from 1) is. */
export const sitemapPartPath = (n: number): string => `/sitemaps/${n}.xml`;

/** The sitemap index, naming each part. */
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
