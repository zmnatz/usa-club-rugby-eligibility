import type { GetServerSideProps } from 'next';
import { renderIndex } from '@/utils/sitemap';
import { sitemapParts, UNTIL_NEXT_DEPLOY } from '@/utils/sitemapPage';

// /sitemap.xml: an index of the sitemap's parts. With no site origin configured there is no
// sitemap, since its addresses would be wrong.
export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  const sitemap = await sitemapParts();
  if (!sitemap) return { notFound: true };
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', UNTIL_NEXT_DEPLOY);
  res.end(renderIndex(sitemap.origin, sitemap.parts.length, sitemap.generatedAt));
  return { props: {} };
};

export default function Sitemap() {
  return null;
}
