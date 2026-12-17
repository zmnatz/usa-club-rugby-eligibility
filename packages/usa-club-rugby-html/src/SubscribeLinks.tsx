import { useEligibilityLinks } from './links.tsx';

// Where to follow a club, a side or a competition: its results as an RSS feed, its fixtures
// as a calendar file, and a link that opens the calendar app directly. Plain links, no
// script. The MUI package's SubscribeLinks shows the same.

export interface SubscribeTarget {
  /** What it follows: a club, a side's team name or a competition. */
  name: string;
  /** The RSS feed of results. */
  feedHref: string;
  /** The iCalendar file of fixtures. */
  calendarHref: string;
  /** The same calendar as a `webcal:` link, which opens the calendar app. It needs the page's
   *  origin, so a host that only knows it in the browser leaves it out until then. */
  webcalHref?: string;
}

export interface SubscribeLinksProps {
  /** The club or competition the page is about. */
  target: SubscribeTarget;
  /** A club's sides, each with its own feed. Shown when there is more than one. */
  sides?: SubscribeTarget[];
}

function Row({ target }: { target: SubscribeTarget }) {
  return (
    <li className="ec-subscribe-row">
      <span className="ec-subscribe-name">{target.name}</span>
      <span className="ec-subscribe-links ec-small">
        <a href={target.feedHref} type="application/rss+xml">
          RSS feed
        </a>
        <a href={target.calendarHref} type="text/calendar">
          Calendar file
        </a>
        {target.webcalHref && <a href={target.webcalHref}>Add to calendar</a>}
      </span>
    </li>
  );
}

/** A collapsed "Subscribe" section: the links, and how fresh they are. */
export function SubscribeLinks({ target, sides = [] }: SubscribeLinksProps) {
  const { Link, routes } = useEligibilityLinks();
  return (
    <details className="ec-card ec-subscribe">
      <summary>
        <strong>Subscribe</strong>
      </summary>
      {/* One element, so a host can open it as a panel over the page. */}
      <div className="ec-subscribe-panel">
        <ul className="ec-subscribe-list">
          <Row target={target} />
          {sides.length > 1 && sides.map((side) => <Row key={side.name} target={side} />)}
        </ul>
        <p className="ec-muted ec-small ec-subscribe-note">
          Feeds update when the nightly data does, not as a match ends. <Link href={routes.methodology()}>How the data stays current</Link>.
        </p>
      </div>
    </details>
  );
}
