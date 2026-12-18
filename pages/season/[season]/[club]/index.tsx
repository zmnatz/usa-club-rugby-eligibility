import type { GetStaticPaths, GetStaticProps } from 'next';
import { ClubCompetitionSummary, ClubEligibilityReport } from '@zmnatz/usa-club-rugby-html';
import {
  clubCompetitionEntries,
  clubFixtures,
  type ClubCompetitionEntry,
  type FeedFixture,
  type ParticipationSnapshot,
  type PublishedSeasonFile,
} from '@zmnatz/usa-club-rugby-data';
import { PageMeta } from '@/components/PageMeta';
import { teamCrest } from '@/utils/crest';
import { Crumbs } from '@/components/Crumbs';
import { competitionPathsOf } from '@/utils/competitionRoutes';
import { matchPath, playerSeasonPath, seasonClubPath, seasonPath, seasonsPath } from '@/utils/paths';
import { lockedSeason, published } from '@/utils/published';

interface SeasonClubPageProps {
  season: string;
  slug: string;
  club: PublishedSeasonFile['clubs'][number];
  saved: ParticipationSnapshot;
  fixtures: FeedFixture[];
  competitions: ClubCompetitionEntry[];
  /** Each of those competitions' own path, by id. */
  competitionPaths: Record<string, string>;
  crest: string | null;
}

// Generated on first request and cached until the next deploy, like a club page
// (ADRs 014, 016). The function reads the season's file and passes on only this club's
// report: its record and the fixtures in its divisions.
export const getStaticPaths: GetStaticPaths = async () => ({ paths: [], fallback: 'blocking' });

export const getStaticProps: GetStaticProps<SeasonClubPageProps> = async ({ params }) => {
  const file = await lockedSeason(params?.season);
  const club = file?.clubs.find((candidate) => candidate.key === params?.club);
  const saved = club && file?.clubFiles[club.key];
  if (!file || !club || !saved) return { notFound: true };
  const competitionFiles = await published.competitionFiles(file.slug);
  const competitions = clubCompetitionEntries(club, competitionFiles);
  return {
    props: {
      season: file.season,
      slug: file.slug,
      club,
      saved,
      fixtures: clubFixtures(file.fixtures, club),
      competitions,
      crest: teamCrest(club.sides.map((side) => side.teamName), competitionFiles),
      competitionPaths: await competitionPathsOf(competitions.map((entry) => entry.competitionId)),
    },
  };
};

/** One club's final report for a Locked Season. */
export default function SeasonClubPage({ season, slug, club, saved, fixtures, competitions, competitionPaths, crest }: SeasonClubPageProps) {
  return (
    <>
      <PageMeta
        icon={crest}
        title={`${club.name} ${season} · USA Club Rugby Eligibility`}
        description={`${club.name}'s final NCS eligibility report for the ${season} season, across ${club.sides.length} ${club.sides.length === 1 ? 'side' : 'sides'}, from the Rugby Xplorer match record.`}
      />
      <Crumbs
        trail={[
          { label: 'All clubs', href: '/' },
          { label: 'Past seasons', href: seasonsPath },
          { label: season, href: seasonPath(slug) },
          { label: club.name },
        ]}
      />
      <h1>{club.name}</h1>
      <p className="small">{club.sides.map((side) => side.teamName).join(' · ')}</p>
      <ClubCompetitionSummary
        entries={competitions}
        competitionHref={(id) => competitionPaths[id] ?? '#'}
        clubHref={(clubKey) => seasonClubPath(slug, clubKey)}
        matchHref={(fixtureId) => {
          const entry = competitions.find((item) =>
            [...item.recentResults, ...item.upcomingFixtures].some((f) => f.id === fixtureId),
          );
          const path = entry && competitionPaths[entry.competitionId];
          return path ? matchPath(path, fixtureId) : '#';
        }}
      />
      <ClubEligibilityReport
        key={`${slug}/${club.key}`}
        club={club}
        saved={saved}
        fixtures={fixtures}
        playerHref={(playerId) => playerSeasonPath(playerId, slug)}
      />
    </>
  );
}
