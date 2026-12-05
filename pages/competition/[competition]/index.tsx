import type { GetStaticPaths, GetStaticProps } from 'next';
import Head from 'next/head';
import { useRouter } from 'next/router';
import {
  COMPETITION_TABS,
  competitionLabel,
  competitionTab,
  defaultCompetitionTab,
  type FeedFixture,
  formatDateTime,
  ladderCrests,
  type PublishedCompetitionFile,
  splitFixtures,
} from '@zmnatz/usa-club-rugby-data';
import { CompetitionFixtures, CompetitionStandings, Tabs } from '@zmnatz/usa-club-rugby-html';
import { Crumbs } from '@/components/Crumbs';
import { COMPETITION_TAB_PARAM, competitionsPath, competitionTabHref, matchPath, seasonClubPath } from '@/utils/paths';
import { published } from '@/utils/published';

/** The competition's file, its fixtures split as of when the data was pulled. */
interface CompetitionProps {
  competition: Omit<PublishedCompetitionFile, 'fixtures'>;
  results: FeedFixture[];
  upcoming: FeedFixture[];
  asOf: string;
}

// Generated on first request and cached until the next deploy, like a club page (ADR 014).
// A competition id names its file, whatever its season; an id not listed is a 404.
export const getStaticPaths: GetStaticPaths = async () => ({ paths: [], fallback: 'blocking' });

export const getStaticProps: GetStaticProps<CompetitionProps> = async ({ params }) => {
  const id = params?.competition;
  const file = typeof id === 'string' ? await published.competition(id) : null;
  if (!file) return { notFound: true };
  // As of the last pull, as the published counts are, so a page agrees with the list.
  const { generatedAt } = await published.index();
  const { fixtures, ...competition } = file;
  return { props: { competition, ...splitFixtures(fixtures, new Date(generatedAt)), asOf: generatedAt } };
};

export default function CompetitionPage({ competition, results, upcoming, asOf }: CompetitionProps) {
  const { id, name, season, slug, current, ladder, clubs } = competition;
  // The open tab lives in the URL. The static HTML has no query, so it shows the default tab
  // until the router reads it.
  const router = useRouter();
  const fallback = defaultCompetitionTab(ladder);
  const tab = router.isReady ? competitionTab(router.query[COMPETITION_TAB_PARAM], ladder) : fallback;
  // A Locked Season's teams link to that season's club reports.
  const clubHref = current ? undefined : (key: string) => seasonClubPath(slug, key);
  const label = competitionLabel(name);
  const counts: Record<string, number> = { results: results.length, fixtures: upcoming.length };
  // A fixture carries no crest, so every tab takes its teams' crests from the ladder.
  const crests = ladderCrests(ladder);

  return (
    <>
      <Head>
        <title>{`${label} ${season} · USA Club Rugby Eligibility`}</title>
        <meta
          name="description"
          content={`${name}: standings, results and fixtures for the ${season} season, from Rugby Xplorer.`}
        />
      </Head>
      <Crumbs
        trail={[
          { label: 'All clubs', href: '/' },
          { label: current ? 'Standings and results' : `${season} standings and results`, href: competitionsPath(current ? '' : slug) },
          { label },
        ]}
      />
      <h1>{label}</h1>
      <p className="small">
        {/* The full name, when the heading leaves out its year. */}
        {name !== label && `${name} · `}
        {season} season{current ? ` · as of ${formatDateTime(asOf)}` : ''}
      </p>
      <Tabs
        label="Competition"
        selected={tab}
        tabs={COMPETITION_TABS.map(([key, title]) => ({
          key,
          label: key in counts ? `${title} (${counts[key]})` : title,
          href: competitionTabHref(id, key, fallback),
        }))}
      >
        {tab === 'standings' && <CompetitionStandings ladder={ladder} clubs={clubs} clubHref={clubHref} crests={crests} />}
        {tab === 'results' && <CompetitionFixtures
            kind="results"
            fixtures={results}
            clubs={clubs}
            clubHref={clubHref}
            crests={crests}
            matchHref={(fixtureId) => matchPath(id, fixtureId)}
          />}
        {tab === 'fixtures' && <CompetitionFixtures kind="fixtures" fixtures={upcoming} clubs={clubs} clubHref={clubHref} crests={crests} />}
      </Tabs>
    </>
  );
}
