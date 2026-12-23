import { useCallback, useSyncExternalStore } from 'react';
import { FAVORITES_KEY, parseFavorites, toggleFavorite } from '@/utils/favorites';
import { readStored, writeStored } from '@/utils/releaseNotes';

/** Sent on this tab when its own change is written; other tabs get the browser's `storage`. */
const CHANGED = 'favorites-changed';

/** Tells the service worker, which keeps the favorites' pages for offline (ADR 030). */
export const FAVORITES_MESSAGE = 'favorites';

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === FAVORITES_KEY) onChange();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(CHANGED, onChange);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGED, onChange);
  };
}

// A string, so React compares snapshots by value. The server and the first render in the
// browser have none, so the HTML matches; the list fills in once the page has loaded.
const read = () => readStored(FAVORITES_KEY) ?? '';
const none = () => '';

/** The visitor's favorite clubs, and a way to add or remove one. */
export function useFavorites(): [favorites: string[], toggle: (key: string) => void] {
  const stored = useSyncExternalStore(subscribe, read, none);
  const toggle = useCallback((key: string) => {
    const next = toggleFavorite(parseFavorites(read()), key);
    writeStored(FAVORITES_KEY, next.length > 0 ? JSON.stringify(next) : null);
    window.dispatchEvent(new Event(CHANGED));
    navigator.serviceWorker?.controller?.postMessage({ type: FAVORITES_MESSAGE, favorites: next });
  }, []);
  return [parseFavorites(stored), toggle];
}
