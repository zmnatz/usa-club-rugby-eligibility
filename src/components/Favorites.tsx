import { type PublishedClub, teamInitials } from '@zmnatz/usa-club-rugby-data';
import { favoriteClubs } from '@/utils/favorites';
import { useFavoritePlayers, useFavorites } from './useFavorites';

/** The visitor's favorite clubs and players, first on the home page, in the club list's own
 *  style (ADR 029). Nothing until the page has loaded and read them, and nothing without any. */
export function Favorites({
  clubs,
  clubHref,
  playerHref,
}: {
  clubs: PublishedClub[];
  clubHref: (key: string) => string;
  playerHref: (id: string) => string;
}) {
  const [favoriteKeys] = useFavorites();
  const [players] = useFavoritePlayers();
  const shown = favoriteClubs(favoriteKeys, clubs);
  const names = new Map(clubs.map((club) => [club.key, club.name]));
  if (shown.length === 0 && players.length === 0) return null;
  return (
    <section className="ec-card ec-directory favorite-clubs" aria-labelledby="favorites-title">
      <h2 id="favorites-title" className="ec-directory-title">
        Favorites
      </h2>
      {shown.length > 0 && (
        <ul className="ec-clubs" aria-label="Favorite clubs">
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
      )}
      {players.length > 0 && (
        <ul className="ec-clubs ec-clubs--players" aria-label="Favorite players">
          {players.map((player) => (
            <li key={player.id}>
              <a href={playerHref(player.id)}>
                <span className="ec-clubs-name">{player.name}</span>
                {/* Their clubs this season, by name; one that isn't listed this season is left out. */}
                <span className="ec-clubs-note">
                  {player.clubs.flatMap((key) => names.get(key) ?? []).join(', ')}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
