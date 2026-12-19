import { REPO_URL } from './paths';

export const RELEASES_URL = `${REPO_URL}/releases`;

export type { Release } from './changelog';

/** localStorage keys: the tag the visitor last closed the dialog on, and whether they turned
 *  the dialog off. */
export const SEEN_KEY = 'release-notes-seen';
export const DISABLED_KEY = 'release-notes-disabled';

/** Whether the dialog opens by itself: only for a release the visitor hasn't closed it on,
 *  and never once they've turned it off. */
export function shouldAutoOpen(latestTag: string, seenTag: string | null, disabled: boolean): boolean {
  return !disabled && latestTag !== seenTag;
}

/** localStorage can throw (blocked, full, private mode); the dialog then just works without memory. */
export function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Not remembered.
  }
}
