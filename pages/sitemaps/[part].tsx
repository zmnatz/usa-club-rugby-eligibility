import type { GetServerSideProps } from 'next';
import { renderUrlset } from '@/utils/sitemap';
import { sitemapParts, UNTIL_NEXT_DEPLOY } from '@/utils/sitemapPage';

// /sitemaps/<n>.xml: one part of the sitemap, from 1. A part that doesn't exist is a 404.
export const getServerSideProps: GetServerSideProps = async ({ params, res }) => {
  const match = typeof params?.part === 'string' ? /^([1-9]\d*)\.xml$/.exec(params.part) : null;
  const sitemap = match ? await sitemapParts() : null;
  const paths = sitemap && match ? sitemap.parts[Number(match[1]) - 1] : undefined;
  if (!sitemap || !paths) return { notFound: true };
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', UNTIL_NEXT_DEPLOY);
  res.end(renderUrlset(sitemap.origin, paths, sitemap.generatedAt));
  return { props: {} };
};

export default function SitemapPart() {
  return null;
}
