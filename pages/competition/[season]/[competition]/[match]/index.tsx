import type { GetStaticPaths, GetStaticProps } from 'next';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import {
  competitionLabel,
  DEFAULT_MATCH_EVENT_FILTERS,
  type FeedFixture,
  ladderCrests,
  type MatchEventFilters,
  type MatchDetail,
  matchUrl,
  readMatchEventFilters,
} from '@zmnatz/usa-club-rugby-data';
import { MatchCenter } from '@zmnatz/usa-club-rugby-html';
import { Crumbs, PageLink } from '@/components/Crumbs';
import {
  competitionPath,
  competitionsPath,
  competitionTabHref,
  MATCH_EVENTS_PARAM,
  MATCH_SIDE_PARAM,
  matchReportUrl,
  pageHref,
  playerPath,
  playerSeasonPath,
  seasonClubPath,
  matchPath,
} from '@/utils/paths';
import { findCompetition } from '@/utils/competitionRoutes';
import { published } from '@/utils/published';

interface MatchProps {
  /** `path` is the competition's own, which this match is under. */
  competition: { id: string; name: string; season: string; slug: string; current: boolean; path: string };
  fixture: FeedFixture;
  detail: MatchDetail | null;
  /** When the data was last loaded, for the note on a match with no result. */
  refreshedAt: string;
  clubs: Record<string, string>;
  crests: Record<string, string>;
  /** The players on the sheets with a page of their own: in the season's player index. */
  linked: string[];
}

// Generated on first request and cached until the next deploy, like its competition's page
// (ADR 022). Every fixture of a listed competition has a page, played or not and record or
// not; anything else is a 404.
export const getStaticPaths: GetStaticPaths = async () => ({ paths: [], fallback: 'blocking' });

export const getStaticProps: GetStaticProps<MatchProps> = async ({ params }) => {
  const { season, competition: slug, match: fixtureId } = params ?? {};
  if (typeof season !== 'string' || typeof slug !== 'string' || typeof fixtureId !== 'string') return { notFound: true };
  const route = await findCompetition(season, slug);
  if (!route) return { notFound: true };
  const id = route.id;
  const file = await published.competition(id);
  const fixture = file?.fixtures.find((item) => item.id === fixtureId);
  if (!file || !fixture) return { notFound: true };
  const { generatedAt } = await published.index();
  const detail = await published.match(id, fixtureId);
  const path = competitionPath(route.seasonSlug, route.slug);
  // A player links to their page only when the season's index has them, so no link 404s.
  const index = file.current ? await published.playerIndex() : await published.seasonPlayerIndex(file.slug);
  const sheetIds = detail
    ? Object.values(detail.sheets).flatMap((sheet) => [...sheet.starters, ...sheet.substitutes].map((player) => player.id))
    : [];
  const teams = new Set([fixture.homeTeam.name, fixture.awayTeam.name]);
  const pick = (record: Record<string, string>) => Object.fromEntries(Object.entries(record).filter(([team]) => teams.has(team)));
  return {
    props: {
      competition: { id: file.id, name: file.name, season: file.season, slug: file.slug, current: file.current, path },
      fixture,
      detail,
      refreshedAt: generatedAt,
      clubs: pick(file.clubs),
      crests: pick(ladderCrests(file.ladder)),
      linked: [...new Set(sheetIds.filter((player) => player && Object.hasOwn(index.players, player)))],
    },
  };
};

export default function MatchPage({ competition, fixture, detail, refreshedAt, clubs, crests, linked }: MatchProps) {
  const { id, name, season, slug, current, path } = competition;
  // The event filters live in the URL. The static HTML has no query, so it shows every
  // event until the router reads it.
  const router = useRouter();
  // The report links back to this page by its full address, which only the browser knows (a
  // deploy preview has its own), so until then it carries the path.
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const filters = router.isReady
    ? readMatchEventFilters(router.query[MATCH_EVENTS_PARAM], router.query[MATCH_SIDE_PARAM])
    : DEFAULT_MATCH_EVENT_FILTERS;
  const setFilters = (next: MatchEventFilters) => {
    const query = { ...router.query };
    delete query[MATCH_EVENTS_PARAM];
    delete query[MATCH_SIDE_PARAM];
    if (next.kind !== DEFAULT_MATCH_EVENT_FILTERS.kind) query[MATCH_EVENTS_PARAM] = next.kind;
    if (next.side !== DEFAULT_MATCH_EVENT_FILTERS.side) query[MATCH_SIDE_PARAM] = next.side;
    router.push({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false });
  };
  const players = new Set(linked);
  const playerHref = (player: string) =>
    players.has(player) ? (current ? playerPath(player) : playerSeasonPath(player, slug)) : null;
  const clubHref = current ? undefined : (key: string) => seasonClubPath(slug, key);
  const label = competitionLabel(name);
  // What the archive holds, so a report says what the page was built from.
  const side = (team: FeedFixture['homeTeam'], sheet: MatchDetail['sheets']['home'] | undefined) => ({
    name: team.name,
    score: team.score ?? '',
    starters: sheet ? sheet.starters.length : null,
    substitutes: sheet ? sheet.substitutes.length : null,
  });
  const reportHref = matchReportUrl({
    season,
    competition: { id, name },
    fixtureId: fixture.id,
    home: side(fixture.homeTeam, detail?.sheets.home),
    away: side(fixture.awayTeam, detail?.sheets.away),
    dateTime: fixture.dateTime,
    events: detail ? detail.events.length : null,
    pageUrl: `${origin}${pageHref(matchPath(path, fixture.id))}`,
    xplorerUrl: matchUrl(fixture.id),
  });
  const scored = fixture.homeTeam.score !== '' && fixture.awayTeam.score !== '';
  const title = scored
    ? `${fixture.homeTeam.name} ${fixture.homeTeam.score}–${fixture.awayTeam.score} ${fixture.awayTeam.name}`
    : `${fixture.homeTeam.name} v ${fixture.awayTeam.name}`;

  return (
    <>
      <Head>
        <title>{`${title} · ${label} ${season} · USA Club Rugby Eligibility`}</title>
        <meta name="description" content={`${title}, ${name} ${season}${scored ? ': team sheets and match events from Rugby Xplorer.' : ', from Rugby Xplorer.'}`} />
      </Head>
      <Crumbs
        trail={[
          { label: 'All clubs', href: '/' },
          {
            label: current ? 'Standings and results' : `${season} standings and results`,
            href: competitionsPath(current ? '' : slug),
          },
          { label, href: competitionTabHref(path, 'results', '') },
          { label: `${fixture.homeTeam.name} v ${fixture.awayTeam.name}` },
        ]}
      />
      <h1 className="ec-sr">{title}</h1>
      <MatchCenter
        fixture={fixture}
        detail={detail}
        clubs={clubs}
        clubHref={clubHref}
        crests={crests}
        playerHref={playerHref}
        filters={filters}
        onFiltersChange={setFilters}
        refreshedAt={refreshedAt}
        links={
          <>
            <a href={matchUrl(fixture.id)} target="_blank" rel="noopener noreferrer">
              See this match in Rugby Xplorer
            </a>{' '}
            ·{' '}
            <a href={reportHref} target="_blank" rel="noopener noreferrer">
              Report incorrect data
            </a>
          </>
        }
      />
      <p className="small" style={{ textAlign: 'center' }}>
        <PageLink href={path}>Back to {label}</PageLink>
      </p>
    </>
  );
}
