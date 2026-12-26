import Form from 'next/form';
import { useRouter } from 'next/router';
import type { InputHTMLAttributes } from 'react';
import { assistantsPath, competitionsPath, ISSUES_URL, SEARCH_PARAM, seasonsPath, SUGGEST_FEATURE_URL, supportPath } from '@/utils/paths';
import { PageLink } from './Crumbs';
import { SubscribeMenu, type Subscription } from './SubscribeMenu';
import { useQueryText } from './useQueryText';

/** The site's sections, and the routes each one covers. Past seasons, and their stats, are in the menu. */
const SECTIONS = [
  { label: 'Clubs', href: '/', covers: /^\/($|club|player)/ },
  { label: 'Competitions', href: competitionsPath(), covers: /^\/competition/ },
];

const searchInput: InputHTMLAttributes<HTMLInputElement> = {
  className: 'ec-input',
  type: 'search',
  name: SEARCH_PARAM,
  'aria-label': 'Find a club, competition or player',
  placeholder: 'Find a club, competition or player',
  autoComplete: 'off',
  autoCorrect: 'off',
  enterKeyHint: 'search',
};

/** The search on every page but the home page: a plain form that opens the home page's
 *  results (`/?q=`), so it works before the page's script has loaded. */
function SearchHome() {
  return (
    <search className="site-search">
      <Form action="/">
        <input {...searchInput} required />
      </Form>
    </search>
  );
}

/** The search on the home page, which lists what it finds as it is typed, with the text in
 *  the URL. Search (Enter) only puts the keyboard away. */
function SearchHere() {
  const [text, setText] = useQueryText(SEARCH_PARAM);
  return (
    <search className="site-search">
      <form
        action="/"
        onSubmit={(event) => {
        event.preventDefault();
        event.currentTarget.querySelector('input')?.blur();
      }}
    >
        {/* biome-ignore lint/a11y/noAutofocus: the home page is mainly this search */}
        <input {...searchInput} autoFocus value={text} onChange={(event) => setText(event.target.value)} />
      </form>
    </search>
  );
}

/** The header: the site's name, a search for a club, competition or player, its sections, the page's Subscribe menu and a menu of
 *  everything else. */
export function SiteHeader({ subscribe, onShowNotes }: { subscribe?: Subscription; onShowNotes: () => void }) {
  const router = useRouter();
  return (
    <header className="site-header">
      <nav aria-label="Site">
        <PageLink href="/" className="brand">
          USA Club Rugby Eligibility
        </PageLink>
        {/* Keyed, so it starts afresh as it moves on to or off the home page. */}
        {router.pathname === '/' ? <SearchHere key="here" /> : <SearchHome key="home" />}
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
                  <PageLink href={seasonsPath}>Past seasons</PageLink>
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
                <li>
                  <PageLink href={supportPath}>Support this site</PageLink>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
}
