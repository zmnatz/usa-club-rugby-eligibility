import { describe, expect, it } from 'bun:test';
import { render } from '@testing-library/react';
import type { AppProps } from 'next/app';
import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import type { NextRouter } from 'next/router';
import App from '../../pages/_app';

const feeds = (name: string) => ({ target: { name, feedHref: `/${name}/feed/`, calendarHref: `/${name}/calendar/` } });

const Page = () => null;

function page(asPath: string, name: string) {
  const router = { pathname: asPath, asPath, query: {}, isReady: true } as unknown as NextRouter;
  const props = { Component: Page, pageProps: { subscribe: feeds(name) }, router } as unknown as AppProps;
  return (
    <RouterContext.Provider value={router}>
      <App {...props} />
    </RouterContext.Provider>
  );
}

describe('the site header', () => {
  it('keeps one Subscribe menu, the current page’s, as the address changes', () => {
    const { container, rerender } = render(page('/club/albany/', 'Albany'));
    rerender(page('/competition/2026-27/d1/', 'D1'));
    rerender(page('/competition/2026-27/d1/?tab=fixtures', 'D1'));

    const names = [...container.querySelectorAll('.site-actions > .subscribe-menu .ec-subscribe-name')];
    expect(names.map((name) => name.textContent)).toEqual(['D1']);
    expect(container.querySelectorAll('.site-menu')).toHaveLength(1);
  });

  it('searches for a club or player on the home page, which has its own box', () => {
    const { container, rerender } = render(page('/club/albany/', 'Albany'));
    const form = container.querySelector<HTMLFormElement>('.site-search');
    expect(form?.getAttribute('action')).toBe('/');
    expect(form?.querySelector('input')?.name).toBe('q');
    rerender(page('/', 'Home'));
    expect(container.querySelector('.site-search')).toBeNull();
  });

  it('marks the section the page is in', () => {
    const { container, rerender } = render(page('/club/albany/', 'Albany'));
    const current = () => [...container.querySelectorAll('.site-section[aria-current]')].map((tab) => tab.textContent);
    expect(current()).toEqual(['Clubs']);
    rerender(page('/competition/2026-27/d1/', 'D1'));
    expect(current()).toEqual(['Competitions']);
    rerender(page('/stats/', 'Stats'));
    expect(current()).toEqual(['Seasons']);
    rerender(page('/methodology/', 'Methodology'));
    expect(current()).toEqual([]);
  });
});
