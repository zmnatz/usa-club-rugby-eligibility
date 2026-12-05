import { mapConcurrent, postWithRetry } from './api.ts';
import type { FeedFixture } from './feeds.ts';

// Competition ladders: each competition's table as Rugby Xplorer publishes it. The CMS
// works a ladder out under the competition's own points system (bonus points, forfeits,
// adjustments), which varies from union to union and isn't in the match record, so the
// nightly job archives the CMS's ladder rather than calculating one. See
// docs/adr/022-archived-ladders.md.

const CMS_URL = 'https://rugby-au-cms.graphcdn.app';

/** One team's row in a ladder, as the CMS gives it. */
export interface LadderTeam {
  id: string;
  name: string;
  crest: string;
  position: number;
  matchesPlayed: number;
  matchesWon: number;
  matchesLost: number;
  matchesDrawn: number;
  pointsFor: number;
  pointsAgainst: number;
  pointsDifference: number;
  pointsRatio: number;
  /** Competition points added or taken away by the union. */
  pointsADJ: number;
  pointsForADJ: number;
  bonusPoints3T: number;
  bonusPoints4T: number;
  bonusPoints7P: number;
  totalBonusPoints: number;
  totalMatchPoints: number;
  totalTries: number;
  byes: number;
}

/** A ladder's pool: the whole competition, unless it is split into pools. */
export interface LadderPool {
  id: string;
  /** "pool-default" for a competition with no pools. */
  poolName: string;
  teams: LadderTeam[];
}

/** A competition's ladder, as the CMS's `compLadder` query returns it. */
export interface CompLadder {
  id: string;
  hasPools: boolean;
  ladderPools: LadderPool[];
}

/** What a ladder request names: a competition in a season. */
export interface LadderRequest {
  compId: string;
  season: string;
  sourceType: string;
}

const NUMBER_FIELDS = [
  'position',
  'matchesPlayed',
  'matchesWon',
  'matchesLost',
  'matchesDrawn',
  'pointsFor',
  'pointsAgainst',
  'pointsDifference',
  'pointsRatio',
  'pointsADJ',
  'pointsForADJ',
  'bonusPoints3T',
  'bonusPoints4T',
  'bonusPoints7P',
  'totalBonusPoints',
  'totalMatchPoints',
  'totalTries',
  'byes',
] as const satisfies readonly (keyof LadderTeam)[];

const LADDER_FIELDS = `{
    id hasPools
    ladderPools { id poolName teams { id name crest ${NUMBER_FIELDS.join(' ')} } }
  }`;

/** Ladders per request, each under its own alias. A ladder costs the CMS about 40 in
 *  query complexity, so 50 is about what one 100-match batch costs. */
export const LADDER_BATCH_SIZE = 50;

/** Feeds the text of the ladder query to `update`, so the archive manifest can tell when
 *  the fields read have changed. */
export function hashLadderQuery(update: (text: string) => void): void {
  update(LADDER_FIELDS);
}

type Raw<T> = { [K in keyof T]?: T[K] | null };
interface RawLadder {
  id?: string | null;
  hasPools?: boolean | null;
  ladderPools?: (Raw<Omit<LadderPool, 'teams'>> & { teams?: Raw<LadderTeam>[] | null })[] | null;
}

/** Nulls as empty strings and zeros. A competition with no table (a 7s tournament, a
 *  one-off) comes back with every field null, which is no ladder. */
export function normalizeLadder(raw: RawLadder | null | undefined): CompLadder | null {
  if (!raw?.id || !raw.ladderPools) return null;
  return {
    id: raw.id,
    hasPools: raw.hasPools ?? false,
    ladderPools: raw.ladderPools.map((pool) => ({
      id: pool.id ?? '',
      poolName: pool.poolName ?? '',
      teams: (pool.teams ?? []).map((team) => {
        const row = { id: team.id ?? '', name: team.name ?? '', crest: team.crest ?? '' } as LadderTeam;
        for (const field of NUMBER_FIELDS) row[field] = team[field] ?? 0;
        return row;
      }),
    })),
  };
}

