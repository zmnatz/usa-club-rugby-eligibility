import type { GetServerSideProps } from 'next';
import { llmsTxt } from '@/utils/llmsTxt';
import { siteOrigin } from '@/utils/pageMeta';
import { UNTIL_NEXT_DEPLOY } from '@/utils/sitemapPage';

// /llms.txt: a guide for AI agents, with absolute links when the site's origin is set.
export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', UNTIL_NEXT_DEPLOY);
  res.end(llmsTxt(siteOrigin()));
  return { props: {} };
};

export default function LlmsTxt() {
  return null;
}
