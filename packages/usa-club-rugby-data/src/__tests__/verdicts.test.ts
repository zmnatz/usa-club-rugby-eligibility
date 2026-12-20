import { describe, expect, it } from 'vitest';
import { listClubs } from '../clubFixtures.ts';
import { clubSeason } from '../clubSeason.ts';
import { verdictStatus } from '../eligibility.ts';
import { renderPublished } from '../node/snapshot.ts';
import type { ParticipationSnapshot } from '../snapshot.ts';
import { publishedVerdicts } from '../verdicts.ts';
import { SEASON, baseConfig, row } from './participationFixtures.ts';

const GENERATED_AT = '2026-10-20T12:00:00.000Z';
const fixture = (home: string, away: string) => ({
  id: `${home}-${away}`,
  compId: 'c1',
  compName: 'Capital Men D3',
  season: SEASON,
  dateTime: '2027-02-01T17:00:00Z',
  round: 'Round 5',
  status: 'Scheduled',
  sourceType: 'competition',
  homeTeam: { name: home, score: '' },
  awayTeam: { name: away, score: '' },
});
const fixtures = [fixture('Loudoun MD3', 'Frederick MD3')];
const [listed] = listClubs(fixtures, baseConfig).filter((item) => item.sides[0]?.teamName === 'Loudoun MD3');
const club = { ...listed, key: 'loudoun' };
const snapshot: ParticipationSnapshot = {
  season: SEASON,
  rows: [
    row({ playerId: 'one', firstName: 'Ann', lastName: 'One', teamName: 'Loudoun MD3', played: 1, competition: 'Capital Men D3' }),
    row({ playerId: 'two', firstName: 'Bo', lastName: 'Two', teamName: 'Loudoun MD3', played: 6, competition: 'Capital Men D3' }),
  ],
  gaps: [],
};

describe('publishedVerdicts', () => {
  it('carries the verdicts the client works out, without the rows', () => {
    const file = publishedVerdicts(snapshot, fixtures, club, GENERATED_AT);
    const { breakdown } = clubSeason(snapshot, fixtures, club, { now: new Date(GENERATED_AT) });

    expect(file).toMatchObject({ season: SEASON, generatedAt: GENERATED_AT, club: 'loudoun' });
    expect(file.sides.map((side) => side.label)).toEqual(breakdown.sides.map((side) => side.label));
    const expected = breakdown.sides.flatMap((side) =>
      side.players.map((player) => ({
        playerId: player.playerId,
        status: verdictStatus(player),
        reasons: player.reasons,
        pending: player.pending,
      })),
    );
    expect(
      file.sides.flatMap((side) =>
        side.players.map(({ playerId, status, reasons, pending }) => ({ playerId, status, reasons, pending })),
      ),
    ).toEqual(expected);
    expect(JSON.stringify(file)).not.toContain('"rows"');
  });

  it('is published beside each club file', () => {
    const files = renderPublished(
      {
        season: SEASON,
        fixtures,
        clubs: [club],
        clubFiles: { loudoun: snapshot },
        players: { season: SEASON, players: {} },
      },
      GENERATED_AT,
    );

    expect(JSON.parse(files.get('verdicts/loudoun.json') ?? 'null')).toEqual(
      publishedVerdicts(snapshot, fixtures, club, GENERATED_AT),
    );
  });
});
