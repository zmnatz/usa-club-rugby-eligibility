import { readStored } from './releaseNotes';

// A visitor's favorite clubs and players (ADR 029): kept on their device, in localStorage,
// not in the URL. They are a preference, like the "What's new" opt-out, not part of what a
// page shows: a shared link shows the same page to everyone.

/** The localStorage keys: a JSON array of club keys, and one of players, most recently added
 *  first. */
export const FAVORITES_KEY = 'favorite-clubs';
export const FAVORITE_PLAYERS_KEY = 'favorite-players';

/** At most this many of each, so the lists, and what the service worker keeps for them,
 *  stay small. */
export const MAX_FAVORITES = 20;

/** A favorite player. The name and the keys of their clubs are kept with the id, so the home
 *  page can list them, with their clubs, without loading the player index. */
export interface FavoritePlayer {
  id: string;
  name: string;
  clubs: string[];
}

function parseList(stored: string | null): unknown[] {
  if (!stored) return [];
  try {
    const value: unknown = JSON.parse(stored);
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

/** The club keys in what was stored, or none for anything else (missing, edited by hand). */
export function parseFavorites(stored: string | null): string[] {
  const keys = parseList(stored).filter((key): key is string => typeof key === 'string' && key.length > 0);
  return [...new Set(keys)].slice(0, MAX_FAVORITES);
}

/** The players in what was stored, each with an id and a name. */
export function parseFavoritePlayers(stored: string | null): FavoritePlayer[] {
  const seen = new Set<string>();
  const players: FavoritePlayer[] = [];
  for (const item of parseList(stored)) {
    const { id, name, clubs } = (item ?? {}) as Partial<FavoritePlayer>;
    if (typeof id !== 'string' || typeof name !== 'string' || !id || !name || seen.has(id)) continue;
    seen.add(id);
    const keys = Array.isArray(clubs) ? clubs.filter((key): key is string => typeof key === 'string' && key.length > 0) : [];
    players.push({ id, name, clubs: keys });
  }
  return players.slice(0, MAX_FAVORITES);
}

/** The list with the club added (first) or taken out. */
export function toggleFavorite(favorites: string[], key: string): string[] {
  return favorites.includes(key)
    ? favorites.filter((item) => item !== key)
    : [key, ...favorites].slice(0, MAX_FAVORITES);
}

/** The list with the player added (first) or taken out. */
export function toggleFavoritePlayer(favorites: FavoritePlayer[], player: FavoritePlayer): FavoritePlayer[] {
  return favorites.some((item) => item.id === player.id)
    ? favorites.filter((item) => item.id !== player.id)
    : [player, ...favorites].slice(0, MAX_FAVORITES);
}

/** The favorites that are clubs this season, in the order they were added. A club whose
 *  season hasn't started yet stays stored and comes back once it is listed. */
export function favoriteClubs<C extends { key: string }>(favorites: string[], clubs: C[]): C[] {
  const byKey = new Map(clubs.map((club) => [club.key, club]));
  return favorites.flatMap((key) => byKey.get(key) ?? []);
}

/** What the service worker is told, so it keeps these pages for offline: club keys and
 *  player ids, as stored on this device. */
export function storedFavorites(): { favorites: string[]; players: string[] } {
  return {
    favorites: parseFavorites(readStored(FAVORITES_KEY)),
    players: parseFavoritePlayers(readStored(FAVORITE_PLAYERS_KEY)).map((player) => player.id),
  };
}
