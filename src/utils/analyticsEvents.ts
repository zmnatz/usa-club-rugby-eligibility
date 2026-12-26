import { ISSUES_URL, SUPPORT_URL } from "./paths";

// Every Google Analytics event the site sends (ADR 021): `AnalyticsEvent` below is the list.
// A link's event is named from the clicked anchor's address alone, so the component packages
// need no analytics code; anything else is sent with `sendEvent`.

/** A link followed: a feed or calendar, Rugby Xplorer, a report of a problem,
 *  or the page that takes support for the site. */
export type LinkEvent =
  | { name: "subscribe"; params: { method: "rss" | "calendar_file" | "add_to_calendar" } }
  | { name: "report_issue"; params: { kind: "rules-engine" | "archive-correction" | "match-record" | "general" } }
  | { name: "open_rugby_xplorer"; params: Record<string, never> }
  | { name: "open_support"; params: Record<string, never> }
  | { name: "open_usa_club_rugby"; params: Record<string, never> };

const XPLORER_HOST = "xplorer.rugby";

/** The event for a click on a link to `href`, from the page at `origin`, or null for any
 *  other link. */
export function classifyLink(href: string, origin: string): LinkEvent | null {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  if (url.protocol === "webcal:") return { name: "subscribe", params: { method: "add_to_calendar" } };
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  if (url.origin === origin) {
    const last = url.pathname.split("/").filter(Boolean).at(-1);
    if (last === "feed") return { name: "subscribe", params: { method: "rss" } };
    if (last === "calendar") return { name: "subscribe", params: { method: "calendar_file" } };
    return null;
  }

  if (url.hostname === XPLORER_HOST || url.hostname.endsWith(`.${XPLORER_HOST}`)) {
    return { name: "open_rugby_xplorer", params: {} };
  }

  if (url.hostname === "usaclub.rugby") return { name: "open_usa_club_rugby", params: {} };

  if (url.href.startsWith(SUPPORT_URL)) return { name: "open_support", params: {} };

  const issues = new URL(ISSUES_URL);
  if (url.origin === issues.origin && url.pathname.startsWith(issues.pathname)) {
    const label = url.searchParams.get("labels");
    const kind = label === "rules-engine" || label === "archive-correction" || label === "match-record" ? label : "general";
    return { name: "report_issue", params: { kind } };
  }
  return null;
}

/** A favorite club or player added or taken out (ADR 029): its key, or a player's id. */
export type FavoriteEvent = {
  name: "add_favorite" | "remove_favorite";
  params: { favorite_type: "club" | "player"; favorite_key: string };
};

/** Sent by the tag's own script in `GoogleAnalytics.tsx` (`INSTALLED_APP_EVENTS`): the site
 *  opened from a home screen, in its own window, and Chromium reporting it installed (ADR 029). */
export type InstalledAppEvent = { name: "open_installed_app" | "install_app"; params: Record<string, never> };

/** Every event the site sends, with its parameters. Each also carries `page_path`. */
export type AnalyticsEvent = LinkEvent | FavoriteEvent | InstalledAppEvent;

/** Sends an event when the Google tag is loaded, and nothing otherwise (no measurement ID,
 *  blocked, not loaded yet). */
export function sendEvent({ name, params }: AnalyticsEvent): void {
  const gtag = (window as unknown as { gtag?: (command: "event", name: string, params: object) => void }).gtag;
  gtag?.("event", name, { ...params, page_path: window.location.pathname });
}
