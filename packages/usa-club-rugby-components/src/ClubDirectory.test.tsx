import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { PublishedClub, PublishedPlayersFile } from '@zmnatz/usa-club-rugby-data';
import { ClubDirectory, type ClubDirectoryProps } from './ClubDirectory.tsx';
import { EligibilityLinksProvider, type EligibilityRoutes, useEligibilityLinks } from './links.tsx';

const clubs: PublishedClub[] = [
  { key: 'bayside', name: 'Bayside', sides: [{ label: 'D2', teamName: 'Bayside MD2' }] },
  { key: 'harbor-city', name: 'Harbor City', sides: [{ label: 'D1', teamName: 'Harbor City MD1' }] },
];

const routes: EligibilityRoutes = {
  club: (key) => `/teams/${key}.html`,
  player: (id) => `/player?id=${encodeURIComponent(id)}`,
  methodology: () => '/about',
};

const renderDirectory = (props: Partial<ClubDirectoryProps> = {}) =>
  render(
    <EligibilityLinksProvider Link="a" routes={routes}>
      <ClubDirectory clubs={clubs} {...props} />
    </EligibilityLinksProvider>,
  );

/** A host's Link, marked so a test can tell it from a plain anchor. */
const HostLink = (props: { href: string }) => <a data-host-link {...props} />;

function PlayerLink({ id }: { id: string }) {
  const { Link, routes: hostRoutes } = useEligibilityLinks();
  return <Link href={hostRoutes.player(id)}>Player</Link>;
}

describe('ClubDirectory', () => {
  it('links each club to the given address instead of the club route, for a past season', () => {
    renderDirectory({ clubHref: (key) => `/season/2024-25/club/${key}` });
    expect(screen.getByRole('link', { name: /Bayside/ }).getAttribute('href')).toBe('/season/2024-25/club/bayside');
  });

  it('links each club through the plain anchor and custom route', () => {
    renderDirectory();
    const link = screen.getByRole('link', { name: /Harbor City/ });
    expect(link.tagName).toBe('A');
    expect(link.getAttribute('href')).toBe('/teams/harbor-city.html');
  });

  it("renders plain anchors, not the host's Link, which costs more to hydrate", () => {
    render(
      <EligibilityLinksProvider Link={HostLink} routes={routes}>
        <ClubDirectory clubs={clubs} />
      </EligibilityLinksProvider>,
    );
    const link = screen.getByRole('link', { name: /Bayside/ });
    expect(link.hasAttribute('data-host-link')).toBe(false);
    expect(link.getAttribute('href')).toBe('/teams/bayside.html');
  });

  it('puts the cursor in the filter when asked to', () => {
    renderDirectory({ autoFocus: true });
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Find a club' }));
  });

  it('leaves focus alone by default', () => {
    renderDirectory();
    expect(document.activeElement).toBe(document.body);
  });

  it('lists the competitions a search matches, once something is typed', () => {
    const competitions = [
      { id: 'c1', name: '2027 Harbor League', teams: 6, results: 1, fixtures: 2, hasLadder: true },
      { id: 'c2', name: '2027 Valley Cup', teams: 4, results: 0, fixtures: 2, hasLadder: false },
    ];
    const competitionHref = (id: string) => `/competition/${id}/`;
    const { rerender } = renderDirectory({ competitions, competitionHref, query: '' });
    expect(screen.getByRole('searchbox', { name: 'Find a club or competition' })).toBeDefined();
    expect(screen.queryByRole('list', { name: 'Competitions' })).toBeNull();
    rerender(
      <EligibilityLinksProvider Link="a" routes={routes}>
        <ClubDirectory clubs={clubs} competitions={competitions} competitionHref={competitionHref} query="harbor" />
      </EligibilityLinksProvider>,
    );
    const found = within(screen.getByRole('list', { name: 'Competitions' })).getAllByRole('link');
    expect(found.map((link) => link.getAttribute('href'))).toEqual(['/competition/c1/']);
    expect(found[0]?.textContent).toContain('Harbor League');
    expect(screen.getByRole('heading', { name: 'Clubs' })).toBeDefined();
  });

  it('leaves out its box for a host whose search is elsewhere, and filters by its query', () => {
    renderDirectory({ searchBox: false, query: 'harbor' });
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/teams/harbor-city.html']);
    expect(screen.getByText('1 of 2 clubs')).toBeDefined();
  });
});

