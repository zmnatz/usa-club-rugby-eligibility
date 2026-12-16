import { competitionFeedProps } from '@/utils/competitionFeedPage';

// A competition's fixtures as an iCalendar file, served like its feed.
export const getServerSideProps = competitionFeedProps('ics');

export default function CompetitionCalendar() {
  return null;
}
