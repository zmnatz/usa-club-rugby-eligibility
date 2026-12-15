import { describe, expect, it } from 'vitest';
import { mergedClubNotes } from '../clubAliases.ts';
import { clubsFromTeamNames, computeBreakdown, parsePlayerRows } from '../eligibility.ts';
import type { PlayerRow } from '../types.ts';

const HEADER_CSV = `"USA ID","First Name","Last Name","Player Last Registered","Player Rego Active","Club Name","Team Name","Competition","Appearances","Played","Reserve","Substitute","Round 1","Round 2","Round 3","Round 4","Round 5","Round 6","Round 7","Round 8","Round 9","Round 10","Round 11","Round 12","Round 13"`;

const rules = { minimumMatches: 2, upperMatchLimit: 4, nonQualifyingCompetitions: [] };
const sides = [
  { teamName: 'Rocky Gorge MD1', label: 'D1' },
  { teamName: 'Rocky Gorge MD3', label: 'D3' },
];

/** A two-side club's result, by side. */
const twoSides = (rows: PlayerRow[], remaining = { upper: 0, lower: 0 }) => {
  const { sides: [upper, lower], ignoredTeamNames } = computeBreakdown(rows, sides, rules, {
    'Rocky Gorge MD1': remaining.upper,
    'Rocky Gorge MD3': remaining.lower,
  });
  return {
    upper: upper.players,
    lower: lower.players,
    upperSummary: upper.summary,
    lowerSummary: lower.summary,
    ignoredTeamNames,
  };
};

const SAMPLE_CSV = [
  HEADER_CSV,
  '"2019013","Matthew","Burns","Aug 27, 2026 MDT","Yes","Rocky Gorge Rugby","Rocky Gorge MD3","Capital Men D3","0","0","0","0","","","","","","","","","","","","",""',
  '"2019013","Matthew","Burns","Aug 27, 2026 MDT","Yes","Rocky Gorge Rugby","Rocky Gorge MD1","MAC Men D1","0","0","0","0","","","","","","","","",""',
  '"2164744","Nicolas","Capobianco","NA","NA","Rocky Gorge Rugby","Rocky Gorge MD3","Capital Men D3","0","0","0","0","","","","","","","","","","","","",""',
  '"2164744","Nicolas","Capobianco","NA","NA","Rocky Gorge Rugby","Rocky Gorge MD1","MAC Men D1","0","0","0","0","","","","","","","","",""',
].join('\n');

const row = (overrides: Partial<PlayerRow>): PlayerRow => ({
  playerId: '100',
  firstName: 'Jane',
  lastName: 'Doe',
  lastRegistered: 'Aug 1, 2026 MDT',
  teamName: 'Rocky Gorge MD3',
  competition: 'Capital Men D3',
  appearances: 0,
  played: 0,
  substitute: 0,
  rounds: {},
  ...overrides,
});

describe('parsePlayerRows', () => {
  it('parses the sample export into PlayerRow records', () => {
    const rows = parsePlayerRows(SAMPLE_CSV);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({
      playerId: '2019013',
      firstName: 'Matthew',
      lastName: 'Burns',
      lastRegistered: 'Aug 27, 2026 MDT',
      teamName: 'Rocky Gorge MD3',
      competition: 'Capital Men D3',
      played: 0,
    });
  });

  it('reads numeric totals from Played and Substitute', () => {
    const csv =
      HEADER_CSV +
      '\n"1","A","B","NA","Yes","Club","Rocky Gorge MD1","MAC Men D1","4","2","1","1","",""';
    const [parsed] = parsePlayerRows(csv);
    expect(parsed).toMatchObject({ appearances: 4, played: 2, substitute: 1 });
  });

  it('keeps the per-round attendance codes for detail display', () => {
    const data = ['1', 'A', 'B', 'NA', 'Yes', 'Club', 'Rocky Gorge MD1', 'MAC Men D1', '3', '1', '0', '1', 'S', 'R', 'S'];
    const csv = `${HEADER_CSV}\n${data.map((value) => `"${value}"`).join(',')}`;
    const [parsed] = parsePlayerRows(csv);
    expect(parsed.rounds).toMatchObject({ 'Round 1': 'S', 'Round 2': 'R', 'Round 3': 'S' });
  });

  it('throws when a required column is missing', () => {
    expect(() => parsePlayerRows('"USA ID","Name"\n"1","A"')).toThrow(/missing an expected column: "First Name"/i);
  });

  it('throws when there is no data row', () => {
    expect(() => parsePlayerRows(HEADER_CSV)).toThrow(/no player rows/i);
  });
});

