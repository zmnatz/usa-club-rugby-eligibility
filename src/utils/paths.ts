// Routes, relative to the site's base path (Next adds that).

import type { StatusFilter, StatusFilters } from '@zmnatz/usa-club-rugby-data';
import type { EligibilityRoutes, ProblemReport } from '@zmnatz/usa-club-rugby-html';

/** A page's path as a plain anchor's href. Next adds the trailing slash its pages are served
 *  at only to its own links, so an anchor without it would go through a redirect. */
export const pageHref = (path: string): string => `${path}/`;

export const clubPath = (clubKey: string): string => `/club/${clubKey}`;

/** A club's players round by round, a page of its own beside its eligibility report. */
export const clubDetailedPath = (clubKey: string): string => `${clubPath(clubKey)}/detailed`;

/** A club's results as an RSS feed and its fixtures as an iCalendar file. They are pages like
 *  any other, with a trailing slash: `trailingSlash` would send a bare path to its slashed
 *  one anyway, and a calendar app follows that, so there is no file extension to keep. */
export const clubFeedPath = (clubKey: string): string => `${clubPath(clubKey)}/feed`;
export const clubCalendarPath = (clubKey: string): string => `${clubPath(clubKey)}/calendar`;

/** A club's feed and calendar narrowed to one side take its slug as `?side=` (`sideSlug`),
 *  so a side is not a route of its own: the club's routes serve both. */
export const SIDE_PARAM = 'side';
export const sideFeedHref = (clubKey: string, kind: 'feed' | 'calendar', sideSlug: string): string =>
  `${pageHref(kind === 'feed' ? clubFeedPath(clubKey) : clubCalendarPath(clubKey))}?${SIDE_PARAM}=${encodeURIComponent(sideSlug)}`;

/** A player's page is not under a club: they can play for several over time. It shows
 *  this season, or the newest they're in; a Locked Season they're in has a page of its own. */
export const playerPath = (playerId: string): string => `/player/${encodeURIComponent(playerId)}`;
export const playerSeasonPath = (playerId: string, slug: string): string =>
  `${playerPath(playerId)}/${encodeURIComponent(slug)}`;

/** The remote MCP server, and the page that explains how to connect to it. */
export const mcpPath = '/mcp';
export const assistantsPath = '/assistants';

/** The Locked Seasons published, a season's list of clubs, and a club's report for it. */
export const seasonsPath = '/season';
export const seasonPath = (slug: string): string => `${seasonsPath}/${encodeURIComponent(slug)}`;
export const seasonClubPath = (slug: string, clubKey: string): string =>
  `${seasonPath(slug)}/${encodeURIComponent(clubKey)}`;

/** Where a URL from before every page had a path of its own now lives, or null if it isn't
 *  one. They named the page by query: a Locked Season by `/season/?season=<slug>&club=<key>`
 *  (ADR 006), a player over a club report by `?player=<cms-id>`, a player page's season tab
 *  by `?season=<slug>`, and a player by `/player/?id=<cms-id>` (ADR 007). `pathname` is
 *  without the base path; the target has the trailing slash and no query. */
export const legacyRedirect = (pathname: string, search: string): string | null => {
  const query = new URLSearchParams(search);
  const param = (key: string) => query.get(key) || null;
  let parts: string[];
  try {
    parts = pathname.split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    // A malformed escape names no page: leave it to the 404.
    return null;
  }
  const [route, first] = parts;
  const player = param('player');

  if (route === 'season' && parts.length === 1) {
    const slug = param('season');
    if (!slug) return null;
    const club = param('club');
    if (player) return pageHref(playerSeasonPath(player, slug));
    return pageHref(club ? seasonClubPath(slug, club) : seasonPath(slug));
  }
  if (route === 'season' && parts.length === 3 && player) return pageHref(playerSeasonPath(player, first));
  if (route === 'club' && parts.length === 2 && player) return pageHref(playerPath(player));
  if (route === 'player' && parts.length === 1) {
    const id = param('id');
    return id ? pageHref(playerPath(id)) : null;
  }
  if (route === 'player' && parts.length === 2) {
    const season = param('season');
    if (!season) return null;
    return pageHref(season === 'current' ? playerPath(first) : playerSeasonPath(first, season));
  }
  return null;
};

