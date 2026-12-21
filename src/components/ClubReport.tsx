import { useRouter } from 'next/router';
import { useEffect, useRef } from 'react';
import type { ClubCompetitionEntry, FeedFixture, ParticipationSnapshot, PublishedClub, StatusFilters } from '@zmnatz/usa-club-rugby-data';
import { ClubCompetitionSummary, ClubEligibilityReport } from '@zmnatz/usa-club-rugby-html';
import {
  CLUB_RESULTS_TAB,
  CLUB_STATUS_PARAM,
  CLUB_TAB_PARAM,
  matchPath,
  pageHref,
  readClubTab,
  readStatusFilters,
  writeStatusFilters,
} from '@/utils/paths';
import { PageLink } from './Crumbs';

export interface ClubReportProps {
  club: PublishedClub;
  saved: ParticipationSnapshot;
  fixtures: FeedFixture[];
  competitions: ClubCompetitionEntry[];
  /** Each of those competitions' own path, by id. */
  competitionPaths: Record<string, string>;
  crest: string | null;
  /** The page's own path, which its tabs are under. */
  path: string;
  playerHref: (playerId: string) => string;
  /** Where another club links, when not its current page: a Locked Season's. */
  clubHref?: (clubKey: string) => string;
  /** The club's players round by round, where there is a page of them. */
  detailedPath?: string;
}

/** A club's page, for this season or a Locked one: its results, then each side's verdicts.
 *  On a phone it is a tab for each side, one for the results and one for the rounds, as in
 *  the native apps (ADR 028). Everything is in the HTML either way; the stylesheet hides the
 *  tabs that aren't open, so a wider screen and print show it all. */
export function ClubReport({
  club,
  saved,
  fixtures,
  competitions,
  competitionPaths,
  crest,
  path,
  playerHref,
  clubHref,
  detailedPath,
}: ClubReportProps) {
  // The open tab and the filters live in the URL. The static HTML has no query, so it shows
  // the defaults until the router reads it.
  const router = useRouter();
  const labels = club.sides.map((side) => side.label);
  const query = router.isReady ? router.query : {};
  const tab = readClubTab(query[CLUB_TAB_PARAM], labels);
  const statusFilters = readStatusFilters(query[CLUB_STATUS_PARAM], labels);

  const href = (nextTab: string | null, filters: StatusFilters) => {
    const params = new URLSearchParams();
    if (nextTab !== labels[0]) params.set(CLUB_TAB_PARAM, nextTab?.toLowerCase() ?? CLUB_RESULTS_TAB);
    const status = writeStatusFilters(filters);
    if (status) params.set(CLUB_STATUS_PARAM, status);
    return `${pageHref(path)}${params.size > 0 ? `?${params}` : ''}`;
  };

  // A tab opened from far down another starts at its top, not partway through.
  const top = useRef<HTMLDivElement>(null);
  const opened = useRef(tab);
  useEffect(() => {
    if (opened.current === tab) return;
    opened.current = tab;
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView();
  }, [tab]);

  const tabs: [string | null, string][] = [
    ...labels.map((label): [string, string] => [label, labels.length === 1 ? 'Players' : label]),
    ...(competitions.length > 0 ? [[null, 'Results'] as [null, string]] : []),
  ];

  return (
    <>
      <div className="club-head">
        {crest && <img src={crest} alt="" width={48} height={48} />}
        <div>
          <h1>{club.name}</h1>
          <p className="small">{club.sides.map((side) => side.teamName).join(' · ')}</p>
        </div>
      </div>
      {detailedPath && (
        <p className="wide-only">
          <a href={pageHref(detailedPath)}>See every player round by round</a>
        </p>
      )}
      <div ref={top}>
        <nav className="club-tabs" aria-label={club.name}>
          {tabs.map(([key, label]) => (
            <PageLink
              key={label}
              href={href(key, statusFilters)}
              shallow
              scroll={false}
              className="ec-tab"
              aria-current={key === tab ? 'true' : undefined}
            >
              {label}
            </PageLink>
          ))}
          {detailedPath && (
            <a className="ec-tab" href={pageHref(detailedPath)}>
              By round
            </a>
          )}
        </nav>
        <div className={tab === null ? 'club-results' : 'club-results phone-hidden'}>
          <ClubCompetitionSummary
            entries={competitions}
            competitionHref={(id) => competitionPaths[id] ?? '#'}
            clubHref={clubHref}
            matchHref={(fixtureId) => {
              const entry = competitions.find((item) =>
                [...item.recentResults, ...item.upcomingFixtures].some((fixture) => fixture.id === fixtureId),
              );
              const competition = entry && competitionPaths[entry.competitionId];
              return competition ? matchPath(competition, fixtureId) : '#';
            }}
          />
        </div>
        <div className={tab === null ? 'club-verdicts phone-hidden' : 'club-verdicts'}>
          <ClubEligibilityReport
            club={club}
            saved={saved}
            fixtures={fixtures}
            playerHref={playerHref}
            statusFilters={statusFilters}
            onStatusFiltersChange={(next) => router.push(href(tab, next), undefined, { shallow: true, scroll: false })}
            phoneSide={tab ?? labels[0]}
          />
        </div>
      </div>
    </>
  );
}
