import { beforeEach, describe, expect, it } from 'bun:test';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DISABLED_KEY, SEEN_KEY, type Release } from '@/utils/releaseNotes';
import { ReleaseMarkdown } from './ReleaseMarkdown';
import { ReleaseNotesDialog, useReleaseNotes } from './ReleaseNotes';

const release = (tag: string): Release => ({
  tag, name: tag, url: 'https://example.test/r', date: '2026-12-19',
  body: '## New\n* Added **things** in https://github.com/o/r/pull/7\n',
});

function Harness({ tag }: { tag: string }) {
  const notes = useReleaseNotes(release(tag));
  return (
    <>
      <button type="button" onClick={notes.show}>show</button>
      <ReleaseNotesDialog release={notes.release} open={notes.open} onClose={notes.close} disabled={notes.disabled} onDisabledChange={notes.setDisabled} />
    </>
  );
}

const dialogOpen = () => document.querySelector('dialog')?.hasAttribute('open') ?? false;

describe('the release notes dialog', () => {
  beforeEach(() => window.localStorage.clear());

  it('opens for a new release, renders the notes, and stays closed after closing', async () => {
    const view = render(<Harness tag="v1" />);
    await waitFor(() => expect(dialogOpen()).toBe(true));
    expect(screen.getByText('things').tagName).toBe('STRONG');
    expect(screen.getByRole('link', { name: '#7' })).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(window.localStorage.getItem(SEEN_KEY)).toBe('v1');
    view.unmount();
    render(<Harness tag="v1" />);
    await act(async () => {});
    expect(dialogOpen()).toBe(false);
  });

  it('opens again for the next release', async () => {
    window.localStorage.setItem(SEEN_KEY, 'v1');
    render(<Harness tag="v2" />);
    await waitFor(() => expect(dialogOpen()).toBe(true));
  });

  it('the checkbox is saved and keeps it closed for later releases', async () => {
    const view = render(<Harness tag="v1" />);
    await waitFor(() => expect(dialogOpen()).toBe(true));
    await userEvent.click(screen.getByRole('checkbox'));
    expect(window.localStorage.getItem(DISABLED_KEY)).toBe('1');
    view.unmount();
    render(<Harness tag="v9" />);
    await act(async () => {});
    expect(dialogOpen()).toBe(false);
  });

  it('the menu action shows it even when turned off', async () => {
    window.localStorage.setItem(DISABLED_KEY, '1');
    render(<Harness tag="v1" />);
    await userEvent.click(screen.getByRole('button', { name: 'show' }));
    await waitFor(() => expect(dialogOpen()).toBe(true));
  });
});

describe('the notes’ links', () => {
  it('opens other sites in a new tab and this site’s pages in place', () => {
    render(<ReleaseMarkdown source="- [Setup](/assistants/) and [npm](https://www.npmjs.com/package/x)" />);
    const site = screen.getByRole('link', { name: 'Setup' });
    expect(site.getAttribute('href')).toBe('/assistants/');
    expect(site.getAttribute('target')).toBeNull();
    expect(screen.getByRole('link', { name: 'npm' }).getAttribute('target')).toBe('_blank');
  });
});
