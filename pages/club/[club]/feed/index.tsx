import { clubFeedProps } from '@/utils/clubFeedPage';

// A club's results as RSS. Generated on first request and cached until the next deploy,
// like the club page (ADR 014); the function writes the feed itself.
export const getServerSideProps = clubFeedProps('rss');

export default function ClubFeed() {
  return null;
}
