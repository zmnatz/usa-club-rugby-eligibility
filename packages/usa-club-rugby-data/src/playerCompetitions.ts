import { type FeedFixture, isResult } from './feeds.ts';
import type { MatchDetail } from './matchDetail.ts';
import { aggregatePlayerHistory, type MatchCentreData, type PlayerHistory } from './playerHistory.ts';

// Every game a player is recorded in, from the published competitions. An index says which
// competitions list each player, so reading one player's games reads only those files and
// not the whole country's. See ADR 030.

/** Where the index is published, as one file per shard. */
export const PLAYER_COMPETITIONS_DIR = 'player-competitions';
const SHARDS = 64;

/** `player-competitions/<shard>.json`: the ids of the competitions each player is listed in,
 *  in any season, by CMS id. Leaves out players whose profile isn't public. */
export interface PublishedPlayerCompetitionsFile {
  players: Record<string, string[]>;
}

/** The file of the index that holds a player: "00" to "3f", from a hash of their CMS id, so
 *  an id from a page's path never becomes part of a file name. */
export function playerShard(id: string): string {
  // FNV-1a, then mixed so that similar ids spread evenly.
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index++) hash = Math.imul(hash ^ id.charCodeAt(index), 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash ^= hash >>> 13;
  return shardName((hash >>> 0) % SHARDS);
}

const shardName = (shard: number) => shard.toString(16).padStart(2, '0');

const sheetPlayers = ({ sheets }: MatchDetail) =>
  [sheets.home, sheets.away].flatMap(({ starters, substitutes }) => [...starters, ...substitutes]);

/** Every file of the index, by shard, from each competition's match details. All are made,
 *  even with nobody in them, so a missing one means the data has no index. */
export function playerCompetitionFiles(
  details: Record<string, Record<string, MatchDetail>>,
): Map<string, PublishedPlayerCompetitionsFile> {
  const byPlayer = new Map<string, Set<string>>();
  for (const competitionId of Object.keys(details).sort()) {
    for (const match of Object.values(details[competitionId])) {
      for (const { id, withheld } of sheetPlayers(match)) {
        if (withheld || !id) continue;
        const found = byPlayer.get(id);
        if (found) found.add(competitionId);
        else byPlayer.set(id, new Set([competitionId]));
      }
    }
  }
  const files = new Map<string, PublishedPlayerCompetitionsFile>();
  for (let shard = 0; shard < SHARDS; shard++) files.set(shardName(shard), { players: {} });
  for (const id of [...byPlayer.keys()].sort()) {
    const file = files.get(playerShard(id)) as PublishedPlayerCompetitionsFile;
    file.players[id] = [...(byPlayer.get(id) as Set<string>)];
  }
  return files;
}

/** A player's recorded games and scores in every published competition. A game they only
 *  coached isn't in it: a team sheet is published without its coaches' ids. */
export interface PublishedPlayerHistory extends PlayerHistory {
  /** The competition each game was in, by fixture id: the rest of a match page's address. */
  competitionIds: Record<string, string>;
}

/** A published match as the CMS's record gives it, which is what games are counted from. */
function matchRecord(fixture: FeedFixture, detail: MatchDetail): MatchCentreData {
  const team = (side: FeedFixture['homeTeam']) => ({ ...side, id: '', teamId: '', crest: '' });
  const players = (list: 'starters' | 'substitutes') =>
    (['home', 'away'] as const).flatMap((side) =>
      detail.sheets[side][list].map(({ id, name, position, shirtNumber }) => ({
        id,
        name,
        position,
        shirtNumber,
        isHome: side === 'home',
      })),
    );
  return {
    fixture: {
      id: fixture.id,
      compId: fixture.compId,
      compName: fixture.compName,
      season: fixture.season,
      dateTime: fixture.dateTime,
      venue: detail.venue,
      homeTeam: team(fixture.homeTeam),
      awayTeam: team(fixture.awayTeam),
    },
    commentary: detail.events.map(({ type, minute, player, on, off }, index) => {
      const swap = [off && `Off: ${off}`, on && `On: ${on}`].filter(Boolean).join(', ');
      return {
        id: `${fixture.id}-${index}`,
        minute: minute ?? '',
        type,
        comment: swap ? `${type} ${swap}` : player ? `${type} - ${player}` : type,
      };
    }),
    players: players('starters'),
    substitutes: players('substitutes'),
    coaches: [],
  };
}

/** One player's games and scores from the competitions they're in, or null when no played
 *  match lists them. */
export function playerHistoryFrom(
  id: string,
  competitions: { fixtures: FeedFixture[]; matches: Record<string, MatchDetail> }[],
  now: Date = new Date(),
): PublishedPlayerHistory | null {
  const records = competitions.flatMap(({ fixtures, matches }) =>
    fixtures.flatMap((fixture) => {
      const detail = Object.hasOwn(matches, fixture.id) ? matches[fixture.id] : null;
      return detail && isResult(fixture, now) && sheetPlayers(detail).some((player) => player.id === id)
        ? [matchRecord(fixture, detail)]
        : [];
    }),
  );
  const history = aggregatePlayerHistory(records).get(id);
  return history
    ? { ...history, competitionIds: Object.fromEntries(records.map(({ fixture }) => [fixture.id, fixture.compId])) }
    : null;
}
