import { type CompetitionSeason, competitionLabel } from '@zmnatz/usa-club-rugby-data';

/** Lowercase words joined by hyphens: apostrophes go, accents fold, anything else is a separator. */
export const slugify = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** A season's competitions' last path segments, by id. A competition is named without its year,
 *  which every competition of a season shares; two that are the same without it keep their
 *  years, and any still alike are numbered in id order, so a slug never depends on the order
 *  the competitions arrive in. */
export function competitionSlugs(competitions: { id: string; name: string }[]): Map<string, string> {
  const byLabel = new Map<string, string[]>();
  for (const { id, name } of competitions) {
    const label = slugify(competitionLabel(name)) || slugify(name) || id.toLowerCase();
    byLabel.set(label, [...(byLabel.get(label) ?? []), id]);
  }
  const names = new Map(competitions.map(({ id, name }) => [id, name]));
  const wanted = new Map<string, string>();
  for (const [label, ids] of byLabel) {
    for (const id of ids) wanted.set(id, ids.length > 1 ? slugify(names.get(id) ?? '') || label : label);
  }
  const taken = new Map<string, number>();
  const slugs = new Map<string, string>();
  for (const id of [...wanted.keys()].sort()) {
    const slug = wanted.get(id) as string;
    const n = (taken.get(slug) ?? 0) + 1;
    taken.set(slug, n);
    slugs.set(id, n === 1 ? slug : `${slug}-${n}`);
  }
  return slugs;
}

export interface CompetitionRoute {
  id: string;
  /** The season's path segment, e.g. "2026-27". */
  seasonSlug: string;
  /** The competition's own, unique within its season. */
  slug: string;
}

/** Where every published competition lives: `/competition/<season slug>/<slug>`. */
export function competitionRoutes(seasons: Pick<CompetitionSeason, 'slug' | 'competitions'>[]): CompetitionRoute[] {
  return seasons.flatMap((season) => {
    const slugs = competitionSlugs(season.competitions);
    return season.competitions.map(({ id }) => ({ id, seasonSlug: season.slug, slug: slugs.get(id) as string }));
  });
}
