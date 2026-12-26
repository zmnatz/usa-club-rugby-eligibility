import { supportPath } from '@/utils/paths';
import { PageLink } from './Crumbs';

/** A short link to the support page, under a club's or a player's name. */
export function SupportLink() {
  return (
    <p className="small support-link">
      <PageLink href={supportPath}>
        <span aria-hidden="true">☕ </span>Support this site
      </PageLink>
    </p>
  );
}
