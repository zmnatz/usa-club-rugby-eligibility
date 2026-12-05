import type { FeedFixture } from './feeds.ts';
import type { MatchDetail, MatchSheetPlayer, MatchSide } from './matchDetail.ts';
import { type ScoringKind, scoringKind } from './scoring.ts';

// Scoring leaders for one competition, from its played matches' records. The commentary
// names a scorer ("Try - Riley Lopez") but carries no player id or side, so a score is
// credited to the player of that name on the side `buildMatchDetail` gave it.

/** One player's scoring in a competition, for its scoring leaders table. */
export interface ScoringLeader {
  /** The CMS player id, for the player's page; empty when the record has none. */
  playerId: string;
  name: string;
  /** The team the player scored for, by the name its fixtures use. */
  team: string;
  tries: number;
  conversions: number;
  penaltyGoals: number;
  dropGoals: number;
  points: number;
  /** Played matches the player was named in the squad (starters and substitutes). */
  games: number;
}

/** A competition's scoring leaders, and what they cover. */
export interface CompetitionLeaders {
  /** Played matches in the competition, whether or not they have a match record. */
  games: number;
  /** Matches whose record has a scoring event. */
  gamesWithScoring: number;
  /** Scoring events that couldn't be placed: a withheld name, or a scorer not on a sheet. */
  unattributed: number;
  /** Every scorer, points first. */
  players: ScoringLeader[];
}

/** Which tally each kind of score feeds, and what it is worth. */
const SCORING: Record<ScoringKind, { field: 'tries' | 'conversions' | 'penaltyGoals' | 'dropGoals'; points: number }> = {
  try: { field: 'tries', points: 5 },
  conversion: { field: 'conversions', points: 2 },
  penaltyGoal: { field: 'penaltyGoals', points: 3 },
  dropGoal: { field: 'dropGoals', points: 3 },
};

const normalize = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** A player's key within a team: their CMS id, or their name when the record has none. */
const playerKeyOf = (player: Pick<MatchSheetPlayer, 'id' | 'name'>, team: string): string =>
  `${team}|${player.id || normalize(player.name)}`;

interface Roster {
  /** Each player named on the sheet, starters and substitutes, by normalized name. */
  byName: Map<string, MatchSheetPlayer[]>;
  starters: MatchSheetPlayer[];
  substitutes: MatchSheetPlayer[];
}

function rosterOf(detail: MatchDetail, side: MatchSide): Roster {
  const sheet = detail.sheets[side];
  const players = [...sheet.starters, ...sheet.substitutes].filter((player) => !player.withheld && player.name.trim());
  const byName = new Map<string, MatchSheetPlayer[]>();
  for (const player of players) {
    const key = normalize(player.name);
    const list = byName.get(key);
    if (list) list.push(player);
    else byName.set(key, [player]);
  }
  return { byName, starters: sheet.starters, substitutes: sheet.substitutes };
}

/** The side a scoring event belongs to, when the record didn't place it: the one of the
 *  two whose sheet names the player, and only when exactly one does. */
function sideOf(rosters: Record<MatchSide, Roster>, name: string | undefined): MatchSide | null {
  if (!name) return null;
  const sides = (['home', 'away'] as const).filter((side) => (rosters[side].byName.get(normalize(name)) ?? []).length > 0);
  return sides.length === 1 ? sides[0] : null;
}

/** One player's line in the leaders table, found from their team and id (or name). */
function lineFor(
  players: Map<string, ScoringLeader>,
  player: MatchSheetPlayer,
  team: string,
): ScoringLeader {
  const key = playerKeyOf(player, team);
  let line = players.get(key);
  if (!line) {
    line = {
      playerId: player.id,
      // The sheet's spelling is the display name; the commentary's casing varies.
      name: player.name.trim().replace(/\s+/g, ' '),
      team,
      tries: 0,
      conversions: 0,
      penaltyGoals: 0,
      dropGoals: 0,
      points: 0,
      games: 0,
    };
    players.set(key, line);
  }
  return line;
}

/** A competition's scoring leaders from its played fixtures and their match records.
 *  `fixtures` should be the played ones: they count as `games` whether or not they have a
 *  record. A record for a fixture that isn't listed is ignored. */
