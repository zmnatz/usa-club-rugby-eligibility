import { useMemo } from 'react';
import { alpha } from '@mui/material/styles';
import { Chip, Link as MuiLink, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import {
  clubSeason,
  detailedParticipation,
  isNameWithheld,
  type FeedFixture,
  type ParticipationSnapshot,
  type PublishedClub,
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
    return <Typography color="text.secondary">No players in this club’s match record yet.</Typography>;
  }

  return (
    <TableContainer>
      <Table size="small" aria-label="Match Participation by round">
        <TableHead>
          <TableRow>
            <TableCell>Player</TableCell>
            <TableCell>Division</TableCell>
            {rounds.map((round) => (
              <TableCell key={round.label} align="center">
                {round.label}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {players.flatMap((player, position) =>
            player.rows.map((row, index) => (
              // Every other player's rows are shaded, so a player who spans several rows reads as one.
              <TableRow
                key={`${player.playerId}-${row.teamName}`}
                hover
                sx={[
                  position % 2 === 1 && { bgcolor: 'action.hover' },
                  // A step stronger than the stripe, so the row under the pointer stands out on either.
                  (theme) => ({
                    '&.MuiTableRow-hover:hover': {
                      bgcolor: alpha(theme.palette.action.active, theme.palette.action.hoverOpacity * 2),
                    },
                  }),
                ]}
              >
                <TableCell component="th" scope="row">
                  {index === 0 ? (
                    playerHref && !isNameWithheld(player.name) ? (
                      <MuiLink component={Link} href={playerHref(player.playerId)}>
                        {player.name}
                      </MuiLink>
                    ) : (
                      <strong>{player.name}</strong>
                    )
                  ) : null}
                </TableCell>
                <TableCell>{row.label}</TableCell>
                {row.cells.map((cell, column) => (
                  <TableCell key={rounds[column].label} align="center">
                    {cell === 'played' && <Chip size="small" color="success" label="Played" />}
                    {cell === 'subbed' && <Chip size="small" variant="outlined" label="Subbed" />}
                  </TableCell>
                ))}
              </TableRow>
            )),
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
