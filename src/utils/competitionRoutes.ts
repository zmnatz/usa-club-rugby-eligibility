import { type CompetitionRoute, competitionRoutes } from './competitionSlugs';
import { competitionPath } from './paths';
import { published } from './published';

// Where each competition lives, from the published list of every season's competitions. For
// getStaticProps and getServerSideProps only: a page passes its components the paths it needs.

const memo = new WeakMap<object, CompetitionRoute[]>();

async function allRoutes(): Promise<CompetitionRoute[]> {
  const seasons = await published.competitions();
  let routes = memo.get(seasons);
  if (!routes) {
    routes = competitionRoutes(seasons);
    memo.set(seasons, routes);
  }
  return routes;
}

/** The competition at a path, or null if none is published there. */
export async function findCompetition(seasonSlug: string, slug: string): Promise<CompetitionRoute | null> {
  return (await allRoutes()).find((route) => route.seasonSlug === seasonSlug && route.slug === slug) ?? null;
}

/** A competition's path by its CMS id, or null if none is published with that id. */
export async function competitionPathOf(id: string): Promise<string | null> {
  const route = (await allRoutes()).find((item) => item.id === id);
  return route ? competitionPath(route.seasonSlug, route.slug) : null;
}

/** The paths of these competitions, by id; an id with no published competition has none. */
export async function competitionPathsOf(ids: Iterable<string>): Promise<Record<string, string>> {
  const wanted = new Set(ids);
  return Object.fromEntries(
    (await allRoutes())
      .filter((route) => wanted.has(route.id))
      .map((route) => [route.id, competitionPath(route.seasonSlug, route.slug)]),
  );
}
