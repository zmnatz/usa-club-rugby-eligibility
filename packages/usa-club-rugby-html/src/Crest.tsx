import { teamInitials } from '@zmnatz/usa-club-rugby-data';
import { useState } from 'react';

/** A team's or club's crest, or its initials when it has none or the image won't load.
 *  Decorative: the name is always beside it. */
export function Crest({ name, src, size = 'small' }: { name: string; src?: string | null; size?: 'small' | 'large' | 'hero' }) {
  const [failed, setFailed] = useState(false);
  const className = `ec-crest ec-crest--${size}`;
  return src && !failed ? (
    <img className={className} src={src} alt="" loading="lazy" onError={() => setFailed(true)} />
  ) : (
    <span className={`${className} ec-crest--initials`} aria-hidden="true">
      {teamInitials(name)}
    </span>
  );
}
