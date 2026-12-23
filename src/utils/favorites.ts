// A visitor's favorite clubs (ADR 030): a list of club keys kept on their device, in
// localStorage, not in the URL. They are a preference, like the "What's new" opt-out, not
// part of what a page shows: a shared link shows the same page to everyone.

/** The localStorage key: a JSON array of club keys, most recently added first. */
export const FAVORITES_KEY = 'favorite-clubs';

/** At most this many, so the list, and what the service worker keeps for it, stays small. */
export const MAX_FAVORITES = 20;

/** The club keys in what was stored, or none for anything else (missing, edited by hand). */
export function parseFavorites(stored: string | null): string[] {
  if (!stored) return [];
  try {
    const value: unknown = JSON.parse(stored);
    if (!Array.isArray(value)) return [];
    const keys = value.filter((key): key is string => typeof key === 'string' && key.length > 0);
    return [...new Set(keys)].slice(0, MAX_FAVORITES);
  } catch {
    return [];
  }
}

/** The list with the club added (first) or taken out. */
export function toggleFavorite(favorites: string[], key: string): string[] {
  return favorites.includes(key)
    ? favorites.filter((item) => item !== key)
    : [key, ...favorites].slice(0, MAX_FAVORITES);
}

/** The favorites that are clubs this season, in the order they were added. A club whose
 *  season hasn't started yet stays stored and comes back once it is listed. */
export function favoriteClubs<C extends { key: string }>(favorites: string[], clubs: C[]): C[] {
  const byKey = new Map(clubs.map((club) => [club.key, club]));
  return favorites.flatMap((key) => byKey.get(key) ?? []);
}
