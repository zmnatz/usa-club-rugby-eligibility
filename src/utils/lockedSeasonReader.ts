import { MissingPublishedFile, type PublishedReader } from '@zmnatz/usa-club-rugby-data';

// A Locked Season's published files never change, so a deploy's functions carry them
// (`outputFileTracingIncludes` in next.config.ts) instead of downloading them again, whole,
// on every cold start. Only these are read from disk; anything else, or a season the
// function doesn't carry, goes to `fallback`.
const LOCKED_SEASON_FILE = /^seasons\/[\w-]+(\.players)?\.json$/;

/** Reads a Locked Season's files from `local` when it has them, and anything else from `fallback`. */
export function lockedSeasonsFirst(local: PublishedReader, fallback: PublishedReader): PublishedReader {
  return async (file) => {
    if (LOCKED_SEASON_FILE.test(file)) {
      try {
        return await local(file);
      } catch (error) {
        if (!(error instanceof MissingPublishedFile)) throw error;
      }
    }
    return fallback(file);
  };
}
