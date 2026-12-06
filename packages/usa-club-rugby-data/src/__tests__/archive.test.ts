import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES as eligibility } from '../rules.ts';
import {
  type ArchiveManifest,
  buildPublished,
  fetchMatchRecords,
  fillMatchRecords,
  fixturesToRefill,
  keepRecordedMatches,
  matchesToRead,
  parseSeasonFixtures,
  parseSeasonMatches,
  refreshFrom,
  seasonFile,
  serializeSeasonFixtures,
  serializeSeasonMatches,
} from '../archive.ts';
import type { FeedFixture } from '../feeds.ts';
import type { MatchCentreData } from '../playerHistory.ts';

const NOW = new Date('2026-11-07T12:00:00Z');
const manifest = (overrides: Partial<ArchiveManifest> = {}): ArchiveManifest => ({
  fields: 'abc',
  currentSeason: '2026/2027',
  seasons: ['2024/2025', '2025/2026', '2026/2027'],
  clubIds: [],
  ...overrides,
});

describe('refreshFrom', () => {
  it('reads only the current season on a normal night, so past seasons stay locked', () => {
    expect(refreshFrom(manifest(), '2026/2027', { fields: 'abc' })).toBe('2026/2027');
  });

  it('gives the season saved as current a last read as the next one begins', () => {
    expect(refreshFrom(manifest(), '2027/2028', { fields: 'abc' })).toBe('2026/2027');
  });

  it('re-reads every archived season when the fields requested change', () => {
    expect(refreshFrom(manifest(), '2026/2027', { fields: 'new' })).toBe('2024/2025');
  });

  it('reads every season the feeds list on a full-history run', () => {
    expect(refreshFrom(manifest(), '2026/2027', { fields: 'abc', fullHistory: true })).toBe('');
  });

  it('starts a new archive with the latest season only', () => {
    expect(refreshFrom(null, '2026/2027', { fields: 'abc' })).toBe('2026/2027');
  });
});

function fixture(id: string, overrides: Partial<FeedFixture> = {}): FeedFixture {
  return {
    id,
    compId: 'c1',
    compName: 'Capital Men D3',
    season: '2026/2027',
    dateTime: '2026-10-01T15:00:00Z',
    round: 'Round 1',
    status: 'Result',
    sourceType: '2',
    homeTeam: { name: 'NOVA MD3', score: '10' },
    awayTeam: { name: 'Potomac MD3', score: '12' },
    ...overrides,
  };
}

describe('matchesToRead', () => {
  it('reads played matches and forfeits in the refreshed seasons, not future fixtures or locked seasons', () => {
    const fixtures = [
      fixture('played'),
      fixture('forfeit', { status: 'Forfeit' }),
      fixture('upcoming', { dateTime: '2026-12-01T15:00:00Z', homeTeam: { name: 'A MD3', score: '' }, awayTeam: { name: 'B MD3', score: '' } }),
      fixture('locked', { season: '2025/2026' }),
    ];
    expect(matchesToRead(fixtures, '2026/2027', NOW).map((f) => f.id)).toEqual(['played', 'forfeit']);
  });
});

describe('season files', () => {
  it('names a file from a season', () => {
    expect(seasonFile('2026/2027')).toBe('2026-2027.json');
  });

  it('writes a match per line in id order, so a night only changes the lines that changed', () => {
    const text = serializeSeasonMatches('2026/2027', { b: null, a: null });
    expect(text).toBe('{"season":"2026/2027","matches":{\n"a":null,\n"b":null\n}}\n');
    expect(parseSeasonMatches(text)).toEqual({ a: null, b: null });
  });

  it('reads back the fixtures it writes', () => {
    const fixtures = [fixture('m2'), fixture('m1')];
    const text = serializeSeasonFixtures('2026/2027', fixtures);
    expect(text.split('\n')).toHaveLength(5);
    expect(parseSeasonFixtures(text).map((f) => f.id)).toEqual(['m1', 'm2']);
  });
});

describe('fetchMatchRecords', () => {
  const fixtures = ['a', 'b', 'c'].map((id) => fixture(id));

  it('asks for matches in batches and keeps a match the CMS has no record for as null', async () => {
    const batches: string[][] = [];
    const records = await fetchMatchRecords(fixtures, {
      batchSize: 2,
      fetchBatch: async (batch) => {
        batches.push(batch.map((f) => f.id));
        return new Map(batch.map((f) => [f.id, null]));
      },
    });
    expect(batches).toEqual([['a', 'b'], ['c']]);
    expect([...records.keys()].sort()).toEqual(['a', 'b', 'c']);
  });

  it('asks again a match at a time when a batch is rejected', async () => {
    const one: string[] = [];
    const records = await fetchMatchRecords(fixtures, {
      fetchBatch: async () => {
        throw new Error('batch rejected');
      },
      fetchOne: async (f) => {
        one.push(f.id);
        return null;
      },
    });
    expect(one.sort()).toEqual(['a', 'b', 'c']);
    expect(records.size).toBe(3);
  });
});

function keepRecord(id: string, players: number): MatchCentreData {
  return {
    fixture: {
      id,
      compId: 'c',
      compName: 'Comp',
      dateTime: '2026-10-31T17:00:00Z',
      season: '2026/2027',
      venue: '',
      homeTeam: { id: '', teamId: '', crest: '', name: 'Home', score: '1' },
      awayTeam: { id: '', teamId: '', crest: '', name: 'Away', score: '0' },
    },
    commentary: [],
    players: Array.from({ length: players }, (_, n) => ({
      id: `p${n}`,
      name: `P${n}`,
      position: `${n}`,
      shirtNumber: `${n}`,
      isHome: true,
    })),
    substitutes: [],
    coaches: [],
  };
}

