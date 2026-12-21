import { type ReactNode, useEffect, useRef } from 'react';
import { useEligibilityLinks } from './links.tsx';

export interface TabItem {
  /** Unique among the tabs; also makes the tab's element id. */
  key: string;
  label: ReactNode;
  /** Where the tab goes: the host keeps the open tab in its URL. */
  href: string;
}

export interface TabsProps {
  /** What the tabs choose between, for screen readers, e.g. "Season". */
  label: string;
  tabs: TabItem[];
  /** The open tab's key. */
  selected: string;
  /** The open tab's content. */
  children: ReactNode;
}

/** A row of tabs over one panel. Each tab is a link, so the open tab lives in the host's
 *  URL and Back steps between them; the component keeps no state of its own. */
export function Tabs({ label, tabs, selected, children }: TabsProps) {
  const { Link } = useEligibilityLinks();
  const id = (key: string) => `ec-tab-${key}`;
  // Where the row is too narrow for every tab it scrolls sideways, so the open one is
  // brought into view. Only the row moves, not the page.
  const row = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: run again when another tab opens
  useEffect(() => {
    const open = row.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (row.current && open) row.current.scrollLeft = open.offsetLeft - (row.current.clientWidth - open.offsetWidth) / 2;
  }, [selected]);
  return (
    <>
      <div ref={row} className="ec-tabs" role="tablist" aria-label={label}>
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            role="tab"
            id={id(tab.key)}
            aria-selected={tab.key === selected}
            aria-controls="ec-tabpanel"
            className="ec-tab"
          >
            {tab.label}
          </Link>
        ))}
      </div>
      <div id="ec-tabpanel" role="tabpanel" aria-labelledby={id(selected)}>
        {children}
      </div>
    </>
  );
}
