import type { FeedFixture } from './feeds.ts';
import type { MatchPlayer } from './match.ts';
import { isNameWithheld, type MatchCentreData, playerKey, substitutesWhoCameOn } from './playerHistory.ts';
import { scoringKind } from './scoring.ts';

// A played match as its page shows it: each side's team sheet and the match's events, from
// the archived match record. The record's events don't name a side, so an event takes the
// side of the player it names when that name is on exactly one side's team sheet.

export type MatchSide = 'home' | 'away';

/** A player on a team sheet. */
export interface MatchSheetPlayer {
  /** The CMS player id, without the shirt number the record appends: the id of the
   *  player's page. Empty for a coach. */
  id: string;
  name: string;
  position: string;
  shirtNumber: string;
  /** "Name Withheld": a profile that isn't public, so not a player with a page. */
  withheld: boolean;
  /** For a substitute, when the record has substitutions: whether one names them coming on. */
  cameOn?: boolean;
}

/** One side's team sheet, starters and substitutes in shirt order. */
export interface MatchSheet {
  starters: MatchSheetPlayer[];
  substitutes: MatchSheetPlayer[];
  coaches: MatchSheetPlayer[];
}

export type MatchEventKind = 'score' | 'miss' | 'substitution' | 'card' | 'other';

/** One event in the match's timeline. */
export interface MatchEvent {
  /** The minute, when one was entered. The record gives 0 for an event entered without one,
   *  so 0 leaves it out. */
  minute?: string;
  kind: MatchEventKind;
  /** The CMS's type, e.g. "Try", "Yellow Card - Foul Play", "Substitution - Tactical". */
  type: string;
  /** The player a score, miss or card names. */
  player?: string;
  /** A substitution's players. */
  on?: string;
  off?: string;
  /** The side of the player named, or null when the name isn't on exactly one side's sheet. */
  side: MatchSide | null;
}

/** A played match's team sheets and events. */
export interface MatchDetail {
  id: string;
  dateTime: string;
  venue: string;
  sheets: Record<MatchSide, MatchSheet>;
  events: MatchEvent[];
}

/** `competitions/<id>.matches.json`: each of a competition's played matches that has a
 *  Match Record, by fixture id. */
export interface PublishedCompetitionMatchesFile {
  id: string;
  matches: Record<string, MatchDetail>;
}

const normalize = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
const shirt = (player: MatchPlayer) => Number.parseInt(player.shirtNumber, 10) || 99;

/** An event's minute, left out when the record gives 0 or none: its default when no minute
 *  was entered. */
const minuteOf = (minute: string): { minute?: string } =>
  (Number.parseInt(minute, 10) || 0) > 0 ? { minute: String(Number.parseInt(minute, 10)) } : {};

/** The kind of a CMS event type. */
export function matchEventKind(type: string): MatchEventKind {
  const normalized = type.toLowerCase();
  if (normalized.includes('substitut')) return 'substitution';
  if (normalized.includes('card')) return 'card';
  if (normalized.includes('unsuccessful')) return 'miss';
  if (scoringKind(type) || normalized.startsWith('penalty try')) return 'score';
  return 'other';
}

/** The player an event's comment names after its type, e.g. "Try - Ann Test" or "Yellow
 *  Card - Foul Play Ann Test", or undefined when it names none. */
function namedPlayer(type: string, comment: string): string | undefined {
  const rest = comment.startsWith(type) ? comment.slice(type.length) : (comment.split(' - ').slice(1).join(' - ') ?? '');
  const name = rest.replace(/^\s*-?\s*/, '').trim().replace(/\s+/g, ' ');
  return name || undefined;
}

