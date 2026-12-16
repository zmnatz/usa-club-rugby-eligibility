import { competitionFeedProps } from '@/utils/competitionFeedPage';

// A competition's results as RSS, in any season. Generated on first request and cached until
// the next deploy, like the competition's page (ADR 022).
export const getServerSideProps = competitionFeedProps('rss');

export default function CompetitionFeed() {
  return null;
}
