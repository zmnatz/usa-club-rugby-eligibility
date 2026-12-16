import { type ReactNode, useState } from 'react';
import {
  Avatar,
  Box,
  Card,
  CardContent,
  Chip,
  Link as MuiLink,
  Paper,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import {
  awaitsRecordedResult,
  DEFAULT_MATCH_EVENT_FILTERS,
  type FeedFixture,
  filterMatchEvents,
  fixtureNote,
  fixtureWinner,
  formatDateTime,
  MATCH_EVENT_KINDS,
  type MatchEvent,
  type MatchEventFilters,
  type MatchDetail,
  type MatchSheet,
  type MatchSheetPlayer,
  type MatchSide,
  teamInitials,
} from '@zmnatz/usa-club-rugby-data';
import { useEligibilityLinks } from './links.tsx';

/** Read by screen readers, out of sight: what the grayed-out style says. */
const visuallyHidden = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clipPath: 'inset(50%)',
  whiteSpace: 'nowrap',
} as const;

// One played match: the score, each side's team sheet and the match's events: the HTML
// package's MatchCenter, with MUI's components.

export interface MatchCenterProps {
  /** The fixture, for its teams, score, date and status. */
  fixture: FeedFixture;
  /** The match's record, or null when Rugby Xplorer has none. */
  detail: MatchDetail | null;
  /** The key of the club each team belongs to, by team name. */
  clubs: Record<string, string>;
  /** Where a club links, when not the host's club route: a past season's pages. */
  clubHref?: (clubKey: string) => string;
  /** Each team's crest, by team name (`ladderCrests`). */
  crests?: Record<string, string>;
  /** Where a player links, by CMS id, or null for a player with no page. Without it,
   *  players aren't links. */
  playerHref?: (playerId: string) => string | null;
  /** Which events show, for a host that keeps them, e.g. in the URL. Without them the
   *  component keeps its own, starting from every event. */
  filters?: MatchEventFilters;
  onFiltersChange?: (filters: MatchEventFilters) => void;
  /** When the data was last loaded (the published index's `generatedAt`). A match past
   *  kickoff with no recorded result then says details load nightly, and when they last did.
   *  Without it, no note. */
  refreshedAt?: string;
  /** Links for the match, such as where to see it in Rugby Xplorer, shown under the score. */
  links?: ReactNode;
}

function Crest({ name, crests, small = false }: { name: string; crests?: Record<string, string>; small?: boolean }) {
  const src = crests?.[name];
  return (
    <Avatar
      src={src}
      alt=""
      aria-hidden
      slotProps={{ img: { sx: { objectFit: 'contain' } } }}
      sx={{
        width: small ? 24 : { xs: 40, sm: 56 },
        height: small ? 24 : { xs: 40, sm: 56 },
        fontWeight: 600,
        fontSize: small ? '0.625rem' : undefined,
        bgcolor: src ? 'transparent' : 'primary.main',
      }}
    >
      {teamInitials(name)}
    </Avatar>
  );
}

function ClubLink({ name, clubs, clubHref }: Pick<MatchCenterProps, 'clubs' | 'clubHref'> & { name: string }) {
  const { Link, routes } = useEligibilityLinks();
  const key = clubs[name];
  return key ? (
    <MuiLink component={Link} href={(clubHref ?? routes.club)(key)} color="inherit">
      {name}
    </MuiLink>
  ) : (
    name
  );
}

function Scoreline({ fixture, clubs, clubHref, crests }: Pick<MatchCenterProps, 'fixture' | 'clubs' | 'clubHref' | 'crests'>) {
  const winner = fixtureWinner(fixture);
  const note = fixtureNote(fixture);
  const team = (which: MatchSide) => {
    const side = which === 'home' ? fixture.homeTeam : fixture.awayTeam;
    const lost = winner !== null && winner !== which;
    return (
      <Stack spacing={0.75} sx={{ alignItems: 'center', textAlign: 'center', minWidth: 0, color: lost ? 'text.secondary' : 'text.primary' }}>
        <Crest name={side.name} crests={crests} />
        <Typography sx={{ fontWeight: lost ? 400 : 600, overflowWrap: 'anywhere' }}>
          <ClubLink name={side.name} clubs={clubs} clubHref={clubHref} />
        </Typography>
        <Typography component="span" sx={{ fontSize: { xs: '1.75rem', sm: '2.25rem' }, fontWeight: 700, lineHeight: 1 }}>
          {side.score || '–'}
        </Typography>
      </Stack>
    );
  };
  return (
    <Card component="section" aria-label="Score">
      <CardContent>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 1.5 }}>
          {team('home')}
          <Typography color="text.secondary" sx={{ fontWeight: 700 }} aria-hidden>
            vs
          </Typography>
          {team('away')}
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, textAlign: 'center' }}>
          {[fixture.compName, fixture.round, formatDateTime(fixture.dateTime), note].filter(Boolean).join(' · ')}
        </Typography>
      </CardContent>
    </Card>
  );
}