/** A Locked Season's stats, built as a page of its own; with no season, every season's. */
export const statsPath = (slug: string): string => (slug ? `/stats/${slug}` : '/stats');

/** A season's competitions: the current season's with no slug, a Locked Season's with its. */
export const competitionsPath = (slug = ''): string =>
  slug ? `/competitions/${encodeURIComponent(slug)}` : '/competitions';

/** One competition's standings, results and fixtures: its season's slug and its own, which
 *  `competitionSlugs` makes from its name, e.g. `/competition/2026-27/mac-men-d1`. The page
 *  that renders it reads the competition from these two. */
export const competitionPath = (seasonSlug: string, slug: string): string =>
  `/competition/${encodeURIComponent(seasonSlug)}/${encodeURIComponent(slug)}`;

/** A competition's results as an RSS feed and its fixtures as an iCalendar file, pages beside
 *  it like a club's (`clubFeedPath`). */
export const competitionFeedPath = (competition: string): string => `${competition}/feed`;
export const competitionCalendarPath = (competition: string): string => `${competition}/calendar`;

/** The old path of a competition, by its CMS id. It redirects to the competition's own. */
export const legacyCompetitionPath = (id: string): string => `/competition/${encodeURIComponent(id)}`;

/** One played match's page: its score, team sheets and events, under its competition's path. */
export const matchPath = (competition: string, fixtureId: string): string =>
  `${competition}/${encodeURIComponent(fixtureId)}`;

/** The query parameters of a match page's event filters: the kind of event and the side.
 *  Left out at their defaults (every event, both sides). */
export const MATCH_EVENTS_PARAM = 'events';
export const MATCH_SIDE_PARAM = 'side';

/** The query parameters of the competition pages: the competition directory's filter text,
 *  and a competition's open tab. Left out at their defaults. */
export const COMPETITION_FILTER_PARAM = 'q';
export const COMPETITION_TAB_PARAM = 'tab';

/** The query parameters of a competition's Leaders tab: the tally it's ranked by, one
 *  team's players, and whether every player is listed. Left out at their defaults (points,
 *  every team, the top 25). */
export const LEADERS_SORT_PARAM = 'sort';
export const LEADERS_TEAM_PARAM = 'team';
export const LEADERS_ALL_PARAM = 'all';

/** A competition page's tab, as a link: the default tab is the page's own path. */
export const competitionTabHref = (competition: string, tab: string, defaultTab: string): string =>
  tab === defaultTab
    ? pageHref(competition)
    : `${pageHref(competition)}?${new URLSearchParams({ [COMPETITION_TAB_PARAM]: tab })}`;

/** The query parameters of a club's page: the tab open on a phone (a side's label in lower
 *  case, or `results`) and the status each side's table is filtered to. Left out at their
 *  defaults (the first side, everyone). */
export const CLUB_TAB_PARAM = 'tab';
export const CLUB_STATUS_PARAM = 'status';
export const CLUB_RESULTS_TAB = 'results';

const STATUSES: readonly StatusFilter[] = ['eligible', 'warning', 'ineligible'];

/** The open tab: a side's label, or null for the results. Anything unknown is the first side. */
export const readClubTab = (value: string | string[] | undefined, sides: string[]): string | null =>
  value === CLUB_RESULTS_TAB ? null : (sides.find((label) => label.toLowerCase() === value) ?? sides[0] ?? null);

/** `d1.eligible_d3.ineligible`, which needs no escaping, or undefined when no side is filtered. */
export const writeStatusFilters = (filters: StatusFilters): string | undefined =>
  Object.entries(filters)
    .filter(([, status]) => status !== 'all')
    .map(([label, status]) => `${label.toLowerCase()}.${status}`)
    .join('_') || undefined;

export const readStatusFilters = (value: string | string[] | undefined, sides: string[]): StatusFilters =>
  Object.fromEntries(
    (typeof value === 'string' ? value : '').split('_').flatMap((part): [string, StatusFilter][] => {
      const [side, wanted] = part.split('.');
      const label = sides.find((candidate) => candidate.toLowerCase() === side);
      const status = STATUSES.find((candidate) => candidate === wanted);
      return label && status ? [[label, status]] : [];
    }),
  );

