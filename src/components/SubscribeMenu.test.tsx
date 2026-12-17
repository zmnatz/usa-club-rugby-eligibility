import { describe, expect, it } from 'bun:test';
import { render, screen } from '@testing-library/react';
import { EligibilityLinksProvider } from '@zmnatz/usa-club-rugby-html';
import { routes } from '@/utils/paths';
import { SubscribeMenu } from './SubscribeMenu';

const target = { name: 'Albany', feedHref: '/club/albany/feed/', calendarHref: '/club/albany/calendar/' };

describe('the Subscribe menu', () => {
  it('adds the calendar-app link for the address it is served from', () => {
    render(
      <EligibilityLinksProvider Link="a" routes={routes}>
        <SubscribeMenu target={target} />
      </EligibilityLinksProvider>,
    );
    const href = screen.getByRole('link', { name: 'Add to calendar' }).getAttribute('href');
    expect(href).toBe(`webcal://${window.location.host}/club/albany/calendar/`);
  });

  it('joins a group of menus that close each other', () => {
    const { container } = render(
      <EligibilityLinksProvider Link="a" routes={routes}>
        <SubscribeMenu target={target} group="header" />
      </EligibilityLinksProvider>,
    );
    expect(container.querySelector('details')?.getAttribute('name')).toBe('header');
  });
});
