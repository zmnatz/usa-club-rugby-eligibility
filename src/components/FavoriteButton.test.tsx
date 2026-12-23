import { afterEach, describe, expect, it } from 'bun:test';
import { fireEvent, render, screen } from '@testing-library/react';
import type { PublishedClub } from '@zmnatz/usa-club-rugby-data';
import { FAVORITE_PLAYERS_KEY, FAVORITES_KEY } from '@/utils/favorites';
import { FavoriteButton } from './FavoriteButton';
import { Favorites } from './Favorites';

const clubs: PublishedClub[] = [
  { key: 'albany', name: 'Albany', sides: [{ label: 'D3', teamName: 'Albany D3' }] },
  { key: 'boise', name: 'Boise', sides: [{ label: 'D1', teamName: 'Boise D1' }] },
];

afterEach(() => {
  window.localStorage.clear();
  delete (window as { gtag?: unknown }).gtag;
});

describe('favorites', () => {
  it('adds a club from its page to the home page’s list, and takes it off again', () => {
    render(
      <>
        <FavoriteButton club="boise" />
        <Favorites clubs={clubs} clubHref={(key) => `/club/${key}/`} playerHref={(id) => `/player/${id}/`} />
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
    render(<FavoriteButton club="boise" />);
    const button = screen.getByRole('button', { name: 'Favorite' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(events.map(([name, params]) => [name, params.favorite_type, params.favorite_key])).toEqual([
      ['add_favorite', 'club', 'boise'],
      ['remove_favorite', 'club', 'boise'],
    ]);
  });

  it('shows what another tab saved', () => {
    render(<Favorites clubs={clubs} clubHref={(key) => `/club/${key}/`} playerHref={(id) => `/player/${id}/`} />);
    window.localStorage.setItem(FAVORITES_KEY, '["albany"]');
    fireEvent(window, new StorageEvent('storage', { key: FAVORITES_KEY }));
    expect(screen.getByRole('region', { name: 'Favorites' }).textContent).toContain('Albany');
  });

  it('adds a player from their page to the home page’s list, by name, and sends an event', () => {
    const events: string[][] = [];
    (window as { gtag?: unknown }).gtag = (_command: string, name: string, params: Record<string, string>) =>
      events.push([name, params.favorite_type, params.favorite_key]);
    render(
      <>
        <FavoriteButton player={{ id: 'p1', name: 'Ann Lee', clubs: ['boise', 'gone'] }} />
        <Favorites clubs={clubs} clubHref={(key) => `/club/${key}/`} playerHref={(id) => `/player/${id}/`} />
      </>,
    );
    const button = screen.getByRole('button', { name: 'Favorite' });
    fireEvent.click(button);
    expect(window.localStorage.getItem(FAVORITE_PLAYERS_KEY)).toBe('[{"id":"p1","name":"Ann Lee","clubs":["boise","gone"]}]');
    expect(window.localStorage.getItem(FAVORITES_KEY)).toBeNull();
    const list = screen.getByRole('list', { name: 'Favorite players' });
    expect([...list.querySelectorAll('a')].map((link) => [link.getAttribute('href'), link.textContent])).toEqual([
      ['/player/p1/', 'Ann LeeBoise'],
    ]);
    fireEvent.click(button);
    expect(screen.queryByRole('region', { name: 'Favorites' })).toBeNull();
    expect(events).toEqual([
      ['add_favorite', 'player', 'p1'],
      ['remove_favorite', 'player', 'p1'],
    ]);
  });
});
