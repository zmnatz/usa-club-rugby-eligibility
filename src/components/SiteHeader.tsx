import { useRouter } from 'next/router';
import type { ReactNode } from 'react';
import { assistantsPath, competitionsPath, ISSUES_URL, seasonsPath, statsPath, SUGGEST_FEATURE_URL } from '@/utils/paths';
import { PageLink } from './Crumbs';
import { SubscribeMenu, type Subscription } from './SubscribeMenu';

/** An outline icon for a tab, shown on a phone only. */
const icon = (paths: ReactNode) => (
  <svg className="site-tab-icon" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    {paths}
  </svg>
);

/** The site's sections, and the routes each one covers. */
const SECTIONS = [
  {
    label: 'Clubs',
    href: '/',
    covers: /^\/($|club|player)/,
    icon: icon(<path d="M12 3 5 5.5v5.5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V5.5z" />),
  },
  {
    label: 'Competitions',
    href: competitionsPath(),
    covers: /^\/competition/,
    icon: icon(<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 5.5H4.5c0 3 1.5 4.5 3.700 4.700M16 5.5h3.5c0 3-1.5 4.5-3.700 4.700M12 14v3M8.5 20h7M10 20l.5-3h3l.5 3" />),
  },
  {
    label: 'Seasons',
    href: seasonsPath,
    covers: /^\/(season|stats)/,
    icon: icon(<path d="M5 6h14v14H5zM5 10.5h14M9 3.5V7M15 3.5V7" />),
  },
];

/** The header: the site's name, its sections, the page's Subscribe menu and a menu of
 *  everything else. On a phone the sections and the menu are a tab bar at the foot of the
 *  screen, in reach of a thumb, as in the native apps (ADR 028). It is one set of links
 *  either way, moved by the stylesheet. */
export function SiteHeader({ subscribe, onShowNotes }: { subscribe?: Subscription; onShowNotes: () => void }) {
  const router = useRouter();
  return (
    <header className="site-header">
      <nav aria-label="Site">
        <PageLink href="/" className="brand">
          USA Club Rugby Eligibility
        </PageLink>
        <div className="site-bar">
          {SECTIONS.map((section) => (
            <PageLink
              key={section.href}
              href={section.href}
              className="site-tab"
              aria-current={section.covers.test(router.pathname) ? 'true' : undefined}
            >
              {section.icon}
              {section.label}
            </PageLink>
          ))}
          <div className="site-actions">
            {subscribe && <SubscribeMenu key={`subscribe ${router.asPath}`} group="header-menu" {...subscribe} />}
            {/* A <details>, so it opens with no script. Keyed on the URL, so it closes after a
                link in it moves the page on. Siblings' keys must differ, or React leaves old
                menus behind. */}
            <details key={`menu ${router.asPath}`} name="header-menu" className="site-menu">
              <summary>
                {icon(<path d="M5 12h.01M12 12h.01M19 12h.01" />)}
                More
              </summary>
              <ul>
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
                  <button
                    type="button"
                    onClick={(event) => {
                      event.currentTarget.closest('details')?.removeAttribute('open');
                      onShowNotes();
                    }}
                  >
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
            </details>
          </div>
        </div>
      </nav>
    </header>
  );
}
