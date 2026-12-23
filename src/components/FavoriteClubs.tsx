import { type PublishedClub, teamInitials } from '@zmnatz/usa-club-rugby-data';
import { favoriteClubs } from '@/utils/favorites';
import { useFavorites } from './useFavorites';

/** The visitor's favorite clubs, first on the home page, in the club list's own style
 *  (ADR 029). Nothing until the page has loaded and read them, and nothing without any. */
export function FavoriteClubs({ clubs, clubHref }: { clubs: PublishedClub[]; clubHref: (key: string) => string }) {
  const [favorites] = useFavorites();
  const shown = favoriteClubs(favorites, clubs);
  if (shown.length === 0) return null;
  return (
    <section className="ec-card ec-directory favorite-clubs" aria-labelledby="favorites-title">
      <h2 id="favorites-title" className="ec-directory-title">
        Favorites
      </h2>
      <ul className="ec-clubs">
        {shown.map((club) => (
          <li key={club.key}>
            <a href={clubHref(club.key)}>
              {club.crest ? (
                <img className="ec-crest ec-crest--small" src={club.crest} alt="" loading="lazy" />
              ) : (
                <span className="ec-crest ec-crest--small ec-crest--initials" aria-hidden="true">
                  {teamInitials(club.name)}
                </span>
              )}
              <span className="ec-clubs-name">{club.name}</span>
              <span className="ec-clubs-note">{club.sides.map((side) => side.label).join(' · ')}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
