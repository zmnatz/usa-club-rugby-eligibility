import { describe, expect, it } from 'bun:test';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { EligibilityLinksProvider, type EligibilityRoutes } from './links.tsx';
import { SubscribeLinks, type SubscribeLinksProps } from './SubscribeLinks.tsx';

const routes: EligibilityRoutes = {
  club: (key) => `/club/${key}`,
  player: (id) => `/player/${id}`,
  methodology: () => '/methodology',
};

const club = { name: 'Albany Knickerbockers', feedHref: '/club/albany/feed/', calendarHref: '/club/albany/calendar/', webcalHref: 'webcal://example.test/club/albany/calendar/' };
const side = (name: string, slug: string) => ({
  name,
  feedHref: `/club/albany/feed/?side=${slug}`,
  calendarHref: `/club/albany/calendar/?side=${slug}`,
});

// The section starts collapsed, so a test opens it first.
const show = (props: SubscribeLinksProps) => {
  render(
    <EligibilityLinksProvider Link="a" routes={routes}>
      <SubscribeLinks {...props} />
    </EligibilityLinksProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: /Subscribe/ }));
};

describe('SubscribeLinks', () => {
  it('links the feed, the calendar file and the calendar app', () => {
    show({ target: club });
    expect(screen.getByRole('link', { name: 'RSS feed' }).getAttribute('href')).toBe('/club/albany/feed/');
    expect(screen.getByRole('link', { name: 'Calendar file' }).getAttribute('href')).toBe('/club/albany/calendar/');
    expect(screen.getByRole('link', { name: 'Add to calendar' }).getAttribute('href')).toBe('webcal://example.test/club/albany/calendar/');
  });

  it('leaves out the calendar-app link until the host has one', () => {
    show({ target: { ...club, webcalHref: undefined } });
    expect(screen.queryByRole('link', { name: 'Add to calendar' })).toBeNull();
  });

  it("gives each of a club's sides its own links when it has several", () => {
    show({ target: club, sides: [side('Albany MD3', 'albany-md3'), side('Albany WD1', 'albany-wd1')] });
    const links = screen.getAllByRole('link', { name: 'RSS feed' });
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/club/albany/feed/',
      '/club/albany/feed/?side=albany-md3',
      '/club/albany/feed/?side=albany-wd1',
    ]);
    expect(screen.getByText('Albany WD1')).toBeTruthy();
  });

  it('shows no side rows for a club with one side', () => {
    show({ target: club, sides: [side('Albany MD3', 'albany-md3')] });
    expect(screen.getAllByRole('link', { name: 'RSS feed' })).toHaveLength(1);
  });

  it('says feeds are as fresh as the nightly data and links the methodology', () => {
    show({ target: club });
    const note = screen.getByText(/nightly data does/);
    expect(note.textContent).toContain('not as a match ends');
    expect(within(note).getByRole('link', { name: 'How the data stays current' }).getAttribute('href')).toBe('/methodology');
  });
});