/** The query parameter of the home page's search for clubs and players. */
export const SEARCH_PARAM = 'q';

/** The site's code, and where people report a problem with it. */
export const REPO_URL = 'https://github.com/zmnatz/usa-club-rugby-eligibility';
export const ISSUES_URL = `${REPO_URL}/issues`;
/** Where to suggest a feature: a new issue, opened for a title and description. */
export const SUGGEST_FEATURE_URL = `${ISSUES_URL}/new?${new URLSearchParams({ title: 'Feature: ', body: 'What would you like the site to do, and why?\n' })}`;

const REPORT_PROMPT: Record<ProblemReport['kind'], string> = {
  'rules-engine': 'The record is right, but this verdict looks wrong under the season’s rules or team matching:',
  'archive-correction': 'The season’s archived record is wrong, or was corrected in Rugby Xplorer after it locked:',
};

/** Where to report a problem with a report. A Locked Season's report opens a new
 *  issue with its kind's label, and the season and club to reproduce it from the archive. */
export const reportProblemUrl = (report?: ProblemReport): string => {
  if (!report) return ISSUES_URL;
  const { kind, season, club } = report;
  const body = [
    // GitHub drops `labels` for reporters who can't triage, so the kind is in the body too.
    `Kind: ${kind}`,
    `Season: ${season}`,
    ...(club ? [`Club: ${club.name} (\`${club.key}\`)`] : []),
    '',
    REPORT_PROMPT[kind],
    '',
  ].join('\n');
  const params = new URLSearchParams({
    labels: kind,
    title: `${club ? `${club.name} ` : ''}${season}: `,
    body,
  });
  return `${ISSUES_URL}/new?${params}`;
};

/** A played match as the archive holds it, for a report that it is wrong. */
export interface MatchReport {
  season: string;
  competition: { id: string; name: string };
  fixtureId: string;
  /** A side's score and how many it listed; `starters` is null when the archive has no
   *  record of the match. */
  home: MatchReportSide;
  away: MatchReportSide;
  dateTime: string;
  /** The events the archive holds, or null with no record. */
  events: number | null;
  /** This site's page for the match, which shows what the archive holds: a full URL, since
   *  the issue is read on GitHub. */
  pageUrl: string;
  xplorerUrl: string;
}
interface MatchReportSide {
  name: string;
  score: string;
  starters: number | null;
  substitutes: number | null;
}

const reportSide = ({ name, score, starters, substitutes }: MatchReportSide) =>
  starters === null
    ? `${name} | score ${score} | no record`
    : `${name} | score ${score} | starters ${starters} | substitutes ${substitutes}`;

/** Where to report that a match's record is wrong. It opens a new `match-record` issue whose
 *  body is one `Key: value` line per fact, so a CI check can read the fixture, what the
 *  archive holds and where Rugby Xplorer has it, and compare them with the CMS. */
export const matchReportUrl = (match: MatchReport): string => {
  const { competition, season, home, away } = match;
  const body = [
    'Kind: match-record',
    `Season: ${season}`,
    `Competition: ${competition.name} (\`${competition.id}\`)`,
    `Fixture: \`${match.fixtureId}\``,
    `Kickoff: ${match.dateTime}`,
    `Home: ${reportSide(home)}`,
    `Away: ${reportSide(away)}`,
    `Events: ${match.events ?? 'no record'}`,
    `Page: ${match.pageUrl}`,
    `Rugby Xplorer: ${match.xplorerUrl}`,
    '',
    'What is wrong (e.g. Rugby Xplorer shows a lineup, substitutions or a score this page doesn’t):',
    '',
  ].join('\n');
  const params = new URLSearchParams({
    labels: 'match-record',
    title: `${home.name} v ${away.name} (${competition.name}, ${season}): `,
    body,
  });
  return `${ISSUES_URL}/new?${params}`;
};

/** This site's pages, for the component package. */
export const routes: EligibilityRoutes = {
  club: clubPath,
  player: playerPath,
  methodology: () => '/methodology',
  reportProblem: reportProblemUrl,
};
