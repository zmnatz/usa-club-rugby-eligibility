import type { ReactNode } from 'react';

/** The part of Markdown a GitHub release's notes use: headings, bullets, paragraphs, bold,
 *  inline code and links, to other sites or to this one's pages (`/path/`). Built as React elements, so nothing in the notes becomes HTML. */

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\((?:https?:\/\/|\/)[^)\s]*\)|https?:\/\/[^\s)]+)/g;

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) return <code key={i}>{part.slice(1, -1)}</code>;
    const link = /^\[([^\]]+)\]\(((?:https?:\/\/|\/)[^)\s]*)\)$/.exec(part);
    if (link) return <NoteLink key={i} href={link[2]!}>{link[1]}</NoteLink>;
    if (/^https?:\/\//.test(part)) return <NoteLink key={i} href={part}>{shortLink(part)}</NoteLink>;
    return part;
  });
}

/** GitHub's own notes are full of pull-request addresses: show them as `#199`. */
function shortLink(url: string): string {
  const pr = /\/(?:pull|issues)\/(\d+)$/.exec(url);
  return pr ? `#${pr[1]}` : url;
}

/** A link to another site opens in a new tab; one to a page of this site (`/assistants/`) opens
 *  in place, which closes the dialog by moving the page on. */
function NoteLink({ href, children }: { href: string; children: ReactNode }) {
  if (href.startsWith('/')) return <a href={href}>{children}</a>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

export function ReleaseMarkdown({ source }: { source: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (bullets.length) blocks.push(<ul key={blocks.length}>{bullets.map((b, i) => <li key={i}>{inline(b)}</li>)}</ul>);
    if (paragraph.length) blocks.push(<p key={blocks.length}>{inline(paragraph.join(' '))}</p>);
    bullets = [];
    paragraph = [];
  };
  for (const raw of source.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    const bullet = /^[*-]\s+(.*)$/.exec(line);
    if (!line) flush();
    else if (heading) {
      flush();
      blocks.push(<h3 key={blocks.length}>{inline(heading[1]!)}</h3>);
    } else if (bullet) {
      if (paragraph.length) flush();
      bullets.push(bullet[1]!);
    } else {
      if (bullets.length) flush();
      paragraph.push(line);
    }
  }
  flush();
  return <>{blocks}</>;
}
