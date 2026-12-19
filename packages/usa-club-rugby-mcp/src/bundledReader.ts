import { MissingPublishedFile, type PublishedReader } from '@zmnatz/usa-club-rugby-data';
import { fsReader } from '@zmnatz/usa-club-rugby-data/node';

// A Locked Season's files are final, so the package carries them. Only these are read
// from disk; everything else (the current season, competitions, the list of seasons) goes
// to `fallback`, so a season published after this release is still found.
const LOCKED_SEASON_FILE = /^seasons\/[\w-]+(\.players)?\.json$/;

/** Reads a Locked Season's files from `dir` when it holds them, and anything else from `fallback`. */
export function bundledReader(dir: string, fallback: PublishedReader): PublishedReader {
  const bundled = fsReader(dir);
  return async (file) => {
    if (LOCKED_SEASON_FILE.test(file)) {
      try {
        return await bundled(file);
      } catch (error) {
        if (!(error instanceof MissingPublishedFile)) throw error;
      }
    }
    return fallback(file);
  };
}