function PlayerName({ player, playerHref }: { player: MatchSheetPlayer; playerHref?: MatchCenterProps['playerHref'] }) {
  const { Link } = useEligibilityLinks();
  if (player.withheld) {
    return (
      <Typography component="span" variant="inherit" color="error">
        {player.name}
      </Typography>
    );
  }
  const href = player.id && playerHref ? playerHref(player.id) : null;
  return href ? (
    <MuiLink component={Link} href={href} color="inherit" underline="hover">
      {player.name}
    </MuiLink>
  ) : (
    player.name
  );
}

function Roster({ players, playerHref }: { players: MatchSheetPlayer[]; playerHref?: MatchCenterProps['playerHref'] }) {
  return (
    <Box component="ol" sx={{ m: 0, p: 0, listStyle: 'none' }}>
      {players.map((player) => (
        <Typography
          component="li"
          variant="body2"
          key={`${player.id}-${player.shirtNumber}-${player.name}`}
          sx={{ display: 'flex', gap: 1, py: 0.25, color: player.cameOn === false ? 'text.disabled' : 'inherit' }}
        >
          <Box component="span" sx={{ minWidth: '2ch', textAlign: 'right', color: 'text.secondary' }}>
            {player.shirtNumber}
          </Box>
          <PlayerName player={player} playerHref={playerHref} />
          {player.cameOn === false && (
            <Box component="span" sx={visuallyHidden}>
              {' '}
              (didn&apos;t come on)
            </Box>
          )}
        </Typography>
      ))}
    </Box>
  );
}

const SectionLabel = ({ children }: { children: string }) => (
  <Typography variant="subtitle2" component="h4" color="primary" sx={{ fontWeight: 'bold', mt: 1.5, mb: 0.5 }}>
    {children}
  </Typography>
);

function TeamSheet({ name, sheet, playerHref }: { name: string; sheet: MatchSheet; playerHref?: MatchCenterProps['playerHref'] }) {
  const unused = sheet.substitutes.some((player) => player.cameOn === false);
  const withheld = [...sheet.starters, ...sheet.substitutes].some((player) => player.withheld);
  return (
    <Card component="section" aria-label={`${name} team sheet`}>
      <CardContent>
        <Typography variant="h6" component="h3">
          {name}
        </Typography>
        {sheet.starters.length + sheet.substitutes.length === 0 ? (
          <Typography color="text.secondary">No lineup recorded.</Typography>
        ) : (
          <>
            <SectionLabel>Starters</SectionLabel>
            <Roster players={sheet.starters} playerHref={playerHref} />
            {sheet.substitutes.length > 0 && (
              <>
                <SectionLabel>Substitutes</SectionLabel>
                <Roster players={sheet.substitutes} playerHref={playerHref} />
              </>
            )}
            {unused && (
              <Typography variant="caption" color="text.secondary" component="p">
                Grayed-out substitutes aren&apos;t recorded coming on.
              </Typography>
            )}
            {withheld && (
              <Typography variant="caption" color="text.secondary" component="p">
                &ldquo;Name Withheld&rdquo; is a profile that isn&apos;t public in Rugby Xplorer.
              </Typography>
            )}
          </>
        )}
        {sheet.coaches.length > 0 && (
          <>
            <SectionLabel>Coaches</SectionLabel>
            {sheet.coaches.map((coach) => (
              <Typography key={coach.name} variant="body2">
                {coach.name}
              </Typography>
            ))}
          </>
        )}
      </CardContent>
    </Card>
  );
}

/** `timed` when an event in the list has a minute, so each row keeps a column for one. */
function EventRow({
  event,
  fixture,
  timed,
  crests,
}: {
  event: MatchEvent;
  fixture: FeedFixture;
  timed: boolean;
  crests?: Record<string, string>;
}) {
  const team = event.side === 'home' ? fixture.homeTeam.name : event.side === 'away' ? fixture.awayTeam.name : '';
  return (
    <Paper
      component="li"
      variant="outlined"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        p: 1,
        borderLeft: 4,
        borderLeftColor: event.side === 'home' ? 'primary.main' : event.side === 'away' ? 'text.secondary' : 'divider',
      }}
    >
      {/* The team leads each event as its crest, named for a screen reader; an event with no team keeps the space. */}
      <Box role={team ? 'img' : undefined} aria-label={team || undefined} title={team || undefined} sx={{ width: 24, height: 24, flexShrink: 0 }}>
        {team && <Crest name={team} crests={crests} small />}
      </Box>
      {timed && (
        <Typography variant="body2" sx={{ minWidth: '3.5ch', textAlign: 'right', fontWeight: 700 }}>
          {event.minute ? `${event.minute}'` : ''}
        </Typography>
      )}
      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexWrap: 'wrap', columnGap: 1, alignItems: 'center' }}>
        <Typography
          variant="body2"
          sx={{
            fontWeight: event.kind === 'miss' ? 400 : 600,
            color: event.kind === 'card' ? 'warning.main' : event.kind === 'miss' ? 'text.secondary' : 'inherit',
          }}
        >
          {event.type}
        </Typography>
        {event.kind === 'substitution' ? (
          <>
            {event.on && (
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                <Chip label="On" color="success" size="small" />
                <Typography variant="body2">{event.on}</Typography>
              </Stack>
            )}
            {event.off && (
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                <Chip label="Off" variant="outlined" size="small" />
                <Typography variant="body2" color="text.secondary" sx={{ textDecoration: 'line-through' }}>
                  {event.off}
                </Typography>
              </Stack>
            )}
          </>
        ) : (
          event.player && <Typography variant="body2">{event.player}</Typography>
        )}
      </Box>
    </Paper>
  );
}

