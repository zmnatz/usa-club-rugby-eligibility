import Head from 'next/head';
import { useRouter } from 'next/router';
import type { CompetitionSeason } from '@zmnatz/usa-club-rugby-data';
import { CompetitionDirectory } from '@zmnatz/usa-club-rugby-html';
import { Crumbs, PageLink } from '@/components/Crumbs';
import { COMPETITION_FILTER_PARAM, competitionsPath, pageHref } from '@/utils/paths';

export interface CompetitionsPageProps {
  /** The season shown, with its competitions. */
  shown: CompetitionSeason;
  /** Every published season, newest first, for moving between them. */
  seasons: Pick<CompetitionSeason, 'season' | 'slug' | 'current'>[];
  /** Each competition's own path, by id. */
  competitionPaths: Record<string, string>;
}

/** The current season's competitions are at `/competitions/`, a Locked Season's under its slug. */
const seasonHref = ({ slug, current }: Pick<CompetitionSeason, 'slug' | 'current'>) =>
  competitionsPath(current ? '' : slug);

/** A season's competitions, each linking to its standings, results and fixtures. */
export function CompetitionsPage({ shown, seasons, competitionPaths }: CompetitionsPageProps) {
  // The filter lives in the URL, so a refresh or a shared link keeps it. The static HTML has
  // no query, so it shows every competition until the router reads it.
  const router = useRouter();
  const value = router.isReady ? router.query[COMPETITION_FILTER_PARAM] : undefined;
  const filter = typeof value === 'string' ? value : '';
  const setFilter = (next: string) => {
    const query = { ...router.query };
    delete query[COMPETITION_FILTER_PARAM];
    if (next) query[COMPETITION_FILTER_PARAM] = next;
    router.replace({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false });
  };

  return (
    <>
      <Head>
        <title>{`${shown.season} standings and results · USA Club Rugby Eligibility`}</title>
        <meta
          name="description"
          content={`Standings, results and fixtures for every USA Club Rugby senior club competition in the ${shown.season} season, from Rugby Xplorer.`}
        />
      </Head>
      <Crumbs
        trail={[
          { label: 'All clubs', href: '/' },
          ...(shown.current ? [] : [{ label: 'Standings and results', href: competitionsPath() }]),
          { label: shown.current ? 'Standings and results' : shown.season },
        ]}
      />
      <h1>{shown.current ? 'Standings and results' : `${shown.season} standings and results`}</h1>
      <p className="lead">
        Every senior club competition in Rugby Xplorer in the {shown.season} season
        {shown.current ? ', as of the last nightly update' : ''}. Pick one to see its table, results and fixtures.
        Tables are Rugby Xplorer&apos;s own, under each competition&apos;s points system.
      </p>
      {seasons.length > 1 && (
        <p className="small">
          Seasons:{' '}
          {seasons.map((item, index) => (
            <span key={item.slug}>
              {index > 0 && ' · '}
              {item.slug === shown.slug ? (
                <strong>{item.season}</strong>
              ) : (
                <PageLink href={seasonHref(item)}>{item.season}</PageLink>
              )}
            </span>
          ))}
        </p>
      )}
      <CompetitionDirectory
        competitions={shown.competitions}
        filter={filter}
        onFilterChange={setFilter}
        // An anchor in the directory, so with the trailing slash (see pageHref).
        competitionHref={(id) => pageHref(competitionPaths[id] ?? '/competitions')}
      />
    </>
  );
}
