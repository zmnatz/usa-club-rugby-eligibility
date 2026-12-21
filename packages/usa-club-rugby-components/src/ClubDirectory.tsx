import { useEffect, useMemo, useRef, useState } from 'react';
import { Card, CardContent, Stack, TextField, Typography } from '@mui/material';
import {
  PLAYER_SEARCH_MINIMUM,
  type PublishedClub,
  type PublishedPlayersFile,
  searchPlayers,
} from '@zmnatz/usa-club-rugby-data';
import { spreadRow } from './layout.ts';
import { useEligibilityLinks } from './links.tsx';
import { ClubList } from './primitives.tsx';

export interface ClubDirectoryProps {
  clubs: PublishedClub[];
  /** Put the cursor in the filter when the directory appears. For a page that is
   *  mainly the directory. Off by default. */
  autoFocus?: boolean;
  /** Where each club links, when not the host's club route: a past season's pages. Used
   *  as given, in a plain anchor (see below), so give the URL the host serves. */
  clubHref?: (clubKey: string) => string;
  /** Show the directory's own search box. Off for a host that has its search elsewhere,
   *  e.g. in its header, and passes what is typed as `query`. On by default. */
  searchBox?: boolean;
  /** What is typed in the search, for a host that keeps it, e.g. in the URL. Without it
   *  the directory keeps its own, starting empty. */
  query?: string;
  onQueryChange?: (query: string) => void;
  /** Loads the season's player index, so the search finds players as well as clubs. Called
   *  once, when a search first has enough letters. Without it only clubs are searched. */
  loadPlayers?: () => Promise<PublishedPlayersFile>;
}

/** The player index, loaded the first time it is wanted. */
function usePlayerIndex(loadPlayers: ClubDirectoryProps['loadPlayers'], wanted: boolean) {
  const [index, setIndex] = useState<PublishedPlayersFile['players'] | 'loading' | 'failed'>('loading');
  const load = useRef(loadPlayers);
  const asked = useRef(false);
  useEffect(() => {
    if (!wanted || asked.current || !load.current) return;
    asked.current = true;
    load.current().then(
      (file) => setIndex(file.players),
      () => setIndex('failed'),
    );
  }, [wanted]);
  return index;
}

/** Everything the filter matches. */
const searchText = (club: PublishedClub) =>
  [club.name, ...club.sides.map((side) => side.teamName)].join('\n').toLowerCase();

/** Players whose names match, each with their clubs' names. */
function PlayerResults({ index, query, clubs }: { index: ReturnType<typeof usePlayerIndex>; query: string; clubs: PublishedClub[] }) {
  const { routes } = useEligibilityLinks();
  if (index === 'loading') return <Typography color="text.secondary">Searching players…</Typography>;
  if (index === 'failed') {
    return <Typography color="text.secondary">Players couldn&apos;t be loaded. Clubs are still searched.</Typography>;
  }
  const { found, total } = searchPlayers(index, query);
  if (total === 0) return <Typography color="text.secondary">No player matches that search.</Typography>;
  const names = new Map(clubs.map((club) => [club.key, club.name]));
  return (
    <>
      <ClubList aria-label="Players">
        {found.map((player) => (
          <li key={player.id}>
            <a href={routes.player(player.id)}>
              {player.name}
              <span>{player.clubs.map((key) => names.get(key) ?? key).join(', ')}</span>
            </a>
          </li>
        ))}
      </ClubList>
      {total > found.length && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          The first {found.length} of {total} players. Type more of the name to narrow it.
        </Typography>
      )}
    </>
  );
}

/** Every club, as links, with a search by club or team name, and by player when the host
 *  can load the player index. The links are plain anchors,
 *  not the host's Link: a directory can list hundreds of clubs, and each Link adds to the
 *  work of hydrating the page, where an anchor adds almost none. */
export function ClubDirectory({
  clubs,
  autoFocus = false,
  clubHref,
  searchBox = true,
  query,
  onQueryChange,
  loadPlayers,
}: ClubDirectoryProps) {
  const { routes } = useEligibilityLinks();
  const [own, setOwn] = useState('');
  const text = query ?? own;
  const term = text.trim().toLowerCase();

  const sorted = useMemo(() => [...clubs].sort((a, b) => a.name.localeCompare(b.name)), [clubs]);
  const shown = useMemo(() => {
    if (!term) return sorted;
    return sorted.filter((club) => searchText(club).includes(term));
  }, [sorted, term]);
  const searchesPlayers = loadPlayers !== undefined && term.length >= PLAYER_SEARCH_MINIMUM;
  const players = usePlayerIndex(loadPlayers, searchesPlayers);

  return (
    <Card component="section">
      <CardContent>
        <Stack direction="row" spacing={2} useFlexGap sx={{ ...spreadRow, mb: 2 }}>
          {searchBox && (
            <TextField
            size="small"
            type="search"
            label={loadPlayers ? 'Find a club or player' : 'Find a club'}
            sx={{ flex: '1 1 260px', maxWidth: 420 }}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { autoComplete: 'off' } }}
            placeholder={loadPlayers ? 'Club, team or player name' : 'Club or team name'}
            autoFocus={autoFocus}
            value={text}
            onChange={(event) => (onQueryChange ?? setOwn)(event.target.value)}
          />
          )}
          <Typography variant="body2" color="text.secondary" aria-live="polite">
            {shown.length} of {sorted.length} clubs
          </Typography>
        </Stack>
        <ClubList>
          {shown.map((club) => (
            <li key={club.key}>
              <a href={(clubHref ?? routes.club)(club.key)}>
                {club.name}
                <span>{club.sides.map((side) => side.label).join(' · ')}</span>
              </a>
            </li>
          ))}
        </ClubList>
        {shown.length === 0 && !searchesPlayers && <Typography color="text.secondary">No club matches that search.</Typography>}
        {searchesPlayers && (
          <>
            <Typography variant="h6" component="h2" sx={{ mt: 3 }}>
              Players
            </Typography>
            <PlayerResults index={players} query={term} clubs={clubs} />
          </>
        )}
      </CardContent>
    </Card>
  );
}
