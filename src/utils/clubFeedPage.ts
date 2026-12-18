import type { GetServerSideProps } from 'next';
import { competitionPathsOf } from './competitionRoutes';
import { teamCrest } from './crest';
import { published } from './published';
import { SIDE_PARAM } from './paths';
import { buildClubFeed, clubOwnFixtures, type FeedKind, findSide, requestOrigin, sendFeed } from './subscriptions';

/** getServerSideProps for a club's (or one side's) feed or calendar: the file as the response, or the 404
 *  for a key that isn't a published club. */
export const clubFeedProps =
  (kind: FeedKind): GetServerSideProps =>
  async ({ params, query, req, res }) => {
    const key = Array.isArray(params?.club) ? params?.club[0] : params?.club;
    const club = (await published.clubs()).find((candidate) => candidate.key === key);
    if (!club) return { notFound: true };
    // `?side=<slug>` narrows it to one side; a slug that names none is a 404, not the club's feed.
    const requested = query[SIDE_PARAM];
    const slug = Array.isArray(requested) ? requested[0] : requested;
    const side = slug === undefined ? undefined : findSide(club, slug);
    if (side === null) return { notFound: true };
    const [fixtures, { generatedAt }] = await Promise.all([published.fixtures(), published.index()]);
    // One file per competition the club's sides play in holds its matches' records.
    const ids = [...new Set(clubOwnFixtures(fixtures, club).map((fixture) => fixture.compId))];
    const matches = Object.assign({}, ...(await Promise.all(ids.map((id) => published.matches(id)))));
    const body = buildClubFeed({
      matches,
      // A side without a crest of its own takes its club's.
      image: teamCrest([...(side ? [side] : []), ...club.sides.map((item) => item.teamName)], await published.competitionFiles()),
      club,
      fixtures,
      generatedAt,
      origin: requestOrigin(req),
      competitionPaths: await competitionPathsOf(fixtures.map((fixture) => fixture.compId)),
      kind,
      side,
    });
    sendFeed(req, res, body, kind);
    return { props: {} };
  };
