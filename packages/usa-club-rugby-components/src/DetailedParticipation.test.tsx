import { describe, expect, it } from 'bun:test';
import { screen, within } from '@testing-library/react';
import { DetailedParticipation } from './DetailedParticipation.tsx';
import { club, fixtures, playerHref, renderInHost, saved } from './__fixtures__/report.tsx';

const renderDetail = () =>
  renderInHost(<DetailedParticipation club={club} saved={saved} fixtures={fixtures} playerHref={playerHref} />);

describe('the detailed view', () => {
  it('has a column for each round, shared by the divisions', async () => {
    await renderDetail();
    const headers = within(screen.getAllByRole('row')[0]).getAllByRole('columnheader').map((cell) => cell.textContent);
    expect(headers).toEqual(['Player', 'Division', 'Round 1', 'Round 2', 'Round 3', 'Round 4', 'Round 9']);
  });

  it('gives a player a row for each division, with Played badges where they started', async () => {
    await renderDetail();
    const rows = screen.getAllByRole('row');
    const d1 = rows.find((row) => within(row).queryByText('Ina Over'));
    expect(d1).toBeTruthy();
    expect(within(d1 as HTMLElement).getByText('D1')).toBeTruthy();
    expect(within(d1 as HTMLElement).getAllByText('Played')).toHaveLength(4);
  });

  it('links each name to the player’s page, once', async () => {
    await renderDetail();
    expect(screen.getByRole('link', { name: 'Ina Over' }).getAttribute('href')).toBe('/player/ina');
  });

  it('links each badge to its fixture’s match page, when the host has one', async () => {
    await renderInHost(
      <DetailedParticipation club={club} saved={saved} fixtures={fixtures} matchHref={(id) => `/match/${id}`} />,
    );
    const links = screen.getAllByRole('link', { name: 'Played' });
    expect(links[0].getAttribute('href')).toMatch(/^\/match\//);
  });
});
