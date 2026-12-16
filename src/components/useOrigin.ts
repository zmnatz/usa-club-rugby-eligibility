import { useEffect, useState } from 'react';

/** The address the page is served from, e.g. "https://example.test", for links that need one
 *  (a `webcal:` link). Only the browser knows it, since a deploy preview has its own, so it
 *  is empty until then and the page renders without those links. */
export function useOrigin(): string {
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  return origin;
}

/** A `webcal:` link, which opens the calendar app, to an address on this origin. */
export const webcalHref = (origin: string, href: string): string | undefined =>
  origin ? `${origin.replace(/^https?:/, 'webcal:')}${href}` : undefined;
