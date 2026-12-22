import { useState } from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Link as MuiLink,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
} from '@mui/material';
import {
  type CompetitionLeaders as Leaders,
  type CompetitionSummary,
  type CompLadder,
  competitionLabel,
  DEFAULT_LEADER_FILTERS,
  type FeedFixture,
  filterCompetitions,
  fixtureNote,
  fixtureWinner,
  groupFixturesByDay,
  ladderColumns,
  ladderPools,
  LEADER_SORTS,
  type LeaderFilters,
  LEADERS_PAGE_SIZE,
  leadersCoverage,
  leaderTeams,
  matchUrl,
  poolTitle,
  showLeaders,
  teamInitials,
} from '@zmnatz/usa-club-rugby-data';
import { spreadRow } from './layout.ts';
import { useEligibilityLinks } from './links.tsx';

// A season's competitions, and one competition's standings, results and fixtures: the
// HTML package's components of the same names, with MUI's. What they show is worked out in
// the data package.

export interface CompetitionDirectoryProps {
  competitions: CompetitionSummary[];
  /** Show the directory's own filter box. Off for a host whose search is elsewhere. On by
   *  default. */
  searchBox?: boolean;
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
export function CompetitionDirectory({
  competitions,
  searchBox = true,
  filter,
  onFilterChange,
  competitionHref,
}: CompetitionDirectoryProps) {
  const { routes } = useEligibilityLinks();
  const [own, setOwn] = useState('');
  const text = filter ?? own;
  const href = competitionHref ?? routes.competition;
  const shown = filterCompetitions(competitions, text);

  return (
    <Card component="section">
      <CardContent>
        <Stack direction="row" spacing={2} useFlexGap sx={{ ...spreadRow, mb: 2 }}>
          {searchBox && (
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
          )}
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
/** A column shown from 600px up: a phone has it elsewhere. */
const wideOnly = { display: { xs: 'none', sm: 'table-cell' } } as const;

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

export interface CompetitionLeadersProps extends TeamLinks {
  /** The competition's scoring leaders, from its published file. */
  leaders: Leaders;
  /** Where a player links, or null for one without a page. Without it, names aren't links. */
  playerHref?: (playerId: string) => string | null;
  /** The ranking, team and length shown, for a host that keeps them, e.g. in the URL.
   *  Without them the table keeps its own, starting from `DEFAULT_LEADER_FILTERS`. */
  filters?: LeaderFilters;
  onFiltersChange?: (filters: LeaderFilters) => void;
}

/** A competition's scoring leaders, ranked by points, tries, conversions or penalty goals,
 *  for every team or one. On a narrow screen the table scrolls sideways with the player held
 *  at the left. */
export function CompetitionLeaders({
  leaders,
  playerHref,
  filters,
  onFiltersChange,
  ...links
}: CompetitionLeadersProps) {
  const { Link } = useEligibilityLinks();
  const [own, setOwn] = useState(DEFAULT_LEADER_FILTERS);
  const current = filters ?? own;
  const change = (next: Partial<LeaderFilters>) => (onFiltersChange ?? setOwn)({ ...current, ...next });
  if (leaders.players.length === 0) {
    return (
      <Card component="section">
        <CardContent>
          <Typography color="text.secondary">No scoring has been credited to a player in this competition yet.</Typography>
          <Typography variant="caption" color="text.secondary">
            {leadersCoverage(leaders)}
          </Typography>
        </CardContent>
      </Card>
    );
  }
  const { rows, total } = showLeaders(leaders, current);
  const teams = leaderTeams(leaders);
  return (
    <Card component="section">
      <CardContent>
        <Stack spacing={2}>
          <Stack direction="row" spacing={2} useFlexGap sx={spreadRow}>
            <TextField
              select
              size="small"
              label="Team"
              value={current.team}
              onChange={(event) => change({ team: event.target.value, all: false })}
              sx={{ minWidth: 220 }}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
            >
              <MenuItem value="">All teams</MenuItem>
              {teams.map((team) => (
                <MenuItem key={team} value={team}>
                  {team}
                </MenuItem>
              ))}
            </TextField>
            <Typography variant="body2" color="text.secondary" aria-live="polite">
              {rows.length < total ? `Top ${rows.length} of ${total} scorers` : `${total} ${total === 1 ? 'scorer' : 'scorers'}`}
            </Typography>
          </Stack>
          <TableContainer>
            <Table size="small" aria-label="Scoring leaders">
              <TableHead>
                <TableRow>
                  <TableCell sx={stickyCell}>Player</TableCell>
                  <TableCell sx={wideOnly}>Team</TableCell>
                  <TableCell align="right">
                    <abbr title="Games named in the squad">GP</abbr>
                  </TableCell>
                  {LEADER_SORTS.map(([key, title]) => (
                    <TableCell key={key} align="right" sortDirection={current.sort === key ? 'desc' : false}>
                      <TableSortLabel active={current.sort === key} direction="desc" onClick={() => change({ sort: key })}>
                        {title}
                      </TableSortLabel>
                    </TableCell>
                  ))}
                  <TableCell align="right">Drop goals</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map(({ rank, player }) => {
                  const href = player.playerId ? playerHref?.(player.playerId) : null;
                  return (
                    <TableRow key={`${player.team}|${player.playerId || player.name}`} hover>
                      <TableCell component="th" scope="row" sx={stickyCell}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          <Typography component="span" variant="body2" color="text.secondary" sx={{ minWidth: '1.5ch', textAlign: 'right' }}>
                            {rank}
                          </Typography>
                          <span>
                            {href ? <Link href={href}>{player.name}</Link> : player.name}
                            {/* On a phone the team goes under the name, so the numbers stay in view. */}
                            <Typography
                              component="span"
                              variant="caption"
                              color="text.secondary"
                              sx={{ display: { xs: 'block', sm: 'none' } }}
                            >
                              {player.team}
                            </Typography>
                          </span>
                        </Stack>
                      </TableCell>
                      <TableCell sx={wideOnly}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          <TeamCrest name={player.team} crests={links.crests} />
                          <span>
                            <TeamName name={player.team} clubs={links.clubs} clubHref={links.clubHref} />
                          </span>
                        </Stack>
                      </TableCell>
                      <TableCell align="right">{player.games}</TableCell>
                      {LEADER_SORTS.map(([key]) => (
                        <TableCell key={key} align="right" sx={current.sort === key ? { fontWeight: 600 } : undefined}>
                          {player[key]}
                        </TableCell>
                      ))}
                      <TableCell align="right">{player.dropGoals}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          {total > LEADERS_PAGE_SIZE ? (
            <Box>
              <Button size="small" onClick={() => change({ all: !current.all })}>
                {current.all ? `Show the top ${LEADERS_PAGE_SIZE}` : `Show all ${total} scorers`}
              </Button>
            </Box>
          ) : null}
          <Typography variant="caption" color="text.secondary">
            {leadersCoverage(leaders)} GP counts the games a player was named in the squad, starting or on the bench. Points:
            try 5, conversion 2, penalty goal 3, drop goal 3. A score is credited to the player of that name on the team sheet.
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
  /** Where a fixture's match page is, by fixture id: a result's, or one still to play. Without
   *  it, a result links to the match in Rugby Xplorer and a fixture to play has no link. */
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
        {(note || results || matchHref) && (
          <Stack
            direction="row"
            sx={{ justifyContent: 'space-between', pt: 0.75, borderTop: 1, borderColor: 'divider' }}
          >
            <Typography variant="body2" color="text.secondary">
              {note ?? ''}
            </Typography>
            {matchHref ? (
              <MuiLink variant="body2" component={Link} href={matchHref(fixture.id)}>
                Match center
              </MuiLink>
            ) : (
              results && (
                <MuiLink variant="body2" href={matchUrl(fixture.id)} target="_blank" rel="noopener noreferrer">
                  In Rugby Xplorer
                </MuiLink>
              )
            )}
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
  /** Where a fixture's match page is, by fixture id. Without it, a result links to Rugby Xplorer. */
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

function fixtureDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(+date)) return '';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(date);
}

function CompactFixture({
  fixture,
  teamName,
  results,
  matchHref,
  clubs,
  clubHref,
}: TeamLinks & { fixture: FeedFixture; teamName: string; results: boolean; matchHref?: (id: string) => string }) {
  const { Link } = useEligibilityLinks();
  const side = fixture.homeTeam.name === teamName ? 'home' : 'away';
  const opp = side === 'home' ? fixture.awayTeam : fixture.homeTeam;
  const winner = results ? fixtureWinner(fixture) : null;
  const draw = results && winner === null && fixture.homeTeam.score !== '' && fixture.awayTeam.score !== '';
  const outcome = draw ? 'D' : winner === side ? 'W' : winner === null ? '' : 'L';
  const note = fixtureNote(fixture);
  const when = fixture.round || fixtureDate(fixture.dateTime);
  const markColor = outcome === 'W' ? 'success.main' : outcome === 'D' ? 'warning.main' : 'text.secondary';
  return (
    <Box component="li" sx={{ display: 'flex', alignItems: 'baseline', gap: 1, py: 0.5, borderTop: 1, borderColor: 'divider', fontSize: '0.9rem', minWidth: 0 }}>
      <Typography component="span" aria-hidden="true" sx={{ width: '1.25em', textAlign: 'center', fontWeight: 700, fontSize: '0.8rem', flex: '0 0 auto', color: results ? markColor : 'text.secondary' }}>
        {results ? (outcome || '–') : 'vs'}
      </Typography>
      <Typography component="span" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', minWidth: '3.5em', flex: '0 0 auto' }} color={results ? 'text.primary' : 'text.secondary'}>
        {results ? `${fixture.homeTeam.score}–${fixture.awayTeam.score}` : when}
      </Typography>
      <Typography component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: '1 1 auto' }}>
        <TeamName name={opp.name} clubs={clubs} clubHref={clubHref} />
      </Typography>
      {results && when ? <Typography component="span" variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap', flex: '0 0 auto' }}>{when}</Typography> : null}
      {note ? <Typography component="span" variant="body2" color="text.secondary">{note}</Typography> : null}
      {matchHref ? (
        <MuiLink component={Link} href={matchHref(fixture.id)} variant="body2" sx={{ ml: 'auto', flex: '0 0 auto' }}>Match</MuiLink>
      ) : results ? (
        <MuiLink href={matchUrl(fixture.id)} target="_blank" rel="noopener noreferrer" variant="body2" sx={{ ml: 'auto', flex: '0 0 auto' }}>Match</MuiLink>
      ) : null}
    </Box>
  );
}

/** A club's standings and recent games, one section per side/competition, for the top of a team page. */
export function ClubCompetitionSummary({ entries, competitionHref, clubHref, matchHref }: ClubCompetitionSummaryProps) {
  const { Link, routes } = useEligibilityLinks();
  if (entries.length === 0) return null;
  return (
    <Accordion component="section" defaultExpanded disableGutters variant="outlined" aria-label="Standings and recent results">
      <AccordionSummary expandIcon={<Typography color="text.secondary" sx={{ fontSize: '1rem', lineHeight: 1 }}>▾</Typography>}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'baseline', width: '100%', pr: 1 }}>
          <Typography variant="h6" component="h2">Competitions</Typography>
          <Typography variant="body2" color="text.secondary">{entries.length} {entries.length === 1 ? 'entry' : 'entries'}</Typography>
        </Stack>
      </AccordionSummary>
      <AccordionDetails>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 2 }}>
          {entries.map((entry) => {
            const hrefFn = competitionHref ?? routes.competition;
            const href = hrefFn ? hrefFn(entry.competitionId) : undefined;
            const links = { clubs: entry.clubs, clubHref, crests: entry.crests };
            const standing = entry.standing;
            return (
              <Box key={`${entry.competitionId}-${entry.teamName}`} component="section" sx={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1, alignItems: 'flex-start' }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" color="text.secondary">{entry.sideLabel}</Typography>
                    <Typography variant="subtitle1" component="h3" sx={{ lineHeight: 1.25 }}>
                      {href ? <MuiLink component={Link} href={href} underline="hover">{competitionLabel(entry.competitionName)}</MuiLink> : competitionLabel(entry.competitionName)}
                    </Typography>
                  </Box>
                  {href ? <MuiLink component={Link} href={href} variant="body2" underline="hover" sx={{ flex: '0 0 auto' }}>Standings</MuiLink> : null}
                </Stack>

                {standing ? (
                  <Typography variant="body2">
                    <strong>{ordinal(standing.rank)}</strong>{standing.pool && standing.pool !== 'pool-default' ? <Typography component="span" color="text.secondary"> in {standing.pool}</Typography> : null}
                    <Typography component="span" color="text.secondary"> · {standing.totalMatchPoints} pts · {standing.matchesWon}-{standing.matchesLost}-{standing.matchesDrawn}</Typography>
                    {standing.pointsDifference !== 0 ? <Typography component="span" color="text.secondary"> · PD {standing.pointsDifference > 0 ? '+' : ''}{standing.pointsDifference}</Typography> : null}
                  </Typography>
                ) : (
                  <Typography variant="body2" color="text.secondary">No standings table published.</Typography>
                )}

                {entry.recentResults.length > 0 && (
                  <Box component="ul" aria-label="Recent results" sx={{ listStyle: 'none', m: 0, p: 0, '& > li:first-of-type': { borderTop: 0 } }}>
                    {entry.recentResults.map((fixture) => (
                      <CompactFixture key={fixture.id} fixture={fixture} teamName={entry.teamName} results matchHref={matchHref} {...links} />
                    ))}
                  </Box>
                )}

                {entry.upcomingFixtures.length > 0 && (
                  <Box component="ul" aria-label="Next fixture" sx={{ listStyle: 'none', m: 0, p: 0, '& > li:first-of-type': { borderTop: 0 } }}>
                    {entry.upcomingFixtures.map((fixture) => (
                      <CompactFixture key={fixture.id} fixture={fixture} teamName={entry.teamName} results={false} matchHref={matchHref} {...links} />
                    ))}
                  </Box>
                )}
              </Box>
            );
          })}
        </Box>
      </AccordionDetails>
    </Accordion>
  );
}
