import type { GetStaticPaths, GetStaticProps } from 'next';
import { useRouter } from 'next/router';
import {
  COMPETITION_TABS,
  competitionLabel,
  competitionTab,
  DEFAULT_LEADER_FILTERS,
  defaultCompetitionTab,
  type FeedFixture,
  formatDateTime,
  ladderCrests,
  type LeaderFilters,
  type PublishedCompetitionFile,
  readLeaderFilters,
  splitFixtures,
} from '@zmnatz/usa-club-rugby-data';
import { CompetitionFixtures, CompetitionLeaders, CompetitionStandings, Tabs } from '@zmnatz/usa-club-rugby-html';
import Head from 'next/head';
import { PageMeta } from '@/components/PageMeta';
import { Crumbs } from '@/components/Crumbs';
import type { Subscription } from '@/components/SubscribeMenu';
import {
  COMPETITION_TAB_PARAM,
  competitionCalendarPath,
  competitionFeedPath,
  competitionsPath,
  competitionPath,
  competitionTabHref,
  LEADERS_ALL_PARAM,
  LEADERS_SORT_PARAM,
  LEADERS_TEAM_PARAM,
  matchPath,
  pageHref,
  playerPath,
  playerSeasonPath,
  seasonClubPath,
} from '@/utils/paths';
import { competitionPathOf, findCompetition } from '@/utils/competitionRoutes';
import { published } from '@/utils/published';

/** The competition's file, its fixtures split as of when the data was pulled. */
interface CompetitionProps {
  competition: Omit<PublishedCompetitionFile, 'fixtures'>;
  /** The competition's own path, which its tabs and matches are under. */
  path: string;
  results: FeedFixture[];
  upcoming: FeedFixture[];
  asOf: string;
  /** The scoring leaders with a page of their own: in the season's player index. */
  linked: string[];
  /** The competition's feeds, for the header's Subscribe menu. */
  subscribe: Subscription;
}

// Generated on first request and cached until the next deploy, like a club page (ADR 014).
// A competition is at its season's slug and its own, made from its name (`competitionSlugs`);
// a path not listed is a 404. The old `/competition/<id>/<fixture-id>` is also two segments,
// so a first segment that is a competition id redirects to that match's page.
export const getStaticPaths: GetStaticPaths = async () => ({ paths: [], fallback: 'blocking' });

export const getStaticProps: GetStaticProps<CompetitionProps> = async ({ params }) => {
  const { season, competition: slug } = params ?? {};
  if (typeof season !== 'string' || typeof slug !== 'string') return { notFound: true };
  const route = await findCompetition(season, slug);
  if (!route) {
    const legacy = await competitionPathOf(season);
    return legacy
      ? { redirect: { destination: pageHref(matchPath(legacy, slug)), permanent: true } }
      : { notFound: true };
  }
  const file = await published.competition(route.id);
  if (!file) return { notFound: true };
  // As of the last pull, as the published counts are, so a page agrees with the list.
  const { generatedAt } = await published.index();
  const { fixtures, ...competition } = file;
  // A leader links to their page only when the season's index has them, so no link 404s.
  const index = file.current ? await published.playerIndex() : await published.seasonPlayerIndex(file.slug);
  const linked = file.leaders.players.flatMap((player) =>
    player.playerId && Object.hasOwn(index.players, player.playerId) ? [player.playerId] : [],
  );
  const path = competitionPath(route.seasonSlug, route.slug);
  const subscribe = {
    target: {
      name: `${competitionLabel(competition.name)} ${competition.season}`,
      feedHref: pageHref(competitionFeedPath(path)),
      calendarHref: pageHref(competitionCalendarPath(path)),
    },
  };
  return { props: { competition, path, ...splitFixtures(fixtures, new Date(generatedAt)), asOf: generatedAt, linked, subscribe } };
};

export default function CompetitionPage({ competition, path, results, upcoming, asOf, linked, subscribe }: CompetitionProps) {
  const { name, season, slug, current, ladder, clubs, leaders } = competition;
  // The open tab lives in the URL. The static HTML has no query, so it shows the default tab
  // until the router reads it.
  const router = useRouter();
  const fallback = defaultCompetitionTab(ladder);
  const tab = router.isReady ? competitionTab(router.query[COMPETITION_TAB_PARAM], ladder) : fallback;
  // So do the Leaders tab's ranking, team and length.
  const leaderFilters = router.isReady
    ? readLeaderFilters(
        router.query[LEADERS_SORT_PARAM],
        router.query[LEADERS_TEAM_PARAM],
        router.query[LEADERS_ALL_PARAM],
        leaders,
      )
    : DEFAULT_LEADER_FILTERS;
  const setLeaderFilters = (next: LeaderFilters) => {
    const query = { ...router.query };
    delete query[LEADERS_SORT_PARAM];
    delete query[LEADERS_TEAM_PARAM];
    delete query[LEADERS_ALL_PARAM];
    if (next.sort !== DEFAULT_LEADER_FILTERS.sort) query[LEADERS_SORT_PARAM] = next.sort;
    if (next.team) query[LEADERS_TEAM_PARAM] = next.team;
    if (next.all) query[LEADERS_ALL_PARAM] = '1';
    router.push({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false });
  };
  const players = new Set(linked);
  const playerHref = (player: string) =>
    players.has(player) ? (current ? playerPath(player) : playerSeasonPath(player, slug)) : null;
  // A Locked Season's teams link to that season's club reports.
  const clubHref = current ? undefined : (key: string) => seasonClubPath(slug, key);
  const label = competitionLabel(name);
  const counts: Record<string, number> = { results: results.length, fixtures: upcoming.length };
  // A fixture carries no crest, so every tab takes its teams' crests from the ladder.
  const crests = ladderCrests(ladder);

  return (
    <>
      <PageMeta
        title={`${label} ${season} · USA Club Rugby Eligibility`}
        description={`${name}: standings, results, fixtures and scoring leaders for the ${season} season, from Rugby Xplorer.`}
      />
      <Head>
        <link rel="alternate" type="application/rss+xml" title={`${label} ${season} results`} href={subscribe.target.feedHref} />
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
          href: competitionTabHref(path, key, fallback),
        }))}
      >
        {tab === 'standings' && <CompetitionStandings ladder={ladder} clubs={clubs} clubHref={clubHref} crests={crests} />}
        {tab === 'results' && <CompetitionFixtures
            kind="results"
            fixtures={results}
            clubs={clubs}
            clubHref={clubHref}
            crests={crests}
            matchHref={(fixtureId) => matchPath(path, fixtureId)}
          />}
        {tab === 'fixtures' && <CompetitionFixtures
            kind="fixtures"
            fixtures={upcoming}
            clubs={clubs}
            clubHref={clubHref}
            crests={crests}
            matchHref={(fixtureId) => matchPath(path, fixtureId)}
          />}
        {tab === 'leaders' && (
          <CompetitionLeaders
            leaders={leaders}
            clubs={clubs}
            clubHref={clubHref}
            crests={crests}
            playerHref={playerHref}
            filters={leaderFilters}
            onFiltersChange={setLeaderFilters}
          />
        )}
      </Tabs>
    </>
  );
}
