import type { AppProps } from "next/app";
import Head from "next/head";
import { useRouter } from "next/router";
import { EligibilityLinksProvider, SkipToFirstPlayer } from "@zmnatz/usa-club-rugby-html";
import "@zmnatz/usa-club-rugby-html/styles.css";
import "@/styles/site.css";
import { PageLink } from "@/components/Crumbs";
import { GoogleAnalytics } from "@/components/GoogleAnalytics";
import { PrintUrl } from "@/components/PrintUrl";
import { ReleaseNotesDialog, useReleaseNotes } from "@/components/ReleaseNotes";
import { SubscribeMenu, type Subscription } from "@/components/SubscribeMenu";
import type { Release } from "@/utils/releaseNotes";
import { ISSUES_URL, SUGGEST_FEATURE_URL, routes } from "@/utils/paths";

const DESCRIPTION =
  "NCS player eligibility for every USA Club Rugby senior club, worked out from the Rugby Xplorer match record.";

// The newest entry of CHANGELOG.md, from next.config.ts.
const LATEST_RELEASE: Release | null = JSON.parse(process.env.LATEST_RELEASE ?? "null");

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter();
  const clubReport = router.pathname === "/club/[club]" || router.pathname === "/season/[season]/[club]";
  const narrow = router.pathname === "/methodology" || router.pathname === "/assistants";
  // Club and competition pages have feeds to follow; theirs come with the page's props.
  const subscribe: Subscription | undefined = pageProps.subscribe;
  const notes = useReleaseNotes(LATEST_RELEASE);

  return (
    <EligibilityLinksProvider Link={PageLink} routes={routes}>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="description" content={DESCRIPTION} />
        <title>USA Club Rugby Eligibility</title>
        {/* A club's or player's page replaces this with the crest, by the same key. */}
        <link
          key="icon"
          rel="icon"
          href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Cellipse cx=%2216%22 cy=%2216%22 rx=%2214%22 ry=%229%22 fill=%22%231f4e8c%22 transform=%22rotate(-35 16 16)%22/%3E%3C/svg%3E"
        />
      </Head>
      <GoogleAnalytics />
      <ReleaseNotesDialog
        release={notes.release}
        open={notes.open}
        onClose={notes.close}
        disabled={notes.disabled}
        onDisabledChange={notes.setDisabled}
      />
      <div className="site">
        {clubReport && <SkipToFirstPlayer />}
        <header className="site-header">
          <nav aria-label="Site">
            <PageLink href="/" className="brand">
              USA Club Rugby Eligibility
            </PageLink>
            <div className="site-actions">
              {subscribe && <SubscribeMenu key={`subscribe ${router.asPath}`} group="header-menu" {...subscribe} />}
              {/* A <details>, so it opens with no script. Keyed on the URL, so it closes
                  after a link in it moves the page on. Siblings' keys must differ, or React
                  leaves old menus behind. */}
              <details key={`menu ${router.asPath}`} name="header-menu" className="site-menu">
                <summary>Menu</summary>
                <ul>
                  {/* On a phone there is this one menu, with the page's feeds in it. */}
                  {subscribe && (
                    <li className="site-menu-subscribe">
                      <SubscribeMenu {...subscribe} />
                    </li>
                  )}
                  <li>
                    <PageLink href="/competitions">Standings and results</PageLink>
                  </li>
                  <li>
                    <PageLink href="/unreported">Unreported games</PageLink>
                  </li>
                  <li>
                    <PageLink href="/changes">Data changes</PageLink>
                  </li>
                  <li>
                    <PageLink href="/assistants">Ask an AI assistant</PageLink>
                  </li>
                  <li>
                    <PageLink href="/methodology">Methodology</PageLink>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.currentTarget.closest("details")?.removeAttribute("open");
                        notes.show();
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
          </nav>
        </header>
        <main className={narrow ? "narrow" : undefined}>
          <Component {...pageProps} />
        </main>
        <footer className="site-footer">
          Not an official USA Rugby or USA Club Rugby tool. Data from Rugby Xplorer.
          <PrintUrl />
        </footer>
      </div>
    </EligibilityLinksProvider>
  );
}
