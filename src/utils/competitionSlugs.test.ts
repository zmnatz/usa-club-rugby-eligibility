import { describe, expect, it } from 'bun:test';
import { competitionRoutes, competitionSlugs, slugify } from './competitionSlugs';

describe('slugify', () => {
  it('lowercases, drops apostrophes and turns every other run of characters into one hyphen', () => {
    expect(slugify("Midwest Men's D1 - Eastern")).toBe('midwest-mens-d1-eastern');
    expect(slugify('  Carolinas Men’s D1/D2 ')).toBe('carolinas-mens-d1-d2');
    expect(slugify('Atlántico  Women')).toBe('atlantico-women');
  });
});

describe('competitionSlugs', () => {
  it("names a competition by its name without the year, which every competition of the season shares", () => {
    const slugs = competitionSlugs([
      { id: 'a', name: "2027 Midwest Men's D1 - Eastern" },
      { id: 'b', name: 'MAC Men D1' },
    ]);
    expect(slugs.get('a')).toBe('midwest-mens-d1-eastern');
    expect(slugs.get('b')).toBe('mac-men-d1');
  });

  it('keeps the year when two names are the same without it, and numbers any that still match', () => {
    const slugs = competitionSlugs([
      { id: 'a', name: '2026 Empire Men D1' },
      { id: 'b', name: '2027 Empire Men D1' },
      { id: 'c', name: 'Texas Division 3' },
      { id: 'd', name: 'Texas Division 3' },
    ]);
    expect(slugs.get('a')).toBe('2026-empire-men-d1');
    expect(slugs.get('b')).toBe('2027-empire-men-d1');
    expect(slugs.get('c')).toBe('texas-division-3');
    expect(slugs.get('d')).toBe('texas-division-3-2');
  });

  it('gives the same names the same slugs whatever order they arrive in', () => {
    const list = [
      { id: 'c', name: 'Texas Division 3' },
      { id: 'd', name: 'Texas Division 3' },
    ];
    expect(competitionSlugs([...list].reverse())).toEqual(competitionSlugs(list));
  });
});

describe('competitionRoutes', () => {
  it('lists every competition with its season and name segments, one set of slugs per season', () => {
    const routes = competitionRoutes([
      { slug: '2026-27', competitions: [{ id: 'a', name: 'MAC Men D1', teams: 0, results: 0, fixtures: 0, hasLadder: false }] },
      { slug: '2025-26', competitions: [{ id: 'b', name: 'MAC Men D1', teams: 0, results: 0, fixtures: 0, hasLadder: false }] },
    ]);
    expect(routes).toEqual([
      { id: 'a', seasonSlug: '2026-27', slug: 'mac-men-d1' },
      { id: 'b', seasonSlug: '2025-26', slug: 'mac-men-d1' },
    ]);
  });
});
