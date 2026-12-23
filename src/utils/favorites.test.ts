import { describe, expect, it } from 'bun:test';
import {
  favoriteClubs,
  MAX_FAVORITES,
  parseFavoritePlayers,
  parseFavorites,
  toggleFavorite,
  toggleFavoritePlayer,
} from './favorites';

describe('favorite clubs', () => {
  it('reads the stored list, and nothing from anything else', () => {
    expect(parseFavorites('["albany","boise"]')).toEqual(['albany', 'boise']);
    expect(parseFavorites(null)).toEqual([]);
    expect(parseFavorites('not json')).toEqual([]);
    expect(parseFavorites('{"albany":true}')).toEqual([]);
    expect(parseFavorites('["albany",3,"","albany"]')).toEqual(['albany']);
  });

  it('adds a club first, takes it out again, and keeps at most the limit', () => {
    expect(toggleFavorite(['boise'], 'albany')).toEqual(['albany', 'boise']);
    expect(toggleFavorite(['albany', 'boise'], 'albany')).toEqual(['boise']);
    const full = Array.from({ length: MAX_FAVORITES }, (_, index) => `club-${index}`);
    expect(toggleFavorite(full, 'new')).toHaveLength(MAX_FAVORITES);
    expect(toggleFavorite(full, 'new')[0]).toBe('new');
  });

  it('lists the favorites that are clubs this season, in the order they were added', () => {
    const clubs = [{ key: 'albany' }, { key: 'boise' }, { key: 'cape-fear' }];
    expect(favoriteClubs(['cape-fear', 'gone', 'albany'], clubs).map((club) => club.key)).toEqual(['cape-fear', 'albany']);
  });

  it('keeps players with their names, and drops anything without an id and a name', () => {
    expect(parseFavoritePlayers('[{"id":"p1","name":"Ann Lee"},{"id":"p1","name":"again"},{"id":"p2"},"x",null]')).toEqual([
      { id: 'p1', name: 'Ann Lee' },
    ]);
    expect(parseFavoritePlayers('{"id":"p1"}')).toEqual([]);
    const ann = { id: 'p1', name: 'Ann Lee' };
    const bo = { id: 'p2', name: 'Bo Ray' };
    expect(toggleFavoritePlayer([bo], ann)).toEqual([ann, bo]);
    expect(toggleFavoritePlayer([ann, bo], ann)).toEqual([bo]);
  });
});
