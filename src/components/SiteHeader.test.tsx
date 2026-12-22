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

  it('has a search for a club or player on every page, which lists its results on the home page', () => {
    const { container, rerender } = render(page('/club/albany/', 'Albany'));
    const form = () => container.querySelector<HTMLFormElement>('.site-search form');
    expect(form()?.getAttribute('action')).toBe('/');
    expect(form()?.querySelector('input')?.name).toBe('q');
    expect(form()?.querySelector('input')?.required).toBe(true);
    rerender(page('/', 'Home'));
    expect(container.querySelectorAll('.site-search')).toHaveLength(1);
    expect(form()?.querySelector('input')?.name).toBe('q');
    expect(document.activeElement).toBe(form()?.querySelector('input') ?? null);
  });

  it('has Clubs and Competitions as sections, with past seasons in the menu', () => {
    const { container } = render(page('/club/albany/', 'Albany'));
    expect([...container.querySelectorAll('.site-section')].map((link) => link.textContent)).toEqual(['Clubs', 'Competitions']);
    const menu = [...container.querySelectorAll('#site-menu a')].map((link) => link.textContent);
    expect(menu.filter((label) => label?.includes('season'))).toEqual(['Past seasons']);
  });

  it('marks the section the page is in', () => {
    const { container, rerender } = render(page('/club/albany/', 'Albany'));
    const current = () => [...container.querySelectorAll('.site-section[aria-current]')].map((tab) => tab.textContent);
    expect(current()).toEqual(['Clubs']);
    rerender(page('/competition/2026-27/d1/', 'D1'));
    expect(current()).toEqual(['Competitions']);
    rerender(page('/season/', 'Seasons'));
    expect(current()).toEqual([]);
    rerender(page('/methodology/', 'Methodology'));
    expect(current()).toEqual([]);
  });
});
