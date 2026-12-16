import type { GetStaticPaths, GetStaticProps } from 'next';
import { ClubCompetitionSummary, ClubEligibilityReport } from '@zmnatz/usa-club-rugby-html';
import {
  clubCompetitionEntries,
  clubFixtures,
  type ClubCompetitionEntry,
  type FeedFixture,
  type ParticipationSnapshot,
} from '@zmnatz/usa-club-rugby-data';
import { Crumbs } from '@/components/Crumbs';
import { PageMeta } from '@/components/PageMeta';
import { competitionPathsOf } from '@/utils/competitionRoutes';
import { clubDetailedPath, matchPath, pageHref, playerPath } from '@/utils/paths';
import { published, type PublishedClub } from '@/utils/published';

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

interface ClubPageProps {
  club: PublishedClub;
  saved: ParticipationSnapshot;
  fixtures: FeedFixture[];
  competitions: ClubCompetitionEntry[];
  /** Each of those competitions' own path, by id. */
  competitionPaths: Record<string, string>;
  /** The verdict counts across the club's sides, for the share preview. */
  verdicts: { eligible: number; onTrack: number; caution: number };
}

// No club page is generated at build time. The first request for one renders it in
// full (verdicts and match table in the HTML) and it is cached until the next deploy,
// which is the only time the data changes; there is no revalidate (ADR 014). The
// function reads only the files listed for this route in next.config.ts.
export const getStaticPaths: GetStaticPaths = async () => ({ paths: [], fallback: 'blocking' });

export const getStaticProps: GetStaticProps<ClubPageProps> = async ({ params }) => {
  const key = Array.isArray(params?.club) ? params?.club[0] : params?.club;
  const club = (await published.clubs()).find((candidate) => candidate.key === key);
  // A key that isn't in the published index is the site's 404, cached like a page.
  if (!club) return { notFound: true };
  const [{ snapshot }, fixtures, competitionFiles, breakdown] = await Promise.all([
    published.club(club.key),
    published.fixtures(),
    published.currentCompetitionFiles(),
    published.eligibility(club.key),
  ]);

  const competitions = clubCompetitionEntries(club, competitionFiles);
  return {
    props: {
      club,
      saved: snapshot,
      // The fixtures in the club's divisions, including playoff dates with no
      // teams assigned, which its possible matches are worked out from.
      fixtures: clubFixtures(fixtures, club),
      competitions,
      competitionPaths: await competitionPathsOf(competitions.map((entry) => entry.competitionId)),
      verdicts: {
        eligible: sum(breakdown.sides.map((side) => side.summary.eligible)),
        onTrack: sum(breakdown.sides.map((side) => side.summary.onTrack)),
        caution: sum(breakdown.sides.map((side) => side.summary.caution)),
      },
    },
  };
};

export default function ClubPage({ club, saved, fixtures, competitions, competitionPaths, verdicts }: ClubPageProps) {
  return (
    <>
      <PageMeta
        title={`${club.name} · USA Club Rugby Eligibility`}
        description={`Eligibility for ${club.name}: ${verdicts.eligible} eligible, ${verdicts.onTrack} on track, ${verdicts.caution} caution (${saved.season}).`}
      />
      <Crumbs trail={[{ label: 'All clubs', href: '/' }, { label: club.name }]} />
      <h1>{club.name}</h1>
      <p className="small">{club.sides.map((side) => side.teamName).join(' · ')}</p>
      <p>
        <a href={pageHref(clubDetailedPath(club.key))}>See every player round by round</a>
      </p>
      <ClubCompetitionSummary
        entries={competitions}
        competitionHref={(id) => competitionPaths[id] ?? '#'}
        matchHref={(fixtureId) => {
          const entry = competitions.find((item) =>
            [...item.recentResults, ...item.upcomingFixtures].some((f) => f.id === fixtureId),
          );
          const path = entry && competitionPaths[entry.competitionId];
          return path ? matchPath(path, fixtureId) : '#';
        }}
      />
      <ClubEligibilityReport
        club={club}
        saved={saved}
        fixtures={fixtures}
        playerHref={playerPath}
      />
    </>
  );
}