describe('keepRecordedMatches', () => {
  const record = keepRecord;

  it('keeps the archived record when the CMS answers with none, which is a failed read, not a lost match', () => {
    const archived = { a: record('a', 15) };
    expect(keepRecordedMatches({ a: null }, archived).a).toBe(archived.a);
  });

  it('keeps the archived lineup when the CMS answers with an empty one', () => {
    const archived = { a: record('a', 15) };
    expect(keepRecordedMatches({ a: record('a', 0) }, archived).a).toBe(archived.a);
  });

  it('takes the CMS answer when it has a lineup, so a correction replaces the old record', () => {
    const pulled = { a: record('a', 16) };
    expect(keepRecordedMatches(pulled, { a: record('a', 15) }).a).toBe(pulled.a);
  });

  it('keeps null for a match the archive never had, and adds nothing the pull dropped', () => {
    expect(keepRecordedMatches({ a: null }, { a: null, gone: record('gone', 15) })).toEqual({ a: null });
    expect(keepRecordedMatches({ a: null }, null)).toEqual({ a: null });
  });
});

describe('fixturesToRefill', () => {
  const record = keepRecord;
  const fixtures = [
    fixture('null-result'),
    fixture('has-lineup'),
    fixture('empty-lineup'),
    fixture('null-forfeit', { status: 'Forfeit' }),
    fixture('null-unplayed', { status: 'Fixture', homeTeam: { name: 'A', score: '' }, awayTeam: { name: 'B', score: '' } }),
    fixture('not-read'),
  ];
  const archived = {
    'null-result': null,
    'has-lineup': record('has-lineup', 15),
    'empty-lineup': record('empty-lineup', 0),
    'null-forfeit': null,
    'null-unplayed': null,
  };
  const ids = (list: FeedFixture[]) => list.map((f) => f.id);

  it('picks the played fixtures archived as null, and not forfeits, unplayed fixtures, or records with players', () => {
    expect(ids(fixturesToRefill(fixtures, archived, { nullRecords: true }, NOW))).toEqual(['null-result']);
  });

  it('picks the fixtures named, whatever the archive holds for them', () => {
    expect(ids(fixturesToRefill(fixtures, archived, { ids: ['has-lineup', 'not-read'] }, NOW))).toEqual(['has-lineup', 'not-read']);
  });

  it('picks both when asked for both, once each', () => {
    expect(ids(fixturesToRefill(fixtures, archived, { ids: ['null-result', 'has-lineup'], nullRecords: true }, NOW))).toEqual(['null-result', 'has-lineup']);
  });
});

describe('fillMatchRecords', () => {
  it('takes a pulled record that has a lineup, and keeps what the archive holds when the pull has none', () => {
    const archived = { a: keepRecord('a', 15), b: null, c: keepRecord('c', 15) };
    const pulledA = keepRecord('a', 16);
    const pulledB = keepRecord('b', 15);
    const filled = fillMatchRecords(archived, new Map([['a', pulledA], ['b', pulledB], ['c', null]]));
    expect(filled.a).toBe(pulledA);
    expect(filled.b).toBe(pulledB);
    expect(filled.c).toBe(archived.c);
  });

  it('leaves a match the CMS still has no record for as the archive had it', () => {
    expect(fillMatchRecords({ a: null }, new Map([['a', null]]))).toEqual({ a: null });
  });
});

describe('buildPublished', () => {
  const player = (id: string, name: string, isHome: boolean) => ({ id: `${id}__1`, name, position: 'Prop', shirtNumber: '1', isHome });
  const match = (f: FeedFixture, home: string[], away: string[]): MatchCentreData => ({
    fixture: {
      id: f.id,
      compId: f.compId,
      compName: f.compName,
      dateTime: f.dateTime,
      season: f.season,
      venue: '',
      homeTeam: { id: '', teamId: '', crest: '', name: f.homeTeam.name, score: f.homeTeam.score },
      awayTeam: { id: '', teamId: '', crest: '', name: f.awayTeam.name, score: f.awayTeam.score },
    },
    commentary: [],
    players: [...home.map((id) => player(id, `Home ${id}`, true)), ...away.map((id) => player(id, `Away ${id}`, false))],
    substitutes: [],
    coaches: [],
  });

  it("writes each club's own rows, gaps and results from the archived matches alone", () => {
    const played = fixture('m1');
    const noLineup = fixture('m2', { dateTime: '2026-10-08T15:00:00Z' });
    const data = buildPublished([played, noLineup], [match(played, ['p1'], ['p2'])], eligibility, NOW);

    expect(data.season).toBe('2026/2027');
    expect(data.clubs.map((club) => club.key)).toEqual(['nova', 'potomac']);
    const nova = data.clubFiles.nova;
    expect(nova.resultIds).toEqual(['m1', 'm2']);
    expect(nova.rows.map((row) => [row.playerId, row.teamName, row.played])).toEqual([['p1', 'NOVA MD3', 1]]);
    expect(nova.gaps.map((gap) => [gap.fixtureId, gap.kind])).toEqual([['m2', 'no-lineup']]);
    expect(data.clubFiles.potomac.rows.map((row) => row.playerId)).toEqual(['p2']);
  });

  it('numbers two clubs whose names make the same file name', () => {
    const f = fixture('m1', { homeTeam: { name: 'St. Louis MD3', score: '5' }, awayTeam: { name: 'St Louis MD3', score: '7' } });
    expect(buildPublished([f], [], eligibility, NOW).clubs.map((club) => club.key)).toEqual(['st-louis', 'st-louis-2']);
  });
});
