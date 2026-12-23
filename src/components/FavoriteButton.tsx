import { useFavorites } from './useFavorites';

/** Adds a club to the visitor's favorites, or takes it out: a toggle button, its state in
 *  `aria-pressed`. Favorites are listed first on the home page (ADR 030). */
export function FavoriteButton({ clubKey }: { clubKey: string }) {
  const [favorites, toggle] = useFavorites();
  const on = favorites.includes(clubKey);
  return (
    <button type="button" className="favorite-button" aria-pressed={on} onClick={() => toggle(clubKey)}>
      <span aria-hidden="true">{on ? '★' : '☆'}</span> Favorite
    </button>
  );
}
