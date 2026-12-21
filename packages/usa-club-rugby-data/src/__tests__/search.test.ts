import { describe, expect, it } from 'vitest';
import { indexLetter, nameScore, searchPlayers } from '../search.ts';

const players = {
  a: { name: 'Christian McPhetridge', clubs: ['bayside'] },
  b: { name: 'José Álvarez', clubs: ['harbor-city'] },
  c: { name: 'Chris Stone', clubs: ['bayside', 'harbor-city'] },
  d: { name: 'Alan Christie', clubs: [] },
};
const names = (query: string, limit?: number) => searchPlayers(players, query, limit).found.map((player) => player.name);

describe('searchPlayers', () => {
  it('finds a name by the starts of its words, in any order', () => {
    expect(names('mcphet chris')).toEqual(['Christian McPhetridge']);
  });

  it('ignores case and accents', () => {
    expect(names('JOSE alv')).toEqual(['José Álvarez']);
  });

  it('puts names that start with the text first, then by name', () => {
    expect(names('chris')).toEqual(['Chris Stone', 'Christian McPhetridge', 'Alan Christie']);
  });

  it('lists nobody for one letter or none', () => {
    expect(names('c')).toEqual([]);
    expect(names('  ')).toEqual([]);
  });

  it('stops at the limit, and says how many there were', () => {
    expect(searchPlayers(players, 'chris', 1)).toMatchObject({ found: [{ id: 'c' }], total: 3 });
  });
});

describe('nameScore', () => {
  it('is best for the whole name and null for no match', () => {
    expect(nameScore('Chris Stone', 'chris stone')).toBe(0);
    expect(nameScore('Chris Stone', 'tone')).toBe(3);
    expect(nameScore('Chris Stone', 'smith')).toBeNull();
  });
});

describe('indexLetter', () => {
  it('files a name under its first letter, or # for a number', () => {
    expect([indexLetter('albany'), indexLetter('Élan'), indexLetter('1823')]).toEqual(['A', 'E', '#']);
  });
});
