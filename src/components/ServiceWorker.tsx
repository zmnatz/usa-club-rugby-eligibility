import { useEffect } from 'react';
import { storedFavorites } from '@/utils/favorites';

/** The tag the service worker refreshes the night's data under (see `public/sw.js`). */
const TAG = 'nightly-data';

/** At most this often, where the browser refreshes in the background. */
const TWELVE_HOURS = 12 * 60 * 60 * 1000;

interface PeriodicSync {
  register(tag: string, options: { minInterval: number }): Promise<void>;
}

/** Registers the service worker that keeps pages and the night's data on the device, so the
 *  site opens offline once installed (ADR 029). Only in a production build: in `next dev` a
 *  kept copy would hide a change. Renders nothing. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    (async () => {
      const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
      const ready = await navigator.serviceWorker.ready;
      // A visit: the worker fetches the night's data ahead if it changed, for a return visit,
      // the installed site or a visitor with favorites, whose pages it keeps for offline
      // (ADR 029).
      const installed =
        matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      ready.active?.postMessage({ type: TAG, installed, ...storedFavorites() });
      // Where the browser can (Chromium, for an installed site), keep it fresh in the background too.
      const periodicSync = (registration as ServiceWorkerRegistration & { periodicSync?: PeriodicSync }).periodicSync;
      if (!periodicSync) return;
      const permission = await navigator.permissions
        .query({ name: 'periodic-background-sync' as PermissionName })
        .catch(() => undefined);
      if (permission?.state === 'granted') await periodicSync.register(TAG, { minInterval: TWELVE_HOURS });
    })().catch(() => {
      // Without it the site works as before, online only.
    });
  }, []);
  return null;
}
