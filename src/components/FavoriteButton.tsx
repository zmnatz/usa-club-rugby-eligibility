import type { FavoritePlayer } from '@/utils/favorites';
import { useFavoritePlayers, useFavorites } from './useFavorites';

type FavoriteButtonProps = { club: string; player?: never } | { player: FavoritePlayer; club?: never };

/** Adds a club or a player to the visitor's favorites, or takes it out: a toggle button, its
 *  state in `aria-pressed`. Favorites are listed first on the home page (ADR 029). */
export function FavoriteButton(props: FavoriteButtonProps) {
  const [clubs, toggleClub] = useFavorites();
  const [players, togglePlayer] = useFavoritePlayers();
  const on = props.player ? players.some((item) => item.id === props.player.id) : clubs.includes(props.club);
  const toggle = () => (props.player ? togglePlayer(props.player) : toggleClub(props.club));
  return (
    <button type="button" className="favorite-button" aria-pressed={on} onClick={toggle}>
      <span aria-hidden="true">{on ? '★' : '☆'}</span> Favorite
    </button>
  );
}
