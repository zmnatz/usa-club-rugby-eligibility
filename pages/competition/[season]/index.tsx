import type { GetStaticPaths, GetStaticProps } from 'next';
import { competitionPathOf } from '@/utils/competitionRoutes';
import { pageHref } from '@/utils/paths';

// `/competition/<id>` was a competition's page before it was named by season and name
// (ADR 022). This segment is a CMS competition id, so the page only redirects to the
// competition's own path; the same position holds a season's slug in the paths under it.
export const getStaticPaths: GetStaticPaths = async () => ({ paths: [], fallback: 'blocking' });

export const getStaticProps: GetStaticProps = async ({ params }) => {
  const id = params?.season;
  const path = typeof id === 'string' ? await competitionPathOf(id) : null;
  if (!path) return { notFound: true };
  return { redirect: { destination: pageHref(path), permanent: true } };
};

export default function LegacyCompetitionPage() {
  return null;
}