describe('computeBreakdown', () => {
  it('marks 0-appearance players ineligible with the participation reason', () => {
    const breakdown = twoSides(parsePlayerRows(SAMPLE_CSV));
    expect(breakdown.upperSummary).toEqual({ total: 2, eligible: 0, onTrack: 0, caution: 0, competitions: ['MAC Men D1'] });
    expect(breakdown.lowerSummary).toEqual({ total: 2, eligible: 0, onTrack: 0, caution: 0, competitions: ['Capital Men D3'] });

    const burns = breakdown.upper[0];
    expect(burns.name).toBe('Matthew Burns');
    expect(burns.eligible).toBe(false);
    expect(burns.reasons.some((r) => r.includes('Needs 2 qualifying matches'))).toBe(true);
  });

  it('ignores registration status — the report only lists registered players', () => {
    const rows = [
      row({ playerId: '1', teamName: 'Rocky Gorge MD3', played: 2, appearances: 2 }),
      row({ playerId: '1', teamName: 'Rocky Gorge MD1' }),
    ];
    const breakdown = twoSides(rows);
    const d3 = breakdown.lower.find((p) => p.playerId === '1');
    const d1 = breakdown.upper.find((p) => p.playerId === '1');
    expect(d3?.reasons).toEqual([]);
    expect(d3?.eligible).toBe(true);
    expect(d1?.eligible).toBe(true);
  });

  it('declares a D3 player with 2 matches eligible for both divisions', () => {
    const rows = [
      row({ playerId: '1', teamName: 'Rocky Gorge MD3', played: 2, appearances: 2 }),
      row({ playerId: '1', teamName: 'Rocky Gorge MD1', played: 0 }),
    ];
    const breakdown = twoSides(rows);
    const d3 = breakdown.lower.find((p) => p.playerId === '1');
    const d1 = breakdown.upper.find((p) => p.playerId === '1');
    expect(d3?.eligible).toBe(true);
    expect(d1?.eligible).toBe(true);
  });

  it('declares an upper-heavy player ineligible, but doubtful when more matches could undo every reason', () => {
    const rows = [
      row({ playerId: '1', teamName: 'Rocky Gorge MD1', played: 3, appearances: 3 }),
      row({ playerId: '1', teamName: 'Rocky Gorge MD3', played: 1, appearances: 1 }),
    ];
    const breakdown = twoSides(rows);
    expect(breakdown.upper[0].eligible).toBe(true);
    expect(breakdown.lower[0].eligible).toBe(false);
    expect(breakdown.lower[0].reasons.some((r) => r.includes('Needs 2 D3 matches'))).toBe(true);
    expect(breakdown.lower[0].doubts).toEqual(breakdown.lower[0].reasons);
  });

  it('forfeits lower-division eligibility on a fourth upper-division match', () => {
    const rows = [
      row({ playerId: '1', teamName: 'Rocky Gorge MD1', played: 4, appearances: 4 }),
      row({ playerId: '1', teamName: 'Rocky Gorge MD3', played: 5, appearances: 5 }),
    ];
    const breakdown = twoSides(rows);
    expect(breakdown.upper[0].eligible).toBe(true);
    expect(breakdown.lower[0].eligible).toBe(false);
    expect(breakdown.lower[0].reasons.some((r) => r.includes('loses'))).toBe(true);
  });

  it('counts substitute appearances toward participation', () => {
    const rows = [
      row({ playerId: '1', teamName: 'Rocky Gorge MD3', substitute: 2, appearances: 2 }),
      row({ playerId: '1', teamName: 'Rocky Gorge MD1' }),
    ];
    const breakdown = twoSides(rows);
    expect(breakdown.lower[0].participation).toBe(2);
    expect(breakdown.lower[0].eligible).toBe(true);
  });

  it('collects team names that map to neither division', () => {
    const rows = [row({ teamName: 'Rocky Gorge MD2' })];
    const breakdown = twoSides(rows);
    expect(breakdown.ignoredTeamNames).toEqual(['Rocky Gorge MD2']);
    expect(breakdown.upper).toHaveLength(0);
    expect(breakdown.lower).toHaveLength(0);
  });

  it('combines same-team rows across competitions into one participation total', () => {
    const rows = [
      row({ playerId: '1', teamName: 'Rocky Gorge MD3', competition: 'Capital Men D3', played: 1, appearances: 1 }),
      row({ playerId: '1', teamName: 'Rocky Gorge MD3', competition: 'Capital Men D3 Cup', played: 1, appearances: 1 }),
      row({ playerId: '1', teamName: 'Rocky Gorge MD1', competition: 'MAC Men D1' }),
    ];
    const breakdown = twoSides(rows);
    const d3 = breakdown.lower.find((p) => p.playerId === '1');
    expect(breakdown.lower).toHaveLength(1);
    expect(d3?.played).toBe(2);
    expect(d3?.participation).toBe(2);
    expect(d3?.eligible).toBe(true);
    expect(breakdown.lowerSummary.competitions).toEqual(['Capital Men D3', 'Capital Men D3 Cup']);
  });

  it('sums cross-competition upper-division rows toward the D1 minimum', () => {
    const rows = [
      row({ playerId: '1', teamName: 'Rocky Gorge MD1', competition: 'MAC Men D1', played: 1, appearances: 1 }),
      row({ playerId: '1', teamName: 'Rocky Gorge MD1', competition: 'MAC Men D1 Cup', played: 1, appearances: 1 }),
    ];
    const breakdown = twoSides(rows);
    expect(breakdown.upper).toHaveLength(1);
    expect(breakdown.upper[0].participation).toBe(2);
    expect(breakdown.upper[0].eligible).toBe(true);
    expect(breakdown.upperSummary.competitions).toEqual(['MAC Men D1', 'MAC Men D1 Cup']);
  });

  it('counts combined other-division rows when joining across teams', () => {
    const rows = [
      row({ playerId: '1', teamName: 'Rocky Gorge MD3', played: 2, appearances: 2 }),
      row({ playerId: '1', teamName: 'Rocky Gorge MD1', competition: 'MAC Men D1', played: 2, appearances: 2 }),
      row({ playerId: '1', teamName: 'Rocky Gorge MD1', competition: 'MAC Men D1 Cup', played: 1, appearances: 1 }),
    ];
    const breakdown = twoSides(rows);
    const lower = breakdown.lower.find((p) => p.playerId === '1');
    expect(lower?.otherSides).toEqual([{ label: 'D1', teamName: 'Rocky Gorge MD1', participation: 3 }]);
    expect(lower?.eligible).toBe(false);
    expect(lower?.reasons.some((r) => r.includes('exceeds'))).toBe(true);
    expect(lower?.doubts).toEqual(lower?.reasons);
  });

  it('carries the raw CSV rows for the detail modal', () => {
    const rows = [
      row({ playerId: '1', teamName: 'Rocky Gorge MD3', competition: 'Capital Men D3', played: 1, appearances: 1 }),
      row({ playerId: '1', teamName: 'Rocky Gorge MD3', competition: 'Capital Men D3 Cup', played: 1, appearances: 1 }),
    ];
    const breakdown = twoSides(rows);
    const player = breakdown.lower[0];
    expect(player.rows).toHaveLength(2);
    expect(player.rows.map((source) => source.competition)).toEqual(['Capital Men D3', 'Capital Men D3 Cup']);
    expect(player.participation).toBe(2);
  });

  it('shows all of a cross-division player\'s competitions in the modal', () => {
    const rows = [
      row({ playerId: '7', teamName: 'Rocky Gorge MD3', competition: 'Capital Men D3', played: 1, appearances: 1 }),
      row({ playerId: '7', teamName: 'Rocky Gorge MD3', competition: 'Capital Men D3 Cup', played: 1, appearances: 1 }),
      row({ playerId: '7', teamName: 'Rocky Gorge MD1', competition: 'MAC Men D1', played: 1, appearances: 1 }),
    ];
    const breakdown = twoSides(rows);
    const lower = breakdown.lower.find((p) => p.playerId === '7');
    const upper = breakdown.upper.find((p) => p.playerId === '7');
    expect(lower?.rows.map((source) => source.competition)).toEqual([
      'Capital Men D3',
      'Capital Men D3 Cup',
      'MAC Men D1',
    ]);
    expect(upper?.rows.map((source) => source.competition)).toEqual([
      'MAC Men D1',
      'Capital Men D3',
      'Capital Men D3 Cup',
    ]);
  });

  it('excludes rows without a USA ID', () => {
    const rows = [
      row({ playerId: '', teamName: 'Rocky Gorge MD3', played: 2, appearances: 2 }),
      row({ playerId: '100', teamName: 'Rocky Gorge MD3', played: 2, appearances: 2 }),
    ];
    const breakdown = twoSides(rows);
    expect(breakdown.lower).toHaveLength(1);
    expect(breakdown.lower[0].playerId).toBe('100');
    expect(breakdown.lowerSummary.total).toBe(1);
  });
});