const variable = (request: LadderRequest) => ({
  id: request.compId,
  season: request.season,
  sourceType: request.sourceType || '2',
});

/** Several competitions' ladders in one request, in the order asked. Throws if the CMS
 *  reports any error, so a caller can fall back to asking one at a time. */
export async function fetchLadderBatch(requests: LadderRequest[]): Promise<(CompLadder | null)[]> {
  const declarations = requests.map((_, i) => `$c${i}: CompInput`).join(', ');
  const selections = requests.map((_, i) => `l${i}: compLadder(comp: $c${i}) ${LADDER_FIELDS}`).join('\n  ');
  const response = await postWithRetry<{
    data: Record<string, RawLadder | null> | null;
    errors?: { message: string }[];
  }>(CMS_URL, {
    query: `query EligibilityLadders(${declarations}) {\n  ${selections}\n}`,
    variables: Object.fromEntries(requests.map((request, i) => [`c${i}`, variable(request)])),
  });
  if (response.errors?.length || !response.data) {
    throw new Error(`Ladder batch failed: ${response.errors?.[0]?.message ?? 'no data'}`);
  }
  const data = response.data;
  return requests.map((_, i) => normalizeLadder(data[`l${i}`]));
}

/** One competition's ladder, or null if it publishes none. */
export async function fetchLadder(request: LadderRequest): Promise<CompLadder | null> {
  return (await fetchLadderBatch([request]))[0];
}

interface LadderFetchers {
  fetchBatch?: typeof fetchLadderBatch;
  fetchOne?: typeof fetchLadder;
  batchSize?: number;
  concurrency?: number;
}

/** Every requested competition's ladder by competition id, null where it has none. A
 *  batch the CMS rejects is asked again a competition at a time; one that still fails
 *  throws, so a run never archives a season with a ladder silently missing. */
export async function fetchLadders(
  requests: LadderRequest[],
  { fetchBatch = fetchLadderBatch, fetchOne = fetchLadder, batchSize = LADDER_BATCH_SIZE, concurrency = 2 }: LadderFetchers = {},
): Promise<Map<string, CompLadder | null>> {
  const batches: LadderRequest[][] = [];
  for (let start = 0; start < requests.length; start += batchSize) {
    batches.push(requests.slice(start, start + batchSize));
  }
  const ladders = new Map<string, CompLadder | null>();
  await mapConcurrent(batches, concurrency, async (batch) => {
    const found = await fetchBatch(batch).catch(() => mapConcurrent(batch, 1, fetchOne));
    for (const [i, request] of batch.entries()) ladders.set(request.compId, found[i]);
  });
  return ladders;
}

/** One request for each competition in the fixtures, in id order. */
export function ladderRequests(fixtures: FeedFixture[]): LadderRequest[] {
  const byId = new Map<string, LadderRequest>();
  for (const fixture of fixtures) {
    if (fixture.compId && !byId.has(fixture.compId)) {
      byId.set(fixture.compId, { compId: fixture.compId, season: fixture.season, sourceType: fixture.sourceType });
    }
  }
  return [...byId.values()].sort((a, b) => (a.compId < b.compId ? -1 : a.compId > b.compId ? 1 : 0));
}

/** A season's ladders by competition id: null for a competition with no table. */
export type SeasonLadders = Record<string, CompLadder | null>;

/** `archive/ladders/<season>.json`. One line per competition in id order, so a night's
 *  diff shows only the tables that changed. */
export interface ArchiveLaddersFile {
  season: string;
  ladders: SeasonLadders;
}

export function serializeSeasonLadders(season: string, ladders: SeasonLadders): string {
  const sorted = Object.entries(ladders).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const lines = sorted.map(([id, ladder]) => `${JSON.stringify(id)}:${JSON.stringify(ladder)}`).join(',\n');
  return `{"season":${JSON.stringify(season)},"ladders":{\n${lines}\n}}\n`;
}

export function parseSeasonLadders(text: string): SeasonLadders {
  return (JSON.parse(text) as ArchiveLaddersFile).ladders;
}
