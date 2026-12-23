import { post, type Transport } from './api.ts';
import type { FeedFixture } from './feeds.ts';
import type { FixtureItem, MatchPlayer } from './match.ts';
import { buildMatchDetail, type MatchDetail } from './matchDetail.ts';
import { CMS_URL, MATCH_COMMENTARY_FIELDS, MATCH_STATS_FIELDS } from './matchQuery.ts';

// One match as the CMS has it now, for a page that follows a game. Its own query, as the
// nightly job's doesn't ask whether a match is live and changing that one makes the job read
// the whole archive again.

const LIVE_MATCH_QUERY = `query LiveMatchQuery($comp: CompInput) {
  getFixtureItem(comp: $comp) {
    id compId compName dateTime round venue isLive status
    homeTeam { id name teamId score crest __typename }
    awayTeam { id name teamId score crest __typename }
    __typename
  }
  allMatchCommentary(comp: $comp) ${MATCH_COMMENTARY_FIELDS}
  allMatchStatsSummary(comp: $comp) ${MATCH_STATS_FIELDS}
}`;

interface LiveMatchResponse {
  data?: {
    getFixtureItem: (FixtureItem & { round?: string | null }) | null;
    allMatchCommentary: { id: string; minute: string; type: string; comment: string }[] | null;
    allMatchStatsSummary: {
      lineUp: Record<'players' | 'substitutes' | 'coaches', MatchPlayer[] | null> | null;
    } | null;
  } | null;
  errors?: { message: string }[];
}

/** What the CMS needs to find a match: a published fixture has all of it. */
export type LiveMatchFixture = Pick<FeedFixture, 'id' | 'compId' | 'season'> & { sourceType?: string };

export interface LiveMatch {
  /** The fixture with its score and crests now, and whether it is being played. */
  fixture: FeedFixture & Pick<FixtureItem, 'homeTeam' | 'awayTeam' | 'isLive'>;
  /** Its team sheets and events, or null when the CMS has neither yet. */
  detail: MatchDetail | null;
}

/** Reads one match from the CMS now, or null when it has no such match. The CMS allows it from
 *  any site's page, so call it in the browser. */
export async function fetchLiveMatch(
  { id, compId, season, sourceType = '2' }: LiveMatchFixture,
  transport?: Transport,
): Promise<LiveMatch | null> {
  const { data, errors } = await post<LiveMatchResponse>(
    CMS_URL,
    {
      operationName: 'LiveMatchQuery',
      variables: { comp: { id: compId, season, fixture: id, sourceType } },
      query: LIVE_MATCH_QUERY,
    },
    null,
    transport,
  );
  const item = data?.getFixtureItem;
  if (!item) {
    if (errors?.length) throw new Error(`Live match query failed: ${errors[0].message}`);
    return null;
  }
  const lineUp = data.allMatchStatsSummary?.lineUp;
  const record = {
    fixture: { ...item, season },
    commentary: data.allMatchCommentary ?? [],
    players: lineUp?.players ?? [],
    substitutes: lineUp?.substitutes ?? [],
    coaches: lineUp?.coaches ?? [],
  };
  const { fixture, ...recorded } = record;
  return {
    fixture: { ...fixture, round: item.round ?? '', status: item.status ?? '', sourceType },
    detail: Object.values(recorded).some((list) => list.length > 0) ? buildMatchDetail(record) : null,
  };
}
