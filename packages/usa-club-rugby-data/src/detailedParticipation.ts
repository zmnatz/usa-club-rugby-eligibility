// A club's Match Participation round by round: for each player, a row per division they
// are in, and a badge for each round. Pure; the component packages only render it.

import { isQualifyingMatch } from './qualifying.ts';
import type { EligibilityBreakdown, EligibilityRules } from './types.ts';

export type RoundBadge = 'played' | 'subbed';

export interface DetailedRoundColumn {
  /** The round's name as the CMS gives it, or its date when it has none. */
  label: string;
}

/** A round the player took part in, and the fixture it was. */
export interface DetailedCell {
  badge: RoundBadge;
  fixtureId: string;
}

/** One player's rounds for one of the club's divisions. A cell is empty (null) when the
 *  player wasn't in the lineup or on the bench for that round, or only sat on it. */
export interface DetailedRow {
  teamName: string;
  label: string;
  cells: (DetailedCell | null)[];
}

export interface DetailedPlayer {
  playerId: string;
  name: string;
  rows: DetailedRow[];
}

export interface DetailedParticipation {
  rounds: DetailedRoundColumn[];
  players: DetailedPlayer[];
}

interface DetailFixture {
  id: string;
  season: string;
  round?: string;
  compName: string;
  dateTime: string;
  homeTeam: { name: string };
  awayTeam: { name: string };
}

/** The club's qualifying fixtures of a season as columns, one per round across every
 *  division, in the order they were first played, and each player's badges under them. */
export function detailedParticipation(
  breakdown: EligibilityBreakdown,
  fixtures: DetailFixture[],
  season: string,
  rules: EligibilityRules,
): DetailedParticipation {
  const own = fixtures
    .filter((fixture) => fixture.season === season && isQualifyingMatch(fixture, rules))
    .sort((a, b) => new Date(a.dateTime).getTime() - new Date(b.dateTime).getTime());
  const labelOf = (fixture: DetailFixture) => fixture.round || fixture.dateTime.slice(0, 10);
  const labels = [...new Set(own.map(labelOf))];

  const players = new Map<string, DetailedPlayer>();
  for (const side of breakdown.sides) {
    const sideFixtures = own.filter(
      (fixture) => fixture.homeTeam.name === side.teamName || fixture.awayTeam.name === side.teamName,
    );
    for (const player of side.players) {
      // The verdicts list a player under every side, with an empty row where the record
      // has none for them; a side shows only when the record has something for it.
      const sideRows = player.rows.filter(
        (entry) =>
          entry.teamName === side.teamName &&
          (Object.keys(entry.rounds).length > 0 || entry.played > 0 || entry.substitute > 0),
      );
      if (sideRows.length === 0) continue;
      const codes: Record<string, string> = {};
      for (const entry of sideRows) {
        for (const fixture of sideFixtures) {
          if (entry.competition === fixture.compName && entry.rounds[fixture.id]) {
            codes[fixture.id] = entry.rounds[fixture.id];
          }
        }
      }
      const cells = labels.map((label): DetailedCell | null => {
        const inRound = sideFixtures.filter((fixture) => labelOf(fixture) === label && codes[fixture.id]);
        const started = inRound.find((fixture) => codes[fixture.id] === 'Start');
        if (started) return { badge: 'played', fixtureId: started.id };
        const subbed = inRound.find((fixture) => codes[fixture.id] === 'Sub');
        return subbed ? { badge: 'subbed', fixtureId: subbed.id } : null;
      });
      const detail = players.get(player.playerId) ?? { playerId: player.playerId, name: player.name, rows: [] };
      detail.rows.push({
        teamName: side.teamName,
        label: side.label,
        cells,
      });
      players.set(player.playerId, detail);
    }
  }
  return {
    rounds: labels.map((label) => ({ label })),
    players: [...players.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}