/** A played match's detail from its archived Match Record. */
export function buildMatchDetail(match: MatchCentreData): MatchDetail {
  const sheetPlayers = [...match.players, ...match.substitutes];
  const sideOf = (name: string | undefined): MatchSide | null => {
    if (!name || isNameWithheld(name)) return null;
    const sides = new Set(sheetPlayers.filter((player) => normalize(player.name) === normalize(name)).map((player) => player.isHome));
    return sides.size === 1 ? ([...sides][0] ? 'home' : 'away') : null;
  };

  const events: MatchEvent[] = match.commentary.map((event) => {
    const kind = matchEventKind(event.type);
    if (kind === 'substitution') {
      const parts = event.comment.match(/off:\s*(.+?)(?:,\s*on:\s*(.+?))?\s*$/i) ?? event.comment.match(/()on:\s*(.+?)\s*$/i);
      const off = parts?.[1]?.trim().replace(/\s+/g, ' ') || undefined;
      const on = parts?.[2]?.trim().replace(/\s+/g, ' ') || undefined;
      return { ...minuteOf(event.minute), kind, type: event.type, on, off, side: sideOf(off) ?? sideOf(on) };
    }
    const player = namedPlayer(event.type, event.comment);
    return { ...minuteOf(event.minute), kind, type: event.type, player, side: sideOf(player) };
  });
  // In minute order, keeping the record's order within a minute.
  const ordered = events
    .map((event, index) => ({ event, index, minute: Number.parseInt(event.minute ?? '0', 10) || 0 }))
    .sort((a, b) => a.minute - b.minute || a.index - b.index)
    .map(({ event }) => event);

  // The substitutes who came on as the verdicts count them, so the page agrees with them.
  const cameOn = substitutesWhoCameOn(match.players, match.substitutes, match.commentary);
  const recorded = events.some((event) => event.kind === 'substitution');
  const sheetPlayer = (player: MatchPlayer, substitute: boolean): MatchSheetPlayer => ({
    id: playerKey(player.id),
    name: player.name.trim().replace(/\s+/g, ' '),
    position: player.position,
    shirtNumber: player.shirtNumber,
    withheld: isNameWithheld(player.name),
    ...(substitute && recorded ? { cameOn: cameOn.has(playerKey(player.id)) } : {}),
  });
  const sheet = (isHome: boolean): MatchSheet => ({
    starters: match.players
      .filter((player) => player.isHome === isHome)
      .sort((a, b) => shirt(a) - shirt(b))
      .map((player) => sheetPlayer(player, false)),
    substitutes: match.substitutes
      .filter((player) => player.isHome === isHome)
      .sort((a, b) => shirt(a) - shirt(b))
      .map((player) => sheetPlayer(player, true)),
    coaches: match.coaches
      .filter((coach) => coach.isHome === isHome)
      .map((coach) => ({ ...sheetPlayer(coach, false), id: '' })),
  });

  return {
    id: match.fixture.id,
    dateTime: match.fixture.dateTime,
    venue: match.fixture.venue ?? '',
    sheets: { home: sheet(true), away: sheet(false) },
    events: ordered,
  };
}

/** Each competition's match details, by competition id then fixture id, for the played
 *  fixtures that have a Match Record. */
export function competitionMatchDetails(
  fixtures: FeedFixture[],
  matches: MatchCentreData[],
): Record<string, Record<string, MatchDetail>> {
  const byId = new Map(matches.map((match) => [match.fixture.id, match]));
  const reports: Record<string, Record<string, MatchDetail>> = {};
  for (const fixture of fixtures) {
    const match = byId.get(fixture.id);
    if (!match || !fixture.compId) continue;
    reports[fixture.compId] ??= {};
    reports[fixture.compId][fixture.id] = buildMatchDetail(match);
  }
  return reports;
}

/** Which events a match page shows: every kind, or one; either side, or one. */
export interface MatchEventFilters {
  kind: 'all' | 'scores' | 'substitutions' | 'cards';
  side: 'all' | MatchSide;
}

export const DEFAULT_MATCH_EVENT_FILTERS: MatchEventFilters = { kind: 'all', side: 'all' };

/** The kinds of event a match page filters by, with their labels. */
export const MATCH_EVENT_KINDS: [MatchEventFilters['kind'], string][] = [
  ['all', 'All'],
  ['scores', 'Scores'],
  ['substitutions', 'Substitutions'],
  ['cards', 'Cards'],
];

const KIND_OF: Record<Exclude<MatchEventFilters['kind'], 'all'>, MatchEventKind[]> = {
  scores: ['score', 'miss'],
  substitutions: ['substitution'],
  cards: ['card'],
};

/** The events the filters let through, and how many of each kind there are. */
export function filterMatchEvents(
  events: MatchEvent[],
  { kind, side }: MatchEventFilters,
): { shown: MatchEvent[]; counts: Record<MatchEventFilters['kind'], number> } {
  const ofKind = (filter: MatchEventFilters['kind'], event: MatchEvent) =>
    filter === 'all' || KIND_OF[filter].includes(event.kind);
  const counts = Object.fromEntries(
    MATCH_EVENT_KINDS.map(([key]) => [key, events.filter((event) => ofKind(key, event)).length]),
  ) as Record<MatchEventFilters['kind'], number>;
  return {
    shown: events.filter((event) => ofKind(kind, event) && (side === 'all' || event.side === side)),
    counts,
  };
}

/** A filter from a URL's values: an unknown one is the default. */
export function readMatchEventFilters(kind: unknown, side: unknown): MatchEventFilters {
  return {
    kind: MATCH_EVENT_KINDS.some(([key]) => key === kind) ? (kind as MatchEventFilters['kind']) : 'all',
    side: side === 'home' || side === 'away' ? side : 'all',
  };
}
