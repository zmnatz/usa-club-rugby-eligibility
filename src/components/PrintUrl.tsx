import { useRouter } from 'next/router';
import { useOrigin } from './useOrigin';

/** The page's address, shown only on paper (`.print-url` in site.css), so a printout says where
 *  it came from. The origin is known only in the browser, so the static HTML carries the path. */
export function PrintUrl() {
  const { asPath } = useRouter();
  const origin = useOrigin();
  return <p className="print-url">{`${origin}${asPath.split('#')[0]}`}</p>;
}
