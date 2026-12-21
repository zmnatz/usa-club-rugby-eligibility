import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';

/** How long after the last letter the address is updated. */
const SETTLE_MS = 300;

/** Text typed in a search, kept in the URL as one query parameter, so Back returns to it and
 *  a link shares it. The box holds its own copy while it is typed in: the router answers a
 *  moment later, and a box that waited for it would drop letters on a phone's keyboard. */
export function useQueryText(param: string): [text: string, change: (next: string) => void] {
  const router = useRouter();
  const [text, setText] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The static HTML has no query, so the box starts empty and fills once the router reads it.
  const fromUrl = router.isReady ? router.query[param] : undefined;
  const given = typeof fromUrl === 'string' ? fromUrl : '';
  useEffect(() => {
    // Not while a change is waiting to be written, or the URL's older text would undo it.
    if (timer.current === undefined) setText(given);
  }, [given]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = undefined;
      const query = { ...router.query };
      delete query[param];
      if (next) query[param] = next;
      router.replace({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false });
    }, SETTLE_MS);
  };
  return [text, change];
}