describe('computeBreakdown with fixtures still to play', () => {
  const players = [
    row({ playerId: 'one-lower', teamName: 'Rocky Gorge MD3', played: 1 }),
    row({ playerId: 'one-upper', teamName: 'Rocky Gorge MD1', competition: 'MAC Men D1', played: 1 }),
  ];
  const verdict = (list: { playerId: string }[], id: string) =>
    list.find((player) => player.playerId === id);

  it('keeps a player eligible and on track when remaining fixtures can reach the upper minimum', () => {
    const { upper } = twoSides(players, { upper: 1, lower: 0 });

    expect(verdict(upper, 'one-upper')).toMatchObject({
      eligible: true,
      reasons: [],
      pending: ['Needs 1 more qualifying match (1 fixture left)'],
    });
  });

  it('counts fixtures on either side towards the upper minimum', () => {
    const { upper } = twoSides(players, { upper: 0, lower: 1 });

    expect(verdict(upper, 'one-upper')).toMatchObject({ eligible: true });
  });

  it('counts only lower-division fixtures towards the lower minimum', () => {
    const { lower: upperOnly } = twoSides(players, { upper: 5, lower: 0 });
    const { lower: withLower } = twoSides(players, { upper: 0, lower: 1 });

    expect(verdict(upperOnly, 'one-lower')).toMatchObject({
      eligible: false,
      reasons: ['Needs 2 D3 matches (has 1); no more fixtures are listed, but there could be more not listed'],
      pending: [],
    });
    expect(verdict(withLower, 'one-lower')).toMatchObject({
      eligible: true,
      pending: ['Needs 1 more D3 match (1 fixture left)'],
    });
  });

  it('fails a player when too few fixtures remain to reach the minimum', () => {
    const noMatches = [row({ playerId: 'none', teamName: 'Rocky Gorge MD1', competition: 'MAC Men D1' })];
    const { upper } = twoSides(noMatches, { upper: 1, lower: 0 });

    expect(verdict(upper, 'none')).toMatchObject({
      eligible: false,
      reasons: ['Needs 2 qualifying matches (has 0); only 1 fixture is listed, but there could be more not listed'],
    });
  });

  it('is ineligible but doubtful when upper matches outnumber lower ones and fixtures are known', () => {
    const overUpper = [
      row({ playerId: 'p', teamName: 'Rocky Gorge MD3', played: 2 }),
      row({ playerId: 'p', teamName: 'Rocky Gorge MD1', competition: 'MAC Men D1', played: 3 }),
    ];
    const { lower } = twoSides(overUpper, { upper: 0, lower: 5 });
    const reason =
      'Upper-side participation (3) exceeds D3 participation (2): needs 1 more D3 match to catch up (5 known fixtures left, and there could be more)';

    expect(lower[0].eligible).toBe(false);
    expect(lower[0].reasons).toEqual([reason]);
    expect(lower[0].doubts).toEqual([reason]);
  });

  it('is still doubtful with no known fixtures left, since more playoffs may be entered', () => {
    const overUpper = [
      row({ playerId: 'p', teamName: 'Rocky Gorge MD3', played: 2 }),
      row({ playerId: 'p', teamName: 'Rocky Gorge MD1', competition: 'MAC Men D1', played: 3 }),
    ];
    const { lower } = twoSides(overUpper, { upper: 0, lower: 0 });

    expect(lower[0].eligible).toBe(false);
    expect(lower[0].doubts).toEqual([
      'Upper-side participation (3) exceeds D3 participation (2): needs 1 more D3 match to catch up (0 known fixtures left, and there could be more)',
    ]);
  });

  it('is doubtful when short of the minimum with too few fixtures listed', () => {
    const { lower } = twoSides([row({ playerId: 'p', teamName: 'Rocky Gorge MD3', played: 1 })], { upper: 0, lower: 0 });

    expect(lower[0].eligible).toBe(false);
    expect(lower[0].doubts).toEqual(lower[0].reasons);
  });

  it('keeps the other lower-division checks as verdicts however many fixtures remain', () => {
    const fourUpper = [
      row({ playerId: 'p', teamName: 'Rocky Gorge MD3', played: 9 }),
      row({ playerId: 'p', teamName: 'Rocky Gorge MD1', competition: 'MAC Men D1', played: 4 }),
    ];
    const { lower } = twoSides(fourUpper, { upper: 0, lower: 5 });

    expect(lower[0].eligible).toBe(false);
    expect(lower[0].reasons).toEqual([
      'Played 4 D1 matches — playing 4 for an upper side loses D3 eligibility',
    ]);
    expect(lower[0].doubts).toEqual([]);
  });

  it('counts on-track players in the summary', () => {
    const { upperSummary } = twoSides(players, { upper: 1, lower: 0 });

    expect(upperSummary).toMatchObject({ total: 1, eligible: 1, onTrack: 1 });
  });
});

