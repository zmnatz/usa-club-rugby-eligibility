import { useMemo } from 'react';
import { Alert, Card, CardContent, Link as MuiLink, Stack, Typography } from '@mui/material';
import {
  clubSeason,
  formatDateTime,
  mergedClubNotes,
  type FeedFixture,
  type ParticipationSnapshot,
  type PublishedClub,
  type StatusFilters,
} from '@zmnatz/usa-club-rugby-data';
import { EligibilityReportView } from './EligibilityReportView.tsx';
import { ReportProblemNote } from './ReportProblemNote.tsx';
import { SeasonRules } from './SeasonRules.tsx';
import { useEligibilityLinks } from './links.tsx';

export interface ClubEligibilityReportProps {
  club: PublishedClub;
  /** The club's saved Match Record. */
  saved: ParticipationSnapshot;
  /** The fixtures in the club's divisions, including those still to play. */
  fixtures: FeedFixture[];
  /** The host's page for a player in this report's season, which each name links to. */
  playerHref?: (playerId: string) => string;
  /** See `EligibilityReportViewProps`, which these are passed on to. */
  statusFilters?: StatusFilters;
  onStatusFiltersChange?: (filters: StatusFilters) => void;
  phoneSide?: string;
}

/** One club's eligibility report from its saved Match Record: the verdicts, then how they
 *  were worked out and where to report a problem, closed until asked for. */
export function ClubEligibilityReport({
  club,
  saved,
  fixtures,
  playerHref,
  statusFilters,
  onStatusFiltersChange,
  phoneSide,
}: ClubEligibilityReportProps) {
  const { Link, routes } = useEligibilityLinks();

  const locked = saved.locked === true;
  // A Locked Season's notes come with its file; this season's are worked out here.
  const notes = locked ? club.notes : mergedClubNotes(club);
  const { breakdown, gaps } = useMemo(() => clubSeason(saved, fixtures, club), [club, saved, fixtures]);

  return (
    <>
      <Stack spacing={2} useFlexGap>
        <div>
          {saved.generatedAt && (
            <Typography variant="subtitle1" component="p">
              Records last updated {formatDateTime(saved.generatedAt)}
            </Typography>
          )}
          <Typography variant="body2" color="text.secondary">
            {saved.season} season · {locked ? 'Locked Season' : 'Nightly data'}. A guide: the official count is Rugby
            Xplorer&apos;s, and registration isn&apos;t checked.
          </Typography>
        </div>

        {notes && notes.length > 0 && (
          <Alert severity="info">
            <Typography variant="body2" component="p" gutterBottom>
              How this club&apos;s teams were read from the record:
            </Typography>
            <Stack component="ul" spacing={0.5} useFlexGap sx={{ m: 0, pl: 2 }}>
              {notes.map((note) => (
                <Typography key={note} component="li" variant="body2">
                  {note}
                </Typography>
              ))}
            </Stack>
          </Alert>
        )}

        {club.unplacedTeams && (
          <Alert severity="warning">
            The record doesn&apos;t say which division these teams played in, so their matches aren&apos;t
            counted and players at lower divisions may be wrongly shown as eligible:{' '}
            {club.unplacedTeams.join(', ')}.
          </Alert>
        )}

        <EligibilityReportView
          source="record"
          club={club}
          breakdown={breakdown}
          gaps={gaps}
          season={saved.season}
          recordsUpdated={saved.generatedAt || undefined}
          playerHref={playerHref}
          locked={locked}
          transfers={saved.transfers}
          statusFilters={statusFilters}
          onStatusFiltersChange={onStatusFiltersChange}
          phoneSide={phoneSide}
        />
      </Stack>
      <Card component="details" sx={{ mt: 2 }}>
        <CardContent component="summary" sx={{ cursor: 'pointer' }}>
          How this report is counted, and what to do if it looks wrong
        </CardContent>
        <CardContent>
        <Typography color="textSecondary" gutterBottom>
          {locked
            ? `Counted from the lineups and substitutions entered in Rugby Xplorer for every
               senior club league and local playoff match, under the regulations of the
               ${saved.season} season. The season is over, so each verdict is final: a player was
               eligible or not. This is a guide: the Rugby Xplorer Match Participation Report is
               the official count, and registration isn't checked.`
            : `Counted from the lineups and substitutions entered in Rugby Xplorer for every
               senior club league and local playoff match. Fixtures still to play before Super
               Regionals count towards the two-match minimums, shown as on track (experimental).
               A player one upper-side match from losing a side for the season is shown as caution
               (experimental). Open a player's page to check their count round by round against the
               Rugby Xplorer match reports. This is a guide: the Rugby Xplorer Match Participation
               Report is the official count, and registration isn't checked.`}{' '}
          <MuiLink component={Link} href={routes.methodology()}>
            How this report is worked out
          </MuiLink>
        </Typography>
        <ReportProblemNote season={saved.season} club={{ key: club.key, name: club.name }} locked={locked} />
          {locked && <SeasonRules season={saved.season} />}
        </CardContent>
      </Card>
    </>
  );
}