function Events({
  detail,
  fixture,
  filters,
  onFiltersChange,
  crests,
}: {
  detail: MatchDetail;
  fixture: FeedFixture;
  filters: MatchEventFilters;
  onFiltersChange: (next: MatchEventFilters) => void;
  crests?: Record<string, string>;
}) {
  const { shown, counts } = filterMatchEvents(detail.events, filters);
  // Only the kinds the match has, and the one chosen, so an empty filter isn't offered.
  const kinds = MATCH_EVENT_KINDS.filter(([kind]) => kind === 'all' || counts[kind] > 0 || kind === filters.kind);
  const sides: [MatchEventFilters['side'], string][] = [
    ['all', 'Both teams'],
    ['home', fixture.homeTeam.name],
    ['away', fixture.awayTeam.name],
  ];
  return (
    <Card component="section" aria-labelledby="ec-events-title">
      <CardContent>
        <Typography id="ec-events-title" variant="h6" component="h3" sx={{ mb: 1 }}>
          Match events
        </Typography>
        {detail.events.length === 0 ? (
          <Typography color="text.secondary">No events recorded.</Typography>
        ) : (
          <Stack spacing={1}>
            <ToggleButtonGroup
              size="small"
              exclusive
              aria-label="Kind of event"
              value={filters.kind}
              onChange={(_event, kind) => kind && onFiltersChange({ ...filters, kind })}
              sx={{ flexWrap: 'wrap' }}
            >
              {kinds.map(([kind, label]) => (
                <ToggleButton key={kind} value={kind}>
                  {label} ({counts[kind]})
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <ToggleButtonGroup
              size="small"
              exclusive
              aria-label="Team"
              value={filters.side}
              onChange={(_event, side) => side && onFiltersChange({ ...filters, side })}
              sx={{ flexWrap: 'wrap' }}
            >
              {sides.map(([side, label]) => (
                <ToggleButton key={side} value={side}>
                  {label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            {shown.length === 0 ? (
              <Typography color="text.secondary">No events match these filters.</Typography>
            ) : (
              <Stack component="ol" spacing={0.75} sx={{ m: 0, p: 0, listStyle: 'none' }}>
                {shown.map((event, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: events have no id of their own, and the list only filters
                  <EventRow key={index} event={event} fixture={fixture} timed={shown.some((item) => item.minute)} crests={crests} />
                ))}
              </Stack>
            )}
            <Typography variant="caption" color="text.secondary">
              An event is put on a team when the player it names is on that team&apos;s sheet. Minutes show where they were entered.
            </Typography>
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

/** One played match: the score, both team sheets and the match events. */
export function MatchCenter({ fixture, detail, clubs, clubHref, crests, playerHref, filters, onFiltersChange, links, refreshedAt }: MatchCenterProps) {
  const [own, setOwn] = useState(DEFAULT_MATCH_EVENT_FILTERS);
  const awaiting = refreshedAt !== undefined && awaitsRecordedResult(fixture, new Date(refreshedAt));
  const scored = fixture.homeTeam.score !== '' && fixture.awayTeam.score !== '';
  return (
    <Stack spacing={2}>
      <Scoreline fixture={fixture} clubs={clubs} clubHref={clubHref} crests={crests} />
      {links && (
        <Typography variant="body2" align="center">
          {links}
        </Typography>
      )}
      {awaiting && (
        <Typography variant="body2" color="text.secondary" align="center" role="note">
          {`Match details are loaded nightly, and this match has no recorded result yet. Last refreshed ${formatDateTime(refreshedAt)}.`}
        </Typography>
      )}
      {detail === null ? (
        <Card component="section">
          <CardContent>
            <Typography color="text.secondary">
              {scored ? 'Rugby Xplorer has no lineup or events for this match.' : 'No lineup or events are recorded for this match yet.'}
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            alignItems: 'start',
            gridTemplateColumns: { xs: '1fr', md: '1fr 1fr', lg: '1fr 1fr 1.5fr' },
            '& > :last-child': { gridColumn: { md: '1 / -1', lg: 'auto' } },
          }}
        >
          <TeamSheet name={fixture.homeTeam.name} sheet={detail.sheets.home} playerHref={playerHref} />
          <TeamSheet name={fixture.awayTeam.name} sheet={detail.sheets.away} playerHref={playerHref} />
          <Events detail={detail} fixture={fixture} filters={filters ?? own} onFiltersChange={onFiltersChange ?? setOwn} crests={crests} />
        </Box>
      )}
    </Stack>
  );
}