describe('Caution: one more upper-side match ends lower-side eligibility', () => {
  const counts = (upperMatches: number, lowerMatches: number) => [
    row({ teamName: 'Rocky Gorge MD1', competition: 'MAC Men D1', played: upperMatches }),
    row({ teamName: 'Rocky Gorge MD3', played: lowerMatches }),
  ];

  it('warns an eligible player one match short of the upper-side limit', () => {
    const { lower } = twoSides(counts(3, 4), { upper: 2, lower: 2 });

    expect(lower[0]).toMatchObject({
      eligible: true,
      cautions: ['One more D1 match (3 played) loses D3 eligibility for the rest of the season'],
    });
  });

  it('warns a player level with the upper sides when no lower fixtures remain to catch up', () => {
    const { lower } = twoSides(counts(2, 2), { upper: 3, lower: 0 });

    expect(lower[0]).toMatchObject({
      eligible: true,
      cautions: ['One more upper-side match loses D3 eligibility for the rest of the season (level at 2 with no D3 fixtures left)'],
    });
  });

  it.each([
    ['level, but a lower fixture remains to catch up', 2, 2, 1],
    ['ahead of the upper sides and short of the limit', 2, 3, 0],
  ])('does not warn a player who is %s', (_, upperMatches, lowerMatches, lowerFixtures) => {
    const { lower } = twoSides(counts(upperMatches, lowerMatches), { upper: 3, lower: lowerFixtures });

    expect(lower[0]).toMatchObject({ eligible: true, cautions: [] });
  });

  it('does not claim a tie is final when the remaining fixtures are unknown', () => {
    const { sides: [, lower] } = computeBreakdown(counts(2, 2), sides, rules);

    expect(lower.players[0]).toMatchObject({ eligible: true, cautions: [] });
  });

  it('gives an ineligible player reasons, not a caution', () => {
    const { lower } = twoSides(counts(4, 2), { upper: 2, lower: 2 });

    expect(lower[0]).toMatchObject({ eligible: false, cautions: [] });
  });

  it('never warns on the top side, and counts cautioned players in the summary', () => {
    const { upper, upperSummary, lowerSummary } = twoSides(counts(3, 4), { upper: 2, lower: 2 });

    expect(upper[0].cautions).toEqual([]);
    expect(upperSummary).toMatchObject({ total: 1, eligible: 1, caution: 0 });
    expect(lowerSummary).toMatchObject({ total: 1, eligible: 1, caution: 1 });
  });
});