describe('the directory filter', () => {
  const type = (value: string) => {
    const input = screen.getByRole('searchbox', { name: 'Find a club' });
    fireEvent.change(input, { target: { value } });
  };
  const shown = () => screen.queryAllByRole('link').map((link) => link.getAttribute('href'));

  it('filters by name or side', () => {
    renderDirectory();
    type('  md2 ');
    expect(shown()).toEqual(['/teams/bayside.html']);
    expect(screen.getByText('1 of 2 clubs')).toBeTruthy();
    expect(screen.queryByText('No club matches that search.')).toBeNull();
  });

  it('says when nothing matches, and restores the list when cleared', () => {
    renderDirectory();
    type('nowhere');
    expect(shown()).toEqual([]);
    expect(screen.getByText('No club matches that search.')).toBeTruthy();
    type('');
    expect(shown()).toHaveLength(2);
    expect(screen.getByText('2 of 2 clubs')).toBeTruthy();
  });
});

describe('searching for players', () => {
  const file: PublishedPlayersFile = {
    season: '2026/2027',
    players: { p1: { name: 'Chris Stone', clubs: ['bayside', 'harbor-city'] }, p2: { name: 'Ana Bay', clubs: ['harbor-city'] } },
  };
  const type = (value: string) => fireEvent.change(screen.getByRole('searchbox'), { target: { value } });

  it('lists the players whose names match under the clubs, with their clubs', async () => {
    renderDirectory({ loadPlayers: async () => file });
    type('bay');
    const players = within(await screen.findByRole('list', { name: 'Players' }));
    const [ana] = players.getAllByRole('link');
    expect(ana.getAttribute('href')).toBe('/player?id=p2');
    expect(ana.textContent).toContain('Harbor City');
    expect(screen.getByRole('link', { name: /Bayside/ })).toBeTruthy();
  });

  it('loads the players once, and not until there are letters enough to search', async () => {
    let loads = 0;
    renderDirectory({
      loadPlayers: async () => {
        loads += 1;
        return file;
      },
    });
    type('c');
    expect(loads).toBe(0);
    type('ch');
    await screen.findByRole('link', { name: /Chris Stone/ });
    type('chr');
    expect(loads).toBe(1);
  });

  it('still searches the clubs when the players won’t load', async () => {
    renderDirectory({ loadPlayers: () => Promise.reject(new Error('offline')) });
    type('bay');
    expect(await screen.findByText(/Players couldn't be loaded/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Bayside/ })).toBeTruthy();
  });

  it('shows the text its host keeps, and asks the host to change it', () => {
    const changes: string[] = [];
    renderDirectory({ query: 'harbor', onQueryChange: (next) => changes.push(next) });
    expect(screen.queryByRole('link', { name: /Bayside/ })).toBeNull();
    type('bay');
    expect(changes).toEqual(['bay']);
  });
});

describe('EligibilityLinksProvider', () => {
  it('can express a query-string player route', () => {
    render(
      <EligibilityLinksProvider Link="a" routes={routes}>
        <PlayerLink id="a b" />
      </EligibilityLinksProvider>,
    );
    expect(screen.getByRole('link', { name: 'Player' }).getAttribute('href')).toBe('/player?id=a%20b');
  });

  it('explains itself when a host forgets it', () => {
    expect(() => render(<PlayerLink id="x" />)).toThrow('EligibilityLinksProvider');
  });
});
