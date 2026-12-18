import Head from 'next/head';
import { useRouter } from 'next/router';
import { pageMeta } from '@/utils/pageMeta';

/** A page's title, description, canonical address and share-preview tags, from the page's own
 *  title and description. Every page uses this in place of its own `<Head>` tags. */
export function PageMeta({
  title,
  description = '',
  type,
  icon,
}: {
  title: string;
  description?: string;
  type?: 'website' | 'article';
  /** A crest, as the tab's and home screen's icon; without one the site's own stays. */
  icon?: string | null;
}) {
  const { asPath } = useRouter();
  const meta = pageMeta({ title, description, asPath, type });
  return (
    <Head>
      <title>{meta.title}</title>
      {icon && <link key="icon" rel="icon" href={icon} />}
      {icon && <link key="apple-touch-icon" rel="apple-touch-icon" href={icon} />}
      <meta name="description" content={meta.description} />
      {meta.canonical && <link rel="canonical" href={meta.canonical} />}
      {meta.tags.map((tag) => (
        <meta key={tag.name} {...{ [tag.key]: tag.name }} content={tag.content} />
      ))}
    </Head>
  );
}
