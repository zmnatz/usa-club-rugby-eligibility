import Script from "next/script";
import { useEffect, useState } from "react";
import { classifyLink } from "@/utils/analyticsEvents";

// Google Analytics 4 through the Google tag (gtag.js), as on the Rocky Gorge site (ADR 021).
// The measurement ID is NEXT_PUBLIC_GOOGLE_ANALYTICS, which Next inlines at build time, so a
// build without it (local, CI, a deploy preview it isn't set for) loads nothing.
// `config` sends the first page view; GA's enhanced measurement sends one for each later
// client-side navigation from the browser's history, so nothing here listens to the router.
// Google's script is downloaded only once the visitor does something, so a bot that opens a
// page and leaves isn't counted (ADR 021). Until then everything queues on `dataLayer`.
export const GA_MEASUREMENT_ID = process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS ?? "";


type Gtag = (command: "event", name: string, params: object) => void;

// The installed site (ADR 029), in the tag's own script so they follow its `config`: each
// time it is opened from the home screen, in its own window (Safari's `navigator.standalone`
// on an iPhone), and when Chromium reports it installed. Safari reports no install, so on an
// iPhone the first is the only sign of one.
export const INSTALLED_APP_EVENTS = `if (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) gtag('event', 'open_installed_app', {});
addEventListener('appinstalled', function () { gtag('event', 'install_app', {}); });`;

// One click listener for the whole page sends an event for a Subscribe link, a report-an-issue
// link and a link to Rugby Xplorer, recognized by address (`classifyLink`), so the component
// packages carry no analytics. It sits in the capture phase, so a link that navigates away is
// counted first; `gtag` queues the event on `dataLayer`, and its beacon survives the unload.
function trackLinkClick(event: MouseEvent) {
  if (event.button !== 0 && event.type !== "auxclick") return;
  const anchor = (event.target as Element | null)?.closest?.("a[href]");
  if (!anchor) return;
  const link = classifyLink(anchor.getAttribute("href") ?? "", window.location.origin);
  const gtag = (window as unknown as { gtag?: Gtag }).gtag;
  if (!link || !gtag) return;
  gtag("event", link.name, { ...link.params, page_path: window.location.pathname, link_url: (anchor as HTMLAnchorElement).href });
}

function LinkTracking() {
  useEffect(() => {
    document.addEventListener("click", trackLinkClick, true);
    document.addEventListener("auxclick", trackLinkClick, true);
    return () => {
      document.removeEventListener("click", trackLinkClick, true);
      document.removeEventListener("auxclick", trackLinkClick, true);
    };
  }, []);
  return null;
}

/** What a person does with a page, and most bots that only load it don't. */
const ENGAGEMENT = ["pointerdown", "keydown", "wheel", "touchstart", "scroll"];

/** Calls `load` at the visitor's first tap, click, key press or scroll, or at once in the
 *  installed site, which only a person opens. Returns a way to stop listening. */
export function onEngagement(load: () => void): () => void {
  const options = { capture: true, passive: true };
  const events = [...ENGAGEMENT, "appinstalled"];
  const stop = () => {
    for (const name of events) window.removeEventListener(name, engaged, options);
  };
  const engaged = () => {
    stop();
    load();
  };
  const installed =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (installed) load();
  else for (const name of events) window.addEventListener(name, engaged, options);
  return stop;
}

function GoogleTag({ id }: { id: string }) {
  const [engaged, setEngaged] = useState(false);
  useEffect(() => onEngagement(() => setEngaged(true)), []);
  if (!engaged) return null;
  return (
    <Script
      id="google-analytics-tag"
      strategy="afterInteractive"
      src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`}
    />
  );
}

export function GoogleAnalytics({ id = GA_MEASUREMENT_ID }: { id?: string }) {
  if (!id) return null;
  return (
    <>
      <GoogleTag id={id} />
      <Script id="google-analytics-config" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', ${JSON.stringify(id)});
window.gtag = gtag;
${INSTALLED_APP_EVENTS}`}
      </Script>
      <LinkTracking />
    </>
  );
}
