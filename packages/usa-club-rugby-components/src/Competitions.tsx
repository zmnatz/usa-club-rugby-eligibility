import { useState } from 'react';
import {
  Avatar,
  Box,
  Card,
  CardContent,
  Chip,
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
  fixtureWinner,
  groupFixturesByDay,
  ladderColumns,
  ladderPools,
  matchUrl,
  poolTitle,
  teamInitials,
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
  /** Each team's crest, by team name: `ladderCrests` gives them from the competition's
   *  ladder. A team without one shows its initials. */
  crests?: Record<string, string>;
}

/** A team's name, linking to its club's page where it has one. */
function TeamName({ name, clubs, clubHref }: Pick<TeamLinks, 'clubs' | 'clubHref'> & { name: string }) {
  const { Link, routes } = useEligibilityLinks();
  const key = clubs[name];
  return key ? (
    <MuiLink component={Link} href={(clubHref ?? routes.club)(key)} color="inherit" underline="hover">
      {name}
    </MuiLink>
  ) : (
    name
  );
}

/** A team's crest, or its initials when it has none or the image won't load. Decorative:
 *  the team's name is always beside it. */
function TeamCrest({ name, crests, size = 20 }: { name: string; crests?: Record<string, string>; size?: number }) {
  return (
    <Avatar
      src={crests?.[name]}
      alt=""
      aria-hidden
      slotProps={{ img: { loading: 'lazy', sx: { objectFit: 'contain' } } }}
      sx={{
        width: size,
        height: size,
        fontSize: size > 24 ? '0.75rem' : '0.6rem',
        fontWeight: 600,
        bgcolor: crests?.[name] ? 'transparent' : 'primary.main',
      }}
    >
      {teamInitials(name)}
    </Avatar>
  );
}

export interface CompetitionStandingsProps extends TeamLinks {
  /** As Rugby Xplorer publishes it, or null when it publishes none. */
  ladder: CompLadder | null;
}

/** The first column held at the left as a table scrolls sideways on a narrow screen. */
const stickyCell = { position: 'sticky', left: 0, zIndex: 1, bgcolor: 'background.paper' } as const;

/** A competition's table, one per pool, as Rugby Xplorer publishes it. */
export function CompetitionStandings({ ladder, clubs, clubHref, crests }: CompetitionStandingsProps) {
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
                            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                              <Typography component="span" variant="body2" color="text.secondary" sx={{ minWidth: '1.5ch', textAlign: 'right' }}>
                                {team.position}
                              </Typography>
                              <TeamCrest name={team.name} crests={crests} />
                              <span>
                                <TeamName name={team.name} clubs={clubs} clubHref={clubHref} />
                              </span>
                            </Stack>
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
  /** Results show each side's score and link to the match; fixtures to play, none. */
  kind: 'results' | 'fixtures';
  /** Where a result's match page is, by fixture id. Without it, a result links to the match
   *  in Rugby Xplorer. */
  matchHref?: (fixtureId: string) => string;
}

/** One game on the scoreboard: each side on its own row, crest, name and score, with the
 *  winner's row strong and the loser's muted. */
function ScoreCard({
  fixture,
  results,
  matchHref,
  ...links
}: TeamLinks & { fixture: FeedFixture; results: boolean; matchHref?: (fixtureId: string) => string }) {
  const { Link } = useEligibilityLinks();
  const winner = results ? fixtureWinner(fixture) : null;
  const note = fixtureNote(fixture);
  const row = (which: 'home' | 'away') => {
    const team = which === 'home' ? fixture.homeTeam : fixture.awayTeam;
    return (
      <Stack
        direction="row"
        spacing={1.25}
        sx={{ alignItems: 'center', minWidth: 0, color: winner && winner !== which ? 'text.secondary' : 'text.primary' }}
      >
        <TeamCrest name={team.name} crests={links.crests} size={32} />
        <Typography noWrap sx={{ flex: 1, minWidth: 0, fontWeight: winner === which ? 600 : 400 }}>
          <TeamName name={team.name} clubs={links.clubs} clubHref={links.clubHref} />
        </Typography>
        {results && (
          <Typography component="span" sx={{ fontSize: '1.375rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
            {team.score}
          </Typography>
        )}
      </Stack>
    );
  };
  return (
    <Card component="li" variant="outlined">
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1, '&:last-child': { pb: 1.5 } }}>
        {row('home')}
        {row('away')}
        {(note || results) && (
          <Stack
            direction="row"
            sx={{ justifyContent: 'space-between', pt: 0.75, borderTop: 1, borderColor: 'divider' }}
          >
            <Typography variant="body2" color="text.secondary">
              {note ?? ''}
            </Typography>
            {results &&
              (matchHref ? (
                <MuiLink variant="body2" component={Link} href={matchHref(fixture.id)}>
                  Match center
                </MuiLink>
              ) : (
                <MuiLink variant="body2" href={matchUrl(fixture.id)} target="_blank" rel="noopener noreferrer">
                  In Rugby Xplorer
                </MuiLink>
              ))}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

/** A competition's results or fixtures as a scoreboard: a card per game, grouped by day,
 *  with a jump link to each day when there are several. */
export function CompetitionFixtures({ fixtures, kind, matchHref, ...links }: CompetitionFixturesProps) {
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
  const days = groupFixturesByDay(fixtures);
  const id = (day: string) => `ec-${kind}-${day}`;
  return (
    <Stack component="section" spacing={2} aria-label={results ? 'Results' : 'Fixtures'}>
      {days.length > 1 && (
        <Stack component="nav" direction="row" useFlexGap spacing={0.75} sx={{ flexWrap: 'wrap' }} aria-label="Jump to a day">
          {days.map((day) => (
            <Chip key={day.day} component="a" href={`#${id(day.day)}`} clickable size="small" variant="outlined" label={day.short} />
          ))}
        </Stack>
      )}
      {days.map((day) => (
        <Box component="section" key={day.day} id={id(day.day)} aria-labelledby={`${id(day.day)}-title`} sx={{ scrollMarginTop: 16 }}>
          <Typography id={`${id(day.day)}-title`} variant="h6" component="h3" sx={{ mb: 1 }}>
            {day.label}{' '}
            <Typography component="span" variant="body2" color="text.secondary">
              {[...day.rounds, `${day.fixtures.length} ${day.fixtures.length === 1 ? 'game' : 'games'}`].join(' · ')}
            </Typography>
          </Typography>
          <Box
            component="ul"
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))',
              gap: 1.5,
              m: 0,
              p: 0,
              listStyle: 'none',
            }}
          >
            {day.fixtures.map((fixture) => (
              <ScoreCard key={fixture.id} fixture={fixture} results={results} matchHref={matchHref} {...links} />
            ))}
          </Box>
        </Box>
      ))}
      {results && (
        <Typography variant="caption" color="text.secondary">
          Dates are UTC.
        </Typography>
      )}
    </Stack>
  );
}