export function competitionLeaders(
  fixtures: FeedFixture[],
  matches: Record<string, MatchDetail>,
): CompetitionLeaders {
  const lines = new Map<string, ScoringLeader>();
  // How many matches each player was named in the squad for, by the same key.
  const appearances = new Map<string, number>();
  let gamesWithScoring = 0;
  let unattributed = 0;

  for (const fixture of fixtures) {
    const detail = matches[fixture.id];
    if (!detail) continue;
    const teams: Record<MatchSide, string> = { home: fixture.homeTeam.name, away: fixture.awayTeam.name };
    const rosters: Record<MatchSide, Roster> = {
      home: rosterOf(detail, 'home'),
      away: rosterOf(detail, 'away'),
    };

    // A player counts once per match, whether they started or were named as a substitute.
    const named = new Set<string>();
    for (const side of ['home', 'away'] as const) {
      for (const player of [...rosters[side].starters, ...rosters[side].substitutes]) {
        if (player.withheld || !player.name.trim()) continue;
        named.add(playerKeyOf(player, teams[side]));
      }
    }
    for (const key of named) appearances.set(key, (appearances.get(key) ?? 0) + 1);

    let scored = false;
    for (const event of detail.events) {
      const kind = scoringKind(event.type);
      if (!kind) continue;
      scored = true;
      const side = event.side ?? sideOf(rosters, event.player);
      const candidates = side && event.player ? (rosters[side].byName.get(normalize(event.player)) ?? []) : [];
      // A withheld name or a scorer who isn't on exactly one side's sheet can't be placed.
      const [scorer] = candidates;
      if (!side || !scorer || candidates.length !== 1) {
        unattributed += 1;
        continue;
      }
      const line = lineFor(lines, scorer, teams[side]);
      line[SCORING[kind].field] += 1;
      line.points += SCORING[kind].points;
    }
    if (scored) gamesWithScoring += 1;
  }

  for (const line of lines.values()) {
    line.games = appearances.get(playerKeyOf({ id: line.playerId, name: line.name }, line.team)) ?? 0;
  }
  return {
    games: fixtures.length,
    gamesWithScoring,
    unattributed,
    players: sortLeaders([...lines.values()], 'points'),
  };
}

/** The tallies a leaders table can be ranked by, and their headings. */
export const LEADER_SORTS = [
  ['points', 'Points'],
  ['tries', 'Tries'],
  ['conversions', 'Conversions'],
  ['penaltyGoals', 'Penalty goals'],
] as const;

export type LeaderSort = (typeof LEADER_SORTS)[number][0];

/** What a leaders table shows: its ranking, one team's players or every team's (`''`), and
 *  whether it lists every player or only the top `LEADERS_PAGE_SIZE`. */
export interface LeaderFilters {
  sort: LeaderSort;
  team: string;
  all: boolean;
}

export const DEFAULT_LEADER_FILTERS: LeaderFilters = { sort: 'points', team: '', all: false };

/** How many players a leaders table lists before "Show all". */
export const LEADERS_PAGE_SIZE = 25;

/** Players ranked by one tally, then by points, then tries, then name: the default (points)
 *  is the order the published file is in. */
export function sortLeaders(players: ScoringLeader[], sort: LeaderSort): ScoringLeader[] {
  return [...players].sort(
    (a, b) => b[sort] - a[sort] || b.points - a.points || b.tries - a.tries || a.name.localeCompare(b.name),
  );
}

/** The teams with a player in the leaders, by name. */
export const leaderTeams = (leaders: CompetitionLeaders): string[] =>
  [...new Set(leaders.players.map((player) => player.team))].sort((a, b) => a.localeCompare(b));

/** Leaders filters from a URL's values. An unknown sort or team, or none, is the default. */
export function readLeaderFilters(
  sort: unknown,
  team: unknown,
  all: unknown,
  leaders: CompetitionLeaders,
): LeaderFilters {
  return {
    sort: LEADER_SORTS.some(([key]) => key === sort) ? (sort as LeaderSort) : DEFAULT_LEADER_FILTERS.sort,
    team: typeof team === 'string' && leaders.players.some((player) => player.team === team) ? team : '',
    all: all === '1' || all === 'true',
  };
}

/** A row of a leaders table: the player and their rank by the chosen tally, shared on a tie. */
export interface LeaderRow {
  rank: number;
  player: ScoringLeader;
}

/** The rows a leaders table shows under its filters, and how many players match them. */
export function showLeaders(
  leaders: CompetitionLeaders,
  { sort, team, all }: LeaderFilters,
): { rows: LeaderRow[]; total: number } {
  const sorted = sortLeaders(
    leaders.players.filter((player) => !team || player.team === team),
    sort,
  );
  const rows: LeaderRow[] = [];
  for (const [index, player] of sorted.entries()) {
    const previous = rows[index - 1];
    rows.push({ rank: previous && previous.player[sort] === player[sort] ? previous.rank : index + 1, player });
  }
  return { rows: all ? rows : rows.slice(0, LEADERS_PAGE_SIZE), total: sorted.length };
}

/** What a competition's leaders cover: referees don't always record scorers, and a withheld
 *  or unlisted name can't be credited. */
export function leadersCoverage({ games, gamesWithScoring, unattributed }: CompetitionLeaders): string {
  const scores = unattributed === 1 ? 'score' : 'scores';
  const played = games === 1 ? 'game' : 'games';
  return `From ${gamesWithScoring} of ${games} played ${played} with scoring recorded; ${unattributed} ${scores} couldn't be credited to a player.`;
}
