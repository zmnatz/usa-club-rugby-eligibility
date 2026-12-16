import { clubFeedProps } from '@/utils/clubFeedPage';

// A club's fixtures as an iCalendar file, served like its feed.
export const getServerSideProps = clubFeedProps('ics');

export default function ClubCalendar() {
  return null;
}
