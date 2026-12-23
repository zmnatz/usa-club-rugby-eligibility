import { afterEach, describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import type { PublishedClub } from '@zmnatz/usa-club-rugby-data';
import { FAVORITES_KEY } from '@/utils/favorites';
import { FavoriteButton } from './FavoriteButton';
import { FavoriteClubs } from './FavoriteClubs';

const clubs: PublishedClub[] = [
  { key: 'albany', name: 'Albany', sides: [{ label: 'D3', teamName: 'Albany D3' }] },
  { key: 'boise', name: 'Boise', sides: [{ label: 'D1', teamName: 'Boise D1' }] },
];

afterEach(() => {
  window.localStorage.clear();
  delete (window as { gtag?: unknown }).gtag;
});

describe('favorite clubs', () => {
  it('adds a club from its page to the home page’s list, and takes it off again', () => {
    render(
      <>
        <FavoriteButton clubKey="boise" />
        <FavoriteClubs clubs={clubs} clubHref={(key) => `/club/${key}/`} />
      </>,
    );
    const button = screen.getByRole('button', { name: 'Favorite' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByRole('region', { name: 'Favorites' })).toBeNull();

    fireEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(window.localStorage.getItem(FAVORITES_KEY)).toBe('["boise"]');
    const list = screen.getByRole('region', { name: 'Favorites' });
    expect([...list.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual(['/club/boise/']);

    fireEvent.click(button);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(window.localStorage.getItem(FAVORITES_KEY)).toBeNull();
    expect(screen.queryByRole('region', { name: 'Favorites' })).toBeNull();
  });

  it('sends an analytics event for each favorite added or taken out', () => {
    const events: [string, Record<string, string>][] = [];
    (window as { gtag?: unknown }).gtag = (_command: string, name: string, params: Record<string, string>) => events.push([name, params]);
    render(<FavoriteButton clubKey="boise" />);
    const button = screen.getByRole('button', { name: 'Favorite' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(events.map(([name, params]) => [name, params.club_key])).toEqual([
      ['add_favorite', 'boise'],
      ['remove_favorite', 'boise'],
    ]);
  });

  it('shows what another tab saved', () => {
    render(<FavoriteClubs clubs={clubs} clubHref={(key) => `/club/${key}/`} />);
    window.localStorage.setItem(FAVORITES_KEY, '["albany"]');
    fireEvent(window, new StorageEvent('storage', { key: FAVORITES_KEY }));
    expect(screen.getByRole('region', { name: 'Favorites' }).textContent).toContain('Albany');
  });
});
