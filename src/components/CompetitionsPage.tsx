import type { CompetitionSeason } from '@zmnatz/usa-club-rugby-data';
import { CompetitionDirectory } from '@zmnatz/usa-club-rugby-html';
import { PageMeta } from '@/components/PageMeta';
import { Crumbs, PageLink } from '@/components/Crumbs';
import { competitionsPath, pageHref } from '@/utils/paths';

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
  return (
    <>
      <PageMeta
        title={`${shown.season} standings and results · USA Club Rugby Eligibility`}
        description={`Standings, results and fixtures for every USA Club Rugby senior club competition in the ${shown.season} season, from Rugby Xplorer.`}
      />
      <Crumbs
        trail={[
          { label: 'All clubs', href: '/' },
          ...(shown.current ? [] : [{ label: 'Standings and results', href: competitionsPath() }]),
          { label: shown.current ? 'Standings and results' : shown.season },
        ]}
      />
      <h1>{shown.current ? 'Standings and results' : `${shown.season} standings and results`}</h1>
      {seasons.length > 1 && (
        <nav className="ec-sidenav season-links" aria-label="Season">
          {seasons.map((item) => (
            <PageLink key={item.slug} href={seasonHref(item)} aria-current={item.slug === shown.slug ? 'page' : undefined}>
              {item.season}
            </PageLink>
          ))}
        </nav>
      )}
      <CompetitionDirectory
        competitions={shown.competitions}
        // The header's search finds competitions, so the list has no box of its own.
        searchBox={false}
        // An anchor in the directory, so with the trailing slash (see pageHref).
        competitionHref={(id) => pageHref(competitionPaths[id] ?? '/competitions')}
      />
      <p className="lead section-gap">
        Every senior club competition in Rugby Xplorer in the {shown.season} season
        {shown.current ? ', as of the last nightly update' : ''}. Tables are Rugby Xplorer&apos;s own, under each competition&apos;s points system.
      </p>
    </>
  );
}
