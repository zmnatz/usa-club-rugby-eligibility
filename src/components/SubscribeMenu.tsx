import { SubscribeLinks, type SubscribeLinksProps } from '@zmnatz/usa-club-rugby-html';
import { useOrigin, webcalHref } from './useOrigin';

/** What a page offers to follow, from its static props. The header shows it beside the
 *  site's menu, on the pages that have it. */
export type Subscription = SubscribeLinksProps;

/** The header's Subscribe menu, or the Subscribe section of the site menu on a phone. The
 *  calendar-app links need the address the page is served from, so they appear once the
 *  browser has it. */
export function SubscribeMenu({ target, sides = [] }: Subscription) {
  const origin = useOrigin();
  const withWebcal = (item: Subscription['target']) => ({ ...item, webcalHref: webcalHref(origin, item.calendarHref) });
  return (
    <div className="subscribe-menu">
      <SubscribeLinks target={withWebcal(target)} sides={sides.map(withWebcal)} />
    </div>
  );
}
