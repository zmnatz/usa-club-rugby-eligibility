import type { PublishedClient } from '@zmnatz/usa-club-rugby-data';
import { siteOrigin } from './pageMeta';
import { published } from './published';
import { type SitemapSource, sitemapEntries, splitSitemap } from './sitemap';

/** Fresh at the CDN for a year, which a deploy cuts short, like the pages (ADR 014). */
export const UNTIL_NEXT_DEPLOY = 'public, max-age=0, s-maxage=31536000';

type Reader = Pick<PublishedClient, 'clubs' | 'seasons' | 'season' | 'competitions' | 'index'>;

/** The day of the latest fixture on or before `generatedAt`, as YYYY-MM-DD, or null with none: a
 *  Locked Season's content is final from then. A fixture dated after the data was calculated
 *  is a typo in the record (2025-26 has one in the year 2926), not a match still to play. */
function lastMatchDay(fixtures: { dateTime: string }[], generatedAt: string): string | null {
  const until = Date.parse(generatedAt);
  const times = fixtures.map(({ dateTime }) => Date.parse(dateTime)).filter((time) => time <= until);
  return times.length ? new Date(Math.max(...times)).toISOString().slice(0, 10) : null;
}

/** The source from the published files: clubs, Locked Seasons and their clubs, competitions. */
export async function collectSitemapSource(client: Reader): Promise<SitemapSource> {
  const [clubs, seasons, competitionSeasons, { generatedAt }] = await Promise.all([
    client.clubs(),
    client.seasons(),
    client.competitions(),
    client.index(),
  ]);
  const lockedSeasons = await Promise.all(
    seasons.map(async ({ slug }) => {
      const file = await client.season(slug);
      return { slug, clubKeys: file.clubs.map((club) => club.key), lastmod: lastMatchDay(file.fixtures ?? [], generatedAt) };
    }),
  );
  return {
    clubKeys: clubs.map((club) => club.key),
    lockedSeasons,
    competitionSeasons,
  };
}

/** The parts of the sitemap and when the data was calculated, or null without a site origin. */
export async function sitemapParts(client: Reader = published) {
  const origin = siteOrigin();
  if (!origin) return null;
  const [{ generatedAt }, source] = await Promise.all([client.index(), collectSitemapSource(client)]);
  return { origin, generatedAt, parts: splitSitemap(sitemapEntries(source, generatedAt)) };
}
