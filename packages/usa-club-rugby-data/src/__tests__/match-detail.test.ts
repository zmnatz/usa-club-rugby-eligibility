import { describe, expect, it } from 'vitest';
import type { FeedFixture } from '../feeds.ts';
import {
  buildMatchDetail,
  competitionMatchDetails,
  filterMatchEvents,
  matchEventKind,
  readMatchEventFilters,
} from '../matchDetail.ts';
import type { MatchCentreData } from '../playerHistory.ts';

const player = (id: string, name: string, shirtNumber: string, isHome: boolean) => ({
  id: `${id}__${shirtNumber}`,
  name,
  position: shirtNumber,
  shirtNumber,
  isHome,
});

const side = (name: string, score: string) => ({ id: '', teamId: '', crest: '', name, score });
const event = (minute: string, type: string, comment: string) => ({ id: `${minute}${comment}`, minute, type, comment });

const match: MatchCentreData = {
  fixture: {
    id: 'm1',
    compId: 'c1',
    compName: 'Capital Men D1',
    dateTime: '2026-10-01T15:00:00Z',
    season: '2026/2027',
    venue: 'Cabin John',
    homeTeam: side('NOVA MD1', '12'),
    awayTeam: side('Potomac MD1', '5'),
  },
  commentary: [
    event('60', 'Substitution - Tactical', 'Substitution - Tactical Off: Ann  Test, On: Cat Bench'),
    event('12', 'Try', 'Try - Ann Test'),
    event('13', 'Conversion Unsuccessful', 'Conversion Unsuccessful - Ann Test'),
    event('30', 'Yellow Card - Foul Play', 'Yellow Card - Foul Play Bob Away'),
    event('40', 'Try', 'Try - Name Withheld'),
    event('0', 'Penalty Try', 'Penalty Try'),
  ],
  players: [player('a', 'Ann Test', '9', true), player('h', 'Name Withheld', '1', true), player('b', 'Bob Away', '10', false)],
  substitutes: [player('c', 'Cat Bench', '16', true), player('d', 'Dan Bench', '17', true)],
  coaches: [{ id: 'coach', name: 'Coach Home', position: 'Coach', shirtNumber: '', isHome: true }],
};

describe('buildMatchDetail', () => {
  const report = buildMatchDetail(match);

  it("lists each side's starters and substitutes in shirt order, with who came on", () => {
    expect(report.sheets.home.starters.map((item) => [item.id, item.name, item.withheld])).toEqual([
      ['h', 'Name Withheld', true],
      ['a', 'Ann Test', false],
    ]);
    expect(report.sheets.home.substitutes.map((item) => [item.name, item.cameOn])).toEqual([
      ['Cat Bench', true],
      ['Dan Bench', false],
    ]);
    expect(report.sheets.home.coaches).toMatchObject([{ id: '', name: 'Coach Home' }]);
    expect(report.sheets.away.starters.map((item) => item.name)).toEqual(['Bob Away']);
  });

  it('puts events in minute order, each on the side of the player it names', () => {
    expect(report.events.map((item) => [item.minute, item.kind, item.player ?? item.on, item.side])).toEqual([
      // A minute of 0 is the record's default when none was entered, so it has none.
      [undefined, 'score', undefined, null],
      ['12', 'score', 'Ann Test', 'home'],
      ['13', 'miss', 'Ann Test', 'home'],
      ['30', 'card', 'Bob Away', 'away'],
      ['40', 'score', 'Name Withheld', null],
      ['60', 'substitution', 'Cat Bench', 'home'],
    ]);
    expect(report.events[5]).toMatchObject({ off: 'Ann Test', on: 'Cat Bench' });
  });

  it("doesn't say who came on when the record has no substitutions", () => {
    const quiet = buildMatchDetail({ ...match, commentary: [] });
    expect(quiet.sheets.home.substitutes[0].cameOn).toBeUndefined();
  });
});

describe('competitionMatchDetails', () => {
  it("files each record under its fixture's competition", () => {
    const fixture = { id: 'm1', compId: 'c1' } as FeedFixture;
    const unplayed = { id: 'm2', compId: 'c1' } as FeedFixture;
    expect(Object.keys(competitionMatchDetails([fixture, unplayed], [match]).c1)).toEqual(['m1']);
  });
});

describe('match events', () => {
  it('reads the kind of an event type', () => {
    expect(matchEventKind('Try')).toBe('score');
    expect(matchEventKind('Penalty Try')).toBe('score');
    expect(matchEventKind('Penalty Goal Unsuccessful')).toBe('miss');
    expect(matchEventKind('Red Card - 2 x Yellow Card')).toBe('card');
    expect(matchEventKind('Substitution - Blood Injury')).toBe('substitution');
    expect(matchEventKind('Serious Injury')).toBe('other');
  });

  it('filters by kind and side, counting each kind', () => {
    const { events } = buildMatchDetail(match);
    const { shown, counts } = filterMatchEvents(events, { kind: 'scores', side: 'home' });
    expect(shown.map((item) => item.type)).toEqual(['Try', 'Conversion Unsuccessful']);
    expect(counts).toEqual({ all: 6, scores: 4, substitutions: 1, cards: 1 });
  });

  it('reads filters from the URL, an unknown value as the default', () => {
    expect(readMatchEventFilters('cards', 'away')).toEqual({ kind: 'cards', side: 'away' });
    expect(readMatchEventFilters('nonsense', undefined)).toEqual({ kind: 'all', side: 'all' });
  });
});