describe('a club entered under several names this season', () => {
  it('is one club, named after its top side', () => {
    expect(clubsFromTeamNames(['HURT MD3', 'Houston United MD2', 'Schuylkill River MD3', 'Schuylkill River Exiles MD1'])).toEqual([
      {
        name: 'Houston United',
        sides: [
          { teamName: 'Houston United MD2', label: 'D2' },
          { teamName: 'HURT MD3', label: 'D3' },
        ],
      },
      {
        name: 'Schuylkill River Exiles',
        sides: [
          { teamName: 'Schuylkill River Exiles MD1', label: 'D1' },
          { teamName: 'Schuylkill River MD3', label: 'D3' },
        ],
      },
    ]);
  });

  it('includes New York and NYRC, and Riverlands and its Golden Boars', () => {
    expect(clubsFromTeamNames(['New York MD2', 'NYRC MD3', 'Riverlands MD3', 'Riverlands Golden Boars MD2']).map((club) => club.name)).toEqual([
      'New York',
      'Riverlands Golden Boars',
    ]);
  });
});

describe('a note on each side entered under another name', () => {
  it('names the club it belongs to', () => {
    const [club] = clubsFromTeamNames(['HURT MD3', 'Houston United MD2']);
    expect(mergedClubNotes(club)).toEqual(['HURT MD3: entered as HURT, which is the same club as Houston United.']);
  });

  it('says nothing for a club under one name', () => {
    expect(mergedClubNotes(clubsFromTeamNames(['NOVA MD1', 'NOVA MD3'])[0])).toEqual([]);
  });
});

