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
import { ServiceWorker } from "@/components/ServiceWorker";
import { SiteHeader } from "@/components/SiteHeader";
import type { Subscription } from "@/components/SubscribeMenu";
import type { Release } from "@/utils/releaseNotes";
import { routes, SUPPORT_URL, supportPath } from "@/utils/paths";

const DESCRIPTION =
  "NCS player eligibility for every USA Club Rugby senior club, worked out from the Rugby Xplorer match record.";

// The newest entry of CHANGELOG.md, from next.config.ts.
const LATEST_RELEASE: Release | null = JSON.parse(process.env.LATEST_RELEASE ?? "null");

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter();
  const clubReport = router.pathname === "/club/[club]" || router.pathname === "/season/[season]/[club]";
  const narrow = router.pathname === "/methodology" || router.pathname === "/assistants" || router.pathname === "/support";
  // Club and competition pages have feeds to follow; theirs come with the page's props.
  const subscribe: Subscription | undefined = pageProps.subscribe;
  const notes = useReleaseNotes(LATEST_RELEASE);

  return (
    <EligibilityLinksProvider Link={PageLink} routes={routes}>
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* The browser's own bars match the header, in each color scheme. */}
        <meta name="theme-color" content="#1f4e8c" media="(prefers-color-scheme: light)" />
        <meta name="theme-color" content="#1a1f26" media="(prefers-color-scheme: dark)" />
        <meta name="description" content={DESCRIPTION} />
        {/* Installable on a phone's home screen (ADR 029). */}
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="apple-mobile-web-app-title" content="Eligibility" />
        <link key="apple-touch-icon" rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <title>USA Club Rugby Eligibility</title>
        {/* A club's or player's page replaces this with the crest, by the same key. */}
        <link
          key="icon"
          rel="icon"
          href="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Cellipse cx=%2216%22 cy=%2216%22 rx=%2214%22 ry=%229%22 fill=%22%231f4e8c%22 transform=%22rotate(-35 16 16)%22/%3E%3C/svg%3E"
        />
      </Head>
      <GoogleAnalytics />
      <ServiceWorker />
      <ReleaseNotesDialog
        release={notes.release}
        open={notes.open}
        onClose={notes.close}
        disabled={notes.disabled}
        onDisabledChange={notes.setDisabled}
      />
      <div className="site">
        {clubReport && <SkipToFirstPlayer />}
        <SiteHeader subscribe={subscribe} onShowNotes={notes.show} />
        <main className={narrow ? "narrow" : undefined}>
          <Component {...pageProps} />
        </main>
        <footer className="site-footer">
          Not an official USA Rugby or USA Club Rugby tool. Data from Rugby Xplorer.{" "}
          <span className="footer-support">
            <PageLink href={supportPath}>Support this site</PageLink> ·{" "}
            <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">
              <span aria-hidden="true">☕ </span>Buy me a coffee
            </a>
          </span>
          <PrintUrl />
        </footer>
      </div>
    </EligibilityLinksProvider>
  );
}
