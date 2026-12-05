import { useState } from 'react';
import {
  Card,
  CardContent,
  Link as MuiLink,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import {
  type CompetitionSummary,
  type CompLadder,
  competitionLabel,
  type FeedFixture,
  filterCompetitions,
  fixtureNote,
  fixtureScore,
  fixtureWinner,
  formatDate,
  ladderColumns,
  ladderPools,
  matchUrl,
  poolTitle,
} from '@zmnatz/usa-club-rugby-data';
import { spreadRow } from './layout.ts';
import { useEligibilityLinks } from './links.tsx';

// A season's competitions, and one competition's standings, results and fixtures: the
// HTML package's components of the same names, with MUI's. What they show is worked out in
// the data package.

export interface CompetitionDirectoryProps {
  competitions: CompetitionSummary[];
  /** Text a competition's name must contain, for a host that keeps it, e.g. in the URL.
   *  Without it the directory keeps its own, starting empty. */
  filter?: string;
  onFilterChange?: (filter: string) => void;
  /** Where each competition links, when not the host's `competition` route. With
   *  neither, competitions aren't links. */
  competitionHref?: (id: string) => string;
}

const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** A season's competitions, filterable by name. The links are plain anchors, not the host's
 *  Link, as in the club directory: a season has a hundred or more. */
export function CompetitionDirectory({ competitions, filter, onFilterChange, competitionHref }: CompetitionDirectoryProps) {
  const { routes } = useEligibilityLinks();
  const [own, setOwn] = useState('');
  const text = filter ?? own;
  const href = competitionHref ?? routes.competition;
  const shown = filterCompetitions(competitions, text);

  return (
    <Card component="section">
      <CardContent>
        <Stack direction="row" spacing={2} useFlexGap sx={{ ...spreadRow, mb: 2 }}>
          <TextField
            size="small"
            type="search"
            label="Find a competition"
            sx={{ flex: '1 1 260px', maxWidth: 420 }}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { autoComplete: 'off' } }}
            placeholder="Union, division or name"
            value={text}
            onChange={(event) => (onFilterChange ?? setOwn)(event.target.value)}
          />
          <Typography variant="body2" color="text.secondary" aria-live="polite">
            {shown.length} of {count(competitions.length, 'competition')}
          </Typography>
        </Stack>
        {shown.length === 0 ? (
          <Typography color="text.secondary">No competition matches that search.</Typography>
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Competition</TableCell>
                  <TableCell align="right">Teams</TableCell>
                  <TableCell align="right">Played</TableCell>
                  <TableCell>Standings</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map((item) => (
                  <TableRow key={item.id} hover>
                    <TableCell>
                      {href ? <a href={href(item.id)}>{competitionLabel(item.name)}</a> : competitionLabel(item.name)}
                    </TableCell>
                    <TableCell align="right">{item.teams}</TableCell>
                    <TableCell align="right">
                      {item.results} of {item.fixtures}
                    </TableCell>
                    <TableCell sx={item.hasLadder ? undefined : { color: 'text.secondary' }}>
                      {item.hasLadder ? 'Table' : 'None'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </CardContent>
    </Card>
  );
}

interface TeamLinks {
  /** The key of the club each team belongs to, by team name, from the competition's file. */
  clubs: Record<string, string>;
  /** Where a club links, when not the host's club route: a past season's pages. */
  clubHref?: (clubKey: string) => string;
}

/** A team's name, linking to its club's page where it has one. */
function TeamName({ name, clubs, clubHref }: TeamLinks & { name: string }) {
  const { Link, routes } = useEligibilityLinks();
  const key = clubs[name];
  return key ? (
    <MuiLink component={Link} href={(clubHref ?? routes.club)(key)}>
      {name}
    </MuiLink>
  ) : (
    name
  );
}

export interface CompetitionStandingsProps extends TeamLinks {
  /** As Rugby Xplorer publishes it, or null when it publishes none. */
  ladder: CompLadder | null;
}

/** The first column held at the left as a table scrolls sideways on a narrow screen. */
const stickyCell = { position: 'sticky', left: 0, zIndex: 1, bgcolor: 'background.paper' } as const;

/** A competition's table, one per pool, as Rugby Xplorer publishes it. */
export function CompetitionStandings({ ladder, clubs, clubHref }: CompetitionStandingsProps) {
  const pools = ladderPools(ladder);
  if (pools.length === 0) {
    return (
      <Card component="section">
        <CardContent>
          <Typography color="text.secondary">
            Rugby Xplorer publishes no table for this competition. Its results are on the Results tab.
          </Typography>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card component="section">
      <CardContent>
        <Stack spacing={2}>
          {pools.map((pool) => {
            const title = poolTitle(pool, pools.length);
            const columns = ladderColumns(pool);
            return (
              <Stack key={pool.id} spacing={1}>
                {title && (
                  <Typography variant="h6" component="h3">
                    {title}
                  </Typography>
                )}
                <TableContainer>
                  <Table size="small" aria-label={title ?? 'Standings'}>
                    <TableHead>
                      <TableRow>
                        <TableCell sx={stickyCell}>Team</TableCell>
                        {columns.map((column) => (
                          <TableCell key={column.field} align="right">
                            <abbr title={column.title}>{column.label}</abbr>
                          </TableCell>
                        ))}
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {pool.teams.map((team) => (
                        <TableRow key={team.id || team.name} hover>
                          <TableCell component="th" scope="row" sx={{ ...stickyCell, whiteSpace: 'nowrap' }}>
                            <Typography component="span" variant="body2" color="text.secondary">
                              {team.position}
                            </Typography>{' '}
                            <TeamName name={team.name} clubs={clubs} clubHref={clubHref} />
                          </TableCell>
                          {columns.map((column) => (
                            <TableCell
                              key={column.field}
                              align="right"
                              sx={column.field === 'totalMatchPoints' ? { fontWeight: 600 } : undefined}
                            >
                              {team[column.field]}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Stack>
            );
          })}
          <Typography variant="caption" color="text.secondary">
            Rugby Xplorer&apos;s table, under the competition&apos;s own points system. P/W/D/L = played/won/drawn/lost,
            PF/PA/PD = points for/against/difference, BP = bonus points, Pts = competition points.
          </Typography>
        </Stack>
      </CardContent>
    </Card>
  );
}

export interface CompetitionFixturesProps extends TeamLinks {
  /** The fixtures to list, in the order to show them: `splitFixtures` gives results newest
   *  first and fixtures still to play soonest first. */
  fixtures: FeedFixture[];
  /** Results show a score linking to the match report; fixtures to play, none. */
  kind: 'results' | 'fixtures';
}

/** A competition's results or fixtures, one row each. */
export function CompetitionFixtures({ fixtures, kind, clubs, clubHref }: CompetitionFixturesProps) {
  if (fixtures.length === 0) {
    return (
      <Card component="section">
        <CardContent>
          <Typography color="text.secondary">
            {kind === 'results' ? 'No results yet.' : 'No fixtures left to play.'}
          </Typography>
        </CardContent>
      </Card>
    );
  }
  const results = kind === 'results';
  // A note column only when a fixture has one: a forfeit, or a fixture called off.
  const notes = fixtures.some((fixture) => fixtureNote(fixture) !== null);
  return (
    <Card component="section">
      <CardContent>
        <TableContainer>
          <Table size="small" aria-label={results ? 'Results' : 'Fixtures'}>
            <TableHead>
              <TableRow>
                <TableCell>Date</TableCell>
                <TableCell>Round</TableCell>
                <TableCell>Home</TableCell>
                {results && <TableCell align="center">Score</TableCell>}
                <TableCell>Away</TableCell>
                {notes && <TableCell>Note</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {fixtures.map((fixture) => {
                const winner = results ? fixtureWinner(fixture) : null;
                const side = (which: 'home' | 'away') => (
                  <TableCell sx={winner === which ? { fontWeight: 600 } : undefined}>
                    <TeamName
                      name={(which === 'home' ? fixture.homeTeam : fixture.awayTeam).name}
                      clubs={clubs}
                      clubHref={clubHref}
                    />
                  </TableCell>
                );
                return (
                  <TableRow key={fixture.id} hover>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDate(fixture.dateTime)}</TableCell>
                    <TableCell>{fixture.round}</TableCell>
                    {side('home')}
                    {results && (
                      <TableCell align="center" sx={{ whiteSpace: 'nowrap' }}>
                        <MuiLink href={matchUrl(fixture.id)} target="_blank" rel="noopener noreferrer">
                          {fixtureScore(fixture)}
                        </MuiLink>
                      </TableCell>
                    )}
                    {side('away')}
                    {notes && <TableCell>{fixtureNote(fixture) ?? ''}</TableCell>}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
        {results && (
          <Typography variant="caption" color="text.secondary">
            Each score links to the match in Rugby Xplorer.
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
