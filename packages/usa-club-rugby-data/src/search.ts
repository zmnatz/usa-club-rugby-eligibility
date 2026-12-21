import type { PublishedPlayersFile } from './data.ts';

// Finding a player by name in the published player index, the way the native apps do
// (`SearchText` in ClubRugbyKit): blind to case and accents, in any word order, and from
// the start of each word, so "mcphet chris" finds "Christian McPhetridge".

/** Players are searched from this many letters, so one letter doesn't list everyone. */
export const PLAYER_SEARCH_MINIMUM = 2;

/** How many players a search lists. */
export const PLAYER_SEARCH_LIMIT = 25;

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/’/g, "'")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');

/** How well a name matches what was typed: lower is better, null for no match. */
export function nameScore(name: string, query: string): number | null {
  const text = normalize(name);
  const wanted = normalize(query);
  if (!wanted) return null;
  if (text === wanted) return 0;
  if (text.startsWith(wanted)) return 1;
  const words = text.split(' ');
  if (wanted.split(' ').every((term) => words.some((word) => word.startsWith(term)))) return 2;
  return text.includes(wanted) ? 3 : null;
}

export interface PlayerMatch {
  id: string;
  name: string;
  /** The keys of the clubs whose record they're in. */
  clubs: string[];
}

/** The players whose names match, best first then by name, and how many matched in all. */
export function searchPlayers(
  players: PublishedPlayersFile['players'],
  query: string,
  limit = PLAYER_SEARCH_LIMIT,
): { found: PlayerMatch[]; total: number } {
  if (normalize(query).length < PLAYER_SEARCH_MINIMUM) return { found: [], total: 0 };
  const matches = Object.entries(players).flatMap(([id, { name, clubs }]) => {
    const score = nameScore(name, query);
    return score === null ? [] : [{ score, player: { id, name, clubs } }];
  });
  matches.sort((a, b) => a.score - b.score || a.player.name.localeCompare(b.player.name));
  return { found: matches.slice(0, limit).map(({ player }) => player), total: matches.length };
}

/** The letter a name is filed under in an A–Z index: A to Z, or # for anything else. */
export function indexLetter(name: string): string {
  const letter = normalize(name).charAt(0).toUpperCase();
  return letter >= 'A' && letter <= 'Z' ? letter : '#';
}
