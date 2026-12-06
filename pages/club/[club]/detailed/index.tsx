import type { GetStaticPaths, GetStaticProps } from 'next';
import Head from 'next/head';
import { DetailedParticipation } from '@zmnatz/usa-club-rugby-html';
import { clubFixtures, type FeedFixture, type ParticipationSnapshot } from '@zmnatz/usa-club-rugby-data';
import { Crumbs } from '@/components/Crumbs';
import { clubPath, pageHref, playerPath } from '@/utils/paths';
import { published, type PublishedClub } from '@/utils/published';

interface DetailedPageProps {
  club: PublishedClub;
  saved: ParticipationSnapshot;
  fixtures: FeedFixture[];
}

// Generated on its first request and cached until the next deploy, like the club's page
// (ADR 014).
export const getStaticPaths: GetStaticPaths = async () => ({ paths: [], fallback: 'blocking' });

export const getStaticProps: GetStaticProps<DetailedPageProps> = async ({ params }) => {
  const key = Array.isArray(params?.club) ? params?.club[0] : params?.club;
  const club = (await published.clubs()).find((candidate) => candidate.key === key);
  if (!club) return { notFound: true };
  const [{ snapshot }, fixtures] = await Promise.all([published.club(club.key), published.fixtures()]);
  return { props: { club, saved: snapshot, fixtures: clubFixtures(fixtures, club) } };
};

export default function ClubDetailedPage({ club, saved, fixtures }: DetailedPageProps) {
  return (
    <>
      <Head>
        <title>{`${club.name} round by round · USA Club Rugby Eligibility`}</title>
        <meta
          name="description"
          content={`${club.name}'s players round by round in each division, from the Rugby Xplorer match record.`}
        />
      </Head>
      <Crumbs
        trail={[{ label: 'All clubs', href: '/' }, { label: club.name, href: clubPath(club.key) }, { label: 'Round by round' }]}
      />
      <h1>{club.name}: round by round</h1>
      <p className="small">
        {saved.season} season. Each player has a row for every division they appear in, and a badge for each round they
        started (Played) or came on in (Subbed). <a href={pageHref(clubPath(club.key))}>Back to eligibility</a>
      </p>
      <DetailedParticipation club={club} saved={saved} fixtures={fixtures} playerHref={playerPath} />
    </>
  );
}
