import type { GetServerSideProps } from 'next';
import { competitionPathsOf } from './competitionRoutes';
import { published } from './published';
import { buildClubFeed, type FeedKind, requestOrigin, sendFeed } from './subscriptions';

/** getServerSideProps for a club's feed or calendar: the file as the response, or the 404
 *  for a key that isn't a published club. */
export const clubFeedProps =
  (kind: FeedKind): GetServerSideProps =>
  async ({ params, req, res }) => {
    const key = Array.isArray(params?.club) ? params?.club[0] : params?.club;
    const club = (await published.clubs()).find((candidate) => candidate.key === key);
    if (!club) return { notFound: true };
    const [fixtures, { generatedAt }] = await Promise.all([published.fixtures(), published.index()]);
    const body = buildClubFeed({
      club,
      fixtures,
      generatedAt,
      origin: requestOrigin(req),
      competitionPaths: await competitionPathsOf(fixtures.map((fixture) => fixture.compId)),
      kind,
    });
    sendFeed(req, res, body, kind);
    return { props: {} };
  };
