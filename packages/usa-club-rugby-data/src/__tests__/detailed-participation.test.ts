import { describe, expect, it } from 'vitest';
import { listClubs } from '../clubFixtures.ts';
import { clubSeason } from '../clubSeason.ts';
import { detailedParticipation } from '../detailedParticipation.ts';
import type { ParticipationSnapshot } from '../snapshot.ts';
import { SEASON, baseConfig, row } from './participationFixtures.ts';

const NOW = new Date('2026-10-20T12:00:00Z');
const game = (id: string, round: string, dateTime: string, home: string, away: string, compName: string) => ({
  id,
  season: SEASON,
  round,
  compName,
  dateTime,
  homeTeam: { name: home, score: '10' },
  awayTeam: { name: away, score: '5' },
});
const fixtures = [
  game('a1', 'Round 1', '2026-10-03T17:00:00Z', 'Loudoun MD1', 'Other MD1', 'Capital Men D1'),
  game('a2', 'Round 2', '2026-10-10T17:00:00Z', 'Other MD1', 'Loudoun MD1', 'Capital Men D1'),
  game('b1', 'Round 1', '2026-10-03T15:00:00Z', 'Loudoun MD2', 'Other MD2', 'Capital Men D2'),
  game('b2', 'Round 2', '2026-10-10T15:00:00Z', 'Loudoun MD2', 'Other MD2', 'Capital Men D2'),
];
const [club] = listClubs(fixtures, baseConfig).filter((item) => item.sides[0]?.teamName === 'Loudoun MD1');
const snapshot: ParticipationSnapshot = {
  season: SEASON,
  rows: [
    row({ playerId: 'one', teamName: 'Loudoun MD1', competition: 'Capital Men D1', played: 1, rounds: { a1: 'Start', a2: 'R' } }),
    row({ playerId: 'one', teamName: 'Loudoun MD2', competition: 'Capital Men D2', substitute: 1, played: 1, rounds: { b2: 'Sub' } }),
    row({ playerId: 'two', teamName: 'Loudoun MD2', competition: 'Capital Men D2', played: 1, rounds: { b1: 'Start' } }),
  ],
  gaps: [],
};

describe('detailedParticipation', () => {
  const season = clubSeason(snapshot, fixtures, club, { rules: baseConfig, now: NOW });
  const detail = detailedParticipation(season.breakdown, season.fixtures, SEASON, baseConfig);

  it('has a column for each round, in date order, shared by the divisions', () => {
    expect(detail.rounds.map((round) => round.label)).toEqual(['Round 1', 'Round 2']);
  });

  it('gives a player a row for each division they are in, with a badge per round', () => {
    const one = detail.players.find((player) => player.playerId === 'one');
    expect(one?.rows.map((entry) => [entry.label, entry.cells])).toEqual([
      ['D1', [{ badge: 'played', fixtureId: 'a1' }, null]],
      ['D2', [null, { badge: 'subbed', fixtureId: 'b2' }]],
    ]);
  });

  it('leaves a division a player was never in without a row', () => {
    const two = detail.players.find((player) => player.playerId === 'two');
    expect(two?.rows.map((entry) => entry.teamName)).toEqual(['Loudoun MD2']);
  });
});
