import { useMemo } from 'react';
import {
  clubSeason,
  detailedParticipation,
  isNameWithheld,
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
}

const BADGES: Record<RoundBadge, { text: string; className: string }> = {
  played: { text: 'Played', className: 'ec-chip ec-chip--success' },
  subbed: { text: 'Subbed', className: 'ec-chip ec-chip--outlined' },
};

/** A club's Match Participation round by round: each player has a row for every division
 *  they appear in, and a Played or Subbed badge under each round, empty when they took no
 *  part. */
export function DetailedParticipation({ club, saved, fixtures, playerHref }: DetailedParticipationProps) {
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
      <table className="ec-table ec-table-sticky">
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
            <th scope="col" className="ec-num">Played</th>
            <th scope="col" className="ec-num">Subbed</th>
          </tr>
        </thead>
        <tbody>
          {players.flatMap((player) =>
            player.rows.map((row, index) => (
              <tr key={`${player.playerId}-${row.teamName}`}>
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
                {row.cells.map((cell, round) => (
                  <td key={rounds[round].label} className="ec-center">
                    {cell ? (
                      <span className={BADGES[cell].className}>{BADGES[cell].text}</span>
                    ) : (
                      <span className="ec-sr">Did not take part</span>
                    )}
                  </td>
                ))}
                <td className="ec-num">{row.played}</td>
                <td className="ec-num">{row.subbed}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>
    </div>
  );
}
