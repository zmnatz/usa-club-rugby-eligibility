import type { GetStaticProps } from 'next';
import { type CompetitionSummary, createPublishedClient, formatDateTime } from '@zmnatz/usa-club-rugby-data';
import { ClubDirectory } from '@zmnatz/usa-club-rugby-html';
import { PageMeta } from '@/components/PageMeta';
import { PageLink } from '@/components/Crumbs';
import { Favorites } from '@/components/Favorites';
import { useQueryParam } from '@/components/useQueryText';
import { competitionPathsOf } from '@/utils/competitionRoutes';
import { clubPath, pageHref, playerPath, SEARCH_PARAM, seasonPath, seasonsPath, statsPath } from '@/utils/paths';
import { published, type PublishedClub, type PublishedSeason } from '@/utils/published';

interface HomeProps {
  clubs: PublishedClub[];
  season: string;
  generatedAt: string;
  pastSeasons: PublishedSeason[];
  /** This season's competitions, which the search also finds, and each one's path. */
  competitions: CompetitionSummary[];
  competitionPaths: Record<string, string>;
}

export const getStaticProps: GetStaticProps<HomeProps> = async () => {
  const [index, pastSeasons, competitionSeasons] = await Promise.all([
    published.index(),
    published.seasons(),
    published.competitions(),
  ]);
  const competitions = competitionSeasons.find((item) => item.current)?.competitions ?? [];
  const competitionPaths = await competitionPathsOf(competitions.map(({ id }) => id));
  return {
    props: {
      clubs: index.clubs,
      season: index.season,
      generatedAt: index.generatedAt,
      pastSeasons,
      competitions,
      competitionPaths,
    },
  };
};

// The player index is big, so it is read in the browser, and only once someone searches.
const { playerIndex } = createPublishedClient({ baseUrl: '/data' });

export default function HomePage({ clubs, season, generatedAt, pastSeasons, competitions, competitionPaths }: HomeProps) {
  // Typed in the header's search, which on this page lists what it finds here.
  const query = useQueryParam(SEARCH_PARAM);
  return (
    <>
      <PageMeta
        title="USA Club Rugby Eligibility"
        description="NCS player eligibility for every USA Club Rugby senior club, worked out from the Rugby Xplorer match record."
      />
      <h1>NCS Eligibility</h1>
      <p className="small">
        {season} season · updated {formatDateTime(generatedAt)} · <a href="#about">About this list</a>
      </p>
      {/* While a search is typed, its results come first instead. */}
      {!query && (
        <Favorites
          clubs={clubs}
          clubHref={(key) => pageHref(clubPath(key))}
          playerHref={(id) => pageHref(playerPath(id))}
        />
      )}
      <ClubDirectory
        clubs={clubs}
        clubHref={(key) => pageHref(clubPath(key))}
        searchBox={false}
        query={query}
        competitions={competitions}
        // An anchor in the directory, so with the trailing slash (see pageHref).
        competitionHref={(id) => pageHref(competitionPaths[id] ?? '/competitions')}
        loadPlayers={playerIndex}
      />
      <section id="about" className="section-gap">
        <h2>About this list</h2>
        <p className="lead">
          Pick a club to see which players are eligible for the National Championship Series,
          counted from the lineups and substitutions entered in Rugby Xplorer for every senior club
          league and local playoff match. Super Regionals, National Championships, 7s, friendlies,
          crossovers, Men&apos;s Division IV and Women&apos;s Division III don&apos;t count. Fixtures
          still to play before Super Regionals count towards the two-match minimums, shown as on
          track (experimental). <PageLink href="/methodology">How this report is worked out</PageLink>.
        </p>
        <p className="small">
          A club is listed once it has a fixture entered in Rugby Xplorer this season in a competition that counts,
          whether or not it has been played yet. A club whose season starts later appears once its first fixture is
          entered
          {pastSeasons[0] && (
            <>
              ; until then, find it in <PageLink href={seasonPath(pastSeasons[0].slug)}>last season&apos;s clubs</PageLink>
            </>
          )}
          .
        </p>
        {pastSeasons.length > 0 && (
          <p className="small">
            <PageLink href={seasonsPath}>Past seasons</PageLink>:{' '}
            {pastSeasons.map(({ season: past, slug }, index) => (
              <span key={slug}>
                {index > 0 && ' · '}
                <PageLink href={seasonPath(slug)}>{past}</PageLink> (<PageLink href={statsPath(slug)}>stats</PageLink>)
              </span>
            ))}
            {' · '}
            <PageLink href={statsPath('')}>Stats across all past seasons</PageLink>
          </p>
        )}
        <p>
          <PageLink href="/csv" className="ec-btn">
            Check a Match Participation Report (CSV)
          </PageLink>
        </p>
      </section>
    </>
  );
}
