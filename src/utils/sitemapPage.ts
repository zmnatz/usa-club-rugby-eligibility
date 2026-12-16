import type { PublishedClient } from '@zmnatz/usa-club-rugby-data';
import { siteOrigin } from './pageMeta';
import { published } from './published';
import { type SitemapSource, sitemapPaths, splitSitemap } from './sitemap';

/** Fresh at the CDN for a year, which a deploy cuts short, like the pages (ADR 014). */
export const UNTIL_NEXT_DEPLOY = 'public, max-age=0, s-maxage=31536000';

type Reader = Pick<PublishedClient, 'clubs' | 'seasons' | 'season' | 'competitions' | 'playerIndex' | 'index'>;

/** The source from the published files: clubs, Locked Seasons and their clubs, competitions
 *  and the current season's players. */
export async function collectSitemapSource(client: Reader): Promise<SitemapSource> {
  const [clubs, seasons, competitionSeasons, players] = await Promise.all([
    client.clubs(),
    client.seasons(),
    client.competitions(),
    client.playerIndex(),
  ]);
  const lockedSeasons = await Promise.all(
    seasons.map(async ({ slug }) => ({ slug, clubKeys: (await client.season(slug)).clubs.map((club) => club.key) })),
  );
  return {
    clubKeys: clubs.map((club) => club.key),
    lockedSeasons,
    competitionSeasons,
    playerIds: Object.keys(players.players),
  };
}

/** The parts of the sitemap and when the data was calculated, or null without a site origin. */
export async function sitemapParts(client: Reader = published) {
  const origin = siteOrigin();
  if (!origin) return null;
  const [{ generatedAt }, source] = await Promise.all([client.index(), collectSitemapSource(client)]);
  return { origin, generatedAt, parts: splitSitemap(sitemapPaths(source)) };
}
