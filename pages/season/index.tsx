import type { GetStaticProps } from 'next';
import { PageMeta } from '@/components/PageMeta';
import { Crumbs, PageLink } from '@/components/Crumbs';
import { seasonPath, statsPath } from '@/utils/paths';
import { published, type PublishedSeason } from '@/utils/published';

// The Locked Seasons published, built with the site: it reads only seasons.json. Each
// season's page and its clubs' are generated on first request (ADR 016).

export const getStaticProps: GetStaticProps<{ seasons: PublishedSeason[] }> = async () => ({
  props: { seasons: await published.seasons() },
});

export default function SeasonsPage({ seasons }: { seasons: PublishedSeason[] }) {
  return (
    <>
      <PageMeta
        title="Past seasons · USA Club Rugby Eligibility"
        description="Final NCS eligibility reports for every USA Club Rugby senior club in each past season."
      />
      <Crumbs root trail={[{ label: 'All clubs', href: '/' }, { label: 'Past seasons' }]} />
      <h1>Past seasons</h1>
      {seasons.length === 0 && <p className="lead">No past seasons are published yet.</p>}
      <ul className="ec-card ec-clubs season-list">
        {seasons.map(({ season, slug, clubs }) => (
          <li key={slug}>
            <PageLink href={seasonPath(slug)}>
              <span className="ec-clubs-name">{season}</span>
              <span className="ec-clubs-note">{clubs} clubs</span>
            </PageLink>
          </li>
        ))}
      </ul>
      {seasons.length > 0 && (
        <p className="section-gap">
          <PageLink href={statsPath('')} className="ec-btn">
            Stats across all past seasons
          </PageLink>
        </p>
      )}
    </>
  );
}
