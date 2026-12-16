// What a page tells a link preview: its title and description, a canonical address and the
// Open Graph and Twitter tags. Pure, so it is tested without a page. The site's address comes
// from one setting, NEXT_PUBLIC_SITE_ORIGIN, set in Netlify at build time like the analytics
// id; without it the tags that need an absolute address are left out rather than wrong.

export interface MetaTag {
  /** `property` for Open Graph, `name` for the rest. */
  key: 'property' | 'name';
  name: string;
  content: string;
}

export interface PageMeta {
  title: string;
  description: string;
  /** The page's own absolute address, or null without a site origin. */
  canonical: string | null;
  tags: MetaTag[];
}

/** The configured origin ("https://example.test"), or '' when unset or not a plain http(s) one. */
export function siteOrigin(value: string | undefined = process.env.NEXT_PUBLIC_SITE_ORIGIN): string {
  if (!value) return '';
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : '';
  } catch {
    return '';
  }
}

/** A page's own path, without its query or fragment and with the trailing slash the site uses:
 *  the same page whatever filter or tab is open. */
export function canonicalPath(asPath: string): string {
  const path = asPath.split('#')[0].split('?')[0] || '/';
  return path.endsWith('/') ? path : `${path}/`;
}

/** A description is never empty: a page with nothing to say about itself says what the site is. */
const FALLBACK = 'NCS player eligibility for every USA Club Rugby senior club, from the Rugby Xplorer match record.';

/** The image a share shows: one neutral picture for the site, in public/. */
export const SHARE_IMAGE = '/share.png';

export function pageMeta({
  title,
  description,
  asPath,
  origin = siteOrigin(),
  type = 'website',
}: {
  title: string;
  description: string;
  asPath: string;
  origin?: string;
  type?: 'website' | 'article';
}): PageMeta {
  const text = description.trim() || FALLBACK;
  const canonical = origin ? `${origin}${canonicalPath(asPath)}` : null;
  const tags: MetaTag[] = [
    { key: 'property', name: 'og:title', content: title },
    { key: 'property', name: 'og:description', content: text },
    { key: 'property', name: 'og:type', content: type },
    { key: 'property', name: 'og:site_name', content: 'USA Club Rugby Eligibility' },
    { key: 'name', name: 'twitter:card', content: origin ? 'summary_large_image' : 'summary' },
    { key: 'name', name: 'twitter:title', content: title },
    { key: 'name', name: 'twitter:description', content: text },
  ];
  if (canonical) tags.push({ key: 'property', name: 'og:url', content: canonical });
  if (origin) {
    tags.push({ key: 'property', name: 'og:image', content: `${origin}${SHARE_IMAGE}` });
    tags.push({ key: 'name', name: 'twitter:image', content: `${origin}${SHARE_IMAGE}` });
  }
  return { title, description: text, canonical, tags };
}