export interface ClubCompetitionSummaryProps {
  entries: import('@zmnatz/usa-club-rugby-data').ClubCompetitionEntry[];
  /** Where a competition links, when not the host's competition route. */
  competitionHref?: (id: string) => string;
  /** Where a club links, when not the host's club route. */
  clubHref?: (clubKey: string) => string;
  /** Where a result's match page is, by fixture id. Without it, a result links to Rugby Xplorer. */
  matchHref?: (fixtureId: string) => string;
}

const ordinal = (n: number) => {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
};

/** A club's standings and recent games, one section per side/competition, for the top of a team page. */
export function ClubCompetitionSummary({ entries, competitionHref, clubHref, matchHref }: ClubCompetitionSummaryProps) {
  const { Link, routes } = useEligibilityLinks();
  if (entries.length === 0) return null;
  return (
    <Stack component="section" spacing={2} aria-label="Standings and recent results">
      {entries.map((entry) => {
        const hrefFn = competitionHref ?? routes.competition;
        const href = hrefFn ? hrefFn(entry.competitionId) : undefined;
        const links = { clubs: entry.clubs, clubHref, crests: entry.crests };
        const standing = entry.standing;
        return (
          <Card key={`${entry.competitionId}-${entry.teamName}`} component="section" variant="outlined">
            <CardContent>
              <Stack spacing={1.5}>
                <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                  <Box>
                    <Typography variant="body2" color="text.secondary">{entry.sideLabel} · {entry.teamName}</Typography>
                    <Typography variant="h6" component="h2">
                      {href ? <MuiLink component={Link} href={href} underline="hover">{competitionLabel(entry.competitionName)}</MuiLink> : competitionLabel(entry.competitionName)}
                    </Typography>
                  </Box>
                  {href ? <MuiLink component={Link} href={href} variant="body2" underline="hover">Full standings</MuiLink> : null}
                </Stack>

                {standing ? (
                  <Typography variant="body2">
                    <strong>{ordinal(standing.rank)}</strong>{standing.pool && standing.pool !== 'pool-default' ? ` in ${standing.pool}` : ''}
                    <Typography component="span" variant="body2" color="text.secondary">
                      {' · '}{standing.totalMatchPoints} pts · {standing.matchesWon}W-{standing.matchesLost}L-{standing.matchesDrawn}D
                      {standing.pointsDifference !== 0 ? ` · PD ${standing.pointsDifference > 0 ? '+' : ''}${standing.pointsDifference}` : ''}
                    </Typography>
                  </Typography>
                ) : (
                  <Typography variant="body2" color="text.secondary">No standings table published for this competition.</Typography>
                )}

                {entry.recentResults.length > 0 && (
                  <Box>
                    <Typography variant="overline" color="text.secondary" sx={{ display: 'block' }}>Recent results</Typography>
                    <Box component="ul" sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 1.5, m: 0, p: 0, listStyle: 'none' }}>
                      {entry.recentResults.map((fixture) => (
                        <ScoreCard key={fixture.id} fixture={fixture} results matchHref={matchHref} {...links} />
                      ))}
                    </Box>
                  </Box>
                )}

                {entry.upcomingFixtures.length > 0 && (
                  <Box>
                    <Typography variant="overline" color="text.secondary" sx={{ display: 'block' }}>Next fixture</Typography>
                    <Box component="ul" sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: 1.5, m: 0, p: 0, listStyle: 'none' }}>
                      {entry.upcomingFixtures.map((fixture) => (
                        <ScoreCard key={fixture.id} fixture={fixture} results={false} matchHref={matchHref} {...links} />
                      ))}
                    </Box>
                  </Box>
                )}
              </Stack>
            </CardContent>
          </Card>
        );
      })}
    </Stack>
  );
}
