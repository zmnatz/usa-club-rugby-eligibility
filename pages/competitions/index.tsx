import type { GetStaticProps } from 'next';
import { CompetitionsPage, type CompetitionsPageProps } from '@/components/CompetitionsPage';
import { competitionPathsOf } from '@/utils/competitionRoutes';
import { published } from '@/utils/published';

// The current season's competitions, built with the site each night.
export const getStaticProps: GetStaticProps<CompetitionsPageProps> = async () => {
  const seasons = await published.competitions();
  const shown = seasons.find((item) => item.current);
  if (!shown) return { notFound: true };
  const competitionPaths = await competitionPathsOf(shown.competitions.map(({ id }) => id));
  return { props: { shown, competitionPaths, seasons: seasons.map(({ season, slug, current }) => ({ season, slug, current })) } };
};

export default CompetitionsPage;
