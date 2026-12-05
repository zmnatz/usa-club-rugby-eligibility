import type { GetStaticPaths, GetStaticProps } from 'next';
import { CompetitionsPage, type CompetitionsPageProps } from '@/components/CompetitionsPage';
import { competitionsPath, pageHref } from '@/utils/paths';
import { published } from '@/utils/published';

// A Locked Season's competitions, generated on first request and cached until the next
// deploy, like its other pages (ADR 016). The current season's slug goes to /competitions/.
export const getStaticPaths: GetStaticPaths = async () => ({ paths: [], fallback: 'blocking' });

export const getStaticProps: GetStaticProps<CompetitionsPageProps> = async ({ params }) => {
  const seasons = await published.competitions();
  const shown = seasons.find((item) => item.slug === params?.season);
  if (!shown) return { notFound: true };
  if (shown.current) return { redirect: { destination: pageHref(competitionsPath()), permanent: false } };
  return { props: { shown, seasons: seasons.map(({ season, slug, current }) => ({ season, slug, current })) } };
};

export default CompetitionsPage;
