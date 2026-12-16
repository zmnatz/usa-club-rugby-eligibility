import { describe, expect, it } from 'bun:test';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { FeedFixture, MatchEventFilters, MatchDetail } from '@zmnatz/usa-club-rugby-data';
import { EligibilityLinksProvider, type EligibilityRoutes } from './links.tsx';
import { MatchCenter, type MatchCenterProps } from './MatchCenter.tsx';

const routes: EligibilityRoutes = {
  club: (key) => `/club/${key}`,
  player: (id) => `/player/${id}`,
  methodology: () => '/about',
};

const fixture: FeedFixture = {
  id: 'm1',
  compId: 'c1',
  compName: 'Capital Men D1',
  season: '2026/2027',
  dateTime: '2026-10-01T15:00:00Z',
  round: 'Round 1',
  status: 'Result',
  sourceType: '2',
  homeTeam: { name: 'NOVA MD1', score: '24' },
  awayTeam: { name: 'Potomac MD1', score: '17' },
};

const sheetPlayer = (id: string, name: string, shirtNumber: string, extra = {}) => ({
  id,
  name,
  position: shirtNumber,
  shirtNumber,
  withheld: name === 'Name Withheld',
  ...extra,
});

const detail: MatchDetail = {
  id: 'm1',
  dateTime: fixture.dateTime,
  venue: '',
  sheets: {
    home: {
      starters: [sheetPlayer('a', 'Ann Test', '9'), sheetPlayer('h', 'Name Withheld', '1')],
      substitutes: [sheetPlayer('c', 'Cat Bench', '16', { cameOn: true }), sheetPlayer('d', 'Dan Bench', '17', { cameOn: false })],
      coaches: [],
    },
    away: { starters: [sheetPlayer('b', 'Bob Away', '10')], substitutes: [], coaches: [] },
  },
  events: [
    { minute: '12', kind: 'score', type: 'Try', player: 'Ann Test', side: 'home' },
    { minute: '30', kind: 'card', type: 'Yellow Card - Foul Play', player: 'Bob Away', side: 'away' },
    { minute: '60', kind: 'substitution', type: 'Substitution - Tactical', on: 'Cat Bench', off: 'Ann Test', side: 'home' },
  ],
};

const show = (props: Partial<MatchCenterProps> = {}) =>
  render(
    <EligibilityLinksProvider Link="a" routes={routes}>
      <MatchCenter fixture={fixture} detail={detail} clubs={{ 'NOVA MD1': 'nova' }} {...props} />
    </EligibilityLinksProvider>,
  );

describe('MatchCenter', () => {
  it("leads each event with its team's crest, named for a screen reader, instead of a team-name column", () => {
    show({ crests: { 'NOVA MD1': 'https://crest.example/nova.png' } });
    const events = screen.getByRole('region', { name: 'Match events' });
    const crest = within(events).getAllByRole('img', { name: 'NOVA MD1' })[0];
    expect(crest.closest('li')?.firstElementChild).toBe(crest);
    // The name is no longer text in the row, only the crest's label.
    expect(crest.closest('li')?.textContent).not.toContain('NOVA MD1');
  });

  it('shows the host\'s links after the score and before the team sheets', () => {
    show({ links: <a href="https://xplorer.example/m">See this match in Rugby Xplorer</a> });
    const link = screen.getByRole('link', { name: 'See this match in Rugby Xplorer' });
    const score = screen.getByRole('region', { name: 'Score' });
    expect(score.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(link.compareDocumentPosition(screen.getAllByText(/Ann Test/)[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the score with each team, linking a team with a club', () => {
    show();
    const score = screen.getByRole('region', { name: 'Score' });
    expect(score.textContent).toContain('24');
    expect(score.textContent).toContain('17');
    expect(within(score).getByRole('link', { name: 'NOVA MD1' }).getAttribute('href')).toBe('/club/nova');
  });

  it("lists each side's team sheet, linking only players with a page", () => {
    show({ playerHref: (id) => (id === 'a' ? `/player/${id}` : null) });
    const home = screen.getByRole('region', { name: 'NOVA MD1 team sheet' });
    expect(within(home).getByRole('link', { name: 'Ann Test' }).getAttribute('href')).toBe('/player/a');
    expect(within(home).queryByRole('link', { name: 'Cat Bench' })).toBeNull();
    expect(within(home).getByText(/didn.t come on/)).toBeTruthy();
    expect(within(home).getByText(/isn.t public/)).toBeTruthy();
  });

  it('filters the events by kind and side through its host', () => {
    const changes: MatchEventFilters[] = [];
    show({ filters: { kind: 'all', side: 'away' }, onFiltersChange: (next) => changes.push(next) });
    const events = screen.getByRole('region', { name: 'Match events' });
    expect(within(events).getAllByRole('listitem')).toHaveLength(1);
    expect(within(events).getByText('Bob Away')).toBeTruthy();
    fireEvent.click(within(events).getByText(/Scores \(1\)/));
    expect(changes).toEqual([{ kind: 'scores', side: 'away' }]);
  });

  it("shows no time for an event entered without a minute", () => {
    show({ detail: { ...detail, events: [{ kind: 'score', type: 'Try', player: 'Ann Test', side: 'home' }] } });
    const events = screen.getByRole('region', { name: 'Match events' });
    expect(within(events).getByRole('listitem').textContent).not.toMatch(/\d'/);
  });

  it('says so when Rugby Xplorer has no record of the match', () => {
    show({ detail: null });
    expect(screen.getByText(/no lineup or events/)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Match events' })).toBeNull();
  });

  describe('with no recorded result', () => {
    const unscored: FeedFixture = {
      ...fixture,
      status: 'Fixture',
      homeTeam: { name: 'NOVA MD1', score: '' },
      awayTeam: { name: 'Potomac MD1', score: '' },
    };
    const refreshedAt = '2026-11-07T09:56:00Z';

    it('says details load nightly, and when they last did, once kickoff has passed', () => {
      show({ fixture: unscored, detail: null, refreshedAt });
      const note = screen.getByRole('note');
      expect(note.textContent).toContain('loaded nightly');
      expect(note.textContent).toMatch(/Nov 7, 2026.*9:56 AM UTC/);
      expect(screen.getByText(/no lineup or events are recorded/i)).toBeTruthy();
    });

    it('has no note for a match still to be played, a called-off one, or one with a result', () => {
      show({ fixture: { ...unscored, dateTime: '2026-11-08T15:00:00Z' }, detail: null, refreshedAt });
      expect(screen.queryByRole('note')).toBeNull();
      cleanup();
      show({ fixture: { ...unscored, status: 'Postponed' }, detail: null, refreshedAt });
      expect(screen.queryByRole('note')).toBeNull();
      cleanup();
      show({ detail: null, refreshedAt });
      expect(screen.queryByRole('note')).toBeNull();
    });

    it('has no note when the host gives no refresh time', () => {
      show({ fixture: unscored, detail: null });
      expect(screen.queryByRole('note')).toBeNull();
    });
  });
});
