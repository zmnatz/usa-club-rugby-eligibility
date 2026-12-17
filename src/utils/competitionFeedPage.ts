import type { GetServerSideProps } from 'next';
import { findCompetition } from './competitionRoutes';
import { competitionPath } from './paths';
import { published } from './published';
import { buildCompetitionFeed, type FeedKind, requestOrigin, sendFeed } from './subscriptions';

/** getServerSideProps for a competition's feed or calendar: the file as the response, or the
 *  404 for a season and name that aren't a published competition. */
export const competitionFeedProps =
  (kind: FeedKind): GetServerSideProps =>
  async ({ params, req, res }) => {
    const { season, competition: slug } = params ?? {};
    if (typeof season !== 'string' || typeof slug !== 'string') return { notFound: true };
    const route = await findCompetition(season, slug);
    const competition = route ? await published.competition(route.id) : null;
    if (!route || !competition) return { notFound: true };
    const { generatedAt } = await published.index();
    sendFeed(
      req,
      res,
      buildCompetitionFeed({
        competition,
        matches: await published.matches(route.id),
        path: competitionPath(route.seasonSlug, route.slug),
        generatedAt,
        origin: requestOrigin(req),
        kind,
      }),
      kind,
    );
    return { props: {} };
  };
