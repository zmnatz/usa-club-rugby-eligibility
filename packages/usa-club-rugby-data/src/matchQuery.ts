// The CMS fields read for a match's record, shared by the nightly pull (`playerHistory.ts`)
// and the live read (`liveMatch.ts`). Not exported from the package.
//
// The nightly queries are hashed into the archive's manifest: changing any text here makes
// the next run read every archived season again (docs/snapshots.md).

export const CMS_URL = 'https://rugby-au-cms.graphcdn.app';

export const MATCH_COMMENTARY_FIELDS = `{ id minute type comment __typename }`;
export const MATCH_STATS_FIELDS = `{
    id
    lineUp {
      players { id name position shirtNumber isHome __typename }
      substitutes { id name position shirtNumber isHome __typename }
      coaches { id name position shirtNumber isHome __typename }
      __typename
    }
    __typename
  }`;
