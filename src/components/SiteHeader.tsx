import Form from 'next/form';
import { useRouter } from 'next/router';
import { assistantsPath, competitionsPath, ISSUES_URL, SEARCH_PARAM, seasonsPath, statsPath, SUGGEST_FEATURE_URL } from '@/utils/paths';
import { PageLink } from './Crumbs';
import { SubscribeMenu, type Subscription } from './SubscribeMenu';

/** The site's sections, and the routes each one covers. */
const SECTIONS = [
  { label: 'Clubs', href: '/', covers: /^\/($|club|player)/ },
  { label: 'Competitions', href: competitionsPath(), covers: /^\/competition/ },
  { label: 'Seasons', href: seasonsPath, covers: /^\/(season|stats)/ },
];

/** The header: the site's name, a search for a club or player, its sections, the page's Subscribe menu and a menu of
 *  everything else. */
export function SiteHeader({ subscribe, onShowNotes }: { subscribe?: Subscription; onShowNotes: () => void }) {
  const router = useRouter();
  return (
    <header className="site-header">
      <nav aria-label="Site">
        <PageLink href="/" className="brand">
          USA Club Rugby Eligibility
        </PageLink>
        {/* A plain form that opens the home page's search, which is why that page has none here. */}
        {router.pathname !== '/' && (
          <Form action="/" role="search" className="site-search">
            <input
              className="ec-input"
              type="search"
              name={SEARCH_PARAM}
              aria-label="Find a club or player"
              placeholder="Find a club or player"
              autoComplete="off"
              autoCorrect="off"
              enterKeyHint="search"
              required
            />
          </Form>
        )}
        <div className="site-bar">
          {SECTIONS.map((section) => (
            <PageLink
              key={section.href}
              href={section.href}
              className="site-section"
              aria-current={section.covers.test(router.pathname) ? 'true' : undefined}
            >
              {section.label}
            </PageLink>
          ))}
          <div className="site-actions">
            {subscribe && <SubscribeMenu key={`subscribe ${router.asPath}`} {...subscribe} />}
            {/* A popover, so the browser opens it with no script, and closes it on a tap outside,
                on Escape and when the notes' dialog opens. Keyed on the URL, so it closes after a
                link in it moves the page on. Siblings' keys must differ, or React leaves old
                menus behind. */}
            <div key={`menu ${router.asPath}`} className="site-menu">
              <button type="button" className="site-menu-button" popoverTarget="site-menu">
                More
              </button>
              <ul id="site-menu" popover="auto">
                {/* On a phone there is this one menu, with the page's feeds in it. */}
                {subscribe && (
                  <li className="site-menu-subscribe">
                    <SubscribeMenu {...subscribe} />
                  </li>
                )}
                <li>
                  <PageLink href="/csv">Check a report (CSV)</PageLink>
                </li>
                <li>
                  <PageLink href="/unreported">Unreported games</PageLink>
                </li>
                <li>
                  <PageLink href={statsPath('')}>Past season stats</PageLink>
                </li>
                <li>
                  <PageLink href="/changes">Data changes</PageLink>
                </li>
                <li>
                  <PageLink href={assistantsPath}>Ask an AI assistant</PageLink>
                </li>
                <li>
                  <PageLink href="/methodology">Methodology</PageLink>
                </li>
                <li>
                  <button type="button" onClick={onShowNotes}>
                    What’s new
                  </button>
                </li>
                <li>
                  <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer">
                    Report a problem
                  </a>
                </li>
                <li>
                  <a href={SUGGEST_FEATURE_URL} target="_blank" rel="noopener noreferrer">
                    Suggest a feature
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}
