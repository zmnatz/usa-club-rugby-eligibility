import { useMemo } from 'react';
import {
  clubSeason,
  detailedParticipation,
  isNameWithheld,
  type DetailedCell,
  type FeedFixture,
  type ParticipationSnapshot,
  type PublishedClub,
  type RoundBadge,
} from '@zmnatz/usa-club-rugby-data';
import { useEligibilityLinks } from './links.tsx';

export interface DetailedParticipationProps {
  club: PublishedClub;
  /** The club's saved Match Record. */
  saved: ParticipationSnapshot;
  /** The fixtures in the club's divisions. */
  fixtures: FeedFixture[];
  /** The host's page for a player in this season, which each name links to. */
  playerHref?: (playerId: string) => string;
  /** The host's page for a played match, which each badge links to. Without it, or for a
   *  fixture it returns nothing for, a badge is plain. */
  matchHref?: (fixtureId: string) => string | undefined;
}

const BADGES: Record<RoundBadge, { text: string; className: string }> = {
  played: { text: 'Played', className: 'ec-chip ec-chip--success' },
  subbed: { text: 'Subbed', className: 'ec-chip ec-chip--outlined' },
};

function Badge({ cell, href }: { cell: DetailedCell; href?: string }) {
  const { Link } = useEligibilityLinks();
  const { text, className } = BADGES[cell.badge];
  return href ? (
    <Link className={`${className} ec-badge-link`} href={href}>
      {text}
      <span className="ec-sr"> (match)</span>
    </Link>
  ) : (
    <span className={className}>{text}</span>
  );
}

/** A club's Match Participation round by round: each player has a row for every division
 *  they appear in, and a Played or Subbed badge under each round, empty when they took no
 *  part. */
export function DetailedParticipation({ club, saved, fixtures, playerHref, matchHref }: DetailedParticipationProps) {
  const { Link } = useEligibilityLinks();
  const { rounds, players } = useMemo(() => {
    const season = clubSeason(saved, fixtures, club);
    return detailedParticipation(season.breakdown, season.fixtures, saved.season, season.rules);
  }, [club, saved, fixtures]);

  if (players.length === 0) {
    return <p className="ec-muted">No players in this club’s match record yet.</p>;
  }

  return (
    <div className="ec-table-wrap ec-table-outlined">
      <table className="ec-table ec-table-sticky ec-table-striped">
        <caption className="ec-sr">Match Participation by round</caption>
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Division</th>
            {rounds.map((round) => (
              <th key={round.label} scope="col" className="ec-center">
                {round.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {players.flatMap((player, position) =>
            player.rows.map((row, index) => (
              <tr key={`${player.playerId}-${row.teamName}`} className={position % 2 === 1 ? 'ec-stripe' : undefined}>
                <th scope="row">
                  {index === 0 &&
                    (playerHref && !isNameWithheld(player.name) ? (
                      <Link className="ec-player" href={playerHref(player.playerId)}>
                        {player.name}
                      </Link>
                    ) : (
                      <strong>{player.name}</strong>
                    ))}
                  {index > 0 && <span className="ec-sr">{player.name}</span>}
                </th>
                <td>{row.label}</td>
                {row.cells.map((cell, column) => (
                  <td key={rounds[column].label} className="ec-center">
                    {cell ? (
                      <Badge cell={cell} href={matchHref?.(cell.fixtureId)} />
                    ) : (
                      <span className="ec-sr">Did not take part</span>
                    )}
                  </td>
                ))}
              </tr>
            )),
          )}
        </tbody>
      </table>
    </div>
  );
}
