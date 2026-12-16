import type { GetServerSideProps } from 'next';
import { siteOrigin } from '@/utils/pageMeta';
import { robotsTxt } from '@/utils/sitemap';
import { UNTIL_NEXT_DEPLOY } from '@/utils/sitemapPage';

// /robots.txt: always served; it names the sitemap only when the site's origin is set.
export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', UNTIL_NEXT_DEPLOY);
  res.end(robotsTxt(siteOrigin()));
  return { props: {} };
};

export default function Robots() {
  return null;
}
