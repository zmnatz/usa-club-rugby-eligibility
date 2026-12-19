import { existsSync } from 'node:fs';
import path from 'node:path';
import { createPublishedClient, httpReader, type PublishedSeasonFile } from '@zmnatz/usa-club-rugby-data';
import { fsReader } from '@zmnatz/usa-club-rugby-data/node';
import { lockedSeasonsFirst } from './lockedSeasonReader';

// The nightly data for getStaticProps and getServerSideProps, at build time and in a page's
// function when it is rendered on request: the package's own client, caching every file it
// reads for the life of the process. Never import this from code that runs in the browser.
//
// The build, `next start` and `next dev` read public/data from disk. A deployed function
// reads the files from its own deploy on the CDN, at the permalink the build recorded in
// PUBLISHED_DATA_URL, except the Locked Seasons' files, which it carries (ADR 024): they never
// change, and downloading them whole on every cold start was most of the site's bandwidth.

export type { PublishedClub, PublishedIndex, PublishedSeason } from '@zmnatz/usa-club-rugby-data';

const DATA_DIR = path.join(process.cwd(), 'public', 'data');
const DATA_URL = process.env.PUBLISHED_DATA_URL;

const onDisk = existsSync(path.join(DATA_DIR, 'index.json'));

const carriesLockedSeasons = existsSync(path.join(DATA_DIR, 'seasons'));

export const published = createPublishedClient({
  read:
    onDisk || !DATA_URL
      ? fsReader(DATA_DIR)
      : carriesLockedSeasons
        ? lockedSeasonsFirst(fsReader(DATA_DIR), httpReader({ baseUrl: DATA_URL }))
        : httpReader({ baseUrl: DATA_URL }),
});

/** A Locked Season's file by its slug, or null if no season by that slug is published.
 *  Only a published season's file is read, so a page's path can't name another file. */
export async function lockedSeason(slug: unknown): Promise<PublishedSeasonFile | null> {
  if (typeof slug !== 'string' || !(await published.seasons()).some((season) => season.slug === slug)) return null;
  return published.season(slug);
}
