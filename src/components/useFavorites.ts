import { useCallback, useSyncExternalStore } from 'react';
import { sendEvent } from '@/utils/analyticsEvents';
import {
  FAVORITE_PLAYERS_KEY,
  FAVORITES_KEY,
  type FavoritePlayer,
  parseFavoritePlayers,
  parseFavorites,
  storedFavorites,
  toggleFavorite,
  toggleFavoritePlayer,
} from '@/utils/favorites';
import { readStored, writeStored } from '@/utils/releaseNotes';

/** Sent on this tab when its own change is written; other tabs get the browser's `storage`. */
const CHANGED = 'favorites-changed';

/** Tells the service worker, which keeps the favorites' pages for offline (ADR 029). */
export const FAVORITES_MESSAGE = 'favorites';

function subscribeTo(storageKey: string) {
  return (onChange: () => void) => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey) onChange();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener(CHANGED, onChange);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(CHANGED, onChange);
    };
  };
}

const subscribeClubs = subscribeTo(FAVORITES_KEY);
const subscribePlayers = subscribeTo(FAVORITE_PLAYERS_KEY);

// A string, so React compares snapshots by value. The server and the first render in the
// browser have none, so the HTML matches; the lists fill in once the page has loaded.
const readClubs = () => readStored(FAVORITES_KEY) ?? '';
const readPlayers = () => readStored(FAVORITE_PLAYERS_KEY) ?? '';
const none = () => '';

/** Writes a list, tells this tab's other readers, and tells the service worker. */
function save(storageKey: string, next: unknown[]) {
  writeStored(storageKey, next.length > 0 ? JSON.stringify(next) : null);
  window.dispatchEvent(new Event(CHANGED));
  navigator.serviceWorker?.controller?.postMessage({ type: FAVORITES_MESSAGE, ...storedFavorites() });
}

/** The visitor's favorite clubs, and a way to add or remove one. */
export function useFavorites(): [favorites: string[], toggle: (key: string) => void] {
  const stored = useSyncExternalStore(subscribeClubs, readClubs, none);
  const toggle = useCallback((key: string) => {
    const before = parseFavorites(readClubs());
    sendEvent({
      name: before.includes(key) ? 'remove_favorite' : 'add_favorite',
      params: { favorite_type: 'club', favorite_key: key },
    });
    save(FAVORITES_KEY, toggleFavorite(before, key));
  }, []);
  return [parseFavorites(stored), toggle];
}

/** The visitor's favorite players, and a way to add or remove one. */
export function useFavoritePlayers(): [favorites: FavoritePlayer[], toggle: (player: FavoritePlayer) => void] {
  const stored = useSyncExternalStore(subscribePlayers, readPlayers, none);
  const toggle = useCallback((player: FavoritePlayer) => {
    const before = parseFavoritePlayers(readPlayers());
    sendEvent({
      name: before.some((item) => item.id === player.id) ? 'remove_favorite' : 'add_favorite',
      params: { favorite_type: 'player', favorite_key: player.id },
    });
    save(FAVORITE_PLAYERS_KEY, toggleFavoritePlayer(before, player));
  }, []);
  return [parseFavoritePlayers(stored), toggle];
}
