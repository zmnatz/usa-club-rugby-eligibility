import { describe, expect, it } from 'bun:test';
import { screen, within } from '@testing-library/react';
import { DetailedParticipation } from './DetailedParticipation.tsx';
import { club, fixtures, playerHref, renderInHost, saved } from './__fixtures__/report.tsx';

const renderDetail = () =>
  renderInHost(<DetailedParticipation club={club} saved={saved} fixtures={fixtures} playerHref={playerHref} />);

const rowsFor = (name: string) =>
  screen
    .getAllByRole('row')
    .filter((row) => within(row).queryByText(name) || row.querySelector('th .ec-sr')?.textContent === name);

describe('the detailed view', () => {
  it('has a column for each round, shared by the divisions, including ones still to play', async () => {
    await renderDetail();
    const headers = within(screen.getAllByRole('row')[0]).getAllByRole('columnheader').map((cell) => cell.textContent);
    expect(headers).toEqual(['Player', 'Division', 'Round 1', 'Round 2', 'Round 3', 'Round 4', 'Round 9']);
  });

  it('gives a player a row for each division, with Played badges where they started', async () => {
    await renderDetail();
    const [d1, d3] = rowsFor('Ina Over');
    expect(within(d1).getByText('D1')).toBeTruthy();
    expect(within(d1).getAllByText('Played')).toHaveLength(4);
    expect(within(d3).getByText('D3')).toBeTruthy();
    expect(within(d3).getAllByText('Played')).toHaveLength(1);
  });

  it('leaves a round empty for a player who took no part', async () => {
    await renderDetail();
    const d1 = rowsFor('Cal Careful')[0];
    expect(within(d1).getAllByText('Played')).toHaveLength(3);
    expect(within(d1).getAllByText('Did not take part')).toHaveLength(2);
  });

  it('links each name to the player’s page, once', async () => {
    await renderDetail();
    expect(screen.getAllByRole('link', { name: 'Ina Over' })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Ina Over' }).getAttribute('href')).toBe('/player/ina');
  });

  it('shades every other player, so a player’s rows read as one block', async () => {
    await renderDetail();
    const body = screen.getAllByRole('row').slice(1);
    const shaded = (name: string) => body.filter((row) => rowsFor(name).includes(row)).map((row) => row.classList.contains('ec-stripe'));
    const ina = shaded('Ina Over');
    expect(ina.length).toBe(2);
    expect(new Set(ina).size).toBe(1);
    const all = body.map((row) => row.classList.contains('ec-stripe'));
    expect(all).toContain(true);
    expect(all).toContain(false);
  });

  it('links each badge to its fixture’s match page, when the host has one', async () => {
    await renderInHost(
      <DetailedParticipation
        club={club}
        saved={saved}
        fixtures={fixtures}
        matchHref={(id) => (id === 'a1' ? `/competition/x/y/${id}` : undefined)}
      />,
    );
    const links = screen.getAllByRole('link', { name: /Played/ });
    // Round 1 of D1 is the only fixture with a page; three players started it.
    expect(new Set(links.map((link) => link.getAttribute('href')))).toEqual(new Set(['/competition/x/y/a1']));
    expect(links).toHaveLength(3);
    // The rest have no page, so they stay plain badges.
    expect(screen.getAllByText('Played').length).toBeGreaterThan(1);
  });
});
