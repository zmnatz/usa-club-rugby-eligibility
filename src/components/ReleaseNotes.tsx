import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DISABLED_KEY,
  RELEASES_URL,
  SEEN_KEY,
  readStored,
  shouldAutoOpen,
  writeStored,
  type Release,
} from '@/utils/releaseNotes';
import { ReleaseMarkdown } from './ReleaseMarkdown';

/** The changelog dialog's state, for the newest entry of CHANGELOG.md. It opens by itself once
 *  for each new release (never for the nightly data updates, which aren't releases), unless the
 *  visitor turned it off; closing it remembers the release. `show` opens it on request, for the
 *  menu item. The visitor's choices are the one thing here kept in localStorage rather than the
 *  URL: they're a preference, not part of what a page shows. */
export function useReleaseNotes(release: Release | null) {
  const [open, setOpen] = useState(false);
  const [disabled, setDisabledState] = useState(false);

  // After hydration, so the server's HTML and the first render agree: closed.
  useEffect(() => {
    const off = readStored(DISABLED_KEY) === '1';
    setDisabledState(off);
    if (release && shouldAutoOpen(release.tag, readStored(SEEN_KEY), off)) setOpen(true);
  }, [release]);

  const show = useCallback(() => setOpen(true), []);

  const close = useCallback(() => {
    setOpen(false);
    if (release) writeStored(SEEN_KEY, release.tag);
  }, [release]);

  const setDisabled = useCallback((value: boolean) => {
    setDisabledState(value);
    writeStored(DISABLED_KEY, value ? '1' : null);
  }, []);

  return { release, open, show, close, disabled, setDisabled };
}

export function ReleaseNotesDialog({
  release,
  open,
  onClose,
  disabled,
  onDisabledChange,
}: {
  release: Release | null;
  open: boolean;
  onClose: () => void;
  disabled: boolean;
  onDisabledChange: (value: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      if (typeof el.showModal === 'function') el.showModal();
      else el.setAttribute('open', '');
    } else if (!open && el.open) {
      if (typeof el.close === 'function') el.close();
      else el.removeAttribute('open');
    }
  }, [open, release]);
  if (!release) return null;
    return (
    // Escape and the Close button both end in the dialog closing, which reports it.
    <dialog ref={dialog} className="release-notes" aria-labelledby="release-notes-title" onClose={onClose}>
      <h2 id="release-notes-title">What’s new in {release.name}</h2>
      {release.date && <p className="release-notes-date">Released {release.date}</p>}
      <div className="release-notes-body">
        <ReleaseMarkdown source={release.body} />
      </div>
      <p>
        <a href={release.url || RELEASES_URL} target="_blank" rel="noopener noreferrer">
          View on GitHub
        </a>
      </p>
      <label className="release-notes-optout">
        <input type="checkbox" checked={disabled} onChange={(e) => onDisabledChange(e.target.checked)} /> Don’t show this
        when there’s a new release
      </label>
      <button type="button" className="release-notes-close" onClick={onClose}>
        Close
      </button>
    </dialog>
  );
}
